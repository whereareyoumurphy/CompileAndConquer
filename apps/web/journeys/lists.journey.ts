import { expect, test, type Page } from "@playwright/test";
import {
  backToTheBattle,
  backToTheCode,
  clock,
  editor,
  holdAtStart,
  moment,
  openGame,
  writeProgram,
} from "./playground.ts";

// Logs often, but not at once: at the beginning of the battle none of it has been reached.
const program = `// Counts the ticks.
onTick(() => {
  if (battle.tick % 5 === 0 && battle.tick > 0) log("counted", battle.tick);
});
`;

/** The rows of the log or the commentary on show, and the way to go to a tick from each. */
const rows = (page: Page) => page.getByRole("tabpanel").filter({ visible: true }).getByRole("listitem");
const rowAt = (page: Page, tick: number) => page.getByRole("button", { name: `Go to tick ${tick}`, exact: true });
/** The row the keyboard is on. */
const focusedRow = (page: Page) => rows(page).filter({ has: page.locator(":focus") });

/** Runs a battle that nobody fights in, which is long, and holds it at its beginning. */
async function runQuietBattle(page: Page) {
  await openGame(page);
  await writeProgram(page, program);
  await page.getByRole("button", { name: "One fewer Spinner" }).click();
  await page.getByRole("button", { name: "Run" }).click();
  await holdAtStart(page);
}

