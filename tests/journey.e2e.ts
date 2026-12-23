import AxeBuilder from "@axe-core/playwright";
import { expect, Page, test } from "@playwright/test";
import { randomUUID } from "crypto";

const STUB = "http://127.0.0.1:4010";

/** Walks a new user from the landing page to their first job matches. */
async function reachDashboard(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Start Matching Now" }).click();
  await expect(page.getByRole("button", { name: "Login with Google" })).toBeInViewport();
  await page.evaluate(id => (window as any).__signInTestUser(id), `user-${randomUUID()}`);
  await page.getByPlaceholder("Paste CV text here...").fill("Alex Example. Senior engineer. Skills: TypeScript, React.");
  await page.getByLabel(/I agree that my CV will be processed/).check();
  await page.getByRole("button", { name: "Parse CV" }).click();
  await page.getByRole("button", { name: "Save Preferences" }).click();
  await page.getByRole("button", { name: "Find My Jobs" }).click();
  await expect(page.getByRole("heading", { name: "Career Dashboard" })).toBeVisible();
}

const card = (page: Page, title: string) => page.getByRole("heading", { name: title, exact: true });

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

  const tracker = page.getByRole("button", { name: "Application Tracker" });
  await tracker.click();
  await expect(page.getByText("1 active applications")).toBeVisible();

  await page.reload();
  await tracker.click();
  await expect(page.getByText("1 active applications")).toBeVisible();

  const scan = page.waitForResponse("**/api/fetch-live-jobs");
  await page.getByRole("button", { name: "Refresh Matches" }).click();
  expect((await scan).ok()).toBe(true);
  await expect(page.getByRole("button", { name: "Refresh Matches" })).toBeEnabled();
  await expect(page.getByText("1 active applications")).toBeVisible();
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
  const section = "section:has(> form)";
  // The dashboard fades in, and half-faded text would be measured as low contrast.
  await page.waitForFunction(selector => {
    for (let el = document.querySelector(selector); el; el = el.parentElement) {
      if (getComputedStyle(el).opacity !== "1") return false;
    }
    return true;
  }, section);
  expect((await new AxeBuilder({ page }).include(section).analyze()).violations).toEqual([]);
  await addJob(page, `${STUB}/jobs/blocked`);
  await expect(page.getByRole("alert")).toBeVisible();
  expect((await new AxeBuilder({ page }).include(section).analyze()).violations).toEqual([]);
});

test("the API refuses callers who aren't signed in", async ({ request }) => {
  for (const path of ["add-job", "fetch-live-jobs", "parse-cv"]) {
    expect((await request.post(`/api/${path}`, { data: { userId: "someone-else" } })).status()).toBe(401);
  }
});
