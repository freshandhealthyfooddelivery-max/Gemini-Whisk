import { GoogleGenAI, Part } from '@google/genai';
import { getFirebaseIdToken } from '../lib/firebase';
import {
  AspectRatio,
  ChatMessage,
  CustomGem,
  FlowCameraMotion,
  ImageAttachment,
  RealismStyle,
  ResolutionTier,
  UsageUpdate,
  WhiskCardItem,
} from '../types';

export const CHAT_MODELS = [
  { id: 'auto', label: '✨ Auto (Gemini → Groq → Cloudflare)' },
  // --- Google Gemini ---
  { id: 'gemini-4-hydrogen', label: 'Google • Gemini 4 Hydrogen (Fast & Smart)' },
  { id: 'gemini-3.8-flash', label: 'Google • Gemini 3.8 Flash (Coding & Logic)' },
  { id: 'gemini-3.5-flash-lite', label: 'Google • Gemini 3.5 Flash-Lite' },
  // --- Groq LPU (Active 2026 Models) ---
  { id: 'groq:openai/gpt-oss-120b', label: 'Groq • GPT-OSS 120B (500 tok/s • 1K/day)' },
  { id: 'groq:qwen/qwen3.8-27b', label: 'Groq • Qwen 3.8 27B (Vision + Reasoning)' },
  { id: 'groq:openai/gpt-oss-20b', label: 'Groq • GPT-OSS 20B (1,000 tok/s • Fast)' },
  { id: 'groq:openai/gpt-oss-safeguard-20b', label: 'Groq • GPT-OSS Safeguard 20B' },
  // --- Cloudflare Workers AI ---
  { id: '@cf/google/gemma-4-26b-a4b-it', label: 'Cloudflare • Gemma 4 26B' },
] as const;

export const IMAGE_MODELS = [
  { id: 'auto', label: '✨ Auto (Smart Fallback • Best Free Quality)' },

  // --- Cloudflare Workers AI (Low → Ultra with Neuron Cost) ---
  { id: '@cf/black-forest-labs/flux-1-schnell', label: 'CF • Low: FLUX.1 Schnell (~58 N | ~170/day)' },
  { id: '@cf/bytedance/stable-diffusion-xl-lightning', label: 'CF • Low: SDXL Lightning (~80 N)' },
  { id: '@cf/black-forest-labs/flux-2-klein-4b', label: 'CF • Med: FLUX.2 Klein 4B (~150 N + Ref)' },
  { id: '@cf/leonardo/phoenix-1.0', label: 'CF • Med: Leonardo Phoenix 1.0 (~250 N)' },
  { id: '@cf/black-forest-labs/flux-2-klein-9b', label: 'CF • High: FLUX.2 Klein 9B (~450 N + Ref)' },
  { id: '@cf/leonardo/lucid-origin', label: 'CF • High: Leonardo Lucid Origin (~5,820 N)' },
  { id: '@cf/black-forest-labs/flux-2-dev', label: 'CF • Ultra: FLUX.2 Dev Pro (~3,000 N + Ref)' },

  // --- Pollinations.ai (Low → Ultra with Pollen Cost) ---
  { id: 'pollinations:flux', label: 'Pollinations • Fast: FLUX (~0.002 Pollen)' },
  { id: 'pollinations:zimage', label: 'Pollinations • Med: Z-Image (~0.004 Pollen)' },
  { id: 'pollinations:seedream', label: 'Pollinations • High: Seedream (~0.03 Pollen)' },
  { id: 'pollinations:gptimage', label: 'Pollinations • High: GPT Image (~0.04 Pollen)' },
  { id: 'pollinations:nanobanana', label: 'Pollinations • Ultra: Nano Banana (~0.04 Pollen)' },

  // --- Google Native (Billing Tier) ---
  { id: 'gemini-nano-banana-2.1', label: 'Google • Ultra: Nano Banana 2.1 (Billing)' },
  { id: 'gemini-3-pro-image', label: 'Google • Ultra: Nano Banana Pro (Billing)' },
  { id: 'imagen-4.0-generate-001', label: 'Google • Ultra: Imagen 4 (Billing)' },
] as const;

export const FLOW_MODELS = [
  { id: 'auto', label: '✨ Auto (Omni → Flow Motion Storyboard)' },
  { id: 'gemini-omni-1.2-flash', label: 'Google Gemini Omni 1.2 Flash (Audio + Video)' },
  { id: 'flow-storyboard', label: 'Flow Motion Storyboard (Free Unlimited)' },
] as const;

export const REALISM_MODES: Array<{ value: RealismStyle; label: string }> = [
  { value: 'candid', label: '100% Real Life Candid (Zero AI Look)' },
  { value: 'photo', label: 'DSLR Natural Portrait' },
  { value: 'cinematic', label: 'Cinema 35mm Film' },
  { value: '3d', label: '3D Octane Studio' },
  { value: 'anime', label: 'Anime Film' },
  { value: 'art', label: 'Fine Art' },
  { value: 'none', label: 'Exact Raw Prompt' },
];

