import { GoogleGenAI, Part } from '@google/genai';
import { getFirebaseIdToken } from '../lib/firebase';
import {
  AspectRatio,
  ChatMessage,
  ImageAttachment,
  WhiskCardItem,
} from '../types';

export const CHAT_MODELS = [
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Fast)' },
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (Reasoning)' },
] as const;

export const IMAGE_MODELS = [
  { id: 'gemini-nano-banana-2.1', label: 'Nano Banana 2.1 (Recommended)' },
  { id: 'gemini-3.1-flash-lite-image', label: 'Nano Banana 2 Lite (Fast)' },
  { id: 'gemini-3-pro-image', label: 'Nano Banana Pro (Studio)' },
] as const;

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
export const isBackendConfigured = Boolean(API_BASE_URL);

async function callSecureBackend<T>(action: string, payload: unknown): Promise<T> {
  const token = await getFirebaseIdToken();
  const res = await fetch(`${API_BASE_URL}/api/gemini`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ action, payload }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Backend request failed.');
  }
  return data as T;
}

function getDirectClient(apiKey: string) {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error('Missing Gemini API key. Open Settings to enter your API key.');
  }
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

  if (API_BASE_URL) {
    const res = await callSecureBackend<{ text: string }>('chat', {
      model: params.model,
      contents,
    });
    params.onChunk(res.text);
    return res.text;
  }

  const ai = getDirectClient(params.apiKey);
  const stream = await ai.models.generateContentStream({
    model: params.model,
    contents,
  });
  let accumulated = '';
  for await (const chunk of stream) {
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
}): Promise<{ text: string; images: ImageAttachment[] }> {
  const parts: Part[] = [];
  if (params.attachments?.length) {
    for (const img of params.attachments) {
      parts.push({ inlineData: { mimeType: img.mimeType, data: img.data } });
    }
  }
  parts.push({ text: params.prompt });

  if (API_BASE_URL) {
    return callSecureBackend<{ text: string; images: ImageAttachment[] }>(
      'chatImage',
      { model: params.model, parts, aspectRatio: params.aspectRatio }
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
  return { text, images };
}

export async function describeReferenceImage(params: {
  apiKey: string;
  image: ImageAttachment;
  category: 'subject' | 'scene' | 'style';
}): Promise<string> {
  const guidance = {
    subject: 'Describe the main subject (appearance, colors, key traits) in 1 concise visual phrase.',
    scene: 'Describe the setting, lighting, and atmosphere in 1 concise visual phrase.',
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
  aspectRatio: AspectRatio;
  refineSourceImage?: ImageAttachment;
  refineInstruction?: string;
}): Promise<{ text: string; images: ImageAttachment[]; promptSummary: string }> {
  const parts: Part[] = [];

  if (params.refineSourceImage && params.refineInstruction) {
    parts.push({
      text: `Edit and refine the following generated image according to: "${params.refineInstruction}". Preserve the existing subject, scene, and style unless asked to change them.`,
    });
    parts.push({
      inlineData: {
        mimeType: params.refineSourceImage.mimeType,
        data: params.refineSourceImage.data,
      },
    });
  } else {
    parts.push({
      text: 'You are Whisk Studio powered by Gemini. Synthesize one cohesive high-quality image combining the SUBJECT, SCENE, and STYLE references below.',
    });

    const appendGroup = (label: string, items: WhiskCardItem[]) => {
      items.forEach((item, idx) => {
        parts.push({
          text: item.text
            ? `[${label.toUpperCase()} #${idx + 1}]: ${item.text}`
            : `[${label.toUpperCase()} #${idx + 1}]: Use attached reference image.`,
        });
        if (item.image) {
          parts.push({
            inlineData: { mimeType: item.image.mimeType, data: item.image.data },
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

  let result: { text: string; images: ImageAttachment[] };
  if (API_BASE_URL) {
    result = await callSecureBackend<{ text: string; images: ImageAttachment[] }>(
      'whisk',
      { model: params.model, parts, aspectRatio: params.aspectRatio }
    );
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
    result = { text, images };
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
