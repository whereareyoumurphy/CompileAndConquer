import { expect, test, type Page } from "@playwright/test";
import { backToTheBattle, backToTheCode, clock, openGame, runToResult, writeProgram } from "./playground.ts";

const program = `// Stands still.
onTick(() => {});
`;

const result = (page: Page) => page.getByRole("region", { name: "Result" });
const lead = (page: Page) => page.getByText("And the win is shared by…");
const figures = (page: Page) => page.getByText("0 damage dealt, 1 health left each");

/** Runs a battle between two robots that do nothing, which the drain ends with the win shared, and puts its result away. */
async function runDrained(page: Page) {
  await openGame(page);
  await writeProgram(page, program);
  await page.getByRole("button", { name: "One fewer Spinner" }).click();
  await (await runToResult(page)).getByRole("button", { name: "Close" }).click();
}

/** Plays the last second of the battle on show, until the winner moment begins. */
async function playToTheEnd(page: Page) {
  const last = Number((await clock(page).innerText()).match(/\/ (\d+)/)![1]);
  await page.getByLabel("Moment of the battle").fill(String(last - 24));
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(lead(page)).toBeVisible();
  await expect(result(page)).toBeHidden();
}

test("a battle played to its end shows who won, and then the result", async ({ page }) => {
  await runDrained(page);
  await playToTheEnd(page);
  await expect(page.getByText("The drain ends the battle: the best are level on")).toBeVisible();
  await expect(figures(page)).toBeVisible();
  const moment = page.getByRole("status").filter({ has: lead(page) });
  await expect(moment).toContainText("Robot 1");
  await expect(moment).toContainText("Sitting Duck");
  await expect(result(page)).toBeHidden();
  // Nobody presses anything.
  await expect(result(page)).toBeVisible();
  await expect(lead(page)).toBeHidden();
});

test("a click or a key skips the winner moment, and does nothing else", async ({ page }) => {
  await runDrained(page);
  const watched = page.getByRole("group", { name: "Robots" }).getByRole("button", { pressed: true });
  await expect(watched).toContainText("Robot 1");
  const atTheEnd = async () => {
    await expect(result(page)).toBeVisible();
    await expect(lead(page)).toBeHidden();
    await expect(clock(page)).toHaveText(/^tick (\d+) \/ \1 /);
    await expect(watched).toContainText("Robot 1");
  };

  await playToTheEnd(page);
  // On the name of the other robot.
  await expect(figures(page)).toBeVisible();
  await page.getByRole("status").getByText("Sitting Duck").click();
  await atTheEnd();

  // The Play button was pressed last, and Space would press it again: from the end, that is to start over.
  await playToTheEnd(page);
  await page.keyboard.press("Space");
  await atTheEnd();

  // Aimed at Pause, a click can come just too late, when the button is Play again.
  await playToTheEnd(page);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await atTheEnd();

  // Held down, Enter would press it again and again.
  await playToTheEnd(page);
  for (let i = 0; i < 3; i++) await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await atTheEnd();

  await playToTheEnd(page);
  await page.keyboard.press("Shift");
  await expect(lead(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await atTheEnd();
});

test("going back from the end cancels the winner moment, and playing to the end shows it again", async ({ page }) => {
  await runDrained(page);
  await playToTheEnd(page);
  await page.getByRole("button", { name: "Back one tick" }).click();
  await expect(lead(page)).toBeHidden();
  await expect(clock(page)).not.toHaveText(/^tick (\d+) \/ \1 /);
  // Longer than the moment would have had left.
  await page.waitForTimeout(5500);
  await expect(result(page)).toBeHidden();

  await playToTheEnd(page);
  await page.getByLabel("Moment of the battle").fill("100");
  await expect(lead(page)).toBeHidden();
  await expect(result(page)).toBeHidden();

  // Asked for outright, the result comes without it.
  await page.getByRole("button", { name: "Skip to result" }).click();
  await expect(result(page)).toBeVisible();
  await expect(lead(page)).toBeHidden();

  await playToTheEnd(page);
  await backToTheCode(page).click();
  await backToTheBattle(page).click();
  await expect(result(page)).toBeVisible();
});
