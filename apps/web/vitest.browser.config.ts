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

// The nightly checks set TEST_BROWSER, to drive Playwright's own Firefox or WebKit instead.
const browsers = ["chromium", "firefox", "webkit"] as const;
const asked = process.env.TEST_BROWSER || "chromium";
const browser = browsers.find((name) => name === asked);
if (!browser) throw new Error(`TEST_BROWSER is "${asked}". It can be ${browsers.join(", ")}.`);

export default defineConfig({
  plugins: [react(), programs()],
  // Some packages are first met only when a test imports what uses them, or when the app is run. Found
  // only then, they would be bundled mid-run and the test reloaded with two copies of React.
  optimizeDeps: {
    include: [
      "react",
      "react-dom/client",
      "react/jsx-dev-runtime",
      "react/jsx-runtime",
      "sucrase/dist/index.js",
      "sucrase/dist/parser/index.js",
      "sucrase/dist/parser/traverser/base.js",
      "sucrase/dist/parser/tokenizer/index.js",
      "sucrase/dist/parser/tokenizer/keywords.js",
      "sucrase/dist/parser/tokenizer/types.js",
      "three",
      "three/examples/jsm/utils/BufferGeometryUtils.js",
    ],
  },
  test: {
    include: ["src/**/*.browser.test.ts"],
    testTimeout: 120_000,
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(browser === "chromium" ? { launchOptions: { channel } } : {}),
      instances: [{ browser }],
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
