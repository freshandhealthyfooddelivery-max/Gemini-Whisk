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

if (isFirebaseConfigured) {
  app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  auth = getAuth(app);
}

const DRIVE_TOKEN_KEY = 'triflow_gdrive_access_token';
const DRIVE_TOKEN_EXP_KEY = 'triflow_gdrive_token_exp';

const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('https://www.googleapis.com/auth/drive.file');
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function saveGoogleDriveToken(token: string | undefined | null) {
  if (!token) return;
  localStorage.setItem(DRIVE_TOKEN_KEY, token);
  localStorage.setItem(DRIVE_TOKEN_EXP_KEY, String(Date.now() + 50 * 60 * 1000));
}

export function getGoogleDriveToken(): string | null {
  const token = localStorage.getItem(DRIVE_TOKEN_KEY);
  const exp = Number(localStorage.getItem(DRIVE_TOKEN_EXP_KEY) || '0');
  if (!token || Date.now() > exp) return null;
  return token;
}

export async function refreshGoogleDriveToken(): Promise<string | null> {
  const existing = getGoogleDriveToken();
  if (existing) return existing;
  if (!auth) return null;
  try {
    if (Capacitor.isNativePlatform()) {
      const res = await FirebaseAuthentication.signInWithGoogle({
        scopes: ['https://www.googleapis.com/auth/drive.file'],
      });
      const accessToken = res.credential?.accessToken;
      saveGoogleDriveToken(accessToken);
      return accessToken || null;
    }
    const result = await signInWithPopup(auth, googleProvider);
    const cred = GoogleAuthProvider.credentialFromResult(result);
    saveGoogleDriveToken(cred?.accessToken);
    return cred?.accessToken || null;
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
  const cred = GoogleAuthProvider.credentialFromResult(result);
  saveGoogleDriveToken(cred?.accessToken);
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
  localStorage.removeItem(DRIVE_TOKEN_KEY);
  localStorage.removeItem(DRIVE_TOKEN_EXP_KEY);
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
