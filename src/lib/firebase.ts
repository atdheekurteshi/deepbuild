import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInAnonymously, signInWithCredential, signInWithPopup } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, (firebaseConfig as any).firestoreDatabaseId);

export const googleProvider = new GoogleAuthProvider();

export async function signInWithGoogle() {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

/** Guests get a real Firebase account without a login, so the same access rules protect their data. */
export async function signInAsGuest() {
  const result = await signInAnonymously(auth);
  return result.user;
}

// Set only by the end-to-end tests, so they never touch real accounts or data.
// Vite removes this block from normal builds.
if (import.meta.env.VITE_USE_FIREBASE_EMULATOR === "true") {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  // The real popup needs Google's servers. The emulator accepts an unsigned test identity.
  (window as any).__signInTestUser = (id: string) => signInWithCredential(auth, GoogleAuthProvider.credential(
    JSON.stringify({ sub: id, email: `${id}@example.com`, email_verified: true })));
}
