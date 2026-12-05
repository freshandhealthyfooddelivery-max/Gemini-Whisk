import type { VercelRequest, VercelResponse } from '@vercel/node';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { GoogleGenAI, Part } from '@google/genai';

export const config = {
  maxDuration: 60,
};

interface CustomApiPayload {
  id: string;
  name: string;
  kind: 'text' | 'image';
  endpoint: string;
  apiKey: string;
  modelId: string;
  enabled: boolean;
}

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

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 18000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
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
  return Math.max(512, Math.min(1024, Math.round(n / 16) * 16));
}

function round64(n: number): number {
  return Math.max(512, Math.min(1024, Math.round(n / 64) * 64));
}

function aspectRatioToSize(ratio?: string): { width: number; height: number } {
  const maxEdge = 1024;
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
  if (rw === rh) return { width: maxEdge, height: maxEdge };
  if (rw > rh) return { width: maxEdge, height: round16((maxEdge * rh) / rw) };
  return { width: round16((maxEdge * rw) / rh), height: maxEdge };
}

function toPollinationsEditSize(width: number, height: number): string {
  if (width > height) return '1536x1024';
  if (height > width) return '1024x1536';
  return '1024x1024';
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
  bodyBuild?: string;
  skinTone?: string;
  resolutionTier?: string;
}

function buildFramingPrefix(shotFraming?: string): string {
  const frameMap: Record<string, string> = {
    fullbody: 'WIDE FULL-BODY HEAD-TO-TOE PHOTOGRAPH showing the entire person from head to feet and shoes standing with space around them (NOT cropped, NOT close-up)',
    three_quarter: 'THREE-QUARTER KNEE-UP PHOTOGRAPH showing the person from head down to knees',
    medium: 'HALF-BODY WAIST-UP PORTRAIT PHOTOGRAPH showing the person from waist up with arms, hands, and outfit clearly visible',
    closeup: 'CLOSE-UP PORTRAIT PHOTOGRAPH framing head and shoulders clearly',
    eyelevel: 'EYE-LEVEL CANDID PHOTOGRAPH',
    lowangle: 'LOW-ANGLE HERO PERSPECTIVE PHOTOGRAPH',
    ots: 'OVER-THE-SHOULDER CINEMATIC PERSPECTIVE',
    drone: 'AERIAL WIDE-ANGLE VIEW',
    auto: '',
  };
  return frameMap[shotFraming || 'auto'] || '';
}

function buildBodySkinDirective(bodyBuild?: string, skinTone?: string, lockMode?: string): string {
  if (lockMode === 'off') return '';
  const parts: string[] = [];

  if (lockMode === 'face-custom-body') {
    const bodyMap: Record<string, string> = {
      slim: 'slim, lean body build',
      athletic: 'fit, athletic, toned body build',
      muscular: 'well-built, muscular, broad-shouldered body build',
      chubby: 'healthy, fuller, softly rounded chubby body build',
      heavy: 'heavy, broad, plus-size body build',
      original: '',
    };
    if (bodyBuild && bodyMap[bodyBuild]) {
      parts.push(`Give the person a ${bodyMap[bodyBuild]} while keeping their exact face 100% unchanged`);
    }
  }

  const skinMap: Record<string, string> = {
    clear_glow: 'clean, clear, naturally healthy glowing skin while preserving exact facial identity and natural pores',
    fairer_bright: 'brighter, clearer, fairer skin complexion while preserving 100% of the exact facial features and identity',
    warm_tan: 'warm sunlit wheatish tan skin tone while keeping exact facial identity',
    deep_rich: 'deep rich natural skin tone while keeping exact facial identity',
    original: '',
  };
  if (skinTone && skinMap[skinTone]) parts.push(skinMap[skinTone]);

  return parts.join(', ');
}

function buildProPhotoSuffix(d: ProPhotoDirectives): string {
  const styleMap: Record<string, string> = {
    candid: 'raw unedited real-life photograph, authentic real human skin with subtle pores, real fabric folds, candid documentary realism, zero airbrushing, zero CGI sheen',
    photo: 'authentic unretouched DSLR photograph, natural human skin texture, realistic eye catchlights, genuine depth, NOT 3D render',
    cinematic: '35mm motion picture film still, subtle Kodak Vision3 grain, authentic depth of field, natural skin texture',
    anime: 'high-budget theatrical anime film still, crisp cel shading, expressive lighting',
    '3d': 'photorealistic 3D studio octane render, physically based materials',
    art: 'museum-grade fine art oil painting, expressive brushwork, rich canvas texture',
    none: '',
  };
  const bodyMap: Record<string, string> = {
    iphone16: 'captured on iPhone 16 Pro',
    sony_a7rv: 'shot on Sony A7R V full-frame camera',
    canon_r5: 'shot on Canon EOS R5',
    leica_m11: 'shot on Leica M11 rangefinder',
    arri_alexa: 'shot on ARRI Alexa 65 cinema camera',
    portra400: 'shot on Kodak Portra 400 film',
    auto: '',
  };
  const lensMap: Record<string, string> = {
    wide24: '24mm f/2.8 wide lens',
    street35: '35mm f/2.0 street lens',
    natural50: '50mm f/1.4 natural lens',
    portrait85: '85mm f/1.4 portrait lens, optical bokeh',
    tele135: '135mm f/1.8 telephoto lens',
    macro: '100mm f/2.8 macro lens',
    auto: '',
  };
  const lightMap: Record<string, string> = {
    daylight: 'natural daylight',
    golden: 'warm golden hour sunlight',
    overcast: 'soft diffused overcast shade',
    studio: 'studio softbox key light',
    chiaroscuro: 'dramatic low-key lighting',
    neon: 'night street neon glow',
    flash90s: 'candid direct flash',
    auto: '',
  };
  const colorMap: Record<string, string> = {
    warm_cine: 'warm cinematic color grade',
    cool_moody: 'cool moody color tones',
    kodak: 'warm Kodak film palette',
    bw_contrast: 'high-contrast black and white editorial photography',
    auto: '',
  };

  return [
    styleMap[d.realismMode || 'candid'] ?? styleMap.candid,
    bodyMap[d.cameraBody || 'auto'] ?? '',
    lensMap[d.cameraPreset || 'auto'] ?? '',
    lightMap[d.lightingPreset || 'auto'] ?? '',
    colorMap[d.colorGrade || 'auto'] ?? '',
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

function stripImagesFromOpenAIMessages(messages: Array<{ role: string; content: unknown }>) {
  return messages.map((m) =>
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
}

function detectImageIntent(contents: unknown): string | null {
  if (!Array.isArray(contents) || contents.length === 0) return null;
  const last = contents[contents.length - 1] as { parts?: Part[] };
  const text = (last?.parts || []).filter((p) => p.text).map((p) => p.text).join(' ').trim();
  if (!text) return null;

  if (
    /(analyze|describe|explain|read|translate|কি লেখা|বিশ্লেষণ|ব্যাখ্যা|কী আছে|কেমন)/i.test(text) &&
    !/(বানাও|তৈরি কর|আঁকো|বানিয়ে দাও|করে দাও|পরাও|create|generate|draw|edit|render)/i.test(text)
  ) {
    return null;
  }

  const engRegex =
    /\b(create|generate|make|draw|paint|render|design)\b.*\b(image|photo|pic|picture|portrait|wallpaper|logo|art|man|woman|boy|girl|scene|cat|dog)\b/i;
  const bnRegex =
    /(ছবি|ফটো|পিক|পিকচার).*(তৈরি কর|বানাও|বানিয়ে দাও|আঁকো|জেনারেট|করে দাও)|(তৈরি কর|বানাও|বানিয়ে দাও|আঁকো|জেনারেট).*(ছবি|ফটো|পিক)/i;

  if (engRegex.test(text) || bnRegex.test(text)) return text;
  return null;
}

function extractImageTag(text: string): string | null {
  const m = text.match(/\[\[GENERATE_IMAGE:\s*([\s\S]+?)\]\]/i);
  return m ? m[1].trim() : null;
}

async function callGroqText(contents: unknown, systemInstruction?: string, exactModel?: string, timeoutMs = 10000) {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    if (exactModel) throw new Error('Missing GROQ_API_KEY in Vercel.');
    return null;
  }

  const defaults = ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b', 'openai/gpt-oss-safeguard-20b'];
  const cleanExact = exactModel?.replace(/^groq:/, '');
  const candidates = cleanExact ? [cleanExact] : defaults;
  const messages = toOpenAIMessages(contents, systemInstruction);
  let lastErr = '';

  for (const model of candidates) {
    try {
      const safeMsgs = model.includes('qwen') ? messages : stripImagesFromOpenAIMessages(messages);
      const res = await fetchWithTimeout(
        'https://api.groq.com/openai/v1/chat/completions',
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, messages: safeMsgs, max_tokens: 2048 }),
        },
        timeoutMs
      );
      if (!res.ok) {
        lastErr = `Groq ${model} (${res.status})`;
        if (res.status === 401) break;
        continue;
      }
      const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const text = data.choices?.[0]?.message?.content;
      if (text) return { text, modelUsed: `Groq (${model.split('/').pop()})` };
    } catch (e) {
      lastErr = e instanceof Error ? e.message : 'Groq request failed';
    }
  }
  if (exactModel) throw new Error(lastErr || `Groq ${cleanExact} failed.`);
  return null;
}

