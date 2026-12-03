import { GoogleGenAI, Part } from '@google/genai';
import { getFirebaseIdToken } from '../lib/firebase';
import {
  AspectRatio,
  ChatMessage,
  CustomGem,
  FlowCameraMotion,
  IdentityLockMode,
  ImageAttachment,
  ProCameraOptions,
  RealismStyle,
  ResolutionTier,
  WhiskCardItem,
} from '../types';

export const CHAT_MODELS = [
  { id: 'auto', label: '✨ Auto (Smart Router)' },
  { id: 'gemini-4-hydrogen', label: 'Google • Gemini 4 Hydrogen (Fast & Smart)' },
  { id: 'gemini-3.8-flash', label: 'Google • Gemini 3.8 Flash (Coding & Logic)' },
  { id: 'gemini-3.5-flash-lite', label: 'Google • Gemini 3.5 Flash-Lite' },
  { id: 'groq:openai/gpt-oss-120b', label: 'Groq • GPT-OSS 120B (500 tok/s)' },
  { id: 'groq:qwen/qwen3.8-27b', label: 'Groq • Qwen 3.8 27B (Vision + Reasoning)' },
  { id: 'groq:openai/gpt-oss-20b', label: 'Groq • GPT-OSS 20B (Ultra Fast)' },
  { id: 'groq:openai/gpt-oss-safeguard-20b', label: 'Groq • GPT-OSS Safeguard 20B' },
  { id: '@cf/google/gemma-4-26b-a4b-it', label: 'Cloudflare • Gemma 4 26B' },
] as const;

export const IMAGE_MODELS = [
  { id: 'auto', label: '✨ Auto (Smart Fallback • CF + Pollinations)' },
  { id: '@cf/black-forest-labs/flux-2-dev', label: 'CF • Ultra: FLUX.2 Dev Pro (+Ref Lock)' },
  { id: '@cf/black-forest-labs/flux-2-klein-9b', label: 'CF • High: FLUX.2 Klein 9B (+Ref Lock)' },
  { id: '@cf/black-forest-labs/flux-2-klein-4b', label: 'CF • Med: FLUX.2 Klein 4B (+Ref Lock)' },
  { id: '@cf/black-forest-labs/flux-1-schnell', label: 'CF • Low/Fast: FLUX.1 Schnell (Text Only)' },
  { id: '@cf/leonardo/phoenix-1.0', label: 'CF • Med: Leonardo Phoenix 1.0' },
  { id: '@cf/leonardo/lucid-origin', label: 'CF • High: Leonardo Lucid Origin' },
  { id: 'pollinations:nanobanana', label: 'Pollinations • Ultra: Nano Banana (+Ref Lock)' },
  { id: 'pollinations:seedream', label: 'Pollinations • High: Seedream (+Ref Lock)' },
  { id: 'pollinations:klein', label: 'Pollinations • Med: FLUX.2 Klein (+Ref Lock)' },
  { id: 'pollinations:kontext', label: 'Pollinations • High: FLUX Kontext (+Ref Lock)' },
  { id: 'pollinations:gptimage', label: 'Pollinations • High: GPT Image (+Ref Lock)' },
  { id: 'pollinations:zimage', label: 'Pollinations • Med: Z-Image Turbo' },
  { id: 'pollinations:flux', label: 'Pollinations • Fast: FLUX' },
  { id: 'gemini-nano-banana-2.1', label: 'Google • Ultra: Nano Banana 2.1' },
  { id: 'gemini-3-pro-image', label: 'Google • Ultra: Nano Banana Pro' },
  { id: 'imagen-4.0-generate-001', label: 'Google • Ultra: Imagen 4' },
] as const;

