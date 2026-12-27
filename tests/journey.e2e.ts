import AxeBuilder from "@axe-core/playwright";
import { expect, Page, test } from "@playwright/test";
import { randomUUID } from "crypto";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import firebaseConfig from "../firebase-applet-config.json" with { type: "json" };

const STUB = "http://127.0.0.1:4010";
const app = initializeApp({ projectId: firebaseConfig.projectId }, "journeys");
const auth = getAuth(app);
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
test.afterAll(() => deleteApp(app));

async function signIn(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Login with Google" })).toBeInViewport();
  return page.evaluate(async id => (await (window as any).__signInTestUser(id)).user.uid as string, `user-${randomUUID()}`);
}

async function signInAsGuest(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Try it as a guest" }).click();
  await expect(page.getByPlaceholder("Paste CV text here...")).toBeVisible();
  return (await auth.listUsers()).users.filter(user => !user.providerData.length)
    .sort((a, b) => Date.parse(b.metadata.creationTime) - Date.parse(a.metadata.creationTime))[0].uid;
}

/** Walks a new user from the landing page to their first job matches. */
async function reachDashboard(page: Page, start = signIn) {
  const uid = await start(page);
  await page.getByPlaceholder("Paste CV text here...").fill("Alex Example. Senior engineer. Skills: TypeScript, React.");
  await page.getByLabel(/I agree that my CV will be processed/).check();
  await page.getByRole("button", { name: "Read my CV" }).click();
  await page.getByRole("button", { name: "Save Preferences" }).click();
  await page.getByRole("button", { name: "Find My Jobs" }).click();
  await expect(page.getByRole("heading", { name: "Career Dashboard" })).toBeVisible();
  return uid;
}

/** Fails on any accessibility problem, once fade-in animations are over. */
async function expectAccessible(page: Page, selector = "body") {
  await page.waitForFunction(() => document.getAnimations().every(animation => animation.playState !== "running"
    || animation.effect?.getComputedTiming().iterations === Infinity));
  await page.waitForFunction(() => [...document.querySelectorAll<HTMLElement>("[style*='opacity']")].every(el => el.style.opacity === "1"));
  const { violations } = await new AxeBuilder({ page }).include(selector).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(node => `${node.target} ${node.any[0]?.message ?? ""}`) }))).toEqual([]);
}

const card = (page: Page, title: string) => page.getByRole("heading", { name: title, exact: true });

/** Phones have these two lists in the bottom menu, larger screens have tabs. */
async function openApplications(page: Page) {
  const inMenu = page.getByRole("navigation").getByRole("button", { name: "Applications" });
  await (isPhone(page) ? inMenu : page.getByRole("button", { name: "Application Tracker" })).click();
}

const isPhone = (page: Page) => page.viewportSize()!.width < 768;

async function addJob(page: Page, url: string) {
  await page.getByLabel("Link to the job").fill(url);
  await page.getByRole("button", { name: "Add job" }).click();
}

test("a new user gets real matches, and they survive a reload", async ({ page }) => {
  await reachDashboard(page);
  await expect(card(page, "Software Engineer 1")).toBeVisible();
  await page.reload();
  await expect(card(page, "Software Engineer 1")).toBeVisible();
});

test("an application stays tracked after a reload and a new scan", async ({ page }) => {
  await reachDashboard(page);
  await page.getByRole("button", { name: "Mark Applied" }).first().click();
  await page.getByPlaceholder(/Applied via corporate site/).fill("Sent through their website");
  await page.getByRole("button", { name: "Confirm Application" }).click();

  await openApplications(page);
  await expect(page.getByText("1 active application")).toBeVisible();

  await page.reload();
  await openApplications(page);
  await expect(page.getByText("1 active application")).toBeVisible();

  const scan = page.waitForResponse("**/api/fetch-live-jobs");
  await page.getByRole("button", { name: "Refresh Matches" }).click();
  expect((await scan).ok()).toBe(true);
  await expect(page.getByRole("button", { name: "Refresh Matches" })).toBeEnabled();
  await expect(page.getByText("1 active application")).toBeVisible();
  await page.getByRole("button", { name: "Update Tracker" }).click();
  await expect(page.getByPlaceholder(/Add internal notes/)).toHaveValue("Sent through their website");
});