async function callOvhText(contents: unknown, systemInstruction?: string, exactModel?: string, timeoutMs = 12000) {
  const apiKey = process.env.OVH_AI_API_KEY?.trim();
  if (!apiKey) {
    if (exactModel) throw new Error('Missing OVH_AI_API_KEY in Vercel.');
    return null;
  }

  const defaults = [
    'Meta-Llama-3_3-70B-Instruct',
    'Qwen2.5-VL-72B-Instruct',
    'Qwen2.5-Coder-32B-Instruct',
    'DeepSeek-R1-Distill-Llama-70B',
  ];
  const cleanExact = exactModel?.replace(/^ovh:/, '');
  const candidates = cleanExact ? [cleanExact] : defaults;
  const messages = toOpenAIMessages(contents, systemInstruction);
  let lastErr = '';

  for (const model of candidates) {
    try {
      const safeMsgs = model.includes('VL') ? messages : stripImagesFromOpenAIMessages(messages);
      const res = await fetchWithTimeout(
        'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({ model, messages: safeMsgs, max_tokens: 2048 }),
        },
        timeoutMs
      );
      if (!res.ok) {
        lastErr = `OVHcloud ${model} (${res.status})`;
        if (res.status === 401 || res.status === 403) break;
        continue;
      }
      const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const text = data.choices?.[0]?.message?.content;
      if (text) return { text, modelUsed: `OVHcloud (${model})` };
    } catch (e) {
      lastErr = e instanceof Error ? e.message : 'OVHcloud request failed';
    }
  }
  if (exactModel) throw new Error(lastErr || `OVHcloud ${cleanExact} failed.`);
  return null;
}

async function callOpenRouterText(contents: unknown, systemInstruction?: string, exactModel?: string, timeoutMs = 12000) {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    if (exactModel) throw new Error('Missing OPENROUTER_API_KEY in Vercel.');
    return null;
  }

  const defaults = [
    'openrouter/free',
    'google/gemma-4-31b-it:free',
    'nvidia/nemotron-3-super:free',
    'qwen/qwen3-coder:free',
  ];
  const cleanExact = exactModel?.replace(/^openrouter:/, '');
  const candidates = cleanExact ? [cleanExact] : defaults;
  const messages = toOpenAIMessages(contents, systemInstruction);
  let lastErr = '';

  for (const model of candidates) {
    try {
      const res = await fetchWithTimeout(
        'https://openrouter.ai/api/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': 'https://triflow.app',
            'X-Title': 'TriFlow AI',
          },
          body: JSON.stringify({ model, messages, max_tokens: 2048 }),
        },
        timeoutMs
      );
      if (!res.ok) {
        lastErr = `OpenRouter ${model} (${res.status})`;
        if (res.status === 401) break;
        continue;
      }
      const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const text = data.choices?.[0]?.message?.content;
      if (text) return { text, modelUsed: `OpenRouter (${model.split('/').pop()})` };
    } catch (e) {
      lastErr = e instanceof Error ? e.message : 'OpenRouter request failed';
    }
  }
  if (exactModel) throw new Error(lastErr || `OpenRouter ${cleanExact} failed.`);
  return null;
}

