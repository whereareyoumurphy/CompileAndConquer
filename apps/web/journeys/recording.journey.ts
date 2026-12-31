import { expect, test } from "@playwright/test";
import { openGame, runToResult, skipToResult } from "./playground.ts";

test("save a recording and open it again", async ({ page }, testInfo) => {
  await openGame(page);
  const result = await runToResult(page);
  const headline = await result.getByRole("heading").innerText();
  const table = await result.getByRole("table").innerText();
  // A robot's details wait behind its row until it is chosen.
  await expect(result.getByRole("columnheader", { name: "Used" })).toBeHidden();
  await result.getByRole("button", { name: "Spinner", exact: true }).click();
  const details = result.getByRole("table", { name: "Spinner's details" });
  await expect(details).toContainText("Missiles");
  await expect(details).toContainText("Mines");
  await expect(result).toContainText("Repairs taken");
  await expect(result).toContainText("Health lost to the drain");
  const detailsText = await details.innerText();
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
  await expect(page.getByText("Run a battle and what your robot logged shows here")).toBeVisible();

  const choosing = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Load recording" }).click();
  await (await choosing).setFiles(file);

  await expect(page.getByText(fileName)).toContainText(seed);
  const reopened = await skipToResult(page);
  await expect(reopened.getByRole("heading")).toHaveText(headline);
  expect(await reopened.getByRole("table").innerText()).toBe(table);
  await reopened.getByRole("button", { name: "Spinner", exact: true }).click();
  expect(await reopened.getByRole("table", { name: "Spinner's details" }).innerText()).toBe(detailsText);
});
