import type { VercelRequest, VercelResponse } from '@vercel/node';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { GoogleGenAI, Part } from '@google/genai';

export const config = {
  maxDuration: 60,
};

function initFirebaseAdmin() {
  if (!getApps().length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!raw) return false;
    initializeApp({ credential: cert(JSON.parse(raw)) });
  }
  return true;
}

function setCors(res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Gemini-Key');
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

function toGeminiImageSize(tier?: string): '1K' | '2K' | '4K' {
  if (tier === '4K' || tier === '8K') return '4K';
  if (tier === 'UHD' || tier === '2K') return '2K';
  return '1K';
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
    candid:
      'raw unedited real-life photograph captured on smartphone or 35mm camera, authentic real human skin with visible pores, subtle natural imperfections, asymmetrical facial details, stray hairs, natural ambient lighting with realistic shadows, real fabric creases, candid documentary realism, zero airbrushing, zero CGI sheen, indistinguishable from an actual real-world photo',
    photo:
      'authentic unretouched DSLR photograph, natural human skin texture with fine pores and realistic tonal variation, natural eye catchlights, genuine real-world lighting, crisp fabric texture, NOT 3D render, NOT CGI, NOT wax or plastic skin',
    cinematic:
      '35mm motion picture film still shot on ARRI Alexa, Kodak Vision3 subtle grain, natural dramatic lighting, realistic human skin pores and imperfections, authentic depth of field',
    anime:
      'high-budget theatrical anime film still, crisp cel shading, expressive lighting, detailed background',
    '3d': 'photorealistic 3D studio octane render, physically based materials, realistic global illumination',
    art: 'museum-grade fine art oil painting, expressive brushwork, rich canvas texture',
    none: '',
  };

  const camMap: Record<string, string> = {
    portrait85: '85mm f/1.8 natural portrait lens, soft optical background blur, sharp eyes',
    street35: '35mm documentary street photography, natural candid framing',
    macro: '100mm macro close-up, fine micro-detail on skin and fabric',
    drone: 'aerial wide-angle view, crisp natural horizon',
    golden: 'warm late afternoon natural sunlight, realistic soft shadows',
    studio: 'soft natural window or studio key light, true skin colors',
    neon: 'real night street ambient lighting, authentic reflections',
    auto: '',
  };

  const tierBoost = tier && tier !== 'HD' ? 'sharp natural focus, realistic micro-detail' : '';
  return [
    styleMap[realismMode || 'candid'] ?? styleMap.candid,
    camMap[cameraPreset || 'auto'] ?? '',
    tierBoost,
  ]
    .filter(Boolean)
    .join(', ');
}

function extractTextFromContents(contents: unknown): string {
  if (typeof contents === 'string') return contents;
  if (!Array.isArray(contents)) return '';
  return contents
    .map((turn: { role?: string; parts?: Part[] }) => {
      const txt = (turn.parts || [])
        .filter((p) => p.text)
        .map((p) => p.text)
        .join(' ');
      return txt ? `${turn.role || 'user'}: ${txt}` : '';
    })
    .filter(Boolean)
    .join('\n');
}

function detectImageIntent(contents: unknown): string | null {
  if (!Array.isArray(contents) || contents.length === 0) return null;
  const last = contents[contents.length - 1] as { parts?: Part[] };
  const text = (last?.parts || []).filter((p) => p.text).map((p) => p.text).join(' ').trim();
  if (!text) return null;

  if (/(analyze|describe|explain|read|translate|কি লেখা|বিশ্লেষণ|ব্যাখ্যা|কী আছে)/i.test(text) && !/(বানাও|তৈরি|আঁকো|দাও|create|generate|draw|edit|change)/i.test(text)) {
    return null;
  }

  const engRegex = /\b(create|generate|make|draw|paint|render|design)\b.*\b(image|photo|pic|picture|portrait|wallpaper|logo|art|man|woman|boy|girl|scene|cat|dog)\b/i;
  const bnRegex = /(ছবি|ফটো|পিক|পিকচার).*(তৈরি|বানা|বানিয়ে|দাও|আঁক|জেনারেট|করে দাও)|(তৈরি|বানা|বানিয়ে|আঁক|জেনারেট).*(ছবি|ফটো|পিক)/i;

  if (engRegex.test(text) || bnRegex.test(text)) return text;
  return null;
}

