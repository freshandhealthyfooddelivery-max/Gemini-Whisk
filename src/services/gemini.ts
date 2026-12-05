import { GoogleGenAI, Part } from '@google/genai';
import { getFirebaseIdToken } from '../lib/firebase';
import {
  AspectRatio,
  ChatMessage,
  CompanyTierGroup,
  CustomApiProvider,
  CustomGem,
  FlowCameraMotion,
  IdentityLockMode,
  ImageAttachment,
  ProCameraOptions,
  RealismStyle,
  ResolutionTier,
  WhiskCardItem,
} from '../types';

const CUSTOM_APIS_STORAGE_KEY = 'triflow_custom_apis';

export function getCustomApis(): CustomApiProvider[] {
  try {
    const raw = localStorage.getItem(CUSTOM_APIS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as CustomApiProvider[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomApis(apis: CustomApiProvider[]) {
  try {
    localStorage.setItem(CUSTOM_APIS_STORAGE_KEY, JSON.stringify(apis));
  } catch {
    // ignore
  }
}

export const STATIC_MODEL_COMPANIES: CompanyTierGroup[] = [
  {
    companyId: 'openrouter',
    companyName: 'OpenRouter',
    limitBadge: '50 req/day • 20/min',
    kind: 'Chat & Vision',
    models: [
      { id: 'auto:company:openrouter', label: '✨ Auto (Only OpenRouter)', group: 'chat', costLabel: 'Smart Free' },
      { id: 'openrouter:openrouter/free', label: 'OpenRouter Auto Free', group: 'chat', costLabel: '1 req / ~2K tok' },
      { id: 'openrouter:google/gemma-4-31b-it:free', label: 'Gemma 4 31B (Free)', group: 'chat', costLabel: '1 req' },
      { id: 'openrouter:nvidia/nemotron-3-super:free', label: 'Nemotron 3 Super (Free)', group: 'chat', costLabel: '1 req' },
      { id: 'openrouter:qwen/qwen3-coder:free', label: 'Qwen 3 Coder (Free)', group: 'chat', costLabel: '1 req' },
    ],
  },
  {
    companyId: 'ovh',
    companyName: 'OVHcloud AI',
    limitBadge: '~400 req/day • 12/min',
    kind: 'Chat & Vision',
    models: [
      { id: 'auto:company:ovh', label: '✨ Auto (Only OVHcloud)', group: 'chat', costLabel: 'Smart Free' },
      { id: 'ovh:Meta-Llama-3_3-70B-Instruct', label: 'Llama 3.3 70B Instruct', group: 'chat', costLabel: '1 req • Free' },
      { id: 'ovh:Qwen2.5-VL-72B-Instruct', label: 'Qwen 2.5 VL 72B (Vision)', group: 'chat', costLabel: '1 req • Free' },
      { id: 'ovh:Qwen2.5-Coder-32B-Instruct', label: 'Qwen 2.5 Coder 32B', group: 'chat', costLabel: '1 req • Free' },
      { id: 'ovh:DeepSeek-R1-Distill-Llama-70B', label: 'DeepSeek R1 Llama 70B', group: 'chat', costLabel: '1 req • Free' },
    ],
  },
  {
    companyId: 'groq',
    companyName: 'Groq LPU',
    limitBadge: '1,000 req/day • 200K tok/day',
    kind: 'Chat & Vision',
    models: [
      { id: 'auto:company:groq', label: '✨ Auto (Only Groq)', group: 'chat', costLabel: 'Ultra Fast' },
      { id: 'groq:openai/gpt-oss-120b', label: 'GPT-OSS 120B (500 tok/s)', group: 'chat', costLabel: '~1.5K tok/msg' },
      { id: 'groq:qwen/qwen3.8-27b', label: 'Qwen 3.8 27B (Vision)', group: 'chat', costLabel: '~1.5K tok/msg' },
      { id: 'groq:openai/gpt-oss-20b', label: 'GPT-OSS 20B (1,000 tok/s)', group: 'chat', costLabel: '~1K tok/msg' },
      { id: 'groq:openai/gpt-oss-safeguard-20b', label: 'GPT-OSS Safeguard 20B', group: 'chat', costLabel: '~1K tok/msg' },
    ],
  },
  {
    companyId: 'google',
    companyName: 'Google Gemini',
    limitBadge: '1,500 chat/day • Img Billing',
    kind: 'Chat + Image',
    models: [
      { id: 'auto:company:google:chat', label: '✨ Auto (Only Google Chat)', group: 'chat', costLabel: 'Smart Free' },
      { id: 'auto:company:google:image', label: '✨ Auto (Only Google Image)', group: 'image', costLabel: 'Smart Img', supportsLock: true },
      { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Chat)', group: 'chat', costLabel: '~1K tok/msg' },
      { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (Coding)', group: 'chat', costLabel: '~1.5K tok/msg' },
      { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', group: 'chat', costLabel: '~800 tok/msg' },
      { id: 'gemini-nano-banana-2.1', label: 'Nano Banana 2.1 (Img)', group: 'image', costLabel: '$0.034/img', supportsLock: true },
      { id: 'gemini-3-pro-image', label: 'Nano Banana Pro (Img)', group: 'image', costLabel: '$0.134/img', supportsLock: true },
      { id: 'imagen-4.0-generate-001', label: 'Imagen 4 (Img)', group: 'image', costLabel: '$0.04/img' },
    ],
  },
  {
    companyId: 'cloudflare',
    companyName: 'Cloudflare Workers AI',
    limitBadge: '10,000 Neurons/day • Private',
    kind: 'Chat + Image',
    models: [
      { id: 'auto:company:cloudflare:image', label: '✨ Auto (Only Cloudflare Image)', group: 'image', costLabel: 'Smart Free', supportsLock: true },
      { id: 'auto:company:cloudflare:chat', label: '✨ Auto (Only Cloudflare Chat)', group: 'chat', costLabel: 'Smart Free' },
      { id: '@cf/black-forest-labs/flux-1-schnell', label: 'FLUX.1 Schnell (Fast)', group: 'image', costLabel: '~58 N (~170/day)' },
      { id: '@cf/black-forest-labs/flux-2-klein-4b', label: 'FLUX.2 Klein 4B', group: 'image', costLabel: '~150 N • +Lock', supportsLock: true },
      { id: '@cf/leonardo/phoenix-1.0', label: 'Leonardo Phoenix 1.0', group: 'image', costLabel: '~250 N' },
      { id: '@cf/black-forest-labs/flux-2-klein-9b', label: 'FLUX.2 Klein 9B', group: 'image', costLabel: '~450 N • +Lock', supportsLock: true },
      { id: '@cf/black-forest-labs/flux-2-dev', label: 'FLUX.2 Dev Pro (Ultra)', group: 'image', costLabel: '~3,000 N • +Lock', supportsLock: true },
      { id: '@cf/leonardo/lucid-origin', label: 'Leonardo Lucid Origin', group: 'image', costLabel: '~5,820 N' },
      { id: '@cf/google/gemma-4-26b-a4b-it', label: 'Gemma 4 26B (Chat)', group: 'chat', costLabel: '~15 N/msg' },
    ],
  },
  {
    companyId: 'pollinations',
    companyName: 'Pollinations.ai',
    limitBadge: 'Pollen Refill • Private Mode',
    kind: 'Image Studio',
    models: [
      { id: 'auto:company:pollinations', label: '✨ Auto (Only Pollinations)', group: 'image', costLabel: 'Smart Img', supportsLock: true },
      { id: 'pollinations:flux', label: 'FLUX Schnell', group: 'image', costLabel: '~0.002 Pollen' },
      { id: 'pollinations:zimage', label: 'Z-Image Turbo', group: 'image', costLabel: '~0.004 Pollen' },
      { id: 'pollinations:klein', label: 'FLUX.2 Klein', group: 'image', costLabel: '~0.01 Pollen • +Lock', supportsLock: true },
      { id: 'pollinations:seedream', label: 'Seedream Photo', group: 'image', costLabel: '~0.03 Pollen • +Lock', supportsLock: true },
      { id: 'pollinations:kontext', label: 'FLUX.1 Kontext', group: 'image', costLabel: '~0.03 Pollen • +Lock', supportsLock: true },
      { id: 'pollinations:gptimage', label: 'GPT Image', group: 'image', costLabel: '~0.04 Pollen • +Lock', supportsLock: true },
      { id: 'pollinations:nanobanana', label: 'Nano Banana', group: 'image', costLabel: '~0.04 Pollen • +Lock', supportsLock: true },
    ],
  },
  {
    companyId: 'horde',
    companyName: 'AI Horde',
    limitBadge: 'Unlimited Free • Queue 10-40s',
    kind: 'Image Studio',
    models: [
      { id: 'auto:company:horde', label: '✨ Auto (Only AI Horde)', group: 'image', costLabel: '0 Cost • Free' },
      { id: 'horde:FLUX.1-Schnell fp8', label: 'FLUX.1 Schnell fp8', group: 'image', costLabel: '0 Cost • Free' },
      { id: 'horde:Juggernaut XL', label: 'Juggernaut XL (Real)', group: 'image', costLabel: '0 Cost • Free' },
      { id: "horde:ICBINP - I Can't Believe It's Not Photography", label: 'ICBINP Photoreal', group: 'image', costLabel: '0 Cost • Free' },
      { id: 'horde:AlbedoBase XL (SDXL)', label: 'AlbedoBase XL', group: 'image', costLabel: '0 Cost • Free' },
    ],
  },
];

export function getModelCompanies(): CompanyTierGroup[] {
  const customApis = getCustomApis().filter((a) => a.enabled);
  if (customApis.length === 0) return STATIC_MODEL_COMPANIES;

  const hasCustomText = customApis.some((a) => a.kind === 'text');
  const hasCustomImg = customApis.some((a) => a.kind === 'image');

  const customGroup: CompanyTierGroup = {
    companyId: 'custom',
    companyName: 'Custom Plug-in APIs',
    limitBadge: `${customApis.length} Active`,
    kind: 'Custom API',
    models: [
      ...(hasCustomText
        ? [{ id: 'auto:company:custom:text', label: '✨ Auto (Only Custom Chat)', group: 'chat' as const, costLabel: 'Smart Custom' }]
        : []),
      ...(hasCustomImg
        ? [{ id: 'auto:company:custom:image', label: '✨ Auto (Only Custom Image)', group: 'image' as const, costLabel: 'Smart Custom' }]
        : []),
      ...customApis.map((api) => ({
        id: `custom:${api.kind}:${api.id}`,
        label: `${api.name} (${api.modelId})`,
        group: api.kind === 'image' ? ('image' as const) : ('chat' as const),
        costLabel: api.dailyLimitLabel || 'Custom Key',
      })),
    ],
  };

  return [...STATIC_MODEL_COMPANIES, customGroup];
}

export function isImageModelId(id: string): boolean {
  if (id.startsWith('custom:image:') || id === 'auto:company:custom:image') return true;
  return STATIC_MODEL_COMPANIES.some((c) => c.models.some((m) => m.id === id && m.group === 'image'));
}

export function getModelDisplayLabel(id: string): string {
  if (id === 'auto') return 'Auto (All Companies)';
  for (const company of getModelCompanies()) {
    const found = company.models.find((m) => m.id === id);
    if (found) return `${company.companyName} • ${found.label}`;
  }
  return id;
}

export const CHAT_MODELS = [
  { id: 'auto', label: '✨ Auto (All Companies)' },
  ...STATIC_MODEL_COMPANIES.flatMap((c) =>
    c.models
      .filter((m) => m.group === 'chat')
      .map((m) => ({ id: m.id, label: `${c.companyName} • ${m.label} (${m.costLabel})` }))
  ),
];

export const IMAGE_MODELS = [
  { id: 'auto', label: '✨ Auto (All Companies)' },
  ...STATIC_MODEL_COMPANIES.flatMap((c) =>
    c.models
      .filter((m) => m.group === 'image')
      .map((m) => ({ id: m.id, label: `${c.companyName} • ${m.label} (${m.costLabel})` }))
  ),
];

export const UNIFIED_MODELS = [
  { id: 'auto', label: '✨ Auto (Text, Image & Fallback)', group: 'auto' as const },
  ...STATIC_MODEL_COMPANIES.flatMap((c) =>
    c.models.map((m) => ({
      id: m.id,
      label: `${c.companyName} • ${m.label} (${m.costLabel})`,
      group: m.group,
    }))
  ),
];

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
  { value: 'off', label: '🔓 Lock OFF (Normal / Free)' },
  { value: 'body-and-face', label: '🔒 Keep Face & Body 100% (Change Dress/Pose)' },
  { value: 'face-custom-body', label: '✨ Lock Face Only (Edit Body/Skin Tone)' },
  { value: 'full-person', label: '🔒 Full Person + Dress Lock (Scene Only)' },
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
  payload: Record<string, unknown>,
  signal?: AbortSignal,
  personalApiKey?: string
): Promise<T> {
  const token = await getFirebaseIdToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (personalApiKey?.trim()) headers['X-Gemini-Key'] = personalApiKey.trim();

  const customApis = getCustomApis().filter((a) => a.enabled);
  const fullPayload = customApis.length > 0 ? { ...payload, customApis } : payload;

  const timeoutCtrl = new AbortController();
  const timeoutTimer = setTimeout(() => timeoutCtrl.abort(), 58000);
  const onExternalAbort = () => timeoutCtrl.abort();
  signal?.addEventListener('abort', onExternalAbort);

  let res: Response;
  try {
    res = await fetch(RESOLVED_API_ENDPOINT, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action, payload: fullPayload }),
      signal: timeoutCtrl.signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new Error('Request timed out or connection dropped. Switch to Auto or a faster model.');
  } finally {
    clearTimeout(timeoutTimer);
    signal?.removeEventListener('abort', onExternalAbort);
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

async function resolveHordeIfPending(
  res: {
    status?: string;
    hordeId?: string;
    text?: string;
    images?: ImageAttachment[];
    seed?: number;
    modelUsed?: string;
    fallbackNotes?: string;
  },
  signal?: AbortSignal,
  personalApiKey?: string
): Promise<{ text: string; images: ImageAttachment[]; seed?: number; modelUsed?: string }> {
  if (res.status !== 'pending_horde' || !res.hordeId) {
    return {
      text: res.text || 'Generated image:',
      images: res.images || [],
      seed: res.seed,
      modelUsed: res.modelUsed,
    };
  }

  for (let i = 0; i < 15; i++) {
    if (signal?.aborted) throw new Error('Generation stopped.');
    await new Promise((r) => setTimeout(r, 5000));
    const poll = await callSecureBackend<{
      status: 'processing' | 'completed';
      image?: ImageAttachment;
      modelUsed?: string;
    }>('hordeStatus', { hordeId: res.hordeId, modelUsed: res.modelUsed }, signal, personalApiKey);

    if (poll.status === 'completed' && poll.image) {
      return {
        text: `Generated with **${poll.modelUsed || res.modelUsed || 'AI Horde'}**`,
        images: [poll.image],
        seed: res.seed,
        modelUsed: poll.modelUsed || res.modelUsed,
      };
    }
  }
  const extra = res.fallbackNotes ? ` (${res.fallbackNotes})` : '';
  throw new Error(`AI Horde queue timed out.${extra}`);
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

function apiKeyAvailable(k: string) {
  return Boolean(k && k.trim().length > 0);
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
      status?: string;
      hordeId?: string;
      text: string;
      images?: ImageAttachment[];
      seed?: number;
      modelUsed?: string;
      fallbackNotes?: string;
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

    if (res.status === 'pending_horde') {
      params.onChunk('Generating via AI Horde free community queue...');
      return await resolveHordeIfPending(res, params.signal, params.apiKey);
    }

    params.onChunk(res.text);
    return res;
  } catch (err) {
    const isGoogleChoice =
      params.model === 'auto' ||
      params.model.startsWith('gemini-') ||
      params.model.startsWith('auto:company:google');
    if (!params.apiKey.trim() || !isGoogleChoice) {
      throw err;
    }
    const ai = getDirectClient(params.apiKey);
    const fallbackModel =
      params.model === 'auto' || params.model.startsWith('auto:company:google')
        ? 'gemini-4-hydrogen'
        : params.model;
    const stream = await ai.models.generateContentStream({
      model: fallbackModel,
      contents,
      config: { systemInstruction: sys },
    });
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
    const res = await callSecureBackend<{
      status?: string;
      hordeId?: string;
      text: string;
      images: ImageAttachment[];
      seed?: number;
      modelUsed?: string;
      fallbackNotes?: string;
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
    return await resolveHordeIfPending(res, params.signal, params.apiKey);
  } catch (err) {
    const isGoogleChoice =
      params.model === 'auto' ||
      params.model.startsWith('gemini-') ||
      params.model.startsWith('auto:company:google');
    if (!params.apiKey.trim() || !isGoogleChoice) {
      throw err;
    }
    const ai = getDirectClient(params.apiKey);
    const directModel =
      params.model === 'auto' || params.model.startsWith('auto:company:google')
        ? 'gemini-nano-banana-2.1'
        : params.model;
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
    if (!apiKeyAvailable(params.apiKey)) throw err;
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
    const rawRes = await callSecureBackend<{
      status?: string;
      hordeId?: string;
      text: string;
      images: ImageAttachment[];
      seed?: number;
      modelUsed?: string;
      fallbackNotes?: string;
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
    result = await resolveHordeIfPending(rawRes, undefined, params.apiKey);
  } catch (err) {
    const isGoogleChoice =
      params.model === 'auto' ||
      params.model.startsWith('gemini-') ||
      params.model.startsWith('auto:company:google');
    if (!params.apiKey.trim() || !isGoogleChoice) {
      throw err;
    }
    const ai = getDirectClient(params.apiKey);
    const directModel =
      params.model === 'auto' || params.model.startsWith('auto:company:google')
        ? 'gemini-nano-banana-2.1'
        : params.model;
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