async function callCloudflareText(contents: unknown, systemInstruction?: string, exactModel?: string, timeoutMs = 12000) {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!accountId || !apiToken) {
    if (exactModel) throw new Error('Missing CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_API_TOKEN in Vercel.');
    return null;
  }

  const cfModels = exactModel ? [exactModel] : ['@cf/google/gemma-4-26b-a4b-it', '@cf/meta/llama-3.3-70b-instruct-fp8-fast'];
  const messages = stripImagesFromOpenAIMessages(toOpenAIMessages(contents, systemInstruction));
  let lastErr = '';

  for (const model of cfModels) {
    try {
      const res = await fetchWithTimeout(
        `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages, max_tokens: 2048 }),
        },
        timeoutMs
      );
      if (!res.ok) {
        lastErr = `Cloudflare ${model} (${res.status})`;
        if (res.status === 401 || res.status === 403) break;
        continue;
      }
      const data = (await res.json()) as {
        result?: { response?: string; choices?: Array<{ message?: { content?: string } }> };
      };
      const text = data.result?.response || data.result?.choices?.[0]?.message?.content;
      if (text) return { text, modelUsed: `Cloudflare (${model.split('/').pop()})` };
    } catch (e) {
      lastErr = e instanceof Error ? e.message : 'Cloudflare chat failed';
    }
  }
  if (exactModel) throw new Error(lastErr || `Cloudflare ${exactModel} failed.`);
  return null;
}

async function callCustomTextApi(api: CustomApiPayload, contents: unknown, systemInstruction?: string, strict = false) {
  try {
    const messages = stripImagesFromOpenAIMessages(toOpenAIMessages(contents, systemInstruction));
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (api.apiKey?.trim()) headers.Authorization = `Bearer ${api.apiKey.trim()}`;

    const res = await fetchWithTimeout(
      api.endpoint.trim(),
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ model: api.modelId.trim(), messages, max_tokens: 2048 }),
      },
      12000
    );
    if (!res.ok) {
      if (strict) throw new Error(`Custom ${api.name} (${res.status})`);
      return null;
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      text?: string;
      response?: string;
    };
    const text = data.choices?.[0]?.message?.content || data.text || data.response;
    if (text) return { text, modelUsed: `Custom (${api.name})` };
    if (strict) throw new Error(`Custom ${api.name}: empty response`);
  } catch (e) {
    if (strict) throw e instanceof Error ? e : new Error(`Custom ${api.name} failed`);
  }
  return null;
}

async function generateTextWithFallback(
  ai: GoogleGenAI | null,
  primaryModel: string,
  contents: unknown,
  systemInstruction?: string,
  customApis: CustomApiPayload[] = []
): Promise<{ text: string; modelUsed: string }> {
  const choice = primaryModel || 'auto';
  const geminiChain = ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'];

  if (choice === 'auto:company:google:chat') {
    if (!ai) throw new Error('Missing GEMINI_API_KEY in Vercel.');
    let gemErr: unknown;
    for (const model of geminiChain) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: contents as never,
          config: systemInstruction ? { systemInstruction } : undefined,
        });
        if (response.text) return { text: response.text, modelUsed: `Google Auto → ${model}` };
      } catch (err) {
        gemErr = err;
      }
    }
    throw gemErr instanceof Error ? gemErr : new Error('All Google Gemini chat models are busy.');
  }

  if (choice === 'auto:company:groq') {
    const g = await callGroqText(contents, systemInstruction);
    if (g) return { text: g.text, modelUsed: `Groq Auto → ${g.modelUsed}` };
    throw new Error('All Groq models are busy or missing GROQ_API_KEY.');
  }

  if (choice === 'auto:company:ovh') {
    const v = await callOvhText(contents, systemInstruction);
    if (v) return { text: v.text, modelUsed: `OVH Auto → ${v.modelUsed}` };
    throw new Error('All OVHcloud models are busy or missing OVH_AI_API_KEY.');
  }

  if (choice === 'auto:company:openrouter') {
    const o = await callOpenRouterText(contents, systemInstruction);
    if (o) return { text: o.text, modelUsed: `OpenRouter Auto → ${o.modelUsed}` };
    throw new Error('All OpenRouter free models are currently busy.');
  }

  if (choice === 'auto:company:cloudflare:chat') {
    const cf = await callCloudflareText(contents, systemInstruction);
    if (cf) return { text: cf.text, modelUsed: `Cloudflare Auto → ${cf.modelUsed}` };
    throw new Error('All Cloudflare chat models are busy.');
  }

  if (choice === 'auto:company:custom:text') {
    for (const api of customApis.filter((a) => a.kind === 'text')) {
      const cRes = await callCustomTextApi(api, contents, systemInstruction, false);
      if (cRes) return { text: cRes.text, modelUsed: `Custom Auto → ${cRes.modelUsed}` };
    }
    throw new Error('All enabled Custom Text APIs failed.');
  }

  if (choice !== 'auto') {
    if (choice.startsWith('custom:text:')) {
      const id = choice.replace('custom:text:', '');
      const custom = customApis.find((a) => a.id === id && a.kind === 'text');
      if (!custom) throw new Error('Selected custom API was not found or disabled.');
      const c = await callCustomTextApi(custom, contents, systemInstruction, true);
      if (c) return c;
      throw new Error(`Custom API (${custom.name}) failed.`);
    }
    if (choice.startsWith('openrouter:')) {
      const o = await callOpenRouterText(contents, systemInstruction, choice);
      if (o) return o;
      throw new Error(`Selected model ${choice} failed.`);
    }
    if (choice.startsWith('ovh:')) {
      const v = await callOvhText(contents, systemInstruction, choice);
      if (v) return v;
      throw new Error(`Selected model ${choice} failed.`);
    }
    if (choice.startsWith('groq:')) {
      const g = await callGroqText(contents, systemInstruction, choice);
      if (g) return g;
      throw new Error(`Selected model ${choice} failed.`);
    }
    if (choice.startsWith('@cf/')) {
      const cf = await callCloudflareText(contents, systemInstruction, choice);
      if (cf) return cf;
      throw new Error(`Selected model ${choice} failed.`);
    }
    if (choice.startsWith('gemini-')) {
      if (!ai) throw new Error('Missing GEMINI_API_KEY in Vercel.');
      const response = await ai.models.generateContent({
        model: choice,
        contents: contents as never,
        config: systemInstruction ? { systemInstruction } : undefined,
      });
      if (!response.text) throw new Error(`${choice} returned an empty response.`);
      return { text: response.text, modelUsed: choice };
    }
  }

  let lastError: unknown;
  if (ai) {
    for (const model of geminiChain) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: contents as never,
          config: systemInstruction ? { systemInstruction } : undefined,
        });
        if (response.text) {
          return { text: response.text, modelUsed: `Auto → ${model}` };
        }
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) break;
      }
    }
  }

  const groqRes = await callGroqText(contents, systemInstruction);
  if (groqRes) return { text: groqRes.text, modelUsed: `Auto → ${groqRes.modelUsed}` };

  const ovhRes = await callOvhText(contents, systemInstruction);
  if (ovhRes) return { text: ovhRes.text, modelUsed: `Auto → ${ovhRes.modelUsed}` };

  const orRes = await callOpenRouterText(contents, systemInstruction);
  if (orRes) return { text: orRes.text, modelUsed: `Auto → ${orRes.modelUsed}` };

  const cfRes = await callCloudflareText(contents, systemInstruction);
  if (cfRes) return { text: cfRes.text, modelUsed: `Auto → ${cfRes.modelUsed}` };

  for (const api of customApis.filter((a) => a.kind === 'text')) {
    const cRes = await callCustomTextApi(api, contents, systemInstruction, false);
    if (cRes) return { text: cRes.text, modelUsed: `Auto → ${cRes.modelUsed}` };
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('All text providers are currently busy.');
}

async function callCloudflareImage(params: {
  model: string;
  prompt: string;
  width: number;
  height: number;
  seed: number;
  guidanceScale?: number;
  refImages?: Array<{ mimeType: string; data: string }>;
}) {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!accountId || !apiToken) {
    throw new Error('Missing CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_API_TOKEN in Vercel');
  }

  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${params.model}`;
  const isFlux2Dev = params.model.includes('flux-2-dev');
  const isFlux2Klein = params.model.includes('flux-2-klein');
  const isSchnell = params.model.includes('flux-1-schnell');
  const guidance = params.guidanceScale && Number.isFinite(params.guidanceScale) ? params.guidanceScale : 5.0;

  let res: Response;
  if (isFlux2Dev || isFlux2Klein) {
    const form = new FormData();
    form.append('prompt', params.prompt);
    form.append('width', String(params.width));
    form.append('height', String(params.height));
    form.append('seed', String(params.seed));
    form.append('guidance', String(guidance));
    if (isFlux2Dev) form.append('steps', '16');

    if (params.refImages?.length) {
      params.refImages.slice(0, 4).forEach((img, idx) => {
        const buf = Buffer.from(img.data, 'base64');
        const blob = new Blob([buf], { type: img.mimeType || 'image/jpeg' });
        form.append(`input_image_${idx}`, blob, `ref_${idx}.jpg`);
      });
    }

    res = await fetchWithTimeout(
      url,
      { method: 'POST', headers: { Authorization: `Bearer ${apiToken}` }, body: form },
      24000
    );
  } else {
    const jsonBody = isSchnell
      ? { prompt: params.prompt, steps: 6 }
      : { prompt: params.prompt, width: params.width, height: params.height, seed: params.seed };

    res = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(jsonBody),
      },
      20000
    );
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
  refImages?: Array<{ mimeType: string; data: string }>;
}) {
  const apiKey = process.env.POLLINATIONS_API_KEY?.trim();
  if (!apiKey) throw new Error('Missing POLLINATIONS_API_KEY in Vercel');

  const cleanModel = params.model.replace(/^pollinations:/, '') || 'flux';

  if (params.refImages?.length) {
    const form = new FormData();
    form.append('model', cleanModel);
    form.append('prompt', params.prompt.slice(0, 1500));
    form.append('size', toPollinationsEditSize(params.width, params.height));
    form.append('private', 'true');
    params.refImages.slice(0, 4).forEach((img, idx) => {
      const buf = Buffer.from(img.data, 'base64');
      const blob = new Blob([buf], { type: img.mimeType || 'image/jpeg' });
      form.append('image', blob, `ref_${idx}.jpg`);
    });

    const editRes = await fetchWithTimeout(
      'https://gen.pollinations.ai/v1/images/edits',
      { method: 'POST', headers: { Authorization: `Bearer ${apiKey}` }, body: form },
      24000
    );

    if (!editRes.ok) {
      const errTxt = await editRes.text().catch(() => String(editRes.status));
      throw new Error(`Pollinations ${cleanModel} (${editRes.status}): ${errTxt.slice(0, 140)}`);
    }

    const ct = editRes.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      const json = (await editRes.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
      const item = json.data?.[0];
      if (item?.b64_json) {
        return { mimeType: 'image/png', data: item.b64_json, previewUrl: `data:image/png;base64,${item.b64_json}` };
      }
      if (item?.url) {
        const imgFetch = await fetchWithTimeout(item.url, {}, 15000);
        if (imgFetch.ok) {
          const buf = Buffer.from(await imgFetch.arrayBuffer());
          const data = buf.toString('base64');
          const mimeType = imgFetch.headers.get('content-type')?.split(';')[0] || 'image/png';
          return { mimeType, data, previewUrl: `data:${mimeType};base64,${data}` };
        }
      }
      throw new Error(`Pollinations ${cleanModel}: empty edit payload`);
    }

    const buf = Buffer.from(await editRes.arrayBuffer());
    const data = buf.toString('base64');
    const mimeType = ct.split(';')[0] || 'image/png';
    return { mimeType, data, previewUrl: `data:${mimeType};base64,${data}` };
  }

  const encodedPrompt = encodeURIComponent(params.prompt.slice(0, 1000));
  const url = `https://gen.pollinations.ai/image/${encodedPrompt}?model=${encodeURIComponent(cleanModel)}&width=${params.width}&height=${params.height}&seed=${params.seed}&nologo=true&private=true&enhance=false`;

  const res = await fetchWithTimeout(url, { headers: { Authorization: `Bearer ${apiKey}` } }, 22000);
  if (!res.ok) {
    const errTxt = await res.text().catch(() => String(res.status));
    throw new Error(`Pollinations ${cleanModel} (${res.status}): ${errTxt.slice(0, 140)}`);
  }

  const buf = Buffer.from(await res.arrayBuffer());
  const data = buf.toString('base64');
  const mimeType = res.headers.get('content-type')?.split(';')[0] || 'image/jpeg';
  return { mimeType, data, previewUrl: `data:${mimeType};base64,${data}` };
}