function extractImageTag(text: string): string | null {
  const m = text.match(/\[\[GENERATE_IMAGE:\s*([\s\S]+?)\]\]/i);
  return m ? m[1].trim() : null;
}

async function callCloudflareText(
  contents: unknown,
  systemInstruction?: string
): Promise<{ text: string; modelUsed: string } | null> {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!accountId || !apiToken) return null;

  const cfModels = [
    '@cf/google/gemma-4-26b-a4b-it',
    '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  ];

  const messages: Array<{ role: string; content: string }> = [];
  if (systemInstruction) messages.push({ role: 'system', content: systemInstruction });

  if (Array.isArray(contents)) {
    contents.slice(-8).forEach((turn: { role?: string; parts?: Part[] }) => {
      const txt = (turn.parts || []).filter((p) => p.text).map((p) => p.text).join('\n').trim();
      if (txt) {
        messages.push({
          role: turn.role === 'model' ? 'assistant' : 'user',
          content: txt,
        });
      }
    });
  } else {
    messages.push({ role: 'user', content: extractTextFromContents(contents) });
  }

  for (const model of cfModels) {
    try {
      const res = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ messages, max_tokens: 2048 }),
        }
      );
      if (!res.ok) continue;
      const data = (await res.json()) as {
        result?: { response?: string; choices?: Array<{ message?: { content?: string } }> };
      };
      const text = data.result?.response || data.result?.choices?.[0]?.message?.content;
      if (text) return { text, modelUsed: `Cloudflare (${model.split('/').pop()})` };
    } catch {
      // try next Cloudflare model
    }
  }
  return null;
}

async function generateTextWithFallback(
  ai: GoogleGenAI | null,
  primaryModel: string,
  contents: unknown,
  systemInstruction?: string
): Promise<{ text: string; modelUsed: string }> {
  const defaultChain = ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'];
  const candidates =
    primaryModel && primaryModel !== 'auto'
      ? Array.from(new Set([primaryModel, ...defaultChain]))
      : defaultChain;

  let lastError: unknown;

  if (ai && !primaryModel.startsWith('@cf/')) {
    for (const model of candidates) {
      if (model.startsWith('@cf/')) continue;
      try {
        const response = await ai.models.generateContent({
          model,
          contents: contents as never,
          config: systemInstruction ? { systemInstruction } : undefined,
        });
        if (response.text) return { text: response.text, modelUsed: model };
      } catch (err) {
        lastError = err;
      }
    }
  }

  const cfResult = await callCloudflareText(contents, systemInstruction);
  if (cfResult) return cfResult;

  if (ai && primaryModel.startsWith('@cf/')) {
    for (const model of defaultChain) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: contents as never,
          config: systemInstruction ? { systemInstruction } : undefined,
        });
        if (response.text) return { text: response.text, modelUsed: `Auto → ${model}` };
      } catch (err) {
        lastError = err;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('All AI text models are temporarily busy. Please try again.');
}

async function callCloudflareImage(params: {
  model: string;
  prompt: string;
  width: number;
  height: number;
  seed: number;
  refImages?: Array<{ mimeType: string; data: string }>;
}): Promise<{ mimeType: string; data: string; previewUrl: string }> {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!accountId || !apiToken) {
    throw new Error('Missing CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_API_TOKEN in Vercel');
  }

  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${params.model}`;
  const isFlux2Dev = params.model.includes('flux-2-dev');
  const isFlux2Klein = params.model.includes('flux-2-klein');
  const isSchnell = params.model.includes('flux-1-schnell');
  const isSdxlLight = params.model.includes('stable-diffusion-xl-lightning');

  let res: Response;
  if (isFlux2Dev || isFlux2Klein) {
    const form = new FormData();
    form.append('prompt', params.prompt);
    form.append('width', String(params.width));
    form.append('height', String(params.height));
    form.append('seed', String(params.seed));

    if (isFlux2Dev) {
      form.append('steps', '25');
      form.append('guidance', '5.0');
    }

    if (params.refImages?.length) {
      params.refImages.slice(0, 4).forEach((img, idx) => {
        const buf = Buffer.from(img.data, 'base64');
        const blob = new Blob([buf], { type: img.mimeType || 'image/jpeg' });
        form.append(`input_image_${idx}`, blob, `ref_${idx}.jpg`);
      });
    }

    res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiToken}` },
      body: form,
    });
  } else {
    const jsonBody = isSchnell
      ? { prompt: params.prompt, steps: 8 }
      : isSdxlLight
      ? { prompt: params.prompt }
      : {
          prompt: params.prompt,
          width: params.width,
          height: params.height,
          seed: params.seed,
        };

    res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(jsonBody),
    });
  }

  if (!res.ok) {
    const errTxt = await res.text().catch(() => String(res.status));
    throw new Error(`CF ${params.model.split('/').pop()} (${res.status}): ${errTxt.slice(0, 140)}`);
  }

  const contentType = res.headers.get('content-type') || '';

  if (contentType.includes('application/json')) {
    const json = (await res.json()) as { result?: { image?: string } };
    const b64 = json.result?.image;
    if (!b64) throw new Error(`CF ${params.model.split('/').pop()}: empty JSON image`);
    const clean = b64.replace(/^data:image\/\w+;base64,/, '');
    return {
      mimeType: 'image/jpeg',
      data: clean,
      previewUrl: `data:image/jpeg;base64,${clean}`,
    };
  }

  const buf = Buffer.from(await res.arrayBuffer());
  const data = buf.toString('base64');
  const mimeType = contentType.split(';')[0] || 'image/png';
  return {
    mimeType,
    data,
    previewUrl: `data:${mimeType};base64,${data}`,
  };
}