export const UNIFIED_MODELS = [
  { id: 'auto', label: '✨ Auto (Text, Image & Fallback)', group: 'auto' },
  { id: 'gemini-4-hydrogen', label: 'Chat • Google Gemini 4 Hydrogen', group: 'chat' },
  { id: 'gemini-3.8-flash', label: 'Chat • Google Gemini 3.8 Flash', group: 'chat' },
  { id: 'gemini-3.5-flash-lite', label: 'Chat • Google Gemini 3.5 Flash-Lite', group: 'chat' },
  { id: 'groq:openai/gpt-oss-120b', label: 'Chat • Groq GPT-OSS 120B', group: 'chat' },
  { id: 'groq:qwen/qwen3.8-27b', label: 'Chat • Groq Qwen 3.8 27B (Vision)', group: 'chat' },
  { id: 'groq:openai/gpt-oss-20b', label: 'Chat • Groq GPT-OSS 20B (Fast)', group: 'chat' },
  { id: '@cf/google/gemma-4-26b-a4b-it', label: 'Chat • Cloudflare Gemma 4 26B', group: 'chat' },
  { id: '@cf/black-forest-labs/flux-2-dev', label: 'Image • CF FLUX.2 Dev Pro (Ultra +Lock)', group: 'image' },
  { id: '@cf/black-forest-labs/flux-2-klein-9b', label: 'Image • CF FLUX.2 Klein 9B (High +Lock)', group: 'image' },
  { id: '@cf/black-forest-labs/flux-2-klein-4b', label: 'Image • CF FLUX.2 Klein 4B (Med +Lock)', group: 'image' },
  { id: '@cf/black-forest-labs/flux-1-schnell', label: 'Image • CF FLUX.1 Schnell (Low/Fast)', group: 'image' },
  { id: '@cf/leonardo/phoenix-1.0', label: 'Image • CF Phoenix 1.0 (Med)', group: 'image' },
  { id: '@cf/leonardo/lucid-origin', label: 'Image • CF Lucid Origin (High)', group: 'image' },
  { id: 'pollinations:nanobanana', label: 'Image • Pollinations Nano Banana (+Lock)', group: 'image' },
  { id: 'pollinations:seedream', label: 'Image • Pollinations Seedream (+Lock)', group: 'image' },
  { id: 'pollinations:klein', label: 'Image • Pollinations FLUX.2 Klein (+Lock)', group: 'image' },
  { id: 'pollinations:kontext', label: 'Image • Pollinations Kontext (+Lock)', group: 'image' },
  { id: 'pollinations:gptimage', label: 'Image • Pollinations GPT Image (+Lock)', group: 'image' },
  { id: 'pollinations:zimage', label: 'Image • Pollinations Z-Image (Med)', group: 'image' },
  { id: 'pollinations:flux', label: 'Image • Pollinations FLUX (Fast)', group: 'image' },
  { id: 'gemini-nano-banana-2.1', label: 'Image • Google Nano Banana 2.1', group: 'image' },
  { id: 'gemini-3-pro-image', label: 'Image • Google Nano Banana Pro', group: 'image' },
  { id: 'imagen-4.0-generate-001', label: 'Image • Google Imagen 4', group: 'image' },
] as const;

export function isImageModelId(id: string): boolean {
  return UNIFIED_MODELS.some((m) => m.id === id && m.group === 'image');
}

export const FLOW_MODELS = [
  { id: 'auto', label: '✨ Auto (Omni → Flow Motion)' },
  { id: 'gemini-omni-1.2-flash', label: 'Google Gemini Omni 1.2 Flash' },
  { id: 'flow-storyboard', label: 'Flow Motion Storyboard' },
] as const;

export const REALISM_MODES: Array<{ value: RealismStyle; label: string }> = [
  { value: 'candid', label: '100% Real Life Candid (Zero AI Look)' },
  { value: 'photo', label: 'DSLR Pro Portrait' },
  { value: 'cinematic', label: 'Cinema 35mm Film' },
  { value: '3d', label: '3D Octane Studio' },
  { value: 'anime', label: 'Anime Film' },
  { value: 'art', label: 'Fine Art' },
  { value: 'none', label: 'Off (Raw Prompt)' },
];

