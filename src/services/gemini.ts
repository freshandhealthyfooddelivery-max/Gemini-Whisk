import { GoogleGenAI, Part } from '@google/genai';
import { getFirebaseIdToken } from '../lib/firebase';
import {
  AspectRatio, ChatMessage, CustomGem, ImageAttachment,
  RealismStyle, ResolutionTier, WhiskCardItem,
} from '../types';

export const CHAT_MODELS = [
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Fast)' },
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (Smart)' },
] as const;

export const IMAGE_MODELS = [
  { id: 'flux-2-dev', label: 'FLUX.2 Dev Pro • Ultra-Real (Free)' },
  { id: 'flux-2-klein-9b', label: 'FLUX.2 Studio 9B • HD (Free)' },
  { id: 'lucid-origin', label: 'Leonardo Lucid Origin • Photo (Free)' },
  { id: 'flux-2-klein-4b', label: 'FLUX.2 Turbo 4B • 1s (Free)' },
  { id: 'imagen-4.0-ultra-generate-001', label: 'Google Imagen 4 Ultra (Billing/Fallback)' },
  { id: 'imagen-4.0-generate-001', label: 'Google Imagen 4 (Billing/Fallback)' },
  { id: 'gemini-nano-banana-2.1', label: 'Nano Banana 2.1 (Auto Fallback)' },
] as const;

export const REALISM_MODES: Array<{ value: RealismStyle; label: string }> = [
  { value: 'photo', label: 'DSLR Ultra-Real' },
  { value: 'cinematic', label: 'Kling Cinematic' },
  { value: '3d', label: '3D Octane Studio' },
  { value: 'anime', label: 'Anime Film' },
  { value: 'art', label: 'Fine Art' },
  { value: 'none', label: 'Raw Prompt' },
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
  { id: 'default', name: 'Gemini Default', badge: 'General', systemInstruction: 'You are a helpful, fast, accurate AI assistant in Gemini Whisk Studio by NAHIM.' },
  { id: 'coding', name: 'Code Architect', badge: 'Coding', systemInstruction: 'You are an expert software engineer. Provide clean, bug-free code with concise explanations.' },
  { id: 'writer', name: 'Creative Writer', badge: 'Writing', systemInstruction: 'You are a creative writer and storyteller. Write engaging, expressive content.' },
  { id: 'translator', name: 'Bangla ↔ English Pro', badge: 'Translate', systemInstruction: 'You are an expert bilingual translator fluent in natural Bengali and English.' },
  { id: 'prompt_pro', name: 'Image Director Pro', badge: 'Prompts', systemInstruction: 'You are an AI art director turning short ideas into vivid photorealistic prompts.' },
];

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
export const isBackendConfigured = Boolean(API_BASE_URL);

async function callSecureBackend<T>(action: string, payload: unknown, signal?: AbortSignal): Promise<T> {
  const token = await getFirebaseIdToken();
  const res = await fetch(`${API_BASE_URL}/api/gemini`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action, payload }),
    signal,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Backend request failed.');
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
  if (API_BASE_URL) {
    const res = await callSecureBackend<{ text: string }>('enhance', { prompt });
    return res.text;
  }
  const ai = getDirectClient(apiKey);
  const res = await ai.models.generateContent({
    model: 'gemini-3.5-flash-lite',
    contents: [{ role: 'user', parts: [{ text: `Rewrite into one ultra-realistic English DSLR prompt (under 90 words): ${prompt}` }] }],
  });
  return res.text?.trim() || prompt;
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
}): Promise<{ text: string; images?: ImageAttachment[]; seed?: number }> {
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

  if (API_BASE_URL) {
    const res = await callSecureBackend<{ text: string; images?: ImageAttachment[]; seed?: number }>(
      'chat',
      {
        model: params.model, contents, systemInstruction: sys,
        imageModel: params.imageModel, aspectRatio: params.aspectRatio,
        resolutionTier: params.resolutionTier, realismMode: params.realismMode,
        cameraPreset: params.cameraPreset, seed: params.seed,
      },
      params.signal
    );
    params.onChunk(res.text);
    return res;
  }

  const ai = getDirectClient(params.apiKey);
  const stream = await ai.models.generateContentStream({ model: params.model, contents, config: { systemInstruction: sys } });
  let accumulated = '';
  for await (const chunk of stream) {
    if (params.signal?.aborted) break;
    if (chunk.text) {
      accumulated += chunk.text;
      params.onChunk(accumulated);
    }
  }
  return { text: accumulated || 'No response returned.' };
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
}): Promise<{ text: string; images: ImageAttachment[]; seed?: number }> {
  const parts: Part[] = [];
  if (params.attachments?.length) {
    if (params.strictLock) parts.push({ text: 'STRICT REFERENCE LOCK: Preserve exact face, outfit, colors, and details from attached reference image(s).' });
    params.attachments.forEach((img) => parts.push({ inlineData: { mimeType: img.mimeType, data: img.data } }));
  }
  parts.push({ text: params.prompt });

  if (API_BASE_URL) {
    return callSecureBackend<{ text: string; images: ImageAttachment[]; seed?: number }>(
      'chatImage',
      {
        model: params.model, parts, aspectRatio: params.aspectRatio,
        resolutionTier: params.resolutionTier, realismMode: params.realismMode,
        cameraPreset: params.cameraPreset, seed: params.seed, strictLock: params.strictLock,
      },
      params.signal
    );
  }

  const ai = getDirectClient(params.apiKey);
  const response = await ai.models.generateContent({
    model: params.model,
    contents: [{ role: 'user', parts }],
    config: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: params.aspectRatio, imageSize: '1K' } },
  });
  const responseParts = response.candidates?.[0]?.content?.parts ?? [];
  const images = extractImagesFromParts(responseParts);
  const text = responseParts.filter((p) => p.text).map((p) => p.text).join('\n').trim();
  if (!images.length) throw new Error(text || 'No image returned.');
  return { text, images, seed: params.seed };
}

