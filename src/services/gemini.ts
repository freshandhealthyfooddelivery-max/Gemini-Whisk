import { GoogleGenAI, Part } from '@google/genai';
import { getFirebaseIdToken } from '../lib/firebase';
import {
  AspectRatio,
  ChatMessage,
  GemId,
  ImageAttachment,
  WhiskCardItem,
} from '../types';

export const CHAT_MODELS = [
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Fast)' },
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (Smart)' },
] as const;

export const IMAGE_MODELS = [
  { id: 'flux-2-klein-4b', label: 'FLUX.2 Fast • Free (1s)' },
  { id: 'flux-2-klein-9b', label: 'FLUX.2 Studio • Free (HD)' },
  { id: 'gemini-nano-banana-2.1', label: 'Nano Banana 2.1 (Auto Fallback)' },
] as const;

export const GEM_PERSONAS: Record<
  GemId,
  { name: string; badge: string; systemInstruction: string }
> = {
  default: {
    name: 'Gemini Default',
    badge: 'General',
    systemInstruction:
      'You are a helpful, fast, accurate AI assistant created in Gemini Whisk Studio by NAHIM.',
  },
  coding: {
    name: 'Code Architect',
    badge: 'Coding',
    systemInstruction:
      'You are an expert software engineer. Provide clean, bug-free, production-ready code with concise explanations.',
  },
  writer: {
    name: 'Creative Writer',
    badge: 'Writing',
    systemInstruction:
      'You are a creative writer and storyteller. Write engaging, expressive, polished content.',
  },
  translator: {
    name: 'Bangla ↔ English Pro',
    badge: 'Translate',
    systemInstruction:
      'You are an expert bilingual translator fluent in natural Bengali and English. Translate accurately while preserving tone.',
  },
  prompt_pro: {
    name: 'Image Prompt Pro',
    badge: 'Prompts',
    systemInstruction:
      'You are an AI art director. Turn short user ideas into detailed, vivid image generation prompts.',
  },
};

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
export const isBackendConfigured = Boolean(API_BASE_URL);