export const CAMERA_BODIES = [
  { value: 'auto', label: 'Camera: Off/Auto' },
  { value: 'iphone16', label: 'iPhone 16 Pro Candid' },
  { value: 'sony_a7rv', label: 'Sony A7R V (DSLR)' },
  { value: 'canon_r5', label: 'Canon EOS R5 (Skin Tone)' },
  { value: 'leica_m11', label: 'Leica M11 Street' },
  { value: 'arri_alexa', label: 'ARRI Alexa 65 Cinema' },
  { value: 'portra400', label: 'Kodak Portra 400 Film' },
] as const;

export const CAMERA_PRESETS: Array<{ value: string; label: string }> = [
  { value: 'auto', label: 'Lens: Off/Auto' },
  { value: 'wide24', label: '24mm f/2.8 Wide' },
  { value: 'street35', label: '35mm f/2.0 Street' },
  { value: 'natural50', label: '50mm f/1.4 Natural' },
  { value: 'portrait85', label: '85mm f/1.4 Portrait Bokeh' },
  { value: 'tele135', label: '135mm f/1.8 Editorial' },
  { value: 'macro', label: '100mm f/2.8 Macro' },
];

export const LIGHTING_PRESETS = [
  { value: 'auto', label: 'Light: Off/Auto' },
  { value: 'daylight', label: 'Natural Daylight' },
  { value: 'golden', label: 'Golden Hour Sunset' },
  { value: 'overcast', label: 'Soft Overcast Shade' },
  { value: 'studio', label: 'Studio Softbox + Rim' },
  { value: 'chiaroscuro', label: 'Dramatic Low-Key' },
  { value: 'neon', label: 'Night Street Neon' },
  { value: 'flash90s', label: 'Candid Direct Flash' },
] as const;

export const SHOT_FRAMINGS = [
  { value: 'auto', label: 'Frame: Auto' },
  { value: 'fullbody', label: 'Full Body (Head-to-Toe)' },
  { value: 'three_quarter', label: '3/4 Body (Knee-Up)' },
  { value: 'medium', label: 'Half Body (Waist-Up)' },
  { value: 'closeup', label: 'Close-Up Face' },
  { value: 'eyelevel', label: 'Eye-Level Candid' },
  { value: 'lowangle', label: 'Low-Angle Hero' },
  { value: 'ots', label: 'Over-the-Shoulder' },
  { value: 'drone', label: 'Aerial Drone' },
] as const;

export const COLOR_GRADES = [
  { value: 'auto', label: 'Color: Off/Natural' },
  { value: 'warm_cine', label: 'Warm Cinematic' },
  { value: 'cool_moody', label: 'Cool Moody' },
  { value: 'kodak', label: 'Kodak Film Warmth' },
  { value: 'bw_contrast', label: 'B&W Editorial' },
] as const;

export const BODY_BUILDS = [
  { value: 'original', label: 'Body: Keep Original' },
  { value: 'slim', label: 'Body: Slim / Lean' },
  { value: 'athletic', label: 'Body: Fit / Athletic' },
  { value: 'muscular', label: 'Body: Muscular / Broad' },
  { value: 'chubby', label: 'Body: Healthy / Chubby' },
  { value: 'heavy', label: 'Body: Heavy / Plus-Size' },
] as const;

export const SKIN_TONES = [
  { value: 'original', label: 'Skin: Keep Original' },
  { value: 'clear_glow', label: 'Skin: Clean & Glowing (Same Person)' },
  { value: 'fairer_bright', label: 'Skin: Fairer & Brighter (Same Face)' },
  { value: 'warm_tan', label: 'Skin: Warm Wheatish / Tan' },
  { value: 'deep_rich', label: 'Skin: Deep Rich Tone' },
] as const;

export const GUIDANCE_LEVELS = [
  { value: 3.5, label: 'Creative (3.5)' },
  { value: 5.0, label: 'Balanced (5.0)' },
  { value: 7.5, label: 'Strict Follow (7.5)' },
] as const;

