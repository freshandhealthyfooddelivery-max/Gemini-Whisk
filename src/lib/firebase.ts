import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  Auth,
  User,
} from 'firebase/auth';
import { getFirestore, Firestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
export let db: Firestore | null = null;

if (isFirebaseConfigured) {
  app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}

const DRIVE_TOKEN_KEY = 'triflow_gdrive_token';
const DRIVE_EXPIRY_KEY = 'triflow_gdrive_expiry';

const googleProvider = new GoogleAuthProvider();
// শুধু অ্যাপের তৈরি ফাইল Google Drive-এ রাখার নিরাপদ পারমিশন
googleProvider.addScope('https://www.googleapis.com/auth/drive.file');
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function saveGoogleDriveToken(token?: string | null) {
  if (!token) return;
  try {
    sessionStorage.setItem(DRIVE_TOKEN_KEY, token);
    sessionStorage.setItem(DRIVE_EXPIRY_KEY, String(Date.now() + 50 * 60 * 1000));
  } catch {
    // ignore
  }
}

export function getGoogleDriveToken(): string | null {
  try {
    const token = sessionStorage.getItem(DRIVE_TOKEN_KEY);
    const exp = Number(sessionStorage.getItem(DRIVE_EXPIRY_KEY) || '0');
    if (token && Date.now() < exp) return token;
    return null;
  } catch {
    return null;
  }
}

export async function signInWithGoogle(): Promise<User> {
  if (!auth) throw new Error('Firebase is not configured.');

  if (Capacitor.isNativePlatform()) {
    const nativeResult = await FirebaseAuthentication.signInWithGoogle({
      scopes: ['https://www.googleapis.com/auth/drive.file'],
    });
    const idToken = nativeResult.credential?.idToken;
    saveGoogleDriveToken(nativeResult.credential?.accessToken);
    if (!idToken) throw new Error('Google Sign-In did not return an ID token.');
    const credential = GoogleAuthProvider.credential(idToken);
    const userCred = await signInWithCredential(auth, credential);
    return userCred.user;
  }

  const result = await signInWithPopup(auth, googleProvider);
  const oauthCred = GoogleAuthProvider.credentialFromResult(result);
  saveGoogleDriveToken(oauthCred?.accessToken);
  return result.user;
}

export async function getFirebaseIdToken(): Promise<string | null> {
  if (!auth?.currentUser) return null;
  try {
    return await auth.currentUser.getIdToken();
  } catch {
    return null;
  }
}

export async function signOutUser(): Promise<void> {
  try {
    sessionStorage.removeItem(DRIVE_TOKEN_KEY);
    sessionStorage.removeItem(DRIVE_EXPIRY_KEY);
  } catch {
    // ignore
  }
  if (Capacitor.isNativePlatform()) {
    await FirebaseAuthentication.signOut();
  }
  if (auth) await signOut(auth);
}

export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
    }
