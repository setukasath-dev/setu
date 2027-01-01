import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getAuth, Auth } from 'firebase/auth';

export const FIREBASE_CONFIG = {
  apiKey:
    process.env.EXPO_PUBLIC_FIREBASE_API_KEY ||
    'AIzaSyCWQsWT_nMJ36cESEiHFFS8YgejfNDEoa0',
  authDomain:
    process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || 'sutu-in.firebaseapp.com',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || 'sutu-in',
  storageBucket:
    process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || 'sutu-in.firebasestorage.app',
  messagingSenderId:
    process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '749201768450',
  appId:
    process.env.EXPO_PUBLIC_FIREBASE_APP_ID ||
    '1:749201768450:web:b24f5f9b447fdc0d8de71b',
  measurementId:
    process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID || 'G-TQKXS83KCB',
};

let firebaseAppInstance: FirebaseApp;
if (getApps().length === 0) {
  firebaseAppInstance = initializeApp(FIREBASE_CONFIG);
} else {
  firebaseAppInstance = getApp();
}

export const firebaseApp = firebaseAppInstance;
export const firebaseAuth: Auth = getAuth(firebaseAppInstance);