export async function describeReferenceImage(params: {
  apiKey: string;
  image: ImageAttachment;
  category: 'subject' | 'scene' | 'style';
}): Promise<string> {
  const guidance = {
    subject: 'Describe the main subject (appearance, colors, clothing, key traits) in 1 concise phrase.',
    scene: 'Describe the setting, lighting, and atmosphere in 1 concise phrase.',
    style: 'Describe the artistic medium, palette, and style in 1 concise phrase.',
  }[params.category];

  if (API_BASE_URL) {
    const res = await callSecureBackend<{ text: string }>('describe', { image: params.image, guidance });
    return res.text;
  }
  const ai = getDirectClient(params.apiKey);
  const response = await ai.models.generateContent({
    model: 'gemini-3.5-flash-lite',
    contents: [{ role: 'user', parts: [{ inlineData: { mimeType: params.image.mimeType, data: params.image.data } }, { text: guidance }] }],
  });
  return response.text?.trim() || '';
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
}): Promise<{ text: string; images: ImageAttachment[]; promptSummary: string; seed?: number }> {
  const parts: Part[] = [];
  let hasLockedItem = Boolean(params.strictLockAll);

  if (params.refineSourceImage && params.refineInstruction) {
    hasLockedItem = true;
    parts.push({ text: `Edit image 0 strictly preserving exact identity and layout while applying: "${params.refineInstruction}".` });
    parts.push({ inlineData: { mimeType: params.refineSourceImage.mimeType, data: params.refineSourceImage.data } });
  } else {
    parts.push({ text: 'Synthesize ONE cohesive photorealistic high-quality image combining the SUBJECT, SCENE, and STYLE references below.' });
    let imgCounter = 0;
    const appendGroup = (label: string, items: WhiskCardItem[]) => {
      items.forEach((item, idx) => {
        if (item.locked) hasLockedItem = true;
        const lockNote = item.locked || params.strictLockAll ? ` [STRICT LOCK — keep exact identity/details from image ${imgCounter}]` : '';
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

  let result: { text: string; images: ImageAttachment[]; seed?: number };
  if (API_BASE_URL) {
    result = await callSecureBackend<{ text: string; images: ImageAttachment[]; seed?: number }>('whisk', {
      model: params.model, parts, aspectRatio: params.aspectRatio,
      resolutionTier: params.resolutionTier, realismMode: params.realismMode,
      cameraPreset: params.cameraPreset, seed: params.seed,
      strictLock: hasLockedItem, negativePrompt: params.negativePrompt,
    });
  } else {
    const ai = getDirectClient(params.apiKey);
    const response = await ai.models.generateContent({
      model: params.model,
      contents: [{ role: 'user', parts }],
      config: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: params.aspectRatio, imageSize: '1K' } },
    });
    const outParts = response.candidates?.[0]?.content?.parts ?? [];
    const images = extractImagesFromParts(outParts);
    const text = outParts.filter((p) => p.text).map((p) => p.text).join('\n').trim();
    if (!images.length) throw new Error(text || 'Whisk generation failed.');
    result = { text, images, seed: params.seed };
  }

  const summaryParts = [
    params.subjects.map((s) => s.text || 'Subject').join(' + '),
    params.scenes.map((s) => s.text || 'Scene').join(' + '),
    params.styles.map((s) => s.text || 'Style').join(' + '),
  ].filter(Boolean);

  return { ...result, promptSummary: params.refineInstruction || summaryParts.join(' • ') || 'Whisk Remix' };
  }