function normalizeHordeModelName(raw: string): string {
  const clean = raw.replace(/^horde:/, '').trim();
  if (!clean || clean.toLowerCase() === 'flux.1-schnell fp8') {
    return 'Flux.1-Schnell fp8 (Compact)';
  }
  if (clean === 'AlbedoBase XL (SDXL)') {
    return 'AlbedoBase XL 3.1';
  }
  return clean;
}

async function callAiHordeStart(params: {
  model: string;
  prompt: string;
  width: number;
  height: number;
  seed: number;
}) {
  const apiKey = process.env.AI_HORDE_API_KEY?.trim() || '0000000000';
  const cleanModel = normalizeHordeModelName(params.model);
  const isSchnell = cleanModel.toLowerCase().includes('schnell');

  const scale = Math.min(1, 768 / Math.max(params.width, params.height));
  const hordeW = round64(params.width * scale);
  const hordeH = round64(params.height * scale);

  const body = {
    prompt: params.prompt.slice(0, 950),
    params: {
      width: hordeW,
      height: hordeH,
      steps: isSchnell ? 4 : 20,
      cfg_scale: isSchnell ? 1 : 6.5,
      seed: String(params.seed),
      n: 1,
      sampler_name: 'k_euler',
    },
    models: [cleanModel],
    nsfw: false,
    censor_nsfw: true,
    allow_downgrade: true,
    replacement_filter: true,
    r2: true,
  };

  const res = await fetchWithTimeout(
    'https://aihorde.net/api/v2/generate/async',
    {
      method: 'POST',
      headers: {
        apikey: apiKey,
        'Client-Agent': 'TriFlowAI:2.0:app',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    },
    10000
  );

  if (!res.ok) {
    const txt = await res.text().catch(() => String(res.status));
    throw new Error(`AI Horde (${res.status}): ${txt.slice(0, 140)}`);
  }

  const data = (await res.json()) as { id?: string };
  if (!data.id) throw new Error('AI Horde did not return a job id.');

  return { status: 'pending_horde' as const, hordeId: data.id, resolvedModel: cleanModel };
}

async function checkAiHordeStatus(hordeId: string) {
  const checkRes = await fetchWithTimeout(
    `https://aihorde.net/api/v2/generate/check/${encodeURIComponent(hordeId)}`,
    { headers: { 'Client-Agent': 'TriFlowAI:2.0:app' } },
    10000
  );

  if (checkRes.status === 429) {
    return { status: 'processing' as const };
  }
  if (!checkRes.ok) throw new Error(`AI Horde check error (${checkRes.status})`);

  const checkData = (await checkRes.json()) as {
    done?: boolean;
    faulted?: boolean;
    is_possible?: boolean;
  };

  if (checkData.faulted) throw new Error('AI Horde generation faulted.');
  if (checkData.is_possible === false) {
    throw new Error('AI Horde: no volunteer workers available for this model right now.');
  }
  if (!checkData.done) return { status: 'processing' as const };

  const res = await fetchWithTimeout(
    `https://aihorde.net/api/v2/generate/status/${encodeURIComponent(hordeId)}`,
    { headers: { 'Client-Agent': 'TriFlowAI:2.0:app' } },
    12000
  );
  if (res.status === 429) {
    return { status: 'processing' as const };
  }
  if (!res.ok) throw new Error(`AI Horde status error (${res.status})`);
  const data = (await res.json()) as {
    done?: boolean;
    faulted?: boolean;
    generations?: Array<{ img?: string }>;
  };

  if (data.faulted) throw new Error('AI Horde generation faulted.');
  if (!data.done) return { status: 'processing' as const };

  const imgRef = data.generations?.[0]?.img;
  if (!imgRef) throw new Error('AI Horde completed without image.');

  if (imgRef.startsWith('http')) {
    const imgFetch = await fetchWithTimeout(imgRef, {}, 15000);
    if (!imgFetch.ok) throw new Error('Failed to fetch AI Horde image.');
    const buf = Buffer.from(await imgFetch.arrayBuffer());
    const b64 = buf.toString('base64');
    const mimeType = imgFetch.headers.get('content-type')?.split(';')[0] || 'image/webp';
    return {
      status: 'completed' as const,
      image: { mimeType, data: b64, previewUrl: `data:${mimeType};base64,${b64}` },
    };
  }

  return {
    status: 'completed' as const,
    image: { mimeType: 'image/webp', data: imgRef, previewUrl: `data:image/webp;base64,${imgRef}` },
  };
}

async function callCustomImageApi(api: CustomApiPayload, prompt: string, width: number, height: number) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (api.apiKey?.trim()) headers.Authorization = `Bearer ${api.apiKey.trim()}`;

  const res = await fetchWithTimeout(
    api.endpoint.trim(),
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: api.modelId.trim(),
        prompt,
        size: `${width}x${height}`,
        n: 1,
        response_format: 'b64_json',
      }),
    },
    22000
  );
  if (!res.ok) throw new Error(`Custom ${api.name} (${res.status})`);

  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    const json = (await res.json()) as {
      data?: Array<{ b64_json?: string; url?: string }>;
      image?: string;
    };
    const b64 = json.data?.[0]?.b64_json || json.image;
    if (b64) {
      const clean = b64.replace(/^data:image\/\w+;base64,/, '');
      return { mimeType: 'image/png', data: clean, previewUrl: `data:image/png;base64,${clean}` };
    }
    const url = json.data?.[0]?.url;
    if (url) {
      const f = await fetchWithTimeout(url, {}, 15000);
      if (f.ok) {
        const buf = Buffer.from(await f.arrayBuffer());
        const data = buf.toString('base64');
        const mimeType = f.headers.get('content-type')?.split(';')[0] || 'image/png';
        return { mimeType, data, previewUrl: `data:${mimeType};base64,${data}` };
      }
    }
    throw new Error(`Custom ${api.name}: empty image JSON`);
  }

  const buf = Buffer.from(await res.arrayBuffer());
  const data = buf.toString('base64');
  const mimeType = ct.split(';')[0] || 'image/png';
  return { mimeType, data, previewUrl: `data:${mimeType};base64,${data}` };
}

