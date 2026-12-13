import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;

/**
 * One smoke test against the built app (vite preview, which serves api/*.ts in-process
 * through dev/vite-api.ts). No API key is passed and live reads are switched off, so
 * every path runs through the prepared example: the test can never spend money.
 */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"], viewport: { width: 375, height: 812 } } },
  ],
  webServer: {
    command: `npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    env: { DEMO_LIVE_READS: "false", ANTHROPIC_API_KEY: "" },
  },
});
