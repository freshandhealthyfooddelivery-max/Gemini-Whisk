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
    '1:1': [1, 1],
    '16:9': [16, 9],
    '9:16': [9, 16],
    '4:3': [4, 3],
    '3:4': [3, 4],
    '21:9': [21, 9],
    '3:2': [3, 2],
    '2:3': [2, 3],
    '4:5': [4, 5],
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

  const qualityBoost =
    params.resolutionTier && params.resolutionTier !== 'HD'
      ? `, ${params.resolutionTier} ultra sharp, crisp intricate details, masterpiece`
      : '';
  const finalPrompt = `${params.prompt}${qualityBoost}`.slice(0, 2000);

  let cfRes: Response;
  let engineName = 'FLUX.2 Klein 4B';

  if (params.modelChoice === 'lucid-origin' && (!params.refImages || !params.refImages.length)) {
    engineName = 'Leonardo Lucid Origin';
    cfRes = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/leonardo/lucid-origin`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: finalPrompt, width, height, seed: usedSeed, num_steps: 24 }),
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
      'flux-2-klein-9b': ['@cf/black-forest-labs/flux-2-klein-9b', 'FLUX.2 Klein 9B'],
      'gemini-3-pro-image': ['@cf/black-forest-labs/flux-2-klein-9b', 'FLUX.2 Klein 9B'],
      'flux-2-dev': ['@cf/black-forest-labs/flux-2-dev', 'FLUX.2 Dev Pro'],
    };
    const [cfModel, label] = modelMap[params.modelChoice] || ['@cf/black-forest-labs/flux-2-klein-4b', 'FLUX.2 Klein 4B'];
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
    engineName = 'FLUX.1 Schnell';
    cfRes = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: finalPrompt, steps: 4 }),
      }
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
      { role: 'user', parts: [...parts, { text: `Write ONE concise vivid English image generation prompt (under 130 words). ${refInstruction} ${negNote} Output ONLY the prompt text.` }] },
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
        { role: 'user', parts: [{ text: `Rewrite this short idea (can be Bengali or English) into ONE rich, cinematic English image-generation prompt (under 80 words) with lighting, camera, and style details. Output ONLY the enhanced prompt:\n\n${prompt}` }] },
      ]);
      return res.status(200).json({ text: text.trim() });
    }

    if (action === 'chat') {
      const { model, contents, systemInstruction, imageModel, aspectRatio, resolutionTier, seed } = payload;
      const routerRule =
        `${systemInstruction || ''}\n\nIMPORTANT: If the user asks you to create, generate, draw, make, or render an image/photo/picture/illustration (in Bengali, English, or any language), DO NOT reply with text or say you cannot generate images—instead reply ONLY with:\n[GENERATE_IMAGE]: <detailed English image prompt>`;

      const text = await generateTextWithFallback(ai, model, contents, routerRule);
      if (text.trim().startsWith('[GENERATE_IMAGE]:')) {
        const imgPrompt = text.replace(/^\[GENERATE_IMAGE\]:\s*/i, '').trim();
        const fluxOut = await generateWithCloudflare({
          prompt: imgPrompt,
          modelChoice: imageModel || 'flux-2-klein-4b',
          aspectRatio: aspectRatio || '1:1',
          resolutionTier: resolutionTier || 'FHD',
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
      const { model, parts, aspectRatio, resolutionTier, seed, strictLock, negativePrompt } = payload as {
        model: string; parts: Part[]; aspectRatio?: string; resolutionTier?: string; seed?: number; strictLock?: boolean; negativePrompt?: string;
      };

      if (model.startsWith('gemini-')) {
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
          // Fall back to fast Cloudflare image engine
        }
      }

      const refImages = parts.filter((p) => p.inlineData?.data).map((p) => ({
        mimeType: p.inlineData!.mimeType || 'image/jpeg',
        data: p.inlineData!.data!,
      }));

      const fluxPrompt = await synthesizeFluxPrompt(ai, parts, refImages.length > 0, Boolean(strictLock), negativePrompt);
      const fluxOut = await generateWithCloudflare({
        prompt: fluxPrompt,
        modelChoice: model,
        aspectRatio,
        resolutionTier,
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