export const IDENTITY_LOCK_MODES: Array<{ value: IdentityLockMode; label: string }> = [
  { value: 'body-and-face', label: '🔒 Keep Face & Body 100% (Change Dress/Pose)' },
  { value: 'face-custom-body', label: '✨ Lock Face Only (Edit Body/Skin Tone)' },
  { value: 'full-person', label: '🔒 Full Person + Dress Lock (Scene Only)' },
  { value: 'off', label: '🔓 Lock OFF (Free)' },
];

export const ASPECT_RATIOS: Array<{ value: AspectRatio; label: string }> = [
  { value: '1:1', label: '1:1 Square' },
  { value: '3:4', label: '3:4 Portrait (Half/Full)' },
  { value: '9:16', label: '9:16 Tall Full Body' },
  { value: '16:9', label: '16:9 Wide' },
  { value: '4:3', label: '4:3 Classic' },
  { value: '21:9', label: '21:9 Cinema' },
  { value: '3:2', label: '3:2 Photo' },
  { value: '2:3', label: '2:3 Poster' },
  { value: '4:5', label: '4:5 Social' },
];

export const RESOLUTION_TIERS: ResolutionTier[] = ['HD', 'FHD', 'UHD', '2K', '4K', '8K'];

export const BUILTIN_GEMS: CustomGem[] = [
  { id: 'default', name: 'TriFlow Default', badge: 'General', systemInstruction: 'You are a helpful, accurate, creative AI assistant in TriFlow AI Studio (Gemini + Whisk + Flow).' },
  { id: 'coding', name: 'Code Architect', badge: 'Coding', systemInstruction: 'You are an expert software engineer. Provide clean, bug-free production code with concise explanations.' },
  { id: 'writer', name: 'Creative Writer', badge: 'Writing', systemInstruction: 'You are a creative writer and filmmaker. Write engaging, expressive stories and scripts.' },
  { id: 'translator', name: 'Bangla ↔ English Pro', badge: 'Translate', systemInstruction: 'You are an expert bilingual translator fluent in natural Bengali and English.' },
  { id: 'prompt_pro', name: 'Visual Director', badge: 'Prompts', systemInstruction: 'You are an AI photography and film director turning short ideas into vivid photorealistic prompts.' },
];

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const RESOLVED_API_ENDPOINT = API_BASE_URL ? `${API_BASE_URL}/api/gemini` : '/api/gemini';
export const isBackendConfigured = true;

async function callSecureBackend<T>(
  action: string,
  payload: unknown,
  signal?: AbortSignal,
  personalApiKey?: string
): Promise<T> {
  const token = await getFirebaseIdToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (personalApiKey?.trim()) headers['X-Gemini-Key'] = personalApiKey.trim();

  let res: Response;
  try {
    res = await fetch(RESOLVED_API_ENDPOINT, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action, payload }),
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new Error('Network connection interrupted or server timed out. Please try again.');
  }

  const rawText = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
  } catch {
    throw new Error(`Server returned invalid response (${res.status}).`);
  }

  if (!res.ok) {
    throw new Error(String(data.error || `Server error (${res.status}).`));
  }
  return data as T;
}

function getDirectClient(apiKey: string) {
  const cleanKey = apiKey.trim();
  if (!cleanKey) throw new Error('Missing Gemini API key.');
  return new GoogleGenAI({ apiKey: cleanKey, httpOptions: { apiVersion: 'v1beta' } });
}

function extractImagesFromParts(parts: Part[] = []): ImageAttachment[] {
  return parts.filter((p) => p.inlineData?.data).map((part) => {
    const mimeType = part.inlineData!.mimeType || 'image/png';
    return { mimeType, data: part.inlineData!.data!, previewUrl: `data:${mimeType};base64,${part.inlineData!.data}` };
  });
}

