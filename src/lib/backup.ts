import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import { ChatSession, WhiskGeneration } from '../types';

function stripUndefined<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

// শুধু টেক্সট চ্যাট হিস্ট্রি সিঙ্ক হবে; কোনো ছবি কখনোই Firebase Firestore-এ পাঠানো হবে না।
export async function syncChatSessionToCloud(uid: string, session: ChatSession) {
  if (!db) return;
  try {
    const textOnlySession: ChatSession = {
      ...session,
      messages: session.messages.slice(-20).map((m) => ({
        ...m,
        images: undefined,
      })),
    };
    await setDoc(
      doc(db, 'users', uid, 'chats', session.id),
      stripUndefined(textOnlySession),
      { merge: true }
    );
  } catch {
    // ignore
  }
}

export async function deleteChatSessionFromCloud(uid: string, sessionId: string) {
  if (!db) return;
  try {
    await deleteDoc(doc(db, 'users', uid, 'chats', sessionId));
  } catch {
    // ignore
  }
}

export async function loadChatSessionsFromCloud(uid: string): Promise<ChatSession[] | null> {
  if (!db) return null;
  try {
    const q = query(collection(db, 'users', uid, 'chats'), orderBy('updatedAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ChatSession);
  } catch {
    return null;
  }
}

// ছবি শুধু আপনার ডিভাইস (IndexedDB) ও সরাসরি Google Drive-এ যাবে, তাই Firestore Whisk সিঙ্ক বন্ধ রাখা হয়েছে।
export async function syncWhiskGenerationToCloud(_uid: string, _gen: WhiskGeneration) {
  return;
}

export async function deleteWhiskGenerationFromCloud(_uid: string, _genId: string) {
  return;
}

export async function loadWhiskFromCloud(_uid: string): Promise<WhiskGeneration[] | null> {
  return null;
}
