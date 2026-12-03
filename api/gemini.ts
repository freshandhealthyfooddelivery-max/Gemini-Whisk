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

interface ProPhotoDirectives {
  realismMode?: string;
  cameraPreset?: string;
  cameraBody?: string;
  lightingPreset?: string;
  shotFraming?: string;
  colorGrade?: string;
  resolutionTier?: string;
}

function buildProPhotoSuffix(d: ProPhotoDirectives): string {
  const styleMap: Record<string, string> = {
    candid:
      'raw unedited real-life photograph, authentic real human skin with visible pores, fine natural imperfections, asymmetrical facial details, stray hairs, real fabric creases, candid documentary realism, zero airbrushing, zero CGI sheen, indistinguishable from a real photograph',
    photo:
      'authentic unretouched DSLR photograph, natural human skin texture with fine pores, realistic eye catchlights, genuine real-world depth, NOT 3D render, NOT plastic skin',
    cinematic:
      '35mm motion picture film still, subtle Kodak Vision3 grain, authentic film depth of field, natural skin texture',
    anime: 'high-budget theatrical anime film still, crisp cel shading, expressive lighting',
    '3d': 'photorealistic 3D studio octane render, physically based materials, realistic global illumination',
    art: 'museum-grade fine art oil painting, expressive brushwork, rich canvas texture',
    none: '',
  };

  const bodyMap: Record<string, string> = {
    iphone16: 'captured on iPhone 16 Pro main camera, crisp handheld mobile realism',
    sony_a7rv: 'shot on Sony A7R V full-frame mirrorless camera, extraordinary micro-detail',
    canon_r5: 'shot on Canon EOS R5, true-to-life natural skin tone reproduction',
    leica_m11: 'shot on Leica M11 rangefinder, authentic optical character',
    arri_alexa: 'shot on ARRI Alexa 65 cinema camera, rich dynamic range',
    portra400: 'shot on analog Kodak Portra 400 35mm film, organic film grain',
    auto: '',
  };

  const lensMap: Record<string, string> = {
    wide24: '24mm f/2.8 wide-angle environmental lens',
    street35: '35mm f/2.0 documentary street lens, natural perspective',
    natural50: '50mm f/1.4 natural prime lens, true human eye perspective',
    portrait85: '85mm f/1.4 GM prime portrait lens, creamy optical bokeh, tack sharp eyes',
    tele135: '135mm f/1.8 telephoto portrait compression, clean subject separation',
    macro: '100mm f/2.8 macro lens, extreme micro-detail on skin pores and fabric weave',
    auto: '',
  };

  const lightMap: Record<string, string> = {
    daylight: 'natural crisp outdoor daylight with realistic ambient shadows',
    golden: 'warm golden hour late-afternoon sunlight, soft natural rim light on hair',
    overcast: 'soft diffused overcast natural shade, even flattering skin illumination',
    studio: 'professional studio softbox key light with subtle hair rim light',
    chiaroscuro: 'dramatic low-key directional lighting, deep natural shadows',
    neon: 'real night street ambient neon reflections and wet pavement glow',
    flash90s: 'candid direct on-camera flash photography with authentic shadow falloff',
    auto: '',
  };

  const frameMap: Record<string, string> = {
    closeup: 'intimate close-up portrait framing head and shoulders',
    medium: 'medium waist-up portrait framing showing pose and upper outfit',
    fullbody: 'full-body head-to-toe shot showing complete posture, stance, and shoes',
    eyelevel: 'natural eye-level candid framing',
    lowangle: 'slightly low-angle heroic perspective',
    ots: 'over-the-shoulder cinematic perspective',
    drone: 'aerial wide-angle perspective',
    auto: '',
  };

  const colorMap: Record<string, string> = {
    warm_cine: 'warm subtle cinematic color grade',
    cool_moody: 'cool moody atmospheric color tones',
    kodak: 'warm analog Kodak film color palette',
    bw_contrast: 'rich high-contrast monochrome black and white editorial photography',
    auto: '',
  };

  const tierBoost =
    d.resolutionTier && d.resolutionTier !== 'HD'
      ? 'tack-sharp optical focus, lifelike micro-contrast'
      : '';

  return [
    styleMap[d.realismMode || 'candid'] ?? styleMap.candid,
    bodyMap[d.cameraBody || 'auto'] ?? '',
    lensMap[d.cameraPreset || 'auto'] ?? '',
    lightMap[d.lightingPreset || 'auto'] ?? '',
    frameMap[d.shotFraming || 'auto'] ?? '',
    colorMap[d.colorGrade || 'auto'] ?? '',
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
      const txt = (turn.parts || []).filter((p) => p.text).map((p) => p.text).join(' ');
      return txt ? `${turn.role || 'user'}: ${txt}` : '';
    })
    .filter(Boolean)
    .join('\n');
}

