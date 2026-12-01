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

export async function syncChatSessionToCloud(uid: string, session: ChatSession) {
  if (!db) return;
  try {
    const cleanSession: ChatSession = {
      ...session,
      messages: session.messages.slice(-20),
    };
    await setDoc(
      doc(db, 'users', uid, 'chats', session.id),
      stripUndefined(cleanSession),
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

export async function syncWhiskGenerationToCloud(uid: string, gen: WhiskGeneration) {
  if (!db) return;
  try {
    await setDoc(
      doc(db, 'users', uid, 'whisk', gen.id),
      stripUndefined(gen),
      { merge: true }
    );
  } catch {
    // ignore
  }
}

export async function deleteWhiskGenerationFromCloud(uid: string, genId: string) {
  if (!db) return;
  try {
    await deleteDoc(doc(db, 'users', uid, 'whisk', genId));
  } catch {
    // ignore
  }
}

export async function loadWhiskFromCloud(uid: string): Promise<WhiskGeneration[] | null> {
  if (!db) return null;
  try {
    const q = query(collection(db, 'users', uid, 'whisk'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as WhiskGeneration);
  } catch {
    return null;
  }
}
