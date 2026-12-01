import type { VercelRequest, VercelResponse } from '@vercel/node';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { GoogleGenAI, Part } from '@google/genai';

function initFirebaseAdmin() {
  if (!getApps().length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!raw) {
      throw new Error('FIREBASE_SERVICE_ACCOUNT env variable is missing.');
    }
    initializeApp({
      credential: cert(JSON.parse(raw)),
    });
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
      return {
        mimeType,
        data,
        previewUrl: `data:${mimeType};base64,${data}`,
      };
    });
}

async function generateTextWithFallback(
  ai: GoogleGenAI,
  primaryModel: string,
  contents: unknown
): Promise<string> {
  const candidates = Array.from(
    new Set([primaryModel, 'gemini-3.8-flash', 'gemini-2.5-flash', 'gemini-3.5-flash-lite'])
  );
  let lastError: unknown;
  for (const model of candidates) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: contents as never,
      });
      if (response.text) return response.text;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('All text models are busy right now.');
}

async function generateWithCloudflareFlux(prompt: string) {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();

  if (!accountId || !apiToken) {
    throw new Error(
      'Google Free Tier blocks image models (limit: 0). Add free CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in Vercel to generate free images!'
    );
  }

  const cfRes = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        prompt: prompt.slice(0, 2000),
        steps: 6,
      }),
    }
  );

  const contentType = cfRes.headers.get('content-type') || '';
  if (!cfRes.ok) {
    const errText = await cfRes.text();
    throw new Error(`Image server error (${cfRes.status}): ${errText.slice(0, 180)}`);
  }

  if (contentType.includes('image/')) {
    const buf = Buffer.from(await cfRes.arrayBuffer());
    const data = buf.toString('base64');
    const mime = contentType.split(';')[0];
    return {
      mimeType: mime,
      data,
      previewUrl: `data:${mime};base64,${data}`,
    };
  }

  const json = (await cfRes.json()) as {
    result?: { image?: string };
    image?: string;
    errors?: Array<{ message?: string }>;
  };
  const b64 = json.result?.image || json.image;
  if (!b64) {
    throw new Error(json.errors?.[0]?.message || 'Cloudflare did not return an image.');
  }

  return {
    mimeType: 'image/jpeg',
    data: b64,
    previewUrl: `data:image/jpeg;base64,${b64}`,
  };
}

async function synthesizeFluxPrompt(ai: GoogleGenAI, parts: Part[]): Promise<string> {
  try {
    const directorParts: Part[] = [
      ...parts,
      {
        text: 'Convert all the text directions and attached reference images above into ONE single, vivid, ultra-detailed English image-generation prompt (under 150 words) describing the exact subject, setting, lighting, colors, and artistic style. Output ONLY the prompt text.',
      },
    ];
    return await generateTextWithFallback(ai, 'gemini-3.5-flash-lite', [
      { role: 'user', parts: directorParts },
    ]);
  } catch {
    return parts
      .filter((p) => p.text)
      .map((p) => p.text)
      .join(' ')
      .slice(0, 1000);
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    initFirebaseAdmin();

    const authHeader = req.headers.authorization || '';
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!idToken) {
      return res.status(401).json({ error: 'Unauthorized: Missing Firebase token.' });
    }
    await getAuth().verifyIdToken(idToken);

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'Server missing GEMINI_API_KEY.' });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: 'v1beta' },
    });

    const { action, payload } = req.body;

    if (action === 'chat') {
      const { model, contents } = payload;
      const text = await generateTextWithFallback(ai, model, contents);
      return res.status(200).json({ text });
    }

    if (action === 'describe') {
      const { image, guidance } = payload;
      const text = await generateTextWithFallback(ai, 'gemini-3.5-flash-lite', [
        {
          role: 'user',
          parts: [
            { inlineData: { mimeType: image.mimeType, data: image.data } },
            { text: guidance },
          ],
        },
      ]);
      return res.status(200).json({ text: text.trim() });
    }

    if (action === 'chatImage' || action === 'whisk') {
      const { model, parts, aspectRatio } = payload as {
        model: string;
        parts: Part[];
        aspectRatio?: string;
      };

      try {
        const response = await ai.models.generateContent({
          model,
          contents: [{ role: 'user', parts }],
          config: {
            responseModalities: ['TEXT', 'IMAGE'],
            imageConfig: { aspectRatio: aspectRatio || '1:1', imageSize: '1K' },
          },
        });
        const outParts = response.candidates?.[0]?.content?.parts ?? [];
        const images = extractImages(outParts);
        const text = outParts.filter((p) => p.text).map((p) => p.text).join('\n').trim();
        if (images.length) {
          return res.status(200).json({ text, images });
        }
      } catch {
        // Fallback to free FLUX.1 via Cloudflare Workers AI when Gemini Free Tier quota is 0
      }

      const fluxPrompt = await synthesizeFluxPrompt(ai, parts);
      const fluxImage = await generateWithCloudflareFlux(fluxPrompt);
      return res.status(200).json({
        text: `Generated with FLUX.1 • ${fluxPrompt}`,
        images: [fluxImage],
      });
    }

    return res.status(400).json({ error: 'Unknown action.' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Server error';
    return res.status(500).json({ error: message });
  }
}
