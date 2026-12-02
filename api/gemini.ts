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
    '1:1':,
    '16:9':,
    '9:16':,
    '4:3':,
    '3:4':,
    '21:9':,
    '3:2':,
    '2:3':,
    '4:5':,
  };
  const [rw, rh] = ratioMap[ratio || '1:1'] ||;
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
    photo: 'authentic unedited candid photograph shot on Sony A7R V, natural human skin texture with visible pores, fine facial hair, natural skin blemishes and subsurface scattering, realistic catchlights in eyes, natural daylight, real life photography, NOT 3D render, NOT CGI, NOT airbrushed, NOT plastic skin, no artificial smoothing',
    cinematic: '35mm film still shot on ARRI Alexa 65, Kodak Vision3 500T film grain, dramatic natural chiaroscuro lighting, realistic skin imperfections, authentic depth of field, movie scene still, not CGI',
    anime: 'high-budget theatrical anime film still, crisp cel shading, expressive lighting, detailed backgrounds',
    '3d': 'photorealistic 3D studio octane render, physically based materials, global illumination, softbox reflections',
    art: 'museum-grade fine art oil and gouache painting, expressive brushwork, rich canvas texture',
    none: 'authentic real life photograph, natural skin pores, realistic lighting, shot on 35mm DSLR camera',
  };
  const camMap: Record<string, string> = {
    portrait85: '85mm f/1.4 GM prime portrait lens, shallow depth of field, creamy optical bokeh, sharp focus on iris',
    street35: '35mm f/1.8 documentary street photography, natural ambient lighting, candid moment',
    macro: '100mm f/2.8 macro lens, extreme micro-detail on skin and fabric weave',
    drone: 'aerial DJI Mavic 3 Pro wide-angle shot, crisp natural horizon',
    golden: 'warm golden hour natural sunlight, soft rim light on hair, natural shadows',
    studio: 'professional Hasselblad medium format studio portrait, soft natural key light, crisp detail',
    neon: 'moody night street rain reflections, realistic ambient neon glow on wet skin',
    auto: '50mm f/1.4 natural perspective lens, true-to-life colors, sharp focus',
  };
  const tierBoost = tier && tier !== 'HD' ? 'ultra-detailed raw photo, tack sharp focus, natural filmic grain' : '';
  return [styleMap[realismMode || 'photo'] || styleMap.photo, camMap[cameraPreset || 'auto'] || camMap.auto, tierBoost]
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
    new Set([primaryModel, 'gemini-2.5-flash', 'gemini-2.0-flash'])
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