test("a job added by link is scored, saved and kept", async ({ page }) => {
  await reachDashboard(page);
  await addJob(page, `${STUB}/jobs/structured`);
  await expect(page.getByRole("status")).toContainText("Senior React Engineer at Donau Labs is now in your list.");
  await expect(card(page, "Senior React Engineer")).toBeVisible();

  const scan = page.waitForResponse("**/api/fetch-live-jobs");
  await page.getByRole("button", { name: "Refresh Matches" }).click();
  await scan;
  await expect(page.getByRole("button", { name: "Refresh Matches" })).toBeEnabled();
  await expect(card(page, "Senior React Engineer")).toBeVisible();

  await page.reload();
  await expect(card(page, "Senior React Engineer")).toHaveCount(1);
});

test("a page without structured data is read from its text", async ({ page }) => {
  await reachDashboard(page);
  await addJob(page, `${STUB}/jobs/plain`);
  await expect(page.getByRole("status")).toContainText("Product Engineer at Bergblick");
});

test("a page we can't read asks for the title and company instead", async ({ page }) => {
  await reachDashboard(page);
  await addJob(page, `${STUB}/jobs/blocked`);
  await expect(page.getByRole("alert")).toContainText("Add the job title and company");
  const add = page.getByRole("button", { name: "Add job" });
  await expect(add).toBeDisabled();

  await page.getByLabel("Job title").fill("Data Engineer");
  await page.getByLabel("Company").fill("Gipfel GmbH");
  await add.click();
  await expect(card(page, "Data Engineer")).toBeVisible();
});

test("a link that isn't a web page gets a friendly message", async ({ page }) => {
  await reachDashboard(page);
  await page.getByLabel("Link to the job").fill("my dream job");
  await expect(page.getByRole("button", { name: "Add job" })).toBeDisabled();
  await addJob(page, "ftp://example.com/job");
  await expect(page.getByRole("alert")).toContainText("doesn't look like a link");
});

test("adding a job is accessible, including its error state", async ({ page }) => {
  await reachDashboard(page);
  await addJob(page, `${STUB}/jobs/blocked`);
  await expect(page.getByRole("alert")).toBeVisible();
  await expectAccessible(page, "section:has(> form)");
});

test("a guest can use the app, and leaving deletes their data", async ({ page }) => {
  const uid = await reachDashboard(page, signInAsGuest);
  await expect(card(page, "Software Engineer 1")).toBeVisible();
  await page.reload();
  await expect(card(page, "Software Engineer 1")).toBeVisible();
  expect((await db.doc(`profiles/${uid}`).get()).exists).toBe(true);

  await page.getByRole("button", { name: "Sign Out" }).click();
  await page.getByRole("button", { name: "Stay" }).click();
  await expect(card(page, "Software Engineer 1")).toBeVisible();
  await page.getByRole("button", { name: "Sign Out" }).click();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Delete and leave" }).click();

  await expect(page.getByText("Your account and data were deleted.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Login with Google" })).toBeVisible();
  expect((await db.doc(`profiles/${uid}`).get()).exists).toBe(false);
  expect((await db.collection("matches").where("userId", "==", uid).get()).size).toBe(0);
  await expect(auth.getUser(uid)).rejects.toMatchObject({ code: "auth/user-not-found" });
});

