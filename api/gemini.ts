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

function aspectRatioToSize(ratio?: string): { width: number; height: number } {
  switch (ratio) {
    case '16:9':
      return { width: 1280, height: 720 };
    case '9:16':
      return { width: 720, height: 1280 };
    case '4:3':
      return { width: 1024, height: 768 };
    case '3:4':
      return { width: 768, height: 1024 };
    default:
      return { width: 1024, height: 1024 };
  }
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

async function generateWithCloudflareFlux2(params: {
  prompt: string;
  modelChoice: string;
  aspectRatio?: string;
  seed?: number;
  lockStrength?: number;
  refImages?: Array<{ mimeType: string; data: string }>;
}) {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();

  if (!accountId || !apiToken) {
    throw new Error(
      'Missing CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_API_TOKEN on Vercel Environment Variables.'
    );
  }

  const cfModel =
    params.modelChoice === 'flux-2-klein-9b'
      ? '@cf/black-forest-labs/flux-2-klein-9b'
      : '@cf/black-forest-labs/flux-2-klein-4b';

  const { width, height } = aspectRatioToSize(params.aspectRatio);
  const usedSeed =
    typeof params.seed === 'number' && Number.isFinite(params.seed)
      ? Math.max(0, Math.floor(params.seed))
      : Math.floor(Math.random() * 2147483647);

  const form = new FormData();
  form.append('prompt', params.prompt.slice(0, 2000));
  form.append('width', String(width));
  form.append('height', String(height));
  form.append('seed', String(usedSeed));

  if (params.refImages && params.refImages.length > 0) {
    params.refImages.slice(0, 4).forEach((img, idx) => {
      const buf = Buffer.from(img.data, 'base64');
      const blob = new Blob([buf], { type: img.mimeType || 'image/jpeg' });
      form.append(`input_image_${idx}`, blob, `ref_${idx}.jpg`);
    });
  }

  const cfRes = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${cfModel}`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiToken}` },
      body: form,
    }
  );

  if (!cfRes.ok) {
    // Fallback to flux-1-schnell text-to-image if Klein multipart rejects an input
    const fallbackRes = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ prompt: params.prompt.slice(0, 2000), steps: 4 }),
      }
    );
    if (!fallbackRes.ok) {
      const errText = await fallbackRes.text();
      throw new Error(`Image server error (${fallbackRes.status}): ${errText.slice(0, 180)}`);
    }
    const fJson = (await fallbackRes.json()) as { result?: { image?: string }; image?: string };
    const fB64 = fJson.result?.image || fJson.image;
    if (!fB64) throw new Error('Image generation failed.');
    return {
      image: {
        mimeType: 'image/jpeg',
        data: fB64,
        previewUrl: `data:image/jpeg;base64,${fB64}`,
      },
      seed: usedSeed,
      engine: 'FLUX.1 Schnell',
    };
  }

  const contentType = cfRes.headers.get('content-type') || '';
  if (contentType.includes('image/')) {
    const buf = Buffer.from(await cfRes.arrayBuffer());
    const data = buf.toString('base64');
    const mime = contentType.split(';')[0];
    return {
      image: { mimeType: mime, data, previewUrl: `data:${mime};base64,${data}` },
      seed: usedSeed,
      engine: cfModel.includes('9b') ? 'FLUX.2 Klein 9B' : 'FLUX.2 Klein 4B',
    };
  }

  const json = (await cfRes.json()) as {
    result?: { image?: string };
    image?: string;
    errors?: Array<{ message?: string }>;
  };
  const b64 = json.result?.image || json.image;
  if (!b64) {
    throw new Error(json.errors?.[0]?.message || 'Cloudflare did not return an image.');
  }

  return {
    image: { mimeType: 'image/jpeg', data: b64, previewUrl: `data:image/jpeg;base64,${b64}` },
    seed: usedSeed,
    engine: cfModel.includes('9b') ? 'FLUX.2 Klein 9B' : 'FLUX.2 Klein 4B',
  };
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
        ? 'Reference images are passed directly as image 0, image 1, etc. Instruct the generator to STRICTLY preserve the exact face, identity, colors, pose, and visual structure of the locked reference image(s) (e.g., "Keep the exact subject/appearance from image 0 unchanged while placing it...").'
        : 'Reference images are passed as image 0, image 1, etc. Naturally reference them by index (image 0, image 1) when blending.'
      : '';

    const negNote = negativePrompt?.trim()
      ? `Avoid these elements: ${negativePrompt.trim()}.`
      : '';

    const directorParts: Part[] = [
      ...parts,
      {
        text: `Write ONE concise, ultra-vivid English image generation prompt (under 130 words). ${refInstruction} ${negNote} Output ONLY the prompt text.`,
      },
    ];
    return await generateTextWithFallback(ai, 'gemini-3.5-flash-lite', [
      { role: 'user', parts: directorParts },
    ]);
  } catch {
    return parts
      .filter((p) => p.text)
      .map((p) => p.text)
      .join(' ')
      .slice(0, 1000);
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

    if (action === 'chat') {
      const { model, contents, systemInstruction } = payload;
      const text = await generateTextWithFallback(ai, model, contents, systemInstruction);
      return res.status(200).json({ text });
    }

    if (action === 'describe') {
      const { image, guidance } = payload;
      const text = await generateTextWithFallback(ai, 'gemini-3.5-flash-lite', [
        {
          role: 'user',
          parts: [
            { inlineData: { mimeType: image.mimeType, data: image.data } },
            { text: guidance },
          ],
        },
      ]);
      return res.status(200).json({ text: text.trim() });
    }

    if (action === 'chatImage' || action === 'whisk') {
      const {
        model,
        parts,
        aspectRatio,
        seed,
        strictLock,
        negativePrompt,
      } = payload as {
        model: string;
        parts: Part[];
        aspectRatio?: string;
        seed?: number;
        strictLock?: boolean;
        negativePrompt?: string;
      };

      const isDirectFlux = model.startsWith('flux-');
      if (!isDirectFlux) {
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
          if (images.length) {
            return res.status(200).json({ text, images, seed });
          }
        } catch {
          // Fall back immediately to fast free FLUX.2 Klein
        }
      }

      const refImages = parts
        .filter((p) => p.inlineData?.data)
        .map((p) => ({
          mimeType: p.inlineData!.mimeType || 'image/jpeg',
          data: p.inlineData!.data!,
        }));

      const fluxPrompt = await synthesizeFluxPrompt(
        ai,
        parts,
        refImages.length > 0,
        Boolean(strictLock),
        negativePrompt
      );

      const fluxOut = await generateWithCloudflareFlux2({
        prompt: fluxPrompt,
        modelChoice: model === 'gemini-3-pro-image' || model === 'flux-2-klein-9b'
          ? 'flux-2-klein-9b'
          : 'flux-2-klein-4b',
        aspectRatio,
        seed,
        refImages,
      });

      return res.status(200).json({
        text: `${fluxOut.engine} • Seed: ${fluxOut.seed}`,
        images: [fluxOut.image],
        seed: fluxOut.seed,
      });
    }

    return res.status(400).json({ error: 'Unknown action.' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Server error';
    return res.status(500).json({ error: message });
  }
}