test("the log is one tab stop, and the arrow keys go from row to row", async ({ page }) => {
  await runQuietBattle(page);
  await page.getByRole("tab", { name: "Log" }).click();
  const download = page.getByRole("button", { name: "Download log" });
  expect(await rows(page).count()).toBeGreaterThan(100);

  // None of it has been reached, so Tab goes to the first row. The next leaves the log.
  await download.focus();
  await page.keyboard.press("Tab");
  await expect(rowAt(page, 5)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(focusedRow(page)).toHaveCount(0);

  // Later it goes to the latest row reached, and so does Shift+Tab from the other side.
  await moment(page).fill("303");
  await expect(rowAt(page, 300)).toBeInViewport();
  await download.focus();
  await page.keyboard.press("Tab");
  await expect(rowAt(page, 300)).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(rowAt(page, 305)).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(download).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(rowAt(page, 300)).toBeFocused();

  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(rowAt(page, 290)).toBeFocused();
  await page.keyboard.press("Home");
  await expect(rowAt(page, 5)).toBeFocused();
  await expect(rowAt(page, 5)).toBeInViewport({ ratio: 0.9 });
  await page.keyboard.press("ArrowUp");
  await expect(rowAt(page, 5)).toBeFocused();
  await page.keyboard.press("End");
  const last = rows(page).last().getByRole("button");
  await expect(last).toBeFocused();
  await expect(last).toBeInViewport({ ratio: 0.9 });
  await page.keyboard.press("ArrowDown");
  await expect(last).toBeFocused();
  expect(await page.evaluate(() => document.scrollingElement!.scrollTop), "how far the page scrolled").toBe(0);
  // Moving about the log goes nowhere in the battle.
  await expect(clock(page)).toHaveText(/^tick 303 \//);
});

test("Enter and Space on a row go to its tick, and to its line", async ({ page }) => {
  await runQuietBattle(page);
  await page.getByRole("tab", { name: "Log" }).click();
  for (const [key, tick] of [
    ["Enter", 10],
    ["Space", 15],
  ] as const) {
    await rowAt(page, tick - 5).focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press(key);
    // The line is on the code screen.
    await expect(editor(page)).toBeVisible();
    await backToTheBattle(page).click();
    await expect(clock(page)).toHaveText(new RegExp(`^tick ${tick} /`));
  }

  // The log beside the code is the same.
  await backToTheCode(page).click();
  await page.getByRole("button", { name: "Download log" }).focus();
  await page.keyboard.press("Tab");
  await expect(rowAt(page, 15)).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await backToTheBattle(page).click();
  await expect(clock(page)).toHaveText(/^tick 20 \//);
});

test("while the battle plays, the keyboard stays on its row and the row in sight", async ({ page }) => {
  await runQuietBattle(page);
  await page.getByRole("tab", { name: "Log" }).click();
  await page.getByRole("button", { name: "8×" }).click();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Download log" }).focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Home");
  // Far enough for the latest row to be well out of sight of the first.
  await expect(clock(page)).toHaveText(/^tick ([5-9]\d\d|1\d{3}) /);
  await expect(rowAt(page, 5)).toBeFocused();
  await expect(rowAt(page, 5)).toBeInViewport({ ratio: 0.9 });

  // At the end of the battle no more rows are reached. The latest is brought back into sight all the same, once the
  // keyboard has left.
  // The rest of the battle and the winner moment take ten seconds, and longer on a slow machine.
  await expect(page.getByRole("region", { name: "Result" })).toBeVisible({ timeout: 40_000 });
  await expect(rowAt(page, 5)).toBeInViewport({ ratio: 0.9 });
  await page.keyboard.press("Shift+Tab");
  await expect(rows(page).last()).toBeInViewport({ ratio: 0.9 });
});

test("text selected from a row's tick does not stop the list following playback", async ({ page }) => {
  await runQuietBattle(page);
  await page.getByRole("tab", { name: "Log" }).click();
  await page.getByRole("button", { name: "4×" }).click();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  const tick = (await rowAt(page, 5).boundingBox())!;
  await page.mouse.move(tick.x + 1, tick.y + tick.height / 2);
  await page.mouse.down();
  await page.mouse.move(tick.x + 100, tick.y + tick.height / 2, { steps: 4 });
  await page.mouse.up();
  // A key that does not move the keyboard makes no difference, though browsers show the focus from then on.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect(clock(page)).toHaveText(/^tick ([5-9]\d\d|1\d{3}) /);
  await expect(rowAt(page, 5)).not.toBeInViewport();
});

test("a list left by going to the code follows playback again", async ({ page }) => {
  await runQuietBattle(page);
  await page.getByRole("tab", { name: "Log" }).click();
  await page.getByRole("button", { name: "4×" }).click();
  await page.getByRole("button", { name: "Download log" }).focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(editor(page)).toBeVisible();
  await backToTheBattle(page).click();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(clock(page)).toHaveText(/^tick ([5-9]\d\d|1\d{3}) /);
  await expect(rowAt(page, 5)).not.toBeInViewport();
});

test("the commentary is one tab stop too", async ({ page }) => {
  await runQuietBattle(page);
  // At the end all of it has been reached. Its first line is the start of the drain.
  await moment(page).press("End");
  const commentary = page.getByRole("tab", { name: "Commentary" });
  const lines = rows(page).getByRole("button");
  await commentary.focus();
  await page.keyboard.press("Tab");
  await expect(lines.last()).toBeFocused();
  await page.keyboard.press("Home");
  await expect(lines.first()).toBeFocused();
  await expect(focusedRow(page)).toContainText("The drain starts");
  await page.keyboard.press("Enter");
  await expect(clock(page)).toHaveText(/^tick 360 \//);
  await page.keyboard.press("Tab");
  await expect(focusedRow(page)).toHaveCount(0);
});

test("another robot's log has a tab stop of its own, and an empty one has none", async ({ page }) => {
  await runQuietBattle(page);
  await page.getByRole("tab", { name: "Log" }).click();
  await moment(page).fill("100");
  await rowAt(page, 100).focus();
  await page.keyboard.press("Home");
  const robots = page.getByRole("group", { name: "Robots" });
  await robots.getByRole("button", { name: /Sitting Duck/ }).click();
  await expect(page.getByText("Nothing was logged in this battle.").filter({ visible: true })).toBeVisible();
  await page.getByRole("tab", { name: "Log" }).focus();
  await page.keyboard.press("Tab");
  expect(
    await page.evaluate(() => document.activeElement!.closest('[role="tabpanel"]') !== null),
    "whether the keyboard is in the log",
  ).toBe(false);

  await robots.getByRole("button", { name: /Robot 1/ }).click();
  await page.getByRole("button", { name: "Download log" }).focus();
  await page.keyboard.press("Tab");
  await expect(rowAt(page, 100)).toBeFocused();
});

test("a row's text can be selected by a drag that starts on its tick", async ({ page }) => {
  await runQuietBattle(page);
  await page.getByRole("tab", { name: "Log" }).click();
  const from = (await rowAt(page, 25).boundingBox())!;
  const to = (await rows(page).filter({ hasText: "counted 25" }).first().getByText("counted").boundingBox())!;
  await page.mouse.move(from.x + 1, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + 60, to.y + to.height / 2, { steps: 8 });
  await page.mouse.up();
  expect(await page.evaluate(() => getSelection()!.toString())).toMatch(/^25\s*counted/);
  await expect(clock(page)).toHaveText(/^tick 0 \//);
});