async function callPollinationsImage(params: {
  model: string;
  prompt: string;
  width: number;
  height: number;
  seed: number;
}): Promise<{ mimeType: string; data: string; previewUrl: string }> {
  const apiKey = process.env.POLLINATIONS_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('Missing POLLINATIONS_API_KEY in Vercel');
  }

  const cleanModel = params.model.replace(/^pollinations:/, '') || 'flux';
  const encodedPrompt = encodeURIComponent(params.prompt.slice(0, 1000));
  const url = `https://gen.pollinations.ai/image/${encodedPrompt}?model=${encodeURIComponent(cleanModel)}&width=${params.width}&height=${params.height}&seed=${params.seed}&nologo=true&enhance=false`;

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
  });

  if (!res.ok) {
    const errTxt = await res.text().catch(() => String(res.status));
    throw new Error(`Pollinations ${cleanModel} (${res.status}): ${errTxt.slice(0, 140)}`);
  }

  const buf = Buffer.from(await res.arrayBuffer());
  const data = buf.toString('base64');
  const mimeType = res.headers.get('content-type')?.split(';')[0] || 'image/jpeg';
  return {
    mimeType,
    data,
    previewUrl: `data:${mimeType};base64,${data}`,
  };
}

async function synthesizeFluxPrompt(
  ai: GoogleGenAI | null,
  parts: Part[],
  hasRefImages: boolean,
  strictLock: boolean,
  negativePrompt?: string
): Promise<string> {
  const rawText = parts.filter((p) => p.text).map((p) => p.text).join(' ').trim();
  try {
    const identityLockBlock = hasRefImages
      ? strictLock
        ? 'Put this exact instruction FIRST: "Use the attached reference photo strictly for facial identity: preserve the exact face, facial structure, eyes, nose, lips, skin tone, hair, and age without smoothing or altering identity."'
        : 'Naturally incorporate the person, clothing, or mood from the attached reference photo.'
      : '';
    const negNote = negativePrompt?.trim() ? `Explicitly avoid: ${negativePrompt.trim()}.` : '';

    const res = await generateTextWithFallback(ai, 'gemini-3.5-flash-lite', [
      {
        role: 'user',
        parts: [
          ...parts,
          {
            text: `You are a precision visual translator and photography director.
Translate and structure the user's exact request (whether in Bangla or English) into ONE accurate English image prompt (under 140 words).
STRICT RULES:
1. Keep 100% of EVERY detail the user asked for (exact person count, age, ethnicity/Bangladeshi appearance if implied, clothing, pose, expression, objects, action, camera angle, background, and lighting).
2. Describe real human anatomy and natural unedited photographic reality (natural skin pores, realistic lighting, genuine fabric, normal eyes and hands).
3. ${identityLockBlock}
4. ${negNote}
Output ONLY the final English prompt.`,
          },
        ],
      },
    ]);
    return res.text.trim() || rawText.slice(0, 1000);
  } catch {
    return rawText.slice(0, 1000);
  }
}

