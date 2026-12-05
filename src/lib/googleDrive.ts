import { getGoogleDriveToken } from './firebase';
import { ImageAttachment } from '../types';

const FOLDER_NAME = 'TriFlow AI Creations';
let cachedFolderId: string | null = null;

async function ensureTriFlowFolder(accessToken: string): Promise<string> {
  if (cachedFolderId) return cachedFolderId;

  const q = encodeURIComponent(
    `name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
  );
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (searchRes.ok) {
    const data = (await searchRes.json()) as { files?: Array<{ id: string }> };
    if (data.files?.[0]?.id) {
      cachedFolderId = data.files[0].id;
      return cachedFolderId;
    }
  }

  const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });

  if (!createRes.ok) {
    throw new Error('Could not create Google Drive folder.');
  }
  const created = (await createRes.json()) as { id: string };
  cachedFolderId = created.id;
  return cachedFolderId;
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mimeType });
}

export async function backupImageToGoogleDrive(
  image: ImageAttachment,
  filename = `triflow-${Date.now()}.png`
): Promise<{ ok: boolean; fileId?: string; reason?: string }> {
  const token = getGoogleDriveToken();
  if (!token) {
    return { ok: false, reason: 'Drive token expired or not signed in' };
  }

  try {
    const folderId = await ensureTriFlowFolder(token);
    const metadata = {
      name: filename,
      parents: [folderId],
    };

    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
    form.append('file', base64ToBlob(image.data, image.mimeType || 'image/png'));

    const res = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      }
    );

    if (!res.ok) return { ok: false, reason: `Drive HTTP ${res.status}` };
    const data = (await res.json()) as { id?: string };
    return { ok: true, fileId: data.id };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : 'Drive upload failed' };
  }
}
