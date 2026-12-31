import { defineConfig } from "@playwright/test";

// Whole journeys through the built game, in Playwright's own Chromium: `pnpm test:journeys`,
// which builds the game first.

// Not the dev server's port, so that a dev server left running is never what is tested.
const port = 4180;

// The game as it is served to a phone, but to this computer only, and on a port of its own.
const phoneAddress = "127.0.0.1";
const phonePort = 4181;
export const phoneServerUrl = `https://${phoneAddress}:${phonePort}`;

export default defineConfig({
  testDir: "journeys",
  testMatch: "*.journey.ts",
  // A battle is computed on the way, on machines of any speed.
  timeout: 60_000,
  expect: { timeout: 15_000 },
  // The report holds the trace of each journey that failed: every step, with the page as it stood.
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${port}`,
    browserName: "chromium",
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: `vite preview --port ${port} --strictPort`,
      url: `http://localhost:${port}`,
      // Whatever else is on the port may not be this build.
      reuseExistingServer: false,
    },
    {
      command: `node servePhone.ts ${phoneAddress} ${phonePort}`,
      url: phoneServerUrl,
      ignoreHTTPSErrors: true,
      reuseExistingServer: false,
    },
  ],
});
