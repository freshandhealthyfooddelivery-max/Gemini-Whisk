import { ChatSession } from '../types';
import { collection, deleteDoc, doc, getDocs, orderBy, query, setDoc } from 'firebase/firestore';
import { db } from './firebase';

// শুধু টেক্সট চ্যাট হিস্ট্রি চাইলে রাখতে পারেন, কোনো ছবি Firestore-এ যাবে না
export async function syncChatSessionToCloud(uid: string, session: ChatSession) {
  if (!db) return;
  try {
    const textOnlySession: ChatSession = {
      ...session,
      messages: session.messages.slice(-20).map((m) => ({
        ...m,
        images: undefined, // ছবি কখনোই Firestore-এ পাঠানো হবে না
      })),
    };
    await setDoc(doc(db, 'users', uid, 'chats', session.id), JSON.parse(JSON.stringify(textOnlySession)), { merge: true });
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