async function callSecureBackend<T>(
  action: string,
  payload: unknown,
  signal?: AbortSignal
): Promise<T> {
  const token = await getFirebaseIdToken();
  const res = await fetch(`${API_BASE_URL}/api/gemini`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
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
  return new GoogleGenAI({
    apiKey: cleanKey,
    httpOptions: { apiVersion: 'v1beta' },
  });
}

function extractImagesFromParts(parts: Part[] = []): ImageAttachment[] {
  return parts
    .filter((p) => p.inlineData?.data)
    .map((part) => {
      const mimeType = part.inlineData!.mimeType || 'image/png';
      return {
        mimeType,
        data: part.inlineData!.data!,
        previewUrl: `data:${mimeType};base64,${part.inlineData!.data}`,
      };
    });
}

export async function streamGeminiChat(params: {
  apiKey: string;
  model: string;
  history: ChatMessage[];
  prompt: string;
  attachments?: ImageAttachment[];
  gemId?: GemId;
  signal?: AbortSignal;
  onChunk: (fullText: string) => void;
}): Promise<string> {
  const contents = params.history
    .filter((m) => !m.isError)
    .map((msg) => {
      const parts: Part[] = [];
      if (msg.text) parts.push({ text: msg.text });
      if (msg.images?.length) {
        for (const img of msg.images) {
          parts.push({ inlineData: { mimeType: img.mimeType, data: img.data } });
        }
      }
      return { role: msg.role, parts };
    });

  const currentParts: Part[] = [];
  if (params.attachments?.length) {
    for (const img of params.attachments) {
      currentParts.push({ inlineData: { mimeType: img.mimeType, data: img.data } });
    }
  }
  currentParts.push({ text: params.prompt });
  contents.push({ role: 'user', parts: currentParts });

  const systemInstruction = GEM_PERSONAS[params.gemId || 'default'].systemInstruction;

  if (API_BASE_URL) {
    const res = await callSecureBackend<{ text: string }>(
      'chat',
      { model: params.model, contents, systemInstruction },
      params.signal
    );
    params.onChunk(res.text);
    return res.text;
  }

  const ai = getDirectClient(params.apiKey);
  const stream = await ai.models.generateContentStream({
    model: params.model,
    contents,
    config: { systemInstruction },
  });
  let accumulated = '';
  for await (const chunk of stream) {
    if (params.signal?.aborted) break;
    if (chunk.text) {
      accumulated += chunk.text;
      params.onChunk(accumulated);
    }
  }
  return accumulated || 'No response returned.';
}

export async function generateChatImage(params: {
  apiKey: string;
  model: string;
  prompt: string;
  attachments?: ImageAttachment[];
  aspectRatio: AspectRatio;
  seed?: number;
  strictLock?: boolean;
  signal?: AbortSignal;
}): Promise<{ text: string; images: ImageAttachment[]; seed?: number }> {
  const parts: Part[] = [];
  if (params.attachments?.length) {
    if (params.strictLock) {
      parts.push({
        text: 'STRICT REFERENCE LOCK: Preserve the exact identity, appearance, colors, and structure of the attached reference image(s).',
      });
    }
    for (const img of params.attachments) {
      parts.push({ inlineData: { mimeType: img.mimeType, data: img.data } });
    }
  }
  parts.push({ text: params.prompt });

  if (API_BASE_URL) {
    return callSecureBackend<{ text: string; images: ImageAttachment[]; seed?: number }>(
      'chatImage',
      {
        model: params.model,
        parts,
        aspectRatio: params.aspectRatio,
        seed: params.seed,
        strictLock: params.strictLock,
      },
      params.signal
    );
  }

  const ai = getDirectClient(params.apiKey);
  const response = await ai.models.generateContent({
    model: params.model,
    contents: [{ role: 'user', parts }],
    config: {
      responseModalities: ['TEXT', 'IMAGE'],
      imageConfig: { aspectRatio: params.aspectRatio, imageSize: '1K' },
    },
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
    scene: 'Describe the setting, background, lighting, and atmosphere in 1 concise phrase.',
    style: 'Describe the artistic medium, palette, and rendering style in 1 concise phrase.',
  }[params.category];

  if (API_BASE_URL) {
    const res = await callSecureBackend<{ text: string }>('describe', {
      image: params.image,
      guidance,
    });
    return res.text;
  }

  const ai = getDirectClient(params.apiKey);
  const response = await ai.models.generateContent({
    model: 'gemini-3.5-flash-lite',
    contents: [
      {
        role: 'user',
        parts: [
          { inlineData: { mimeType: params.image.mimeType, data: params.image.data } },
          { text: guidance },
        ],
      },
    ],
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
  seed?: number;
  strictLockAll?: boolean;
  refineSourceImage?: ImageAttachment;
  refineInstruction?: string;
}): Promise<{
  text: string;
  images: ImageAttachment[];
  promptSummary: string;
  seed?: number;
}> {
  const parts: Part[] = [];
  let hasLockedItem = Boolean(params.strictLockAll);

  if (params.refineSourceImage && params.refineInstruction) {
    hasLockedItem = true;
    parts.push({
      text: `Edit and refine image 0 strictly preserving its exact subject identity, face, and layout while applying this change: "${params.refineInstruction}".`,
    });
    parts.push({
      inlineData: {
        mimeType: params.refineSourceImage.mimeType,
        data: params.refineSourceImage.data,
      },
    });
  } else {
    parts.push({
      text: 'Synthesize ONE cohesive high-quality image combining the SUBJECT, SCENE, and STYLE references below.',
    });

    let imgCounter = 0;
    const appendGroup = (label: string, items: WhiskCardItem[]) => {
      items.forEach((item, idx) => {
        if (item.locked) hasLockedItem = true;
        const lockNote =
          item.locked || params.strictLockAll
            ? ` [STRICT LOCK ON — keep exact identity/details from image ${imgCounter} unchanged]`
            : '';
        if (item.image) {
          parts.push({
            text: item.text
              ? `[${label.toUpperCase()} #${idx + 1} | image ${imgCounter}]${lockNote}: ${item.text}`
              : `[${label.toUpperCase()} #${idx + 1} | image ${imgCounter}]${lockNote}: Match attached reference image ${imgCounter}.`,
          });
          parts.push({
            inlineData: { mimeType: item.image.mimeType, data: item.image.data },
          });
          imgCounter++;
        } else if (item.text) {
          parts.push({
            text: `[${label.toUpperCase()} #${idx + 1}]${lockNote}: ${item.text}`,
          });
        }
      });
    };

    appendGroup('Subject', params.subjects);
    appendGroup('Scene', params.scenes);
    appendGroup('Style', params.styles);

    if (params.extraPrompt.trim()) {
      parts.push({ text: `[ADDITIONAL DIRECTION]: ${params.extraPrompt.trim()}` });
    }
  }

  let result: { text: string; images: ImageAttachment[]; seed?: number };
  if (API_BASE_URL) {
    result = await callSecureBackend<{
      text: string;
      images: ImageAttachment[];
      seed?: number;
    }>('whisk', {
      model: params.model,
      parts,
      aspectRatio: params.aspectRatio,
      seed: params.seed,
      strictLock: hasLockedItem,
      negativePrompt: params.negativePrompt,
    });
  } else {
    const ai = getDirectClient(params.apiKey);
    const response = await ai.models.generateContent({
      model: params.model,
      contents: [{ role: 'user', parts }],
      config: {
        responseModalities: ['TEXT', 'IMAGE'],
        imageConfig: { aspectRatio: params.aspectRatio, imageSize: '1K' },
      },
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

  return {
    ...result,
    promptSummary: params.refineInstruction || summaryParts.join(' • ') || 'Whisk Remix',
  };
      }