function toOpenAIMessages(contents: unknown, systemInstruction?: string) {
  const messages: Array<{ role: string; content: unknown }> = [];
  if (systemInstruction) messages.push({ role: 'system', content: systemInstruction });

  if (Array.isArray(contents)) {
    contents.slice(-10).forEach((turn: { role?: string; parts?: Part[] }) => {
      const parts = turn.parts || [];
      const text = parts.filter((p) => p.text).map((p) => p.text).join('\n').trim();
      const imgs = parts.filter((p) => p.inlineData?.data);
      const role = turn.role === 'model' ? 'assistant' : 'user';

      if (imgs.length > 0 && role === 'user') {
        const contentArr: Array<Record<string, unknown>> = [];
        if (text) contentArr.push({ type: 'text', text });
        imgs.slice(0, 3).forEach((img) => {
          contentArr.push({
            type: 'image_url',
            image_url: { url: `data:${img.inlineData!.mimeType || 'image/jpeg'};base64,${img.inlineData!.data}` },
          });
        });
        messages.push({ role, content: contentArr });
      } else if (text) {
        messages.push({ role, content: text });
      }
    });
  } else {
    messages.push({ role: 'user', content: extractTextFromContents(contents) });
  }
  return messages;
}

function detectImageIntent(contents: unknown): string | null {
  if (!Array.isArray(contents) || contents.length === 0) return null;
  const last = contents[contents.length - 1] as { parts?: Part[] };
  const text = (last?.parts || []).filter((p) => p.text).map((p) => p.text).join(' ').trim();
  if (!text) return null;

  if (
    /(analyze|describe|explain|read|translate|কি লেখা|বিশ্লেষণ|ব্যাখ্যা|কী আছে)/i.test(text) &&
    !/(বানাও|তৈরি|আঁকো|দাও|চেঞ্জ|পরাও|create|generate|draw|edit|change|wear|pose)/i.test(text)
  ) {
    return null;
  }

  const engRegex =
    /\b(create|generate|make|draw|paint|render|design)\b.*\b(image|photo|pic|picture|portrait|wallpaper|logo|art|man|woman|boy|girl|scene|cat|dog)\b/i;
  const bnRegex =
    /(ছবি|ফটো|পিক|পিকচার).*(তৈরি|বানা|বানিয়ে|দাও|আঁক|জেনারেট|করে দাও)|(তৈরি|বানা|বানিয়ে|আঁক|জেনারেট).*(ছবি|ফটো|পিক)/i;

  if (engRegex.test(text) || bnRegex.test(text)) return text;
  return null;
}

function extractImageTag(text: string): string | null {
  const m = text.match(/\[\[GENERATE_IMAGE:\s*([\s\S]+?)\]\]/i);
  return m ? m[1].trim() : null;
}

async function callGroqText(
  contents: unknown,
  systemInstruction?: string,
  preferredModel?: string
): Promise<{ text: string; modelUsed: string } | null> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) return null;

  const hasImages =
    Array.isArray(contents) &&
    contents.some((t: { parts?: Part[] }) => t.parts?.some((p) => p.inlineData?.data));

  const groqDefaults = hasImages
    ? ['qwen/qwen3.8-27b', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b']
    : ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b', 'openai/gpt-oss-safeguard-20b'];

  const cleanPref = preferredModel?.replace(/^groq:/, '');
  const candidates =
    cleanPref && !cleanPref.startsWith('auto')
      ? Array.from(new Set([cleanPref, ...groqDefaults]))
      : groqDefaults;

  const messages = toOpenAIMessages(contents, systemInstruction);

  for (const model of candidates) {
    try {
      const safeMessages = model.includes('qwen')
        ? messages
        : messages.map((m) =>
            Array.isArray(m.content)
              ? {
                  ...m,
                  content:
                    m.content
                      .filter((c: { type?: string }) => c.type === 'text')
                      .map((c: { text?: string }) => c.text)
                      .join('\n') || 'Describe request',
                }
              : m
          );

      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ model, messages: safeMessages, max_tokens: 2048 }),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content;
      if (text) return { text, modelUsed: `Groq (${model.split('/').pop()})` };
    } catch {
      // try next Groq model
    }
  }
  return null;
}

