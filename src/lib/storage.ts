import { ChatSession, FlowGeneration, UserPreferences, WhiskGeneration } from '../types';

const DB_NAME = 'triflow_studio_db';
const DB_VERSION = 1;
const STORE_KV = 'kv_store';
const PREFS_KEY = 'triflow_user_prefs_v1';

export const DEFAULT_PREFS: UserPreferences = {
  chatModel: 'auto',
  imageModel: 'auto',
  resolutionTier: 'FHD',
  aspectRatio: '1:1',
  realismMode: 'candid',
  cameraPreset: 'auto',
  seedInput: '',
  lockSeed: false,
  activeGemId: 'default',
  isImageGenMode: false,
  identityLockMode: 'off',
  cameraBody: 'auto',
  lightingPreset: 'auto',
  shotFraming: 'auto',
  colorGrade: 'auto',
  bodyBuild: 'original',
  skinTone: 'original',
  guidanceScale: 5.0,
  negativePrompt: '',
  autoTranslateBangla: true,
  googleDriveAutoBackup: true,
};

export function loadUserPrefs(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<UserPreferences>) };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveUserPrefs(partial: Partial<UserPreferences>): UserPreferences {
  const next = { ...loadUserPrefs(), ...partial };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_KV)) {
        req.result.createObjectStore(STORE_KV);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function loadChatsFromDB(uid: string): Promise<ChatSession[]> {
  const idbData = await idbGet<ChatSession[]>(`chats_${uid}`);
  if (idbData) return idbData;
  // পুরোনো localStorage ডেটা থাকলে মাইগ্রেট করে নেবে
  try {
    const legacy = localStorage.getItem(`gemini_chats_${uid}`);
    if (legacy) {
      const parsed = JSON.parse(legacy) as ChatSession[];
      await idbSet(`chats_${uid}`, parsed);
      localStorage.removeItem(`gemini_chats_${uid}`);
      return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export async function saveChatsToDB(uid: string, sessions: ChatSession[]): Promise<void> {
  await idbSet(`chats_${uid}`, sessions);
}

export async function loadWhiskFromDB(uid: string): Promise<WhiskGeneration[]> {
  const idbData = await idbGet<WhiskGeneration[]>(`whisk_${uid}`);
  if (idbData) return idbData;
  try {
    const legacy = localStorage.getItem(`gemini_whisk_${uid}`);
    if (legacy) {
      const parsed = JSON.parse(legacy) as WhiskGeneration[];
      await idbSet(`whisk_${uid}`, parsed);
      localStorage.removeItem(`gemini_whisk_${uid}`);
      return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export async function saveWhiskToDB(uid: string, list: WhiskGeneration[]): Promise<void> {
  await idbSet(`whisk_${uid}`, list);
}

export async function loadFlowFromDB(uid: string): Promise<FlowGeneration[]> {
  return (await idbGet<FlowGeneration[]>(`flow_${uid}`)) || [];
}

export async function saveFlowToDB(uid: string, list: FlowGeneration[]): Promise<void> {
  await idbSet(`flow_${uid}`, list);
}
