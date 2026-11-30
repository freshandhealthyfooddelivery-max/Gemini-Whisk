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
      const response = await ai.models.generateContent({ model, contents });
      return res.status(200).json({ text: response.text || 'No response.' });
    }

    if (action === 'chatImage') {
      const { model, parts, aspectRatio } = payload;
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
      if (!images.length) return res.status(400).json({ error: text || 'No image generated.' });
      return res.status(200).json({ text, images });
    }

    if (action === 'describe') {
      const { image, guidance } = payload;
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType: image.mimeType, data: image.data } },
              { text: guidance },
            ],
          },
        ],
      });
      return res.status(200).json({ text: response.text?.trim() || '' });
    }

    if (action === 'whisk') {
      const { model, parts, aspectRatio } = payload;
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
      if (!images.length) return res.status(400).json({ error: text || 'Whisk generation failed.' });
      return res.status(200).json({ text, images });
    }

    return res.status(400).json({ error: 'Unknown action.' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Server error';
    return res.status(500).json({ error: message });
  }
  }
