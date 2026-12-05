import { ImageAttachment } from '../types';
import { getGoogleDriveToken, refreshGoogleDriveToken } from './firebase';

const FOLDER_NAME = 'TriFlow_AI_Photos';
const FOLDER_ID_CACHE_KEY = 'triflow_gdrive_folder_id';

async function getOrCreateDriveFolder(token: string): Promise<string | null> {
  const cached = localStorage.getItem(FOLDER_ID_CACHE_KEY);
  if (cached) {
    const check = await fetch(`https://www.googleapis.com/drive/v3/files/${cached}?fields=id,trashed`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (check.ok) {
      const info = (await check.json()) as { id?: string; trashed?: boolean };
      if (info.id && !info.trashed) return info.id;
    }
  }

  const q = encodeURIComponent(`name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  const searchRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (searchRes.ok) {
    const data = (await searchRes.json()) as { files?: Array<{ id: string }> };
    if (data.files?.[0]?.id) {
      localStorage.setItem(FOLDER_ID_CACHE_KEY, data.files[0].id);
      return data.files[0].id;
    }
  }

  const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  if (!createRes.ok) return null;
  const created = (await createRes.json()) as { id?: string };
  if (created.id) {
    localStorage.setItem(FOLDER_ID_CACHE_KEY, created.id);
    return created.id;
  }
  return null;
}

export async function backupImageToGoogleDrive(
  image: ImageAttachment,
  fileNamePrefix = 'triflow'
): Promise<boolean> {
  if (!image?.data) return false;
  let token = getGoogleDriveToken();
  if (!token) {
    token = await refreshGoogleDriveToken();
  }
  if (!token) return false;

  try {
    const folderId = await getOrCreateDriveFolder(token);
    const ext = image.mimeType.includes('webp') ? 'webp' : image.mimeType.includes('jpeg') ? 'jpg' : 'png';
    const fileName = `${fileNamePrefix}-${Date.now()}.${ext}`;

    const metadata: Record<string, unknown> = {
      name: fileName,
      mimeType: image.mimeType || 'image/png',
    };
    if (folderId) metadata.parents = [folderId];

    const boundary = 'triflow_drive_boundary_' + Date.now();
    const byteCharacters = atob(image.data);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);

    const metaPart =
      `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: ${image.mimeType || 'image/png'}\r\n` +
      `Content-Transfer-Encoding: binary\r\n\r\n`;

    const endPart = `\r\n--${boundary}--`;

    const blob = new Blob([metaPart, byteArray, endPart], {
      type: `multipart/related; boundary=${boundary}`,
    });

    const uploadRes = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: blob,
      }
    );

    return uploadRes.ok;
  } catch {
    return false;
  }
}