async function synthesizeFluxPrompt(
  ai: GoogleGenAI | null,
  parts: Part[],
  hasRefImages: boolean,
  strictLock: boolean,
  options: {
    identityLockMode?: string;
    hasPoseDressRef?: boolean;
    negativePrompt?: string;
    shotFraming?: string;
    bodyBuild?: string;
    skinTone?: string;
    autoTranslateBangla?: boolean;
    customApis?: CustomApiPayload[];
  }
): Promise<string> {
  const rawText = parts.filter((p) => p.text).map((p) => p.text).join(' ').trim();
  const mode = options.identityLockMode || (strictLock ? 'body-and-face' : 'off');
  const framingText = buildFramingPrefix(options.shotFraming);
  const bodySkinText = buildBodySkinDirective(options.bodyBuild, options.skinTone, mode);

  let identityRule = '';
  if (hasRefImages && mode !== 'off') {
    if (options.hasPoseDressRef) {
      identityRule =
        mode === 'face-custom-body'
          ? 'Keep the EXACT face, eyes, nose, eyebrows, lips, and facial identity of the person in the first reference image (image 1) 100% unchanged. Transfer ONLY the outfit, accessories, pose, and body language from the second reference image (image 2) onto the person from image 1.'
          : 'Keep the EXACT person (100% identical face, facial identity, body proportions, and natural build) from the first reference image (image 1) completely unchanged. Transfer ONLY the exact dress, accessories, pose, and body language from the second reference image (image 2) onto the exact person from image 1.';
    } else if (mode === 'body-and-face') {
      identityRule =
        'Keep the EXACT person from the first reference image (image 1)—preserving their 100% identical face AND exact natural body proportions—completely unchanged, changing ONLY their outfit, accessories, pose, body language, and scene as requested.';
    } else if (mode === 'face-custom-body') {
      identityRule =
        'Preserve the 100% EXACT face, facial bone structure, eyes, nose, lips, and identity of the person in the first reference image (image 1) completely unchanged without morphing into anyone else, while adjusting body build, skin clarity/tone, dress, pose, and scene as instructed.';
    } else if (mode === 'full-person') {
      identityRule =
        'Keep the exact person, face, hairstyle, body, and exact outfit from the first reference image (image 1) completely unchanged, placing them naturally into the requested scene.';
    }
  }

  const hasNonAscii = /[^\x00-\x7F]/.test(rawText);
  if (options.autoTranslateBangla === false || (!hasNonAscii && rawText.length > 0)) {
    return [framingText, identityRule, bodySkinText, rawText]
      .filter(Boolean)
      .join('. ')
      .slice(0, 1200);
  }

  const negNote = options.negativePrompt?.trim() ? `Avoid: ${options.negativePrompt.trim()}.` : '';
  const translationPrompt = [
    {
      role: 'user',
      parts: [
        {
          text: `You are a precision translator and photography director.
Translate and structure the user's request (from Bangla, Banglish, or English) into ONE clear English image-editing/generation prompt (under 150 words).
RULES:
1. ${identityRule || 'Preserve 100% of every detail the user asked for.'}
2. ${framingText ? `MANDATORY FRAMING: ${framingText}.` : ''}
3. ${bodySkinText ? `BODY & SKIN: ${bodySkinText}.` : ''}
4. ${negNote}
USER REQUEST: ${rawText || 'Create a realistic photograph'}
Output ONLY the final English prompt.`,
        },
      ],
    },
  ];

  try {
    const fastGroq = await callGroqText(translationPrompt, undefined, 'groq:openai/gpt-oss-20b', 5000);
    if (fastGroq?.text) return fastGroq.text.trim();
  } catch {
    // ignore
  }

  try {
    const res = await generateTextWithFallback(ai, 'auto', translationPrompt, undefined, options.customApis);
    return res.text.trim() || [framingText, identityRule, bodySkinText, rawText].filter(Boolean).join('. ').slice(0, 1100);
  } catch {
    return [framingText, identityRule, bodySkinText, rawText].filter(Boolean).join('. ').slice(0, 1100);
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
    bodyBuild?: string;
    skinTone?: string;
    guidanceScale?: number;
    identityLockMode?: string;
    hasPoseDressRef?: boolean;
    seed?: number;
    refImages?: Array<{ mimeType: string; data: string }>;
    customApis?: CustomApiPayload[];
  }
) {
  const hasRefs = Boolean(params.refImages?.length);
  const lockActive = hasRefs && params.identityLockMode && params.identityLockMode !== 'off';
  const { width, height } = aspectRatioToSize(params.aspectRatio);
  const usedSeed =
    typeof params.seed === 'number' && Number.isFinite(params.seed)
      ? Math.max(0, Math.floor(params.seed))
      : Math.floor(Math.random() * 2147483647);

  const framingPrefix = buildFramingPrefix(params.shotFraming);
  const bodySkin = buildBodySkinDirective(params.bodyBuild, params.skinTone, params.identityLockMode);
  const suffix = buildProPhotoSuffix({
    realismMode: params.realismMode,
    cameraPreset: params.cameraPreset,
    cameraBody: params.cameraBody,
    lightingPreset: params.lightingPreset,
    shotFraming: params.shotFraming,
    colorGrade: params.colorGrade,
    bodyBuild: params.bodyBuild,
    skinTone: params.skinTone,
    resolutionTier: params.resolutionTier,
  });

  const finalPrompt = [framingPrefix, params.prompt, bodySkin, suffix]
    .filter(Boolean)
    .join('. ')
    .slice(0, 1800);

  const isRefCapable = (id: string) =>
    id.startsWith('gemini-') ||
    id.includes('flux-2-dev') ||
    id.includes('flux-2-klein') ||
    id === 'pollinations:nanobanana' ||
    id === 'pollinations:seedream' ||
    id === 'pollinations:klein' ||
    id === 'pollinations:kontext' ||
    id === 'pollinations:gptimage' ||
    id.startsWith('custom:image:') ||
    id === 'auto:company:google:image' ||
    id === 'auto:company:cloudflare:image' ||
    id === 'auto:company:pollinations' ||
    id === 'auto:company:custom:image';

  const choice = params.modelChoice || 'auto';
  const isGlobalAuto = choice === 'auto';
  const isCompanyAuto = choice.startsWith('auto:company:');
  const isManual = !isGlobalAuto && !isCompanyAuto;

  if (!isGlobalAuto && hasRefs && !isRefCapable(choice)) {
    throw new Error(
      `আপনার সিলেক্ট করা মডেল (${choice}) রেফারেন্স ছবি / Person Lock সাপোর্ট করে না। এটি চালাতে ছবি/Lock বন্ধ করুন অথবা Auto / FLUX.2 / Pollinations (+Lock) সিলেক্ট করুন।`
    );
  }

  const googleRefModels = [
    'gemini-nano-banana-2.1',
    'gemini-3-pro-image',
    'gemini-3.1-flash-image',
    'gemini-2.5-flash-image',
  ];

  const cfChain = hasRefs
    ? [
        '@cf/black-forest-labs/flux-2-klein-9b',
        '@cf/black-forest-labs/flux-2-klein-4b',
        '@cf/black-forest-labs/flux-2-dev',
      ]
    : [
        '@cf/black-forest-labs/flux-1-schnell',
        '@cf/black-forest-labs/flux-2-klein-4b',
        '@cf/black-forest-labs/flux-2-klein-9b',
        '@cf/leonardo/phoenix-1.0',
        '@cf/black-forest-labs/flux-2-dev',
        '@cf/leonardo/lucid-origin',
      ];

  const pollinationsChain = hasRefs
    ? [
        'pollinations:nanobanana',
        'pollinations:seedream',
        'pollinations:klein',
        'pollinations:kontext',
        'pollinations:gptimage',
      ]
    : [
        'pollinations:flux',
        'pollinations:zimage',
        'pollinations:seedream',
      ];

  const hordeChain = hasRefs ? [] : ['horde:Flux.1-Schnell fp8 (Compact)', 'horde:Juggernaut XL'];
  const customImgIds = (params.customApis || [])
    .filter((a) => a.kind === 'image')
    .map((a) => `custom:image:${a.id}`);

  let pipeline: string[] = [];
  if (isManual) {
    pipeline = [choice];
  } else if (choice === 'auto:company:google:image') {
    pipeline = hasRefs ? googleRefModels : [...googleRefModels, 'imagen-4.0-generate-001'];
  } else if (choice === 'auto:company:cloudflare:image') {
    pipeline = cfChain;
  } else if (choice === 'auto:company:pollinations') {
    pipeline = pollinationsChain;
  } else if (choice === 'auto:company:horde') {
    pipeline = hordeChain;
  } else if (choice === 'auto:company:custom:image') {
    pipeline = customImgIds;
  } else {
    pipeline = Array.from(
      new Set([
        ...googleRefModels,
        ...cfChain,
        ...pollinationsChain,
        ...customImgIds,
        ...hordeChain,
        ...(hasRefs ? [] : ['imagen-4.0-generate-001']),
      ])
    );
  }

  let googleErrorNote = '';
  const cfErrors: string[] = [];
  const polliErrors: string[] = [];
  const hordeErrors: string[] = [];
  let skipRemainingPaidGoogle = false;
  let skipRemainingCloudflare = false;
  let skipRemainingPollinations = false;

  const labelPrefix = isManual ? '' : isCompanyAuto ? 'Company Auto → ' : 'Auto → ';

  for (const modelId of pipeline) {
    if (modelId.startsWith('gemini-')) {
      if (!ai) {
        googleErrorNote = 'Missing GEMINI_API_KEY in Vercel.';
        continue;
      }
      if (!isManual && skipRemainingPaidGoogle) continue;
      try {
        const geminiParts: Part[] = [];
        if (hasRefs && params.refImages?.length) {
          if (lockActive) {
            const lockInstruction = params.hasPoseDressRef
              ? params.identityLockMode === 'face-custom-body'
                ? 'CRITICAL DUAL-PHOTO LOCK: Keep the 100% EXACT face and identity of the person in the FIRST photo (image 1) completely unchanged. Copy ONLY the outfit, accessories, pose, and body language from the SECOND photo (image 2).'
                : 'CRITICAL DUAL-PHOTO LOCK: Keep the 100% EXACT person (identical face AND identical body proportions) from the FIRST photo (image 1). Put them into the exact dress, accessories, pose, and body language of the SECOND photo (image 2).'
              : params.identityLockMode === 'full-person'
              ? 'STRICT LOCK: Preserve the exact person, face, body, and outfit from the attached photo (image 1).'
              : params.identityLockMode === 'face-custom-body'
              ? 'CRITICAL FACE LOCK: Keep the 100% EXACT face and facial identity of the person in image 1 unchanged while adjusting body build, skin clarity/tone, dress, pose, and scene as instructed.'
              : 'CRITICAL PERSON LOCK: Keep the EXACT face and natural body proportions of the person in image 1 unchanged while changing ONLY their outfit, accessories, pose, and scene.';
            geminiParts.push({ text: lockInstruction });
          }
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
            status: 'completed' as const,
            image: imgs[0],
            seed: usedSeed,
            engine: `${labelPrefix}${modelId}`,
          };
        }
        googleErrorNote = `${modelId}: No image returned`;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'failed';
        googleErrorNote = `${modelId}: ${msg.slice(0, 120)}`;
        if (msg.includes('429') || msg.includes('quota') || msg.includes('RESOURCE_EXHAUSTED')) {
          skipRemainingPaidGoogle = true;
        }
      }
    }

    if (modelId.startsWith('imagen-') && !hasRefs) {
      if (!ai) {
        googleErrorNote = 'Missing GEMINI_API_KEY in Vercel.';
        continue;
      }
      if (!isManual && skipRemainingPaidGoogle) continue;
      try {
        const imgRes = await ai.models.generateImages({
          model: modelId,
          prompt: finalPrompt,
          config: { numberOfImages: 1, aspectRatio: toImagenAspect(params.aspectRatio) },
        });
        const b64 = imgRes.generatedImages?.[0]?.image?.imageBytes;
        if (b64) {
          return {
            status: 'completed' as const,
            image: { mimeType: 'image/png', data: b64, previewUrl: `data:image/png;base64,${b64}` },
            seed: usedSeed,
            engine: `${labelPrefix}${modelId}`,
          };
        }
      } catch (err) {
        googleErrorNote = `${modelId}: ${err instanceof Error ? err.message.slice(0, 120) : 'failed'}`;
      }
    }

    if (modelId.startsWith('@cf/')) {
      if (!isManual && skipRemainingCloudflare) continue;
      try {
        const cfImg = await callCloudflareImage({
          model: modelId,
          prompt: finalPrompt,
          width,
          height,
          seed: usedSeed,
          guidanceScale: params.guidanceScale,
          refImages: hasRefs ? params.refImages : undefined,
        });
        const shortName = modelId.split('/').pop() || modelId;
        return {
          status: 'completed' as const,
          image: cfImg,
          seed: usedSeed,
          engine: `${labelPrefix}Cloudflare ${shortName}`,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : `${modelId} failed`;
        cfErrors.push(msg);
        if (msg.includes('(429)') || msg.includes('10,000 neurons') || msg.includes('(401)') || msg.includes('(403)') || msg.includes('Missing CLOUDFLARE')) {
          skipRemainingCloudflare = true;
        }
      }
    }

    if (modelId.startsWith('pollinations:')) {
      if (!isManual && skipRemainingPollinations) continue;
      try {
        const polliImg = await callPollinationsImage({
          model: modelId,
          prompt: finalPrompt,
          width,
          height,
          seed: usedSeed,
          refImages: hasRefs ? params.refImages : undefined,
        });
        const shortName = modelId.replace('pollinations:', '');
        return {
          status: 'completed' as const,
          image: polliImg,
          seed: usedSeed,
          engine: `${labelPrefix}Pollinations ${shortName}`,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : `${modelId} failed`;
        polliErrors.push(msg);
        if (msg.includes('Missing POLLINATIONS_API_KEY') || msg.includes('(401)') || msg.includes('(402)')) {
          skipRemainingPollinations = true;
        }
      }
    }

    if (modelId.startsWith('horde:') && !hasRefs) {
      try {
        const hordeRes = await callAiHordeStart({
          model: modelId,
          prompt: finalPrompt,
          width,
          height,
          seed: usedSeed,
        });
        const label = `${labelPrefix}AI Horde (${hordeRes.resolvedModel})`;
        const fallbackNotes = [
          cfErrors[0] ? `CF: ${cfErrors[0]}` : '',
          polliErrors[0] ? `Polli: ${polliErrors[0]}` : '',
        ]
          .filter(Boolean)
          .join(' | ');
        return {
          status: 'pending_horde' as const,
          hordeId: hordeRes.hordeId,
          seed: usedSeed,
          engine: label,
          fallbackNotes,
        };
      } catch (err) {
        hordeErrors.push(err instanceof Error ? err.message : `${modelId} failed`);
      }
    }

    if (modelId.startsWith('custom:image:')) {
      const id = modelId.replace('custom:image:', '');
      const custom = (params.customApis || []).find((a) => a.id === id && a.kind === 'image');
      if (!custom) {
        hordeErrors.push('Custom image API not found or disabled.');
        continue;
      }
      try {
        const cImg = await callCustomImageApi(custom, finalPrompt, width, height);
        return {
          status: 'completed' as const,
          image: cImg,
          seed: usedSeed,
          engine: `${labelPrefix}${custom.name}`,
        };
      } catch (err) {
        hordeErrors.push(err instanceof Error ? err.message : `${custom.name} failed`);
      }
    }
  }

  if (isManual) {
    const reason = googleErrorNote || cfErrors[0] || polliErrors[0] || hordeErrors[0] || 'Unavailable';
    throw new Error(`ম্যানুয়াল মডেল (${choice}) কাজ করেনি: ${reason} — চাইলে কোম্পানির Auto অথবা গ্লোবাল ✨ Auto সিলেক্ট করুন।`);
  }

  if (isCompanyAuto) {
    const reason = googleErrorNote || cfErrors[0] || polliErrors[0] || hordeErrors[0] || 'All models busy';
    throw new Error(`এই কোম্পানির (${choice}) সব মডেল এখন ব্যস্ত বা কোটা শেষ: ${reason}`);
  }

  throw new Error(
    hasRefs
      ? `Identity-Lock engines busy — CF: ${cfErrors[0] || 'N/A'} || Pollinations: ${polliErrors[0] || 'N/A'}`
      : `Google: ${googleErrorNote || '0 quota'} || CF: ${cfErrors[0] || 'Unavailable'} || Pollinations: ${polliErrors[0] || 'Unavailable'} || Horde: ${hordeErrors[0] || 'Unavailable'}`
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
    const customApis = Array.isArray(payload.customApis) ? (payload.customApis as CustomApiPayload[]) : [];

    if (action === 'hordeStatus') {
      const hordeId = String(payload.hordeId || '').trim();
      if (!hordeId) return res.status(400).json({ error: 'Missing hordeId' });
      const status = await checkAiHordeStatus(hordeId);
      return res.status(200).json({ ...status, modelUsed: payload.modelUsed });
    }

    if (action === 'enhance') {
      const prompt = String(payload.prompt || '').trim();
      if (!prompt) return res.status(400).json({ error: 'Prompt required' });
      const result = await generateTextWithFallback(
        ai,
        'auto',
        [
          {
            role: 'user',
            parts: [
              {
                text: `Rewrite this into ONE vivid, authentic, unedited real-life English photography or cinematic scene prompt (under 95 words) keeping every detail of the original request. Output ONLY the improved prompt:\n\n${prompt}`,
              },
            ],
          },
        ],
        undefined,
        customApis
      );
      return res.status(200).json({ text: result.text.trim(), modelUsed: result.modelUsed });
    }

    if (action === 'describe') {
      const image = payload.image as { mimeType: string; data: string } | undefined;
      const guidance = String(payload.guidance || 'Describe this image concisely.');
      if (!image?.data) return res.status(400).json({ error: 'Image required' });
      const result = await generateTextWithFallback(
        ai,
        'auto',
        [
          {
            role: 'user',
            parts: [{ inlineData: { mimeType: image.mimeType, data: image.data } }, { text: guidance }],
          },
        ],
        undefined,
        customApis
      );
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
          false,
          {
            identityLockMode: payload.identityLockMode,
            hasPoseDressRef: Boolean(payload.hasPoseDressRef),
            negativePrompt: payload.negativePrompt,
            shotFraming: payload.shotFraming,
            bodyBuild: payload.bodyBuild,
            skinTone: payload.skinTone,
            autoTranslateBangla: payload.autoTranslateBangla,
            customApis,
          }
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
          bodyBuild: payload.bodyBuild,
          skinTone: payload.skinTone,
          guidanceScale: payload.guidanceScale,
          identityLockMode: payload.identityLockMode,
          hasPoseDressRef: Boolean(payload.hasPoseDressRef),
          seed: payload.seed,
          refImages,
          customApis,
        });
        if (generated.status === 'pending_horde') {
          return res.status(200).json({
            status: 'pending_horde',
            hordeId: generated.hordeId,
            seed: generated.seed,
            modelUsed: generated.engine,
            fallbackNotes: generated.fallbackNotes,
          });
        }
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
        imageCapabilityInstruction,
        customApis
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
          bodyBuild: payload.bodyBuild,
          skinTone: payload.skinTone,
          guidanceScale: payload.guidanceScale,
          identityLockMode: payload.identityLockMode,
          hasPoseDressRef: Boolean(payload.hasPoseDressRef),
          seed: payload.seed,
          refImages,
          customApis,
        });
        if (generated.status === 'pending_horde') {
          return res.status(200).json({
            status: 'pending_horde',
            hordeId: generated.hordeId,
            seed: generated.seed,
            modelUsed: generated.engine,
            fallbackNotes: generated.fallbackNotes,
          });
        }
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
        {
          identityLockMode: payload.identityLockMode,
          hasPoseDressRef: Boolean(payload.hasPoseDressRef),
          negativePrompt: payload.negativePrompt,
          shotFraming: payload.shotFraming,
          bodyBuild: payload.bodyBuild,
          skinTone: payload.skinTone,
          autoTranslateBangla: payload.autoTranslateBangla,
          customApis,
        }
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
        bodyBuild: payload.bodyBuild,
        skinTone: payload.skinTone,
        guidanceScale: payload.guidanceScale,
        identityLockMode: payload.identityLockMode,
        hasPoseDressRef: Boolean(payload.hasPoseDressRef),
        seed: payload.seed,
        refImages,
        customApis,
      });
      if (generated.status === 'pending_horde') {
        return res.status(200).json({
          status: 'pending_horde',
          hordeId: generated.hordeId,
          seed: generated.seed,
          modelUsed: generated.engine,
          fallbackNotes: generated.fallbackNotes,
        });
      }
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
      const identityLockMode = String(payload.identityLockMode || 'off');
      const refImages = (payload.refImages || []) as Array<{ mimeType: string; data: string }>;
      const previousInteractionId = payload.previousInteractionId as string | undefined;
      const modelChoice = String(payload.model || 'auto');

      const lockText =
        refImages.length > 0 && identityLockMode !== 'off'
          ? identityLockMode === 'full-person'
            ? 'STRICT PERSON + OUTFIT LOCK: Keep the exact person and clothing from image 1 completely unchanged.'
            : 'CRITICAL IDENTITY LOCK: Keep the 100% exact face, facial structure, eyes, nose, lips, skin tone, and identity of the person in image 1 unchanged while adapting clothing, pose, body language, and scene as described.'
          : '';

      const camText =
        cameraMotion !== 'auto' ? `Camera movement: ${cameraMotion.replace('-', ' ')}.` : '';
      const fullVideoPrompt =
        `${lockText} ${prompt}. ${camText} Natural real-world physics, human realism and authentic lighting, ${aspectRatio} aspect ratio, ${durationSec} seconds.`.trim();

      if (modelChoice === 'auto' || modelChoice === 'gemini-omni-1.2-flash') {
        if (ai && geminiKey) {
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

            const omniRes = await fetchWithTimeout(
              'https://generativelanguage.googleapis.com/v1beta/interactions',
              {
                method: 'POST',
                headers: { 'x-goog-api-key': geminiKey, 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
              },
              15000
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
            } else if (modelChoice === 'gemini-omni-1.2-flash') {
              throw new Error(`Gemini Omni 1.2 Flash (${omniRes.status}) — Paid Tier required. Switch Flow model to Auto or Flow Motion Storyboard.`);
            }
          } catch (err) {
            if (modelChoice === 'gemini-omni-1.2-flash') {
              throw err instanceof Error ? err : new Error('Gemini Omni 1.2 Flash failed.');
            }
          }
        } else if (modelChoice === 'gemini-omni-1.2-flash') {
          throw new Error('Missing GEMINI_API_KEY for Gemini Omni 1.2 Flash.');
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
            identityLockMode,
            seed: baseSeed + idx,
            refImages,
            customApis,
          })
        )
      );

      const readyFrames = frames.filter((f) => f.status === 'completed' && f.image).map((f) => f.image!);
      if (!readyFrames.length) {
        throw new Error('Could not render Flow frames right now.');
      }

      return res.status(200).json({
        status: 'completed',
        mode: 'storyboard',
        frames: readyFrames,
        engineUsed: `Auto → Flow Motion (${frames[0].engine})`,
      });
    }

    if (action === 'flowStatus') {
      const interactionId = String(payload.interactionId || '').trim();
      if (!interactionId || !geminiKey) {
        return res.status(400).json({ error: 'Missing interactionId or Gemini API key' });
      }
      const pollRes = await fetchWithTimeout(
        `https://generativelanguage.googleapis.com/v1beta/interactions/${encodeURIComponent(interactionId)}`,
        { headers: { 'x-goog-api-key': geminiKey } },
        15000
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
          const dl = await fetchWithTimeout(vid.uri, { headers: { 'x-goog-api-key': geminiKey } }, 20000);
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
