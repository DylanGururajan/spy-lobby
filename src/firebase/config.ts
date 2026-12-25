import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';
import { Platform } from 'react-native';
import { connectFirestoreEmulator, Firestore, getFirestore } from 'firebase/firestore';

// Firebase web app identifiers are public client configuration. Environment
// values can override these defaults when pointing a build at another project.
const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? 'AIzaSyA0LMnP32K7Z49g1dcPeuM7_LvzCdqnJMc',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? 'blend-in-delon.firebaseapp.com',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? 'blend-in-delon',
  storageBucket:
    process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ?? 'blend-in-delon.firebasestorage.app',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? '947145121158',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? '1:947145121158:web:94f6fb0bc0fcaab1436007',
};
export const isFirebaseConfigured = Object.values(firebaseConfig).every(Boolean);
let authInstance: FirebaseAuth.Auth | null = null;
let databaseInstance: Firestore | null = null;
if (isFirebaseConfigured) {
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  try {
    if (Platform.OS === 'web') authInstance = FirebaseAuth.getAuth(app);
    else {
      // Firebase exposes this from its React Native bundle, but not its default type map.
      const nativeAuth = FirebaseAuth as typeof FirebaseAuth & {
        getReactNativePersistence: (storage: typeof AsyncStorage) => FirebaseAuth.Persistence;
      };
      authInstance = FirebaseAuth.initializeAuth(app, {
        persistence: nativeAuth.getReactNativePersistence(AsyncStorage),
      });
    }
  } catch {
    authInstance = FirebaseAuth.getAuth(app);
  }
  databaseInstance = getFirestore(app);
  if (firebaseConfig.projectId === 'demo-otter') {
    FirebaseAuth.connectAuthEmulator(authInstance, 'http://127.0.0.1:9099', {
      disableWarnings: true,
    });
    connectFirestoreEmulator(databaseInstance, '127.0.0.1', 8080);
  }
}
export function getFirebase() {
  if (!authInstance || !databaseInstance)
    throw new Error('Firebase is not configured yet. Copy .env.example to .env.local.');
  return { auth: authInstance, db: databaseInstance };
}