export async function enhancePromptWithGemini(apiKey: string, prompt: string): Promise<string> {
  if (!prompt.trim()) return prompt;
  try {
    const res = await callSecureBackend<{ text: string }>('enhance', { prompt }, undefined, apiKey);
    return res.text;
  } catch (err) {
    if (!apiKey.trim()) throw err;
    const ai = getDirectClient(apiKey);
    const res = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: [{ role: 'user', parts: [{ text: `Rewrite into one ultra-realistic English real-life photo prompt (under 90 words): ${prompt}` }] }],
    });
    return res.text?.trim() || prompt;
  }
}

export async function streamGeminiChat(params: {
  apiKey: string;
  model: string;
  history: ChatMessage[];
  prompt: string;
  attachments?: ImageAttachment[];
  systemInstruction?: string;
  imageModel?: string;
  aspectRatio?: AspectRatio;
  resolutionTier?: ResolutionTier;
  realismMode?: RealismStyle;
  cameraPreset?: string;
  proCamera?: ProCameraOptions;
  seed?: number;
  signal?: AbortSignal;
  onChunk: (fullText: string) => void;
}): Promise<{ text: string; images?: ImageAttachment[]; seed?: number; modelUsed?: string }> {
  // Send ONLY text from past history (prevents 4.5MB Vercel payload limit / "Failed to fetch")
  const contents = params.history
    .filter((m) => !m.isError)
    .slice(-12)
    .map((msg) => {
      const parts: Part[] = [];
      if (msg.text) parts.push({ text: msg.text });
      else if (msg.images?.length) parts.push({ text: '[Generated image]' });
      return { role: msg.role, parts };
    });

  const currentParts: Part[] = [];
  if (params.attachments?.length) {
    params.attachments.forEach((img) => currentParts.push({ inlineData: { mimeType: img.mimeType, data: img.data } }));
  }
  currentParts.push({ text: params.prompt });
  contents.push({ role: 'user', parts: currentParts });

  const sys = params.systemInstruction || BUILTIN_GEMS[0].systemInstruction;

  try {
    const res = await callSecureBackend<{
      text: string;
      images?: ImageAttachment[];
      seed?: number;
      modelUsed?: string;
    }>(
      'chat',
      {
        model: params.model,
        contents,
        systemInstruction: sys,
        imageModel: params.imageModel,
        aspectRatio: params.aspectRatio,
        resolutionTier: params.resolutionTier,
        realismMode: params.realismMode,
        cameraPreset: params.cameraPreset,
        ...(params.proCamera || {}),
        seed: params.seed,
      },
      params.signal,
      params.apiKey
    );
    params.onChunk(res.text);
    return res;
  } catch (err) {
    if (!params.apiKey.trim()) throw err;
    const ai = getDirectClient(params.apiKey);
    const fallbackModel = params.model === 'auto' ? 'gemini-4-hydrogen' : params.model;
    const stream = await ai.models.generateContentStream({ model: fallbackModel, contents, config: { systemInstruction: sys } });
    let accumulated = '';
    for await (const chunk of stream) {
      if (params.signal?.aborted) break;
      if (chunk.text) {
        accumulated += chunk.text;
        params.onChunk(accumulated);
      }
    }
    return { text: accumulated || 'No response returned.', modelUsed: fallbackModel };
  }
}