async function generateHyperRealImage(
  ai: GoogleGenAI,
  params: {
    prompt: string;
    modelChoice: string;
    aspectRatio?: string;
    resolutionTier?: string;
    realismMode?: string;
    cameraPreset?: string;
    seed?: number;
    refImages?: Array<{ mimeType: string; data: string }>;
  }
) {
  const { width, height } = aspectRatioToSize(params.aspectRatio, params.resolutionTier);
  const usedSeed =
    typeof params.seed === 'number' && Number.isFinite(params.seed)
      ? Math.max(0, Math.floor(params.seed))
      : Math.floor(Math.random() * 2147483647);

  const suffix = buildRealismSuffix(params.realismMode, params.cameraPreset, params.resolutionTier);
  const finalPrompt = suffix ? `${params.prompt}, ${suffix}`.slice(0, 1500) : params.prompt.slice(0, 1500);

  // ১. Google Gemini Native Image (যদি ফ্রি কোটা থাকে)
  try {
    const geminiParts: Part[] = [];
    if (params.refImages?.length) {
      params.refImages.slice(0, 3).forEach((img) => {
        geminiParts.push({ inlineData: { mimeType: img.mimeType, data: img.data } });
      });
    }
    geminiParts.push({ text: `Generate an ultra-realistic, indistinguishable from real life photograph: ${finalPrompt}` });

    const gemRes = await ai.models.generateContent({
      model: 'gemini-2.0-flash-exp-image-generation',
      contents: [{ role: 'user', parts: geminiParts }],
      config: {
        responseModalities: ['IMAGE'],
      } as never,
    });
    const outParts = gemRes.candidates?.[0]?.content?.parts ?? [];
    const imgs = extractImages(outParts);
    if (imgs.length > 0) {
      return {
        image: imgs[0],
        seed: usedSeed,
        engine: 'Gemini Photoreal Ultra',
      };
    }
  } catch {
    // লিমিট শেষ হলে Vercel-এর সিকিউর ফ্রি ইঞ্জিনে চলে যাবে
  }

  // ২. Vercel Environment Variables থেকে সুরক্ষিত URL ও মডেল নেওয়া হচ্ছে
  const baseApiUrl = process.env.FREE_IMAGE_API_URL?.trim();
  if (!baseApiUrl) {
    throw new Error('Missing FREE_IMAGE_API_URL in Vercel Environment Variables.');
  }

  let bestModel = process.env.FREE_IMAGE_DEFAULT_MODEL?.trim() || 'flux-realism';
  let engineLabel = 'FLUX Realism DSLR';

  if (params.realismMode === 'anime') {
    bestModel = 'flux-anime';
    engineLabel = 'FLUX Anime Studio';
  } else if (params.realismMode === '3d') {
    bestModel = 'flux-3d';
    engineLabel = 'FLUX 3D Octane';
  } else if (params.modelChoice === 'flux-1-schnell') {
    bestModel = 'turbo';
    engineLabel = 'FLUX Turbo Fast';
  }

  const encodedPrompt = encodeURIComponent(finalPrompt);
  const cleanBaseUrl = baseApiUrl.replace(/\/+$/, '');
  const secureUrl = `${cleanBaseUrl}/${encodedPrompt}?width=${width}&height=${height}&model=${bestModel}&seed=${usedSeed}&nologo=true&enhance=false`;

  let imgRes = await fetch(secureUrl);

  if (!imgRes.ok) {
    engineLabel = 'FLUX Pro Unlimited';
    const fallbackUrl = `${cleanBaseUrl}/${encodedPrompt}?width=${width}&height=${height}&model=flux&seed=${usedSeed}&nologo=true&enhance=false`;
    imgRes = await fetch(fallbackUrl);
    if (!imgRes.ok) {
      throw new Error(`Image server busy (${imgRes.status}). Please try again.`);
    }
  }

  const arrayBuffer = await imgRes.arrayBuffer();
  const base64Data = Buffer.from(arrayBuffer).toString('base64');
  const mimeType = imgRes.headers.get('content-type')?.split(';')[0] || 'image/jpeg';

  return {
    image: {
      mimeType,
      data: base64Data,
      previewUrl: `data:${mimeType};base64,${base64Data}`,
    },
    seed: usedSeed,
    engine: engineLabel,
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
        ? 'Strictly preserve the exact facial features, skin tone, hair, expression, and clothing of the person in the attached reference image(s).'
        : 'Incorporate the person and visual details of the attached reference image(s) naturally.'
      : '';
    const negNote = negativePrompt?.trim() ? `Strictly avoid: ${negativePrompt.trim()}.` : '';
    return await generateTextWithFallback(ai, 'gemini-2.5-flash', [
      {
        role: 'user',
        parts: [
          ...parts,
          {
            text: `Convert this request into ONE hyper-realistic candid photography prompt (under 110 words) that looks 100% like a real DSLR photo, NOT AI art. Describe natural human skin texture, real lighting, clothing fabric, and realistic environment. ${refInstruction} ${negNote} Output ONLY the English prompt.`,
          },
        ],
      },
    ]);
  } catch {
    return parts.filter((p) => p.text).map((p) => p.text).join(' ').slice(0, 800);
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
