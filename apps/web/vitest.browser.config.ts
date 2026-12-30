import { loadSandbox, runBattle, writeRecording, type BattleSetup } from "@compile-and-conquer/engine";
import { playwright } from "@vitest/browser-playwright";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { programs } from "./programPlugin.ts";
import { sha256 } from "./src/sha256.ts";

// The tests that need a real browser: `pnpm test:browser`. They drive the Microsoft Edge
// already on the machine, so no browser is downloaded. Change the channel to "chrome" to
// drive Chrome instead.
const channel = "msedge";

export default defineConfig({
  plugins: [react(), programs()],
  // React is first met when the test of the whole app imports its entry file. Found only
  // then, it would be bundled mid-run and the test reloaded with two copies of it.
  optimizeDeps: { include: ["react", "react-dom/client", "react/jsx-dev-runtime", "react/jsx-runtime"] },
  test: {
    include: ["src/**/*.browser.test.ts"],
    testTimeout: 120_000,
    browser: {
      enabled: true,
      headless: true,
      provider: playwright({ launchOptions: { channel } }),
      instances: [{ browser: "chromium" }],
      screenshotFailures: false,
      commands: {
        /** Computes a battle here in Node, for a test in the browser to compare its own with. */
        async recordingInNode(_context, setup: BattleSetup) {
          const file = writeRecording(runBattle(setup, await loadSandbox()));
          return { length: file.length, sha256: await sha256(file) };
        },
      },
    },
  },
});