export async function generateChatImage(params: {
  apiKey: string;
  model: string;
  prompt: string;
  attachments?: ImageAttachment[];
  aspectRatio: AspectRatio;
  resolutionTier: ResolutionTier;
  realismMode?: RealismStyle;
  cameraPreset?: string;
  proCamera?: ProCameraOptions;
  seed?: number;
  strictLock?: boolean;
  signal?: AbortSignal;
}): Promise<{ text: string; images: ImageAttachment[]; seed?: number; modelUsed?: string }> {
  const parts: Part[] = [];
  if (params.attachments?.length) {
    params.attachments.forEach((img) => parts.push({ inlineData: { mimeType: img.mimeType, data: img.data } }));
  }
  parts.push({ text: params.prompt });

  try {
    return await callSecureBackend<{
      text: string;
      images: ImageAttachment[];
      seed?: number;
      modelUsed?: string;
    }>(
      'chatImage',
      {
        model: params.model,
        parts,
        aspectRatio: params.aspectRatio,
        resolutionTier: params.resolutionTier,
        realismMode: params.realismMode,
        cameraPreset: params.cameraPreset,
        ...(params.proCamera || {}),
        seed: params.seed,
        strictLock: params.strictLock,
      },
      params.signal,
      params.apiKey
    );
  } catch (err) {
    if (!params.apiKey.trim()) throw err;
    const ai = getDirectClient(params.apiKey);
    const directModel = params.model === 'auto' ? 'gemini-nano-banana-2.1' : params.model;
    const response = await ai.models.generateContent({
      model: directModel,
      contents: [{ role: 'user', parts }],
      config: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: params.aspectRatio, imageSize: '1K' } } as never,
    });
    const responseParts = response.candidates?.[0]?.content?.parts ?? [];
    const images = extractImagesFromParts(responseParts);
    if (!images.length) throw new Error('No image returned.');
    return { text: `Created with ${directModel}`, images, seed: params.seed, modelUsed: directModel };
  }
}

export async function describeReferenceImage(params: {
  apiKey: string;
  image: ImageAttachment;
  category: 'subject' | 'scene' | 'style';
}): Promise<string> {
  const guidance = {
    subject: 'Describe the main subject (appearance, facial traits, clothing, colors) in 1 concise phrase.',
    scene: 'Describe the setting, lighting, and atmosphere in 1 concise phrase.',
    style: 'Describe the artistic medium, camera style, and palette in 1 concise phrase.',
  }[params.category];

  try {
    const res = await callSecureBackend<{ text: string }>('describe', { image: params.image, guidance }, undefined, params.apiKey);
    return res.text;
  } catch (err) {
    if (!params.apiKey.trim()) throw err;
    const ai = getDirectClient(params.apiKey);
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: [{ role: 'user', parts: [{ inlineData: { mimeType: params.image.mimeType, data: params.image.data } }, { text: guidance }] }],
    });
    return response.text?.trim() || '';
  }
}

