import { expect, test } from "@playwright/test";
import { openGame, runToResult, skipToResult } from "./playground.ts";

test("save a recording and open it again", async ({ page }, testInfo) => {
  await openGame(page);
  const result = await runToResult(page);
  const headline = await result.getByRole("heading").innerText();
  const table = await result.getByRole("table").innerText();
  const seedText = /seed \d+$/;
  const seed = (await page.getByText(seedText).innerText()).match(seedText)![0];

  const downloading = page.waitForEvent("download");
  await result.getByRole("button", { name: "Download recording" }).click();
  const download = await downloading;
  const fileName = download.suggestedFilename();
  expect(fileName).toMatch(/^battle-open-field-seed-\d+\.json\.gz$/);
  const file = testInfo.outputPath(fileName);
  await download.saveAs(file);

  // Nothing of the battle outlives the page, so what is shown next can only come from the file.
  await page.reload();
  await expect(page.getByText("Run a battle and it plays here")).toBeVisible();

  const choosing = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Load recording" }).click();
  await (await choosing).setFiles(file);

  await expect(page.getByText(fileName)).toContainText(seed);
  const reopened = await skipToResult(page);
  await expect(reopened.getByRole("heading")).toHaveText(headline);
  expect(await reopened.getByRole("table").innerText()).toBe(table);
});
