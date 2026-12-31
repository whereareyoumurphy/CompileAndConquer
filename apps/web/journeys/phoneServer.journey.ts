import { get } from "node:https";
import { expect, test } from "@playwright/test";
import { serveToPhone } from "../phoneServer.ts";
import { phoneServerUrl } from "../playwright.config.ts";
import { openGame, runToResult } from "./playground.ts";

// The game as `pnpm serve:phone` serves it, in place of the server of the other journeys.
test.use({ baseURL: phoneServerUrl, ignoreHTTPSErrors: true });

/**
 * Asks for a path exactly as it is written. A browser, and Playwright's own requests, would tidy the dots away first.
 * The one certificate it trusts is the server's own, so that certificate has to be right for the address.
 */
const ask = (url: string, path: string, certificate: string) =>
  new Promise<{ status?: number; body: string }>((resolve, reject) => {
    get(url, { path, ca: certificate }, (response) => {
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
  // Started here and not by the command, since only then is its certificate known.
  const address = "127.0.0.1";
  const port = 4182;
  const { cert, close } = await serveToPhone(address, port);
  const asked = (path: string) => ask(`https://${address}:${port}`, path, cert);
  expect((await asked("/")).status).toBe(200);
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
    const { status, body } = await asked(path);
    expect(status, path).toBeGreaterThanOrEqual(400);
    expect(body, path).not.toMatch(/compile-and-conquer|createRoot|root:|\[fonts\]/);
  }
  await close();
});
