import type { Auth } from "firebase-admin/auth";
import type { Firestore, Query } from "firebase-admin/firestore";

const DAY = 24 * 60 * 60 * 1000;
const OWNED_COLLECTIONS = ["matches", "artifacts", "feedback", "beta_feedback", "analytics"];
const USAGE_COLLECTIONS = ["jobRefreshUsage", "cvParseUsage", "cvExtractUsage", "optionalAiUsage", "jobLinkUsage"]
  .flatMap(name => [name, `${name}Guests`]);

async function deleteAll(db: Firestore, query: Query, onPage?: (ids: string[]) => Promise<void>) {
  for (;;) {
    const page = await query.limit(200).get();
    if (page.empty) return;
    await onPage?.(page.docs.map(doc => doc.id));
    const batch = db.batch();
    page.docs.forEach(doc => batch.delete(doc.ref));
    await batch.commit();
  }
}

async function deleteOwned(db: Firestore, uid: string) {
  for (const name of OWNED_COLLECTIONS) {
    await deleteAll(db, db.collection(name).where("userId", "==", uid), name === "matches" ? async ids => {
      // Jobs added by link belong to one user. All other job listings are shared.
      const batch = db.batch();
      ids.map(id => id.slice(uid.length + 1)).filter(id => id.startsWith("manual_"))
        .forEach(id => batch.delete(db.collection("jobs").doc(id)));
      await batch.commit();
    } : undefined);
  }
}

/** Deletes everything stored about a user, and their sign-in account. Safe to run again after a failure. */
export async function deleteAccount(db: Firestore, auth: Auth, uid: string) {
  await deleteOwned(db, uid);
  await auth.deleteUser(uid).catch(error => {
    if (error?.code !== "auth/user-not-found") throw error;
  });
  // The account can't start anything new now. Catch what a scan still wrote in the meantime.
  await deleteOwned(db, uid);
  await db.collection("admins").doc(uid).delete();
  // Last, because the daily clean-up finds half-deleted accounts by their profile.
  await db.collection("profiles").doc(uid).delete();
}

/**
 * Deletes accounts that were unused for longer than their owner chose to keep them.
 * Runs at most once a day across all servers. The clock starts at the first run, so
 * nothing that was stored before this feature existed disappears without notice.
 */
export async function deleteExpiredAccounts(db: Firestore, auth: Auth, now = new Date()): Promise<string[] | null> {
  const stateRef = db.collection("maintenance").doc("retention");
  const startedAt = await db.runTransaction(async tx => {
    const state = (await tx.get(stateRef)).data();
    if (state && now.getTime() - Date.parse(state.lastRunAt) < DAY) return null;
    const started = state?.startedAt ?? now.toISOString();
    tx.set(stateRef, { startedAt: started, lastRunAt: now.toISOString() });
    return started as string;
  });
  if (!startedAt) return null;

  const lastKeptDay = new Date(now.getTime() - 2 * DAY).toISOString().slice(0, 10);
  for (const name of USAGE_COLLECTIONS) {
    await deleteAll(db, db.collection(name).where("day", "<", lastKeptDay));
  }

  const deleted: string[] = [];
  const candidates = db.collection("profiles")
    .where("updatedAt", "<", new Date(now.getTime() - 30 * DAY).toISOString())
    .orderBy("updatedAt").limit(100);
  let page = await candidates.get();
  while (!page.empty) {
    const { users } = await auth.getUsers(page.docs.map(doc => ({ uid: doc.id })));
    for (const doc of page.docs) {
      const user = users.find(({ uid }) => uid === doc.id);
      // A profile without an account is left over from an interrupted deletion.
      const keepDays = user ? doc.get("privacySettings.dataRetentionDays") : 30;
      if (![30, 90, 365].includes(keepDays)) continue;
      const lastUsed = Math.max(...[
        startedAt, doc.get("updatedAt"),
        user?.metadata.creationTime, user?.metadata.lastSignInTime, user?.metadata.lastRefreshTime,
      ].map(time => Date.parse(time || "") || 0));
      if (now.getTime() - lastUsed < keepDays * DAY) continue;
      try {
        await deleteAccount(db, auth, doc.id);
        deleted.push(doc.id);
      } catch (error) {
        console.error("An expired account could not be deleted. It is tried again tomorrow.", error);
      }
    }
    page = await candidates.startAfter(page.docs[page.docs.length - 1]).get();
  }
  return deleted;
}
