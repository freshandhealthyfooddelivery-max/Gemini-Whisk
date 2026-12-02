import { FlowCameraMotion, ImageAttachment } from '../types';

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load storyboard frame.'));
    img.src = src;
  });
}

export async function renderFlowMotionVideo(params: {
  frames: ImageAttachment[];
  aspectRatio: '16:9' | '9:16';
  durationSec: number;
  cameraMotion: FlowCameraMotion;
}): Promise<{ videoUrl: string; mimeType: string }> {
  const images = await Promise.all(params.frames.map((f) => loadImg(f.previewUrl)));
  const width = params.aspectRatio === '9:16' ? 720 : 1280;
  const height = params.aspectRatio === '9:16' ? 1280 : 720;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
    throw new Error('Video recording is not supported in this browser.');
  }

  const stream = canvas.captureStream(30);
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3_500_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const totalMs = Math.max(3000, Math.min(12000, params.durationSec * 1000));
  const fps = 30;
  const totalFrames = Math.floor((totalMs / 1000) * fps);

  return new Promise((resolve, reject) => {
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType });
      resolve({ videoUrl: URL.createObjectURL(blob), mimeType: 'video/webm' });
    };
    recorder.onerror = () => reject(new Error('Failed to encode video clip.'));
    recorder.start();

    let frameIdx = 0;
    const drawCover = (img: HTMLImageElement, progress: number, alpha: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      const baseScale = Math.max(width / img.width, height / img.height);
      const motionZoom =
        params.cameraMotion === 'dolly-in'
          ? 1 + 0.14 * progress
          : params.cameraMotion === 'static'
          ? 1.02
          : 1.06 + 0.06 * progress;

      const panX =
        params.cameraMotion === 'pan-left'
          ? -45 * progress
          : params.cameraMotion === 'pan-right'
          ? 45 * progress
          : params.cameraMotion === 'handheld'
          ? Math.sin(progress * Math.PI * 4) * 10
          : 0;
      const panY =
        params.cameraMotion === 'handheld' ? Math.cos(progress * Math.PI * 3) * 8 : 0;

      const drawW = img.width * baseScale * motionZoom;
      const drawH = img.height * baseScale * motionZoom;
      const x = (width - drawW) / 2 + panX;
      const y = (height - drawH) / 2 + panY;
      ctx.drawImage(img, x, y, drawW, drawH);
      ctx.restore();
    };

    const tick = () => {
      const p = frameIdx / Math.max(1, totalFrames - 1);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, width, height);

      if (images.length === 1) {
        drawCover(images[0], p, 1);
      } else {
        const seg = p * (images.length - 1);
        const i0 = Math.min(images.length - 1, Math.floor(seg));
        const i1 = Math.min(images.length - 1, i0 + 1);
        const localP = seg - i0;
        drawCover(images[i0], p, 1);
        if (i1 !== i0) drawCover(images[i1], p, localP);
      }

      frameIdx++;
      if (frameIdx <= totalFrames) {
        setTimeout(tick, 1000 / fps);
      } else {
        recorder.stop();
      }
    };
    tick();
  });
}
