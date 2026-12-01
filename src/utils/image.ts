import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { ImageAdjustments, ImageAttachment, ResolutionTier } from '../types';

const TIER_MAX_EDGE: Record<ResolutionTier, number> = {
  HD: 1280,
  FHD: 1920,
  UHD: 2560,
  '2K': 2560,
  '4K': 3840,
  '8K': 5120,
};

export async function fileToOptimizedAttachment(
  file: File,
  maxDimension = 480
): Promise<ImageAttachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable.'));
        ctx.drawImage(img, 0, 0, width, height);

        const mimeType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const previewUrl = canvas.toDataURL(mimeType, 0.86);
        resolve({ mimeType, data: previewUrl.split(',')[1], previewUrl });
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

async function renderFinalAttachment(
  attachment: ImageAttachment,
  tier: ResolutionTier = 'FHD',
  adjustments?: ImageAdjustments
): Promise<ImageAttachment> {
  const targetEdge = TIER_MAX_EDGE[tier] || 1920;
  const hasFilters =
    adjustments &&
    (adjustments.brightness !== 100 ||
      adjustments.contrast !== 100 ||
      adjustments.saturate !== 100 ||
      adjustments.warmth !== 0);

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const currentMax = Math.max(img.width, img.height);
      if (currentMax >= targetEdge && !hasFilters) return resolve(attachment);

      const scale = Math.max(1, targetEdge / currentMax);
      const tryRender = (maxLimit: number): ImageAttachment => {
        const clampedScale = Math.min(scale, maxLimit / currentMax);
        const w = Math.round(img.width * clampedScale);
        const h = Math.round(img.height * clampedScale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return attachment;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        if (adjustments) {
          ctx.filter = `brightness(${adjustments.brightness}%) contrast(${adjustments.contrast}%) saturate(${adjustments.saturate}%) sepia(${Math.max(0, adjustments.warmth)}%)`;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const url = canvas.toDataURL('image/png');
        return { mimeType: 'image/png', data: url.split(',')[1], previewUrl: url };
      };

      try {
        resolve(tryRender(targetEdge));
      } catch {
        try {
          resolve(tryRender(3840));
        } catch {
          resolve(attachment);
        }
      }
    };
    img.onerror = () => resolve(attachment);
    img.src = attachment.previewUrl;
  });
}

export async function downloadImage(
  attachment: ImageAttachment,
  filename = 'gemini-creation.png',
  tier: ResolutionTier = 'FHD',
  adjustments?: ImageAdjustments
) {
  const ready = await renderFinalAttachment(attachment, tier, adjustments);

  if (Capacitor.isNativePlatform()) {
    const saved = await Filesystem.writeFile({
      path: filename,
      data: ready.data,
      directory: Directory.Cache,
    });
    await Share.share({ title: `Save ${tier} Creation`, url: saved.uri });
    return;
  }

  const link = document.createElement('a');
  link.href = ready.previewUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
              }
