import { expect, test } from "@playwright/test";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { deleteAccount, deleteExpiredAccounts } from "../server/accountData";
import firebaseConfig from "../firebase-applet-config.json" with { type: "json" };

const DAY = 24 * 60 * 60 * 1000;
const app = initializeApp({ projectId: firebaseConfig.projectId }, "account-tests");
const auth = getAuth(app);
// A database of its own, so the clean-up can't reach data of tests that run at the same time.
const db = getFirestore(app, "account-tests");

test.afterAll(() => deleteApp(app));

async function addUser(uid: string, keepDays: number, options: { account?: boolean; updatedAt?: number } = {}) {
  if (options.account !== false) await auth.createUser({ uid });
  await db.doc(`profiles/${uid}`).set({
    userId: uid,
    updatedAt: new Date(options.updatedAt ?? Date.now()).toISOString(),
    privacySettings: { dataRetentionDays: keepDays },
  });
  await db.doc(`matches/${uid}_shared`).set({ userId: uid, jobId: "shared" });
}
const exists = async (path: string) => (await db.doc(path).get()).exists;

test("deleting an account removes all of its data and nothing else", async () => {
  await db.doc("jobs/shared").set({ title: "Shared" });
  await addUser("leaver", 90);
  await addUser("stayer", 90);
  await db.doc("jobs/manual_leaver").set({ title: "Private" });
  await db.doc("matches/leaver_manual_leaver").set({ userId: "leaver", jobId: "manual_leaver" });
  for (const name of ["artifacts", "feedback", "beta_feedback", "analytics"]) await db.collection(name).add({ userId: "leaver" });
  // More than one batch.
  const bulk = db.batch();
  for (let i = 0; i < 250; i++) bulk.set(db.doc(`matches/leaver_${i}`), { userId: "leaver", jobId: String(i) });
  await bulk.commit();

  await deleteAccount(db, auth, "leaver");
  await deleteAccount(db, auth, "leaver"); // A retry must work.

  for (const name of ["matches", "artifacts", "feedback", "beta_feedback", "analytics"]) {
    expect((await db.collection(name).where("userId", "==", "leaver").get()).size, name).toBe(0);
  }
  expect(await exists("profiles/leaver")).toBe(false);
  expect(await exists("jobs/manual_leaver")).toBe(false);
  await expect(auth.getUser("leaver")).rejects.toMatchObject({ code: "auth/user-not-found" });
  expect(await exists("jobs/shared")).toBe(true);
  expect(await exists("profiles/stayer")).toBe(true);
  expect(await exists("matches/stayer_shared")).toBe(true);
  expect((await auth.getUser("stayer")).uid).toBe("stayer");
});

test("unused accounts are deleted after the time their owner chose", async () => {
  const now = Date.now();
  const at = (days: number) => new Date(now + days * DAY);
  await addUser("days30", 30);
  await addUser("days90", 90);
  await addUser("forever", -1);
  await addUser("recent", 30, { updatedAt: now + 20 * DAY });
  await addUser("old-before-launch", 30, { updatedAt: now - 400 * DAY });
  await addUser("half-deleted", -1, { account: false });
  await db.doc("jobRefreshUsage/old").set({ day: "2020-01-01" });
  await db.doc("jobRefreshUsage/current").set({ day: at(0).toISOString().slice(0, 10) });

  expect(await deleteExpiredAccounts(db, auth, at(0))).toEqual([]);
  expect(await exists("jobRefreshUsage/old")).toBe(false);
  expect(await exists("jobRefreshUsage/current")).toBe(true);
  expect(await deleteExpiredAccounts(db, auth, at(0.5)), "runs once a day").toBeNull();

  expect(await deleteExpiredAccounts(db, auth, at(29))).toEqual([]);
  expect((await deleteExpiredAccounts(db, auth, at(31)))!.sort()).toEqual(["days30", "half-deleted", "old-before-launch"]);
  expect(await exists("matches/days30_shared")).toBe(false);
  expect(await exists("profiles/days90")).toBe(true);

  const later = await deleteExpiredAccounts(db, auth, at(91));
  expect(later).toContain("days90");
  expect(later).toContain("recent");
  expect(await exists("profiles/forever")).toBe(true);
});

test("someone who still signs in keeps their data, even if they never edit their profile", async () => {
  await addUser("active", 30, { updatedAt: Date.now() - 300 * DAY });
  await db.doc("maintenance/retention").set({
    startedAt: new Date(Date.now() - 200 * DAY).toISOString(), lastRunAt: new Date(Date.now() - 2 * DAY).toISOString(),
  });
  expect(await deleteExpiredAccounts(db, auth)).not.toContain("active");
});