export async function generateWhiskComposition(params: {
  apiKey: string;
  model: string;
  subjects: WhiskCardItem[];
  scenes: WhiskCardItem[];
  styles: WhiskCardItem[];
  extraPrompt: string;
  negativePrompt?: string;
  aspectRatio: AspectRatio;
  resolutionTier: ResolutionTier;
  realismMode?: RealismStyle;
  cameraPreset?: string;
  proCamera?: ProCameraOptions;
  seed?: number;
  strictLockAll?: boolean;
  refineSourceImage?: ImageAttachment;
  refineInstruction?: string;
}): Promise<{ text: string; images: ImageAttachment[]; promptSummary: string; seed?: number; modelUsed?: string }> {
  const parts: Part[] = [];
  let hasLockedItem = Boolean(params.strictLockAll);

  if (params.refineSourceImage && params.refineInstruction) {
    hasLockedItem = true;
    parts.push({ text: `Edit image 1 strictly preserving exact identity and layout while applying: "${params.refineInstruction}".` });
    parts.push({ inlineData: { mimeType: params.refineSourceImage.mimeType, data: params.refineSourceImage.data } });
  } else {
    parts.push({ text: 'Synthesize ONE cohesive ultra-realistic photograph seamlessly combining the SUBJECT, SCENE, and STYLE references below.' });
    let imgCounter = 1;
    const appendGroup = (label: string, items: WhiskCardItem[]) => {
      items.forEach((item, idx) => {
        if (item.locked) hasLockedItem = true;
        const lockNote = item.locked || params.strictLockAll ? ` [STRICT LOCK — keep exact face/identity from image ${imgCounter}]` : '';
        if (item.image) {
          parts.push({ text: `[${label.toUpperCase()} #${idx + 1} | image ${imgCounter}]${lockNote}: ${item.text || `Match image ${imgCounter}.`}` });
          parts.push({ inlineData: { mimeType: item.image.mimeType, data: item.image.data } });
          imgCounter++;
        } else if (item.text) {
          parts.push({ text: `[${label.toUpperCase()} #${idx + 1}]${lockNote}: ${item.text}` });
        }
      });
    };
    appendGroup('Subject', params.subjects);
    appendGroup('Scene', params.scenes);
    appendGroup('Style', params.styles);
    if (params.extraPrompt.trim()) parts.push({ text: `[ADDITIONAL DIRECTION]: ${params.extraPrompt.trim()}` });
  }

  let result: { text: string; images: ImageAttachment[]; seed?: number; modelUsed?: string };
  try {
    result = await callSecureBackend<{
      text: string;
      images: ImageAttachment[];
      seed?: number;
      modelUsed?: string;
    }>(
      'whisk',
      {
        model: params.model,
        parts,
        aspectRatio: params.aspectRatio,
        resolutionTier: params.resolutionTier,
        realismMode: params.realismMode,
        cameraPreset: params.cameraPreset,
        ...(params.proCamera || {}),
        seed: params.seed,
        strictLock: hasLockedItem,
        negativePrompt: params.negativePrompt || params.proCamera?.negativePrompt,
      },
      undefined,
      params.apiKey
    );
  } catch (err) {
    if (!params.apiKey.trim()) throw err;
    const ai = getDirectClient(params.apiKey);
    const directModel = params.model === 'auto' ? 'gemini-nano-banana-2.1' : params.model;
    const response = await ai.models.generateContent({
      model: directModel,
      contents: [{ role: 'user', parts }],
      config: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: params.aspectRatio, imageSize: '1K' } } as never,
    });
    const outParts = response.candidates?.[0]?.content?.parts ?? [];
    const images = extractImagesFromParts(outParts);
    if (!images.length) throw new Error('Whisk generation failed.');
    result = { text: `Created with ${directModel}`, images, seed: params.seed, modelUsed: directModel };
  }

  const summaryParts = [
    params.subjects.map((s) => s.text || 'Subject').join(' + '),
    params.scenes.map((s) => s.text || 'Scene').join(' + '),
    params.styles.map((s) => s.text || 'Style').join(' + '),
  ].filter(Boolean);

  return { ...result, promptSummary: params.refineInstruction || summaryParts.join(' • ') || 'Whisk Remix' };
}

export async function startFlowVideo(params: {
  apiKey: string;
  model: string;
  prompt: string;
  aspectRatio: '16:9' | '9:16';
  durationSec: number;
  resolution: '720p' | '1080p';
  cameraMotion: FlowCameraMotion;
  identityLockMode?: IdentityLockMode;
  refImages?: ImageAttachment[];
  previousInteractionId?: string;
}): Promise<{
  status: 'completed' | 'processing';
  mode: 'video' | 'omni-async' | 'storyboard';
  videoBase64?: string;
  mimeType?: string;
  frames?: ImageAttachment[];
  interactionId?: string;
  engineUsed: string;
}> {
  return callSecureBackend(
    'flowStart',
    {
      model: params.model,
      prompt: params.prompt,
      aspectRatio: params.aspectRatio,
      durationSec: params.durationSec,
      resolution: params.resolution,
      cameraMotion: params.cameraMotion,
      identityLockMode: params.identityLockMode,
      refImages: params.refImages?.map((r) => ({ mimeType: r.mimeType, data: r.data })),
      previousInteractionId: params.previousInteractionId,
    },
    undefined,
    params.apiKey
  );
}

export async function pollFlowVideoStatus(apiKey: string, interactionId: string): Promise<{
  status: 'completed' | 'processing';
  videoBase64?: string;
  mimeType?: string;
  interactionId: string;
}> {
  return callSecureBackend('flowStatus', { interactionId }, undefined, apiKey);
}