test("a user can withdraw consent, change retention and then delete everything", async ({ page }) => {
  const uid = await reachDashboard(page);
  const openPrivacy = () => page.getByRole("button", { name: "GDPR & Privacy" }).click();
  await openPrivacy();
  await expectAccessible(page);
  await page.getByLabel("CV processing consent").uncheck();
  await page.getByLabel("Data retention preference").selectOption("90");
  await page.getByRole("button", { name: "Save Preferences" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await db.doc(`profiles/${uid}`).get()).get("privacySettings")).toMatchObject({ cvProcessingConsent: false, dataRetentionDays: 90 });

  // Deletion must be reported as failed when it fails, and work on the next try.
  await openPrivacy();
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.route("**/api/account", route => route.abort(), { times: 1 });
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page.getByRole("alert")).toContainText("We couldn't reach the server");
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page.getByText("Your account and data were deleted.")).toBeVisible();
  expect((await db.doc(`profiles/${uid}`).get()).exists).toBe(false);
});

test("an admin sees feedback and reports, and manages job sources", async ({ page }) => {
  const uid = await signIn(page);
  const comment = `More Swiss jobs please ${uid}`;
  await page.getByRole("button", { name: "Feedback" }).click();
  await page.getByText("Mostly", { exact: true }).click();
  await page.getByText("Yes", { exact: true }).click();
  await page.getByLabel("What price feels fair?").fill("€10 a month");
  await page.getByLabel("What was missing?").fill(comment);
  await expectAccessible(page);
  await page.getByRole("button", { name: "Send feedback" }).click();
  await expect(page.getByRole("status")).toContainText("Thank you");
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("button", { name: "Admin" })).toHaveCount(0);

  await db.doc(`admins/${uid}`).set({});
  await page.reload();
  await page.getByRole("button", { name: "Admin" }).click();
  await expect(page.getByText(comment)).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("button", { name: /Job sources/ }).click();
  await page.getByRole("button", { name: "Add source" }).click();
  await page.getByLabel("Company", { exact: true }).fill(uid);
  await page.getByLabel("Career page", { exact: true }).fill("https://example.com/careers");
  await page.getByLabel("Company id in that system").fill("example");
  await page.getByLabel("Include in job scans").uncheck();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Save source" }).click();
  await expect(page.getByText(uid, { exact: true })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: `Delete ${uid}` }).click();
  await page.getByRole("button", { name: `Confirm deleting ${uid}` }).click();
  await expect(page.getByText(uid, { exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: /Reported jobs/ }).click();
  await page.getByRole("button", { name: /Users who allowed support/ }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("reporting a job confirms that the report was sent", async ({ page }) => {
  const uid = await reachDashboard(page);
  const open = page.getByRole("button", { name: /Report a problem/ }).first();
  const dialog = page.getByRole("dialog", { name: "What's wrong with this job?" });
  await open.click();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();

  await open.click();
  await expect(page.getByRole("button", { name: "Send report" })).toBeDisabled();
  await page.getByLabel("The link doesn't work").check();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByRole("dialog")).toContainText("Your report was sent");
  const reports = await db.collection("feedback").where("userId", "==", uid).get();
  expect(reports.docs.map(entry => entry.get("category"))).toEqual(["broken_link"]);
});

test("a skipped job can be brought back", async ({ page }) => {
  await reachDashboard(page);
  const jobs = page.getByRole("heading", { name: /^Software Engineer \d$/ });
  await expect(jobs).toHaveCount(5);
  await page.getByRole("button", { name: "Skip" }).first().click();
  await expect(jobs).toHaveCount(4);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(jobs).toHaveCount(5);
  await page.reload();
  await expect(jobs).toHaveCount(5);
});

test("the menu leads back to the jobs, and lists accept commas while typing", async ({ page }) => {
  await reachDashboard(page);
  const menu = page.getByRole("navigation");
  await menu.getByRole("button", { name: "Preferences" }).click();
  await page.getByLabel("Preferred Job Titles").fill("");
  await page.getByLabel("Preferred Job Titles").pressSequentially("Tech Lead, Product Engineer");
  await expect(page.getByLabel("Preferred Job Titles")).toHaveValue("Tech Lead, Product Engineer");
  await page.getByRole("button", { name: "Save Preferences" }).click();
  await expect(page.getByRole("button", { name: "Find My Jobs" })).toBeInViewport();

  await menu.getByRole("button", { name: "My CV" }).click();
  await expect(page.getByPlaceholder("Paste CV text here...")).toBeVisible();
  await page.getByRole("button", { name: "DACH Matcher home" }).click();
  await expect(card(page, "Software Engineer 1")).toBeVisible();
  await menu.getByRole("button", { name: "Preferences" }).click();
  await expect(page.getByLabel("Preferred Job Titles")).toHaveValue("Tech Lead, Product Engineer");
});

test("a failed search explains itself and keeps the saved jobs", async ({ page }) => {
  await reachDashboard(page);
  await page.route("**/api/fetch-live-jobs", route => route.fulfill({ status: 503, json: {} }));
  await page.getByRole("button", { name: "Refresh Matches" }).click();
  await expect(page.getByRole("alert")).toContainText("Your saved results have not changed");
  await expect(card(page, "Software Engineer 1")).toBeVisible();
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("nothing runs off a small screen, and buttons are big enough to tap", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  // Retried because dialogs grow into place.
  const check = () => expect(async () => {
    const problems = await page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      const shown = [...document.querySelectorAll<HTMLElement>("body *")].filter(el => el.getBoundingClientRect().width > 1);
      return {
        wide: shown.filter(el => el.getBoundingClientRect().right > width + 1).map(el => el.outerHTML.slice(0, 100)),
        small: shown.filter(el => el.matches("button, a, select") && el.getBoundingClientRect().height < 44).map(el => el.outerHTML.slice(0, 100)),
      };
    });
    expect(problems).toEqual({ wide: [], small: [] });
  }).toPass({ timeout: 5000 });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Try it as a guest" })).toBeInViewport();
  await check();
  await reachDashboard(page);
  await expect(card(page, "Software Engineer 1")).toBeVisible();
  await page.getByRole("button", { name: "AI tools for this job" }).first().click();
  await page.getByRole("button", { name: "Filters" }).click();
  await check();
  await page.getByRole("button", { name: "Mark Applied" }).first().click();
  await expect(page.getByRole("dialog", { name: "Mark as Applied" })).toBeVisible();
  await check();
  await page.getByRole("button", { name: "Confirm Application" }).click();
  await openApplications(page);
  await page.getByRole("button", { name: "Update Tracker" }).click();
  await check();
});

test("every main screen is accessible", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Try it as a guest" })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Terms" }).click();
  await expect(page.getByRole("dialog", { name: "Terms of use" })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Close" }).click();

  await signIn(page);
  await expect(page.getByPlaceholder("Paste CV text here...")).toBeVisible();
  await expectAccessible(page);
  await page.getByPlaceholder("Paste CV text here...").fill("Alex Example. Senior engineer. Skills: TypeScript, React.");
  await expectAccessible(page);
  await page.getByLabel(/I agree that my CV will be processed/).check();
  await page.getByRole("button", { name: "Read my CV" }).click();
  await expect(page.getByRole("button", { name: "Save Preferences" })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Save Preferences" }).click();
  await page.getByRole("button", { name: "Find My Jobs" }).click();
  await expect(card(page, "Software Engineer 1")).toBeVisible();
  await expectAccessible(page);
  await openApplications(page);
  await expectAccessible(page);
});

test("the API refuses callers who aren't signed in", async ({ request }) => {
  for (const path of ["add-job", "fetch-live-jobs", "parse-cv"]) {
    expect((await request.post(`/api/${path}`, { data: { userId: "someone-else" } })).status()).toBe(401);
  }
  expect((await request.delete("/api/account")).status()).toBe(401);
});
