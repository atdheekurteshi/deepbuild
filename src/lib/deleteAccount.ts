import type { User } from "firebase/auth";

export async function requestAccountDeletion(user: User) {
  let response: Response;
  try {
    response = await fetch("/api/account", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${await user.getIdToken()}` },
    });
  } catch {
    throw new Error("We couldn't reach the server, so the deletion isn't confirmed. Please try again.");
  }
  if (response.ok) return;
  const { error } = await response.json().catch(() => ({ error: null }));
  throw new Error(error || "The deletion isn't confirmed. Please try again.");
}