export const CAMERA_PRESETS: Array<{ value: string; label: string }> = [
  { value: 'auto', label: 'Auto Lens' },
  { value: 'portrait85', label: '85mm f/1.4 Portrait' },
  { value: 'street35', label: '35mm Street' },
  { value: 'golden', label: 'Golden Hour' },
  { value: 'studio', label: 'Studio Softbox' },
  { value: 'neon', label: 'Night Neon' },
  { value: 'drone', label: 'Drone Aerial' },
  { value: 'macro', label: 'Macro Close-up' },
];

export const ASPECT_RATIOS: Array<{ value: AspectRatio; label: string }> = [
  { value: '1:1', label: '1:1 Square' },
  { value: '16:9', label: '16:9 Wide' },
  { value: '9:16', label: '9:16 Reels' },
  { value: '4:3', label: '4:3 Classic' },
  { value: '3:4', label: '3:4 Portrait' },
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

  const res = await fetch(RESOLVED_API_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action, payload }),
    signal,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed.');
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

export async function fetchUsageSnapshot(apiKey: string): Promise<{
  pollinationsBalance: number | null;
  openrouterRemainingReq: number | null;
  openrouterLimitReq: number | null;
}> {
  return callSecureBackend('usageSnapshot', {}, undefined, apiKey);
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
  seed?: number;
  signal?: AbortSignal;
  onChunk: (fullText: string) => void;
}): Promise<{ text: string; images?: ImageAttachment[]; seed?: number; modelUsed?: string; usage?: UsageUpdate }> {
  const contents = params.history.filter((m) => !m.isError).map((msg) => {
    const parts: Part[] = [];
    if (msg.text) parts.push({ text: msg.text });
    if (msg.images?.length) msg.images.forEach((img) => parts.push({ inlineData: { mimeType: img.mimeType, data: img.data } }));
    return { role: msg.role, parts };
  });

  const currentParts: Part[] = [];
  if (params.attachments?.length) params.attachments.forEach((img) => currentParts.push({ inlineData: { mimeType: img.mimeType, data: img.data } }));
  currentParts.push({ text: params.prompt });
  contents.push({ role: 'user', parts: currentParts });

  const sys = params.systemInstruction || BUILTIN_GEMS[0].systemInstruction;

  try {
    const res = await callSecureBackend<{
      text: string;
      images?: ImageAttachment[];
      seed?: number;
      modelUsed?: string;
      usage?: UsageUpdate;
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
  seed?: number;
  strictLock?: boolean;
  signal?: AbortSignal;
}): Promise<{ text: string; images: ImageAttachment[]; seed?: number; modelUsed?: string; usage?: UsageUpdate }> {
  const parts: Part[] = [];
  if (params.attachments?.length) {
    if (params.strictLock) parts.push({ text: 'STRICT REFERENCE LOCK: Preserve exact face, outfit, colors, and details from attached reference image(s).' });
    params.attachments.forEach((img) => parts.push({ inlineData: { mimeType: img.mimeType, data: img.data } }));
  }
  parts.push({ text: params.prompt });

  try {
    return await callSecureBackend<{
      text: string;
      images: ImageAttachment[];
      seed?: number;
      modelUsed?: string;
      usage?: UsageUpdate;
    }>(
      'chatImage',
      {
        model: params.model,
        parts,
        aspectRatio: params.aspectRatio,
        resolutionTier: params.resolutionTier,
        realismMode: params.realismMode,
        cameraPreset: params.cameraPreset,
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
  seed?: number;
  strictLockAll?: boolean;
  refineSourceImage?: ImageAttachment;
  refineInstruction?: string;
}): Promise<{ text: string; images: ImageAttachment[]; promptSummary: string; seed?: number; modelUsed?: string; usage?: UsageUpdate }> {
  const parts: Part[] = [];
  let hasLockedItem = Boolean(params.strictLockAll);

  if (params.refineSourceImage && params.refineInstruction) {
    hasLockedItem = true;
    parts.push({ text: `Edit image 0 strictly preserving exact identity and layout while applying: "${params.refineInstruction}".` });
    parts.push({ inlineData: { mimeType: params.refineSourceImage.mimeType, data: params.refineSourceImage.data } });
  } else {
    parts.push({ text: 'Synthesize ONE cohesive ultra-realistic image seamlessly combining the SUBJECT, SCENE, and STYLE references below.' });
    let imgCounter = 0;
    const appendGroup = (label: string, items: WhiskCardItem[]) => {
      items.forEach((item, idx) => {
        if (item.locked) hasLockedItem = true;
        const lockNote = item.locked || params.strictLockAll ? ` [STRICT LOCK — keep exact face/identity/details from image ${imgCounter}]` : '';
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

  let result: { text: string; images: ImageAttachment[]; seed?: number; modelUsed?: string; usage?: UsageUpdate };
  try {
    result = await callSecureBackend<{
      text: string;
      images: ImageAttachment[];
      seed?: number;
      modelUsed?: string;
      usage?: UsageUpdate;
    }>(
      'whisk',
      {
        model: params.model,
        parts,
        aspectRatio: params.aspectRatio,
        resolutionTier: params.resolutionTier,
        realismMode: params.realismMode,
        cameraPreset: params.cameraPreset,
        seed: params.seed,
        strictLock: hasLockedItem,
        negativePrompt: params.negativePrompt,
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
  usage?: UsageUpdate;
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
