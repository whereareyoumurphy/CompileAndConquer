import { get } from "node:https";
import { expect, test } from "@playwright/test";
import { phoneServerUrl } from "../playwright.config.ts";
import { openGame, runToResult } from "./playground.ts";

// The game as `pnpm serve:phone` serves it, in place of the server of the other journeys.
test.use({ baseURL: phoneServerUrl, ignoreHTTPSErrors: true });

/** Asks for a path exactly as it is written. A browser, and Playwright's own requests, would tidy the dots away first. */
const ask = (path: string) =>
  new Promise<{ status?: number; body: string }>((resolve, reject) => {
    get(phoneServerUrl, { path, rejectUnauthorized: false }, (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (part: string) => (body += part));
      response.on("end", () => resolve({ status: response.statusCode, body }));
    }).on("error", reject);
  });

test("a battle runs in the game served to a phone", async ({ page }) => {
  await openGame(page);
  expect(await page.evaluate(() => isSecureContext)).toBe(true);
  await runToResult(page);
});

test("nothing but the built game is served to a phone", async () => {
  expect((await ask("/")).status).toBe(200);
  for (const path of [
    "/package.json",
    "/src/main.tsx",
    "/../package.json",
    "/../index.html",
    "/..%2findex.html",
    "/%2e%2e/package.json",
    "/..%2fpackage.json",
    "/..%5cpackage.json",
    "/assets/../../package.json",
    "/@fs/etc/passwd",
    "/@fs/C:/Windows/win.ini",
    "//etc/passwd",
    "/C:/Windows/win.ini",
  ]) {
    const { status, body } = await ask(path);
    expect(status, path).toBeGreaterThanOrEqual(400);
    expect(body, path).not.toMatch(/compile-and-conquer|createRoot|root:|\[fonts\]/);
  }
});
