import type { VercelRequest, VercelResponse } from '@vercel/node';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { GoogleGenAI, Part } from '@google/genai';

function initFirebaseAdmin() {
  if (!getApps().length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT env variable is missing.');
    initializeApp({ credential: cert(JSON.parse(raw)) });
  }
}

function setCors(res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function extractImages(parts: Part[] = []) {
  return parts
    .filter((p) => p.inlineData?.data)
    .map((p) => {
      const mimeType = p.inlineData!.mimeType || 'image/png';
      const data = p.inlineData!.data!;
      return { mimeType, data, previewUrl: `data:${mimeType};base64,${data}` };
    });
}

function round16(n: number): number {
  return Math.max(512, Math.min(1536, Math.round(n / 16) * 16));
}

function aspectRatioToSize(ratio?: string, tier?: string): { width: number; height: number } {
  const highRes = tier && tier !== 'HD';
  const base = highRes ? 1280 : 1024;
  const ratioMap: Record<string, [number, number]> = {
    '1:1': [1, 1], '16:9': [16, 9], '9:16': [9, 16], '4:3': [4, 3],
    '3:4': [3, 4], '21:9': [21, 9], '3:2': [3, 2], '2:3': [2, 3], '4:5': [4, 5],
  };
  const [rw, rh] = ratioMap[ratio || '1:1'] || [1, 1];
  if (rw === rh) return { width: round16(base), height: round16(base) };
  if (rw > rh) {
    const w = highRes ? 1408 : 1280;
    return { width: round16(w), height: round16((w * rh) / rw) };
  }
  const h = highRes ? 1408 : 1280;
  return { width: round16((h * rw) / rh), height: round16(h) };
}

function toImagenAspect(ratio?: string): string {
  if (ratio === '16:9' || ratio === '21:9' || ratio === '3:2') return '16:9';
  if (ratio === '9:16' || ratio === '2:3') return '9:16';
  if (ratio === '4:3') return '4:3';
  if (ratio === '3:4' || ratio === '4:5') return '3:4';
  return '1:1';
}

function buildRealismSuffix(realismMode?: string, cameraPreset?: string, tier?: string): string {
  const styleMap: Record<string, string> = {
    photo: 'raw candid DSLR photograph, natural skin pores and imperfections, realistic subsurface scattering, authentic optical depth of field, natural color grading, no plastic skin, no CGI gloss',
    cinematic: 'shot on ARRI Alexa 65 anamorphic lens, film grain, dramatic volumetric lighting, blockbuster movie still, rich shadows, natural highlights',
    anime: 'high-budget theatrical anime film still, crisp cel shading, expressive lighting, detailed backgrounds',
    '3d': 'photorealistic 3D studio octane render, physically based materials, global illumination, softbox reflections',
    art: 'museum-grade fine art oil and gouache painting, expressive brushwork, rich canvas texture',
    none: '',
  };
  const camMap: Record<string, string> = {
    portrait85: '85mm f/1.4 prime portrait lens, creamy bokeh',
    street35: '35mm f/2.0 documentary street photography',
    macro: '100mm macro lens, extreme micro-detail',
    drone: 'aerial drone wide-angle shot, crisp horizon',
    golden: 'warm golden hour sunlight, rim lighting',
    studio: 'commercial softbox studio lighting, crisp edges',
    neon: 'moody night rain reflections, neon rim light',
    auto: '',
  };
  const tierBoost = tier && tier !== 'HD' ? 'ultra-sharp fine textures, high resolution detail' : '';
  return [styleMap[realismMode || 'photo'] || '', camMap[cameraPreset || 'auto'] || '', tierBoost]
    .filter(Boolean)
    .join(', ');
}

async function generateTextWithFallback(
  ai: GoogleGenAI,
  primaryModel: string,
  contents: unknown,
  systemInstruction?: string
): Promise<string> {
  const candidates = Array.from(
    new Set([primaryModel, 'gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-2.5-flash'])
  );
  let lastError: unknown;
  for (const model of candidates) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: contents as never,
        config: systemInstruction ? { systemInstruction } : undefined,
      });
      if (response.text) return response.text;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Text models are currently busy.');
}