async function generateHyperRealImage(
  ai: GoogleGenAI | null,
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
  const finalPrompt = suffix
    ? `${params.prompt}. ${suffix}`.slice(0, 1800)
    : params.prompt.slice(0, 1800);

  const googleChain = [
    'gemini-nano-banana-2.1',
    'gemini-3-pro-image',
    'gemini-3.1-flash-image',
    'gemini-2.5-flash-image',
  ];

  // Best quality-first Cloudflare chain, falling back to high-capacity fast models
  const cfChain = params.refImages?.length
    ? [
        '@cf/black-forest-labs/flux-2-dev',
        '@cf/black-forest-labs/flux-2-klein-9b',
        '@cf/black-forest-labs/flux-2-klein-4b',
        '@cf/black-forest-labs/flux-1-schnell',
      ]
    : [
        '@cf/black-forest-labs/flux-2-klein-9b',
        '@cf/black-forest-labs/flux-2-dev',
        '@cf/leonardo/phoenix-1.0',
        '@cf/leonardo/lucid-origin',
        '@cf/black-forest-labs/flux-2-klein-4b',
        '@cf/black-forest-labs/flux-1-schnell',
        '@cf/bytedance/stable-diffusion-xl-lightning',
      ];

  const pollinationsChain = [
    'pollinations:nanobanana',
    'pollinations:seedream',
    'pollinations:zimage',
    'pollinations:flux',
  ];

  const pipeline: string[] = [];
  const choice = params.modelChoice || 'auto';
  if (choice !== 'auto') pipeline.push(choice);
  for (const m of [...googleChain, ...cfChain, ...pollinationsChain, 'imagen-4.0-generate-001']) {
    if (!pipeline.includes(m)) pipeline.push(m);
  }

  let googleErrorNote = '';
  const cfErrors: string[] = [];
  const polliErrors: string[] = [];
  let skipRemainingPaidGoogle = false;

  for (const modelId of pipeline) {
    if (ai && modelId.startsWith('gemini-')) {
      if (skipRemainingPaidGoogle && modelId !== choice) continue;
      try {
        const geminiParts: Part[] = [];
        if (params.refImages?.length) {
          geminiParts.push({
            text: 'IDENTITY LOCK: Use the attached reference image(s) for exact facial identity, facial structure, skin tone, and expression. Do NOT smooth, airbrush, or change the face.',
          });
          params.refImages.slice(0, 14).forEach((img) => {
            geminiParts.push({ inlineData: { mimeType: img.mimeType, data: img.data } });
          });
        }
        geminiParts.push({
          text: `Follow EVERY detail of this request precisely and create a real-life, unretouched photograph: ${finalPrompt}`,
        });

        const gemRes = await ai.models.generateContent({
          model: modelId,
          contents: [{ role: 'user', parts: geminiParts }],
          config: {
            responseModalities: ['IMAGE'],
            imageConfig: {
              aspectRatio: params.aspectRatio || '1:1',
              imageSize: modelId === 'gemini-2.5-flash-image' ? '1K' : toGeminiImageSize(params.resolutionTier),
            },
          } as never,
        });
        const outParts = gemRes.candidates?.[0]?.content?.parts ?? [];
        const imgs = extractImages(outParts);
        if (imgs.length > 0) {
          return {
            image: imgs[0],
            seed: usedSeed,
            engine: choice === 'auto' ? `Auto → ${modelId}` : modelId,
          };
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'failed';
        googleErrorNote = `${modelId}: ${msg.slice(0, 90)}`;
        if (msg.includes('429') || msg.includes('quota') || msg.includes('RESOURCE_EXHAUSTED')) {
          skipRemainingPaidGoogle = true;
        }
      }
    }

    if (ai && modelId.startsWith('imagen-') && !params.refImages?.length) {
      if (skipRemainingPaidGoogle && modelId !== choice) continue;
      try {
        const imgRes = await ai.models.generateImages({
          model: modelId,
          prompt: finalPrompt,
          config: {
            numberOfImages: 1,
            aspectRatio: toImagenAspect(params.aspectRatio),
          },
        });
        const b64 = imgRes.generatedImages?.[0]?.image?.imageBytes;
        if (b64) {
          return {
            image: {
              mimeType: 'image/png',
              data: b64,
              previewUrl: `data:image/png;base64,${b64}`,
            },
            seed: usedSeed,
            engine: choice === 'auto' ? `Auto → ${modelId}` : modelId,
          };
        }
      } catch (err) {
        googleErrorNote = `${modelId}: ${err instanceof Error ? err.message.slice(0, 90) : 'failed'}`;
      }
    }

    if (modelId.startsWith('@cf/')) {
      try {
        const cfImg = await callCloudflareImage({
          model: modelId,
          prompt: finalPrompt,
          width,
          height,
          seed: usedSeed,
          refImages: params.refImages,
        });
        const shortName = modelId.split('/').pop() || modelId;
        return {
          image: cfImg,
          seed: usedSeed,
          engine: choice === 'auto' ? `Auto → Cloudflare ${shortName}` : `Cloudflare ${shortName}`,
        };
      } catch (err) {
        cfErrors.push(err instanceof Error ? err.message : `${modelId} failed`);
      }
    }

    if (modelId.startsWith('pollinations:')) {
      try {
        const polliImg = await callPollinationsImage({
          model: modelId,
          prompt: finalPrompt,
          width,
          height,
          seed: usedSeed,
        });
        const shortName = modelId.replace('pollinations:', '');
        return {
          image: polliImg,
          seed: usedSeed,
          engine: choice === 'auto' ? `Auto → Pollinations ${shortName}` : `Pollinations ${shortName}`,
        };
      } catch (err) {
        polliErrors.push(err instanceof Error ? err.message : `${modelId} failed`);
      }
    }
  }

  throw new Error(
    `Google: ${googleErrorNote || '0 quota'} || CF: ${cfErrors[0] || 'Unavailable'} || Pollinations: ${polliErrors[0] || 'Unavailable'}`
  );
}

function extractVideoFromInteraction(data: Record<string, unknown>, apiKey: string) {
  const outputs = (data.outputs || data.steps || []) as Array<Record<string, unknown>>;
  for (const item of outputs) {
    if (item.type === 'video' && typeof item.data === 'string') {
      return { mimeType: (item.mime_type as string) || 'video/mp4', data: item.data };
    }
    if (item.type === 'video' && typeof item.uri === 'string') {
      return { mimeType: (item.mime_type as string) || 'video/mp4', uri: item.uri, apiKey };
    }
    const content = (item.content || []) as Array<Record<string, unknown>>;
    for (const c of content) {
      if (c.type === 'video' && typeof c.data === 'string') {
        return { mimeType: (c.mime_type as string) || 'video/mp4', data: c.data };
      }
      if (c.type === 'video' && typeof c.uri === 'string') {
        return { mimeType: (c.mime_type as string) || 'video/mp4', uri: c.uri, apiKey };
      }
    }
  }
  return null;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ') && initFirebaseAdmin()) {
      const token = authHeader.slice(7);
      try {
        await getAuth().verifyIdToken(token);
      } catch {
        // Allow guest mode
      }
    }

    const userKeyHeader = req.headers['x-gemini-key'];
    const geminiKey =
      (typeof userKeyHeader === 'string' && userKeyHeader.trim()) ||
      process.env.GEMINI_API_KEY?.trim() ||
      '';

    const ai = geminiKey
      ? new GoogleGenAI({ apiKey: geminiKey, httpOptions: { apiVersion: 'v1beta' } })
      : null;

    const { action, payload = {} } = req.body || {};

    if (action === 'enhance') {
      const prompt = String(payload.prompt || '').trim();
      if (!prompt) return res.status(400).json({ error: 'Prompt required' });
      const result = await generateTextWithFallback(ai, 'gemini-3.5-flash-lite', [
        {
          role: 'user',
          parts: [
            {
              text: `Rewrite this into ONE vivid, authentic, unedited real-life English photography or cinematic scene prompt (under 95 words) keeping every detail of the original request. Output ONLY the improved prompt:\n\n${prompt}`,
            },
          ],
        },
      ]);
      return res.status(200).json({ text: result.text.trim(), modelUsed: result.modelUsed });
    }

    if (action === 'describe') {
      const image = payload.image as { mimeType: string; data: string } | undefined;
      const guidance = String(payload.guidance || 'Describe this image concisely.');
      if (!image?.data) return res.status(400).json({ error: 'Image required' });
      const result = await generateTextWithFallback(ai, 'gemini-3.5-flash-lite', [
        {
          role: 'user',
          parts: [{ inlineData: { mimeType: image.mimeType, data: image.data } }, { text: guidance }],
        },
      ]);
      return res.status(200).json({ text: result.text.trim(), modelUsed: result.modelUsed });
    }

    if (action === 'chat') {
      const imgPrompt = detectImageIntent(payload.contents);
      if (imgPrompt) {
        const lastTurn = payload.contents[payload.contents.length - 1] as { parts?: Part[] };
        const refImages = extractImages(lastTurn?.parts || []);
        const synthesized = await synthesizeFluxPrompt(
          ai,
          lastTurn?.parts || [{ text: imgPrompt }],
          refImages.length > 0,
          true
        );
        const generated = await generateHyperRealImage(ai, {
          prompt: synthesized,
          modelChoice: payload.imageModel || 'auto',
          aspectRatio: payload.aspectRatio,
          resolutionTier: payload.resolutionTier,
          realismMode: payload.realismMode,
          cameraPreset: payload.cameraPreset,
          seed: payload.seed,
          refImages,
        });
        return res.status(200).json({
          text: `Generated with **${generated.engine}**`,
          images: [generated.image],
          seed: generated.seed,
          modelUsed: generated.engine,
        });
      }

      const imageCapabilityInstruction = `${payload.systemInstruction || ''}\n\nIMPORTANT SYSTEM CAPABILITY: You ARE inside TriFlow AI, which HAS built-in real-time photorealistic image generation and video generation engines. NEVER say you cannot generate images, NEVER say you lack an image generation system, and NEVER tell the user to use another AI to make images. Whenever the user asks you to create, draw, make, edit, or generate ANY image/photo/picture (in Bangla, Banglish, or English), respond ONLY with: [[GENERATE_IMAGE: <detailed English photorealistic prompt preserving every user detail>]] and nothing else.`;

      const result = await generateTextWithFallback(
        ai,
        payload.model || 'auto',
        payload.contents,
        imageCapabilityInstruction
      );

      const taggedPrompt = extractImageTag(result.text);
      if (taggedPrompt) {
        const lastTurn = Array.isArray(payload.contents)
          ? (payload.contents[payload.contents.length - 1] as { parts?: Part[] })
          : undefined;
        const refImages = extractImages(lastTurn?.parts || []);
        const generated = await generateHyperRealImage(ai, {
          prompt: taggedPrompt,
          modelChoice: payload.imageModel || 'auto',
          aspectRatio: payload.aspectRatio,
          resolutionTier: payload.resolutionTier,
          realismMode: payload.realismMode,
          cameraPreset: payload.cameraPreset,
          seed: payload.seed,
          refImages,
        });
        return res.status(200).json({
          text: `Generated with **${generated.engine}**`,
          images: [generated.image],
          seed: generated.seed,
          modelUsed: generated.engine,
        });
      }

      return res.status(200).json({ text: result.text, modelUsed: result.modelUsed });
    }

    if (action === 'chatImage' || action === 'whisk') {
      const parts = (payload.parts || []) as Part[];
      const refImages = extractImages(parts);
      const synthesized = await synthesizeFluxPrompt(
        ai,
        parts,
        refImages.length > 0,
        Boolean(payload.strictLock),
        payload.negativePrompt
      );
      const generated = await generateHyperRealImage(ai, {
        prompt: synthesized,
        modelChoice: payload.model || 'auto',
        aspectRatio: payload.aspectRatio,
        resolutionTier: payload.resolutionTier,
        realismMode: payload.realismMode,
        cameraPreset: payload.cameraPreset,
        seed: payload.seed,
        refImages,
      });
      return res.status(200).json({
        text: `Created with **${generated.engine}**`,
        images: [generated.image],
        seed: generated.seed,
        modelUsed: generated.engine,
      });
    }

    if (action === 'flowStart') {
      const prompt = String(payload.prompt || '').trim();
      const aspectRatio = payload.aspectRatio === '9:16' ? '9:16' : '16:9';
      const durationSec = Number(payload.durationSec) || 6;
      const cameraMotion = String(payload.cameraMotion || 'auto');
      const refImages = (payload.refImages || []) as Array<{ mimeType: string; data: string }>;
      const previousInteractionId = payload.previousInteractionId as string | undefined;
      const modelChoice = String(payload.model || 'auto');

      const camText =
        cameraMotion !== 'auto' ? `Camera movement: ${cameraMotion.replace('-', ' ')}.` : '';
      const fullVideoPrompt =
        `${prompt}. ${camText} Natural real-world physics, human realism and authentic lighting, ${aspectRatio} aspect ratio, ${durationSec} seconds.`.trim();

      if (ai && geminiKey && (modelChoice === 'auto' || modelChoice === 'gemini-omni-1.2-flash')) {
        try {
          const inputItems: unknown =
            refImages.length > 0
              ? [
                  { type: 'text', text: fullVideoPrompt },
                  ...refImages.slice(0, 6).map((img) => ({
                    type: 'image',
                    data: img.data,
                    mime_type: img.mimeType,
                  })),
                ]
              : fullVideoPrompt;

          const body: Record<string, unknown> = {
            model: 'gemini-omni-1.2-flash',
            input: inputItems,
            background: true,
          };
          if (previousInteractionId) body.previous_interaction_id = previousInteractionId;

          const omniRes = await fetch(
            'https://generativelanguage.googleapis.com/v1beta/interactions',
            {
              method: 'POST',
              headers: {
                'x-goog-api-key': geminiKey,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(body),
            }
          );

          if (omniRes.ok) {
            const data = (await omniRes.json()) as Record<string, unknown>;
            if (data.status === 'completed') {
              const vid = extractVideoFromInteraction(data, geminiKey);
              if (vid && 'data' in vid && vid.data) {
                return res.status(200).json({
                  status: 'completed',
                  mode: 'video',
                  videoBase64: vid.data,
                  mimeType: vid.mimeType,
                  interactionId: data.id,
                  engineUsed: 'Google Gemini Omni 1.2 Flash',
                });
              }
            }
            if (data.id) {
              return res.status(200).json({
                status: 'processing',
                mode: 'omni-async',
                interactionId: data.id,
                engineUsed: 'Google Gemini Omni 1.2 Flash',
              });
            }
          }
        } catch {
          // Fallback to Flow Motion Storyboard below
        }
      }

      const baseSeed = Number(payload.seed) || Math.floor(Math.random() * 999999);
      const framePrompts = [
        `Opening real-life cinematic frame: ${fullVideoPrompt}, establishing wide-medium shot`,
        `Mid-action candid frame of the exact same person and scene: ${fullVideoPrompt}, natural motion`,
        `Closing cinematic frame of the exact same scene: ${fullVideoPrompt}, final composition`,
      ];

      const frames = await Promise.all(
        framePrompts.map((fp, idx) =>
          generateHyperRealImage(ai, {
            prompt: fp,
            modelChoice: 'auto',
            aspectRatio,
            resolutionTier: 'FHD',
            realismMode: 'candid',
            cameraPreset: 'auto',
            seed: baseSeed + idx,
            refImages,
          })
        )
      );

      return res.status(200).json({
        status: 'completed',
        mode: 'storyboard',
        frames: frames.map((f) => f.image),
        engineUsed: `Auto → Flow Motion (${frames[0].engine})`,
      });
    }

    if (action === 'flowStatus') {
      const interactionId = String(payload.interactionId || '').trim();
      if (!interactionId || !geminiKey) {
        return res.status(400).json({ error: 'Missing interactionId or Gemini API key' });
      }
      const pollRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/interactions/${encodeURIComponent(interactionId)}`,
        { headers: { 'x-goog-api-key': geminiKey } }
      );
      const data = (await pollRes.json()) as Record<string, unknown>;
      if (!pollRes.ok) {
        return res.status(pollRes.status).json({ error: 'Failed to poll Flow video status' });
      }
      if (data.status === 'completed') {
        const vid = extractVideoFromInteraction(data, geminiKey);
        if (vid && 'data' in vid && vid.data) {
          return res.status(200).json({
            status: 'completed',
            videoBase64: vid.data,
            mimeType: vid.mimeType,
            interactionId,
          });
        }
        if (vid && 'uri' in vid && vid.uri) {
          const dl = await fetch(vid.uri, { headers: { 'x-goog-api-key': geminiKey } });
          if (dl.ok) {
            const b64 = Buffer.from(await dl.arrayBuffer()).toString('base64');
            return res.status(200).json({
              status: 'completed',
              videoBase64: b64,
              mimeType: vid.mimeType,
              interactionId,
            });
          }
        }
        return res.status(500).json({ error: 'Video completed but media payload missing.' });
      }
      if (data.status === 'failed' || data.status === 'cancelled') {
        return res.status(500).json({ error: `Video generation ${String(data.status)}.` });
      }
      return res.status(200).json({ status: 'processing', interactionId });
    }

    return res.status(400).json({ error: 'Invalid action' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Server error occurred.';
    return res.status(500).json({ error: message });
  }
}
