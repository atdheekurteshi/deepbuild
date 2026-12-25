import { defineConfig, devices } from "@playwright/test";

const unitOnly = process.argv.includes("--project=unit");
const stubUrl = "http://127.0.0.1:4010";

export default defineConfig({
  testDir: "./tests",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  expect: { timeout: 10_000 },
  use: { baseURL: "http://127.0.0.1:3000", trace: "retain-on-failure" },
  projects: [
    { name: "unit", testMatch: /.*\.unit\.ts/ },
    { name: "server", testMatch: /.*\.server\.ts/ },
    { name: "desktop", testMatch: /.*\.e2e\.ts/, use: devices["Desktop Chrome"] },
    { name: "mobile", testMatch: /.*\.e2e\.ts/, use: devices["Pixel 7"] },
  ],
  webServer: unitOnly ? undefined : [
    { command: "tsx tests/support/stub-server.ts", url: `${stubUrl}/health` },
    {
      command: "tsx tests/support/start-app.ts",
      url: "http://127.0.0.1:3000",
      env: {
        VITE_USE_FIREBASE_EMULATOR: "true",
        GEMINI_API_KEY: "test-key",
        GOOGLE_GEMINI_BASE_URL: stubUrl,
        STUB_URL: stubUrl,
        JOB_LINK_GLOBAL_DAILY_LIMIT: "1000",
        ...Object.fromEntries(["JOB_REFRESH", "CV_AI", "CV_FILE", "OPTIONAL_AI"].flatMap(name => [
          [`${name}_ENABLED`, "true"],
          [`${name}_USER_DAILY_LIMIT`, "20"],
          [`${name}_GLOBAL_DAILY_LIMIT`, "1000"],
        ])),
      },
    },
  ],
});
