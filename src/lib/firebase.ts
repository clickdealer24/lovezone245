import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// User-provided Firebase web configuration for viral-bangladeshi-video.
// Web Firebase config values identify the client project; access control is enforced by Firestore Rules.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyCtqUnWVj1kad2PmrEH2jBo7JmPgNQP9Q4',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'viral-bangladeshi-video.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'viral-bangladeshi-video',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'viral-bangladeshi-video.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '465312099253',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:465312099253:web:cdc630e7bf2b81b64807fc',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-5EY3FTTXZQ',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();

// Initialize Analytics safely in browser environments where it is supported
if (typeof window !== 'undefined') {
  isSupported()
    .then((supported) => {
      if (supported) {
        getAnalytics(app);
      }
    })
    .catch(() => {
      // Analytics is optional and may be blocked by ad blockers or sandbox iframes
    });
}