async function generateWithCloudflare(params: {
  prompt: string;
  modelChoice: string;
  aspectRatio?: string;
  resolutionTier?: string;
  realismMode?: string;
  cameraPreset?: string;
  seed?: number;
  refImages?: Array<{ mimeType: string; data: string }>;
}) {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!accountId || !apiToken) {
    throw new Error('Missing CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_API_TOKEN on Vercel.');
  }

  const { width, height } = aspectRatioToSize(params.aspectRatio, params.resolutionTier);
  const usedSeed =
    typeof params.seed === 'number' && Number.isFinite(params.seed)
      ? Math.max(0, Math.floor(params.seed))
      : Math.floor(Math.random() * 2147483647);

  const suffix = buildRealismSuffix(params.realismMode, params.cameraPreset, params.resolutionTier);
  const finalPrompt = suffix ? `${params.prompt}, ${suffix}`.slice(0, 2000) : params.prompt.slice(0, 2000);

  let cfRes: Response;
  let engineName = 'FLUX.2 Dev Pro';

  if (params.modelChoice === 'lucid-origin' && (!params.refImages || !params.refImages.length)) {
    engineName = 'Leonardo Lucid Origin';
    cfRes = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/leonardo/lucid-origin`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: finalPrompt, width, height, seed: usedSeed, num_steps: 26, guidance: 4.5 }),
      }
    );
  } else if (params.modelChoice === 'flux-1-schnell' && (!params.refImages || !params.refImages.length)) {
    engineName = 'FLUX.1 Schnell';
    cfRes = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: finalPrompt, steps: 4, seed: usedSeed }),
      }
    );
  } else {
    const modelMap: Record<string, [string, string]> = {
      'flux-2-klein-4b': ['@cf/black-forest-labs/flux-2-klein-4b', 'FLUX.2 Klein 4B'],
      'flux-2-klein-9b': ['@cf/black-forest-labs/flux-2-klein-9b', 'FLUX.2 Klein 9B HD'],
      'flux-2-dev': ['@cf/black-forest-labs/flux-2-dev', 'FLUX.2 Dev Pro'],
      'imagen-4.0-generate-001': ['@cf/black-forest-labs/flux-2-dev', 'FLUX.2 Dev Pro'],
      'imagen-4.0-ultra-generate-001': ['@cf/black-forest-labs/flux-2-dev', 'FLUX.2 Dev Pro'],
    };
    const [cfModel, label] = modelMap[params.modelChoice] || ['@cf/black-forest-labs/flux-2-dev', 'FLUX.2 Dev Pro'];
    engineName = label;

    const form = new FormData();
    form.append('prompt', finalPrompt);
    form.append('width', String(width));
    form.append('height', String(height));
    form.append('seed', String(usedSeed));
    if (cfModel.endsWith('flux-2-dev')) form.append('steps', '20');

    if (params.refImages?.length) {
      params.refImages.slice(0, 4).forEach((img, idx) => {
        const buf = Buffer.from(img.data, 'base64');
        form.append(`input_image_${idx}`, new Blob([buf], { type: img.mimeType || 'image/jpeg' }), `ref_${idx}.jpg`);
      });
    }

    cfRes = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${cfModel}`,
      { method: 'POST', headers: { Authorization: `Bearer ${apiToken}` }, body: form }
    );
  }

  if (!cfRes.ok) {
    engineName = 'FLUX.2 Klein 4B';
    const fallbackForm = new FormData();
    fallbackForm.append('prompt', finalPrompt);
    fallbackForm.append('width', String(width));
    fallbackForm.append('height', String(height));
    fallbackForm.append('seed', String(usedSeed));
    cfRes = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-2-klein-4b`,
      { method: 'POST', headers: { Authorization: `Bearer ${apiToken}` }, body: fallbackForm }
    );
    if (!cfRes.ok) {
      const errText = await cfRes.text();
      throw new Error(`Image server error (${cfRes.status}): ${errText.slice(0, 160)}`);
    }
  }

  const contentType = cfRes.headers.get('content-type') || '';
  if (contentType.includes('image/')) {
    const data = Buffer.from(await cfRes.arrayBuffer()).toString('base64');
    const mime = contentType.split(';')[0];
    return { image: { mimeType: mime, data, previewUrl: `data:${mime};base64,${data}` }, seed: usedSeed, engine: engineName };
  }

  const json = (await cfRes.json()) as { result?: { image?: string }; image?: string; errors?: Array<{ message?: string }> };
  const b64 = json.result?.image || json.image;
  if (!b64) throw new Error(json.errors?.[0]?.message || 'Cloudflare did not return an image.');
  return { image: { mimeType: 'image/jpeg', data: b64, previewUrl: `data:image/jpeg;base64,${b64}` }, seed: usedSeed, engine: engineName };
}

async function synthesizeFluxPrompt(
  ai: GoogleGenAI,
  parts: Part[],
  hasRefImages: boolean,
  strictLock: boolean,
  negativePrompt?: string
): Promise<string> {
  try {
    const refInstruction = hasRefImages
      ? strictLock
        ? 'Reference images are passed as image 0, image 1, etc. STRICTLY preserve the exact face, identity, colors, pose, and visual structure of the locked reference image(s).'
        : 'Reference images are passed as image 0, image 1, etc. Reference them naturally by index.'
      : '';
    const negNote = negativePrompt?.trim() ? `Avoid: ${negativePrompt.trim()}.` : '';
    return await generateTextWithFallback(ai, 'gemini-3.5-flash-lite', [
      { role: 'user', parts: [...parts, { text: `Write ONE concise photorealistic vivid English image generation prompt (under 130 words). ${refInstruction} ${negNote} Output ONLY the prompt text.` }] },
    ]);
  } catch {
    return parts.filter((p) => p.text).map((p) => p.text).join(' ').slice(0, 1000);
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    initFirebaseAdmin();
    const authHeader = req.headers.authorization || '';
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!idToken) return res.status(401).json({ error: 'Unauthorized: Missing token.' });
    await getAuth().verifyIdToken(idToken);

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return res.status(500).json({ error: 'Server missing GEMINI_API_KEY.' });

    const ai = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: 'v1beta' } });
    const { action, payload } = req.body;

    if (action === 'enhance') {
      const { prompt } = payload as { prompt: string };
      const text = await generateTextWithFallback(ai, 'gemini-3.5-flash-lite', [
        { role: 'user', parts: [{ text: `Rewrite this short idea (can be Bengali or English) into ONE ultra-realistic DSLR photography prompt (under 90 words) with exact lighting, skin/surface detail, camera lens, and atmosphere. Output ONLY the enhanced prompt:\n\n${prompt}` }] },
      ]);
      return res.status(200).json({ text: text.trim() });
    }

    if (action === 'chat') {
      const { model, contents, systemInstruction, imageModel, aspectRatio, resolutionTier, realismMode, cameraPreset, seed } = payload;
      const routerRule =
        `${systemInstruction || ''}\n\nIMPORTANT: If the user asks you to create, generate, draw, make, or render an image/photo/picture/illustration (in Bengali, English, or any language), DO NOT reply with text or say you cannot generate images—instead reply ONLY with:\n[GENERATE_IMAGE]: <detailed photorealistic English image prompt>`;

      const text = await generateTextWithFallback(ai, model, contents, routerRule);
      if (text.trim().startsWith('[GENERATE_IMAGE]:')) {
        const imgPrompt = text.replace(/^\[GENERATE_IMAGE\]:\s*/i, '').trim();
        const fluxOut = await generateWithCloudflare({
          prompt: imgPrompt,
          modelChoice: imageModel || 'flux-2-dev',
          aspectRatio: aspectRatio || '1:1',
          resolutionTier: resolutionTier || 'FHD',
          realismMode: realismMode || 'photo',
          cameraPreset: cameraPreset || 'auto',
          seed,
        });
        return res.status(200).json({
          text: `${fluxOut.engine} (${resolutionTier || 'FHD'}) • Seed: ${fluxOut.seed}`,
          images: [fluxOut.image],
          seed: fluxOut.seed,
        });
      }
      return res.status(200).json({ text });
    }

    if (action === 'describe') {
      const { image, guidance } = payload;
      const text = await generateTextWithFallback(ai, 'gemini-3.5-flash-lite', [
        { role: 'user', parts: [{ inlineData: { mimeType: image.mimeType, data: image.data } }, { text: guidance }] },
      ]);
      return res.status(200).json({ text: text.trim() });
    }

    if (action === 'chatImage' || action === 'whisk') {
      const { model, parts, aspectRatio, resolutionTier, realismMode, cameraPreset, seed, strictLock, negativePrompt } = payload as {
        model: string; parts: Part[]; aspectRatio?: string; resolutionTier?: string; realismMode?: string; cameraPreset?: string; seed?: number; strictLock?: boolean; negativePrompt?: string;
      };

      const refImages = parts.filter((p) => p.inlineData?.data).map((p) => ({
        mimeType: p.inlineData!.mimeType || 'image/jpeg',
        data: p.inlineData!.data!,
      }));

      // Try real Google Imagen 4 when selected & no ref images (requires Paid Google Billing)
      if (model.startsWith('imagen-4') && refImages.length === 0) {
        try {
          const textOnlyPrompt = parts.filter((p) => p.text).map((p) => p.text).join(' ');
          const imgRes = await ai.models.generateImages({
            model,
            prompt: textOnlyPrompt,
            config: { numberOfImages: 1, aspectRatio: toImagenAspect(aspectRatio) },
          });
          const b64 = imgRes.generatedImages?.[0]?.image?.imageBytes;
          if (b64) {
            return res.status(200).json({
              text: `Google ${model} (${resolutionTier || 'FHD'})`,
              images: [{ mimeType: 'image/png', data: b64, previewUrl: `data:image/png;base64,${b64}` }],
              seed,
            });
          }
        } catch {
          // Fall back seamlessly to FLUX.2 Dev Pro when Free Tier quota is 0
        }
      } else if (model.startsWith('gemini-')) {
        try {
          const response = await ai.models.generateContent({
            model,
            contents: [{ role: 'user', parts }],
            config: {
              responseModalities: ['TEXT', 'IMAGE'],
              imageConfig: { aspectRatio: aspectRatio || '1:1', imageSize: '1K' },
              seed: typeof seed === 'number' ? Math.floor(seed) : undefined,
            } as never,
          });
          const outParts = response.candidates?.[0]?.content?.parts ?? [];
          const images = extractImages(outParts);
          const text = outParts.filter((p) => p.text).map((p) => p.text).join('\n').trim();
          if (images.length) return res.status(200).json({ text, images, seed });
        } catch {
          // Fall back seamlessly
        }
      }

      const fluxPrompt = await synthesizeFluxPrompt(ai, parts, refImages.length > 0, Boolean(strictLock), negativePrompt);
      const fluxOut = await generateWithCloudflare({
        prompt: fluxPrompt,
        modelChoice: model,
        aspectRatio,
        resolutionTier,
        realismMode,
        cameraPreset,
        seed,
        refImages,
      });

      return res.status(200).json({
        text: `${fluxOut.engine} (${resolutionTier || 'FHD'}) • Seed: ${fluxOut.seed}`,
        images: [fluxOut.image],
        seed: fluxOut.seed,
      });
    }

    return res.status(400).json({ error: 'Unknown action.' });
  } catch (err: unknown) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Server error' });
  }
  }