async function callCloudflareText(
  contents: unknown,
  systemInstruction?: string
): Promise<{ text: string; modelUsed: string } | null> {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!accountId || !apiToken) return null;

  const cfModels = ['@cf/google/gemma-4-26b-a4b-it', '@cf/meta/llama-3.3-70b-instruct-fp8-fast'];
  const messages = toOpenAIMessages(contents, systemInstruction).map((m) => ({
    role: m.role,
    content: typeof m.content === 'string' ? m.content : extractTextFromContents(contents),
  }));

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
      // next CF model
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
  const geminiChain = ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'];
  const choice = primaryModel || 'auto';

  if (choice.startsWith('groq:')) {
    const g = await callGroqText(contents, systemInstruction, choice);
    if (g) return g;
  } else if (choice.startsWith('@cf/')) {
    const c = await callCloudflareText(contents, systemInstruction);
    if (c) return c;
  }

  let lastError: unknown;
  if (ai) {
    const candidates =
      choice !== 'auto' && choice.startsWith('gemini-')
        ? Array.from(new Set([choice, ...geminiChain]))
        : geminiChain;

    for (const model of candidates) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: contents as never,
          config: systemInstruction ? { systemInstruction } : undefined,
        });
        if (response.text) {
          return { text: response.text, modelUsed: choice === 'auto' ? `Auto → ${model}` : model };
        }
      } catch (err) {
        lastError = err;
      }
    }
  }

  const groqRes = await callGroqText(contents, systemInstruction);
  if (groqRes) return { text: groqRes.text, modelUsed: `Auto → ${groqRes.modelUsed}` };

  const cfRes = await callCloudflareText(contents, systemInstruction);
  if (cfRes) return { text: cfRes.text, modelUsed: `Auto → ${cfRes.modelUsed}` };

  throw lastError instanceof Error
    ? lastError
    : new Error('All text providers (Gemini, Groq, Cloudflare) are temporarily busy.');
}

