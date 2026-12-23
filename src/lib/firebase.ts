import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithPopup, signInAnonymously } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, (firebaseConfig as any).firestoreDatabaseId);

// Set only by the end-to-end tests, so they never touch real accounts or data.
if (import.meta.env.VITE_USE_FIREBASE_EMULATOR === "true") {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}

export const googleProvider = new GoogleAuthProvider();

/**
 * Guest mode uses Firebase Anonymous Auth, so guests get a real uid and
 * ID token. Their profile, matches and tracker are saved under the same
 * security rules as Google users instead of being lost.
 * Requires the "Anonymous" sign-in provider to be enabled in Firebase.
 */
export async function signInAsGuest() {
  const result = await signInAnonymously(auth);
  return result.user;
}

export async function signInWithGoogle() {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (error: any) {
    console.error("Auth Error:", error);
    throw error;
  }
}
