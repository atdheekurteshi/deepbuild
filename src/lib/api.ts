import { auth } from "./firebase";

/**
 * fetch() for our own /api routes. Attaches the signed-in user's Firebase
 * ID token so the server can verify who is calling.
 */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error("Please sign in to continue.");
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  return fetch(path, { ...init, headers });
}