async function callCloudflareImage(params: {
  model: string;
  prompt: string;
  width: number;
  height: number;
  seed: number;
  guidanceScale?: number;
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

  const guidance = params.guidanceScale && Number.isFinite(params.guidanceScale) ? params.guidanceScale : 5.0;

  let res: Response;
  if (isFlux2Dev || isFlux2Klein) {
    const form = new FormData();
    form.append('prompt', params.prompt);
    form.append('width', String(params.width));
    form.append('height', String(params.height));
    form.append('seed', String(params.seed));
    form.append('guidance', String(guidance));

    if (isFlux2Dev) {
      form.append('steps', '25');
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
      : { prompt: params.prompt, width: params.width, height: params.height, seed: params.seed };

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
    return { mimeType: 'image/jpeg', data: clean, previewUrl: `data:image/jpeg;base64,${clean}` };
  }

  const buf = Buffer.from(await res.arrayBuffer());
  const data = buf.toString('base64');
  const mimeType = contentType.split(';')[0] || 'image/png';
  return { mimeType, data, previewUrl: `data:${mimeType};base64,${data}` };
}

async function callPollinationsImage(params: {
  model: string;
  prompt: string;
  width: number;
  height: number;
  seed: number;
}): Promise<{ mimeType: string; data: string; previewUrl: string }> {
  const apiKey = process.env.POLLINATIONS_API_KEY?.trim();
  if (!apiKey) throw new Error('Missing POLLINATIONS_API_KEY in Vercel');

  const cleanModel = params.model.replace(/^pollinations:/, '') || 'flux';
  const encodedPrompt = encodeURIComponent(params.prompt.slice(0, 1000));
  const url = `https://gen.pollinations.ai/image/${encodedPrompt}?model=${encodeURIComponent(cleanModel)}&width=${params.width}&height=${params.height}&seed=${params.seed}&nologo=true&enhance=false`;

  const res = await fetch(url, { headers: { Authorization: `Bearer ${apiKey}` } });
  if (!res.ok) {
    const errTxt = await res.text().catch(() => String(res.status));
    throw new Error(`Pollinations ${cleanModel} (${res.status}): ${errTxt.slice(0, 140)}`);
  }

  const buf = Buffer.from(await res.arrayBuffer());
  const data = buf.toString('base64');
  const mimeType = res.headers.get('content-type')?.split(';')[0] || 'image/jpeg';
  return { mimeType, data, previewUrl: `data:${mimeType};base64,${data}` };
}

async function synthesizeFluxPrompt(
  ai: GoogleGenAI | null,
  parts: Part[],
  hasRefImages: boolean,
  strictLock: boolean,
  identityLockMode?: string,
  hasPoseDressRef?: boolean,
  negativePrompt?: string
): Promise<string> {
  const rawText = parts.filter((p) => p.text).map((p) => p.text).join(' ').trim();
  const mode = identityLockMode || (strictLock ? 'face-only' : 'loose');

  let identityRule = '';
  if (hasRefImages) {
    if (hasPoseDressRef && mode === 'face-only') {
      identityRule =
        'CRITICAL DUAL-IMAGE IDENTITY LOCK: Start the prompt with: "Keep the 100% exact face, facial bone structure, eye shape, nose, lips, skin tone, hair/beard identity, and age of the person in image 0 completely unchanged. Transfer ONLY the clothing, pose, gesture, and body language from image 1 onto the exact person from image 0."';
    } else if (mode === 'face-only') {
      identityRule =
        'CRITICAL FACE LOCK (FREE POSE & DRESS): Start the prompt with: "Preserve the 100% exact face, facial features, eye shape, nose, lips, skin tone, and identity of the person in image 0 completely unchanged without altering or smoothing their face, while completely changing their clothing, pose, body language, and environment as described."';
    } else if (mode === 'full-person') {
      identityRule =
        'STRICT FULL PERSON + OUTFIT LOCK: Start the prompt with: "Keep the exact person, face, hairstyle, and exact outfit from image 0 completely unchanged, placing them naturally into the requested scene."';
    } else {
      identityRule = 'Incorporate visual inspiration from the attached reference image(s) naturally.';
    }
  }

  try {
    const negNote = negativePrompt?.trim() ? `Explicitly avoid: ${negativePrompt.trim()}.` : '';
    const res = await generateTextWithFallback(ai, 'auto', [
      {
        role: 'user',
        parts: [
          ...parts,
          {
            text: `You are a precision visual translator and photography director.
Translate and structure the user's exact request (whether in Bangla or English) into ONE accurate English image prompt (under 155 words).
STRICT RULES:
1. ${identityRule || 'Keep 100% of EVERY detail the user asked for (exact person count, age, ethnicity/Bangladeshi appearance if implied, clothing, pose, body language, expression, objects, camera angle, background, and lighting).'}
2. Describe real human anatomy and natural unedited photographic reality (natural skin pores, realistic lighting, genuine fabric, normal eyes and hands).
3. ${negNote}
Output ONLY the final English prompt.`,
          },
        ],
      },
    ]);
    return res.text.trim() || rawText.slice(0, 1000);
  } catch {
    const fallbackPrefix = hasRefImages
      ? hasPoseDressRef && mode === 'face-only'
        ? 'Keep the 100% exact face and identity of the person in image 0 unchanged, and apply the exact clothing, pose, and body language of image 1: '
        : mode === 'face-only'
        ? 'Keep the 100% exact face and identity of the person in image 0 unchanged while changing pose, body language, and clothing: '
        : mode === 'full-person'
        ? 'Keep the exact person and outfit from image 0 unchanged: '
        : ''
      : '';
    return `${fallbackPrefix}${rawText}`.slice(0, 1100);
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
    cameraBody?: string;
    lightingPreset?: string;
    shotFraming?: string;
    colorGrade?: string;
    guidanceScale?: number;
    identityLockMode?: string;
    hasPoseDressRef?: boolean;
    seed?: number;
    refImages?: Array<{ mimeType: string; data: string }>;
  }
) {
  const { width, height } = aspectRatioToSize(params.aspectRatio, params.resolutionTier);
  const usedSeed =
    typeof params.seed === 'number' && Number.isFinite(params.seed)
      ? Math.max(0, Math.floor(params.seed))
      : Math.floor(Math.random() * 2147483647);

  const suffix = buildProPhotoSuffix({
    realismMode: params.realismMode,
    cameraPreset: params.cameraPreset,
    cameraBody: params.cameraBody,
    lightingPreset: params.lightingPreset,
    shotFraming: params.shotFraming,
    colorGrade: params.colorGrade,
    resolutionTier: params.resolutionTier,
  });

  const finalPrompt = suffix
    ? `${params.prompt}. ${suffix}`.slice(0, 1800)
    : params.prompt.slice(0, 1800);

  const googleChain = [
    'gemini-nano-banana-2.1',
    'gemini-3-pro-image',
    'gemini-3.1-flash-image',
    'gemini-2.5-flash-image',
  ];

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
        '@cf/black-forest-labs/flux-2-klein-4b',
        '@cf/black-forest-labs/flux-1-schnell',
        '@cf/leonardo/lucid-origin',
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
          const lockInstruction =
            params.hasPoseDressRef && params.identityLockMode === 'face-only'
              ? 'IDENTITY LOCK: Image 0 is the MAIN PERSON whose face, eyes, nose, lips, skin tone, and identity MUST stay 100% identical. Image 1 is ONLY the target pose, body language, and outfit reference.'
              : params.identityLockMode === 'full-person'
              ? 'STRICT LOCK: Preserve the exact person and outfit from image 0.'
              : 'IDENTITY LOCK: Preserve the exact face and identity of the person in image 0 unchanged while changing pose, dress, and scene as instructed.';
          geminiParts.push({ text: lockInstruction });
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
          config: { numberOfImages: 1, aspectRatio: toImagenAspect(params.aspectRatio) },
        });
        const b64 = imgRes.generatedImages?.[0]?.image?.imageBytes;
        if (b64) {
          return {
            image: { mimeType: 'image/png', data: b64, previewUrl: `data:image/png;base64,${b64}` },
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
          guidanceScale: params.guidanceScale,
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
        // Guest mode allowed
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
      const result = await generateTextWithFallback(ai, 'auto', [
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
      const result = await generateTextWithFallback(ai, 'auto', [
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
          true,
          payload.identityLockMode,
          Boolean(payload.hasPoseDressRef),
          payload.negativePrompt
        );
        const generated = await generateHyperRealImage(ai, {
          prompt: synthesized,
          modelChoice: payload.imageModel || 'auto',
          aspectRatio: payload.aspectRatio,
          resolutionTier: payload.resolutionTier,
          realismMode: payload.realismMode,
          cameraPreset: payload.cameraPreset,
          cameraBody: payload.cameraBody,
          lightingPreset: payload.lightingPreset,
          shotFraming: payload.shotFraming,
          colorGrade: payload.colorGrade,
          guidanceScale: payload.guidanceScale,
          identityLockMode: payload.identityLockMode,
          hasPoseDressRef: Boolean(payload.hasPoseDressRef),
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
          cameraBody: payload.cameraBody,
          lightingPreset: payload.lightingPreset,
          shotFraming: payload.shotFraming,
          colorGrade: payload.colorGrade,
          guidanceScale: payload.guidanceScale,
          identityLockMode: payload.identityLockMode,
          hasPoseDressRef: Boolean(payload.hasPoseDressRef),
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
        payload.identityLockMode,
        Boolean(payload.hasPoseDressRef),
        payload.negativePrompt
      );
      const generated = await generateHyperRealImage(ai, {
        prompt: synthesized,
        modelChoice: payload.model || 'auto',
        aspectRatio: payload.aspectRatio,
        resolutionTier: payload.resolutionTier,
        realismMode: payload.realismMode,
        cameraPreset: payload.cameraPreset,
        cameraBody: payload.cameraBody,
        lightingPreset: payload.lightingPreset,
        shotFraming: payload.shotFraming,
        colorGrade: payload.colorGrade,
        guidanceScale: payload.guidanceScale,
        identityLockMode: payload.identityLockMode,
        hasPoseDressRef: Boolean(payload.hasPoseDressRef),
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
      const identityLockMode = String(payload.identityLockMode || 'face-only');
      const refImages = (payload.refImages || []) as Array<{ mimeType: string; data: string }>;
      const previousInteractionId = payload.previousInteractionId as string | undefined;
      const modelChoice = String(payload.model || 'auto');

      const lockText =
        refImages.length > 0
          ? identityLockMode === 'full-person'
            ? 'STRICT PERSON + OUTFIT LOCK: Keep the exact person and clothing from image 0 completely unchanged.'
            : identityLockMode === 'face-only'
            ? 'CRITICAL IDENTITY LOCK: Keep the 100% exact face, facial structure, eyes, nose, lips, skin tone, and identity of the person in image 0 unchanged while adapting clothing, pose, body language, and scene as described.'
            : ''
          : '';

      const camText =
        cameraMotion !== 'auto' ? `Camera movement: ${cameraMotion.replace('-', ' ')}.` : '';
      const fullVideoPrompt =
        `${lockText} ${prompt}. ${camText} Natural real-world physics, human realism and authentic lighting, ${aspectRatio} aspect ratio, ${durationSec} seconds.`.trim();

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
              headers: { 'x-goog-api-key': geminiKey, 'Content-Type': 'application/json' },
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
          // Fallback to Flow Motion Storyboard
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
            modelChoice: refImages.length > 0 ? 'auto' : '@cf/black-forest-labs/flux-1-schnell',
            aspectRatio,
            resolutionTier: 'FHD',
            realismMode: 'candid',
            cameraPreset: 'auto',
            identityLockMode,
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
