import { ChatSession, WhiskGeneration } from '../types';

const DB_NAME = 'triflow_persistent_db';
const DB_VERSION = 1;
const STORE_KV = 'kv_store';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // fallback ignored
  }
}

export async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openDB();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveSessionsLocal(uid: string, sessions: ChatSession[]) {
  await idbSet(`chats_${uid}`, sessions);
}

export async function loadSessionsLocal(uid: string): Promise<ChatSession[]> {
  return (await idbGet<ChatSession[]>(`chats_${uid}`)) || [];
}

export async function saveWhiskLocal(uid: string, items: WhiskGeneration[]) {
  await idbSet(`whisk_${uid}`, items);
}

export async function loadWhiskLocal(uid: string): Promise<WhiskGeneration[]> {
  return (await idbGet<WhiskGeneration[]>(`whisk_${uid}`)) || [];
}
