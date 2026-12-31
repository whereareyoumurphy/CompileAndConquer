import { expect, test } from "@playwright/test";
import { backToTheBattle, besideLine, clock, editor, openGame, runToResult, writeProgram } from "./playground.ts";

// Logs once, on a tick and a line that nothing else has.
const program = `// Waits a while, then says so.
onTick(() => {
  setSpeed(1);
  if (battle.tick === 25) {
    log("this is tick", battle.tick);
  }
});
`;

test("write a program, run a battle, see the result, and follow a log entry back to its line", async ({ page }) => {
  await openGame(page);
  await writeProgram(page, program);
  const loggingLine = editor(page).getByText('log("this is tick", battle.tick);');
  const otherLine = editor(page).getByText("setSpeed(1);");
  await expect(loggingLine).toBeVisible();
  // A line is highlighted by its colour alone, so what is compared is how it looks before and after.
  const before = { loggingLine: await besideLine(loggingLine), otherLine: await besideLine(otherLine) };

  const result = await runToResult(page);
  // The player's robot and the two sample robots of a first battle, under a line on how it ended.
  await expect(result.getByRole("heading")).toHaveText(/ after \d+:\d\d/);
  for (const name of ["Robot 1", "Sitting Duck", "Spinner"])
    await expect(result.getByRole("cell", { name, exact: true })).toBeVisible();

  await page.getByRole("tab", { name: "Log" }).click();
  const entry = page.getByRole("listitem").filter({ hasText: "this is tick 25" });
  await expect(entry).toContainText("line 5");
  await entry.click();
  // The line is on the code screen.
  await expect(loggingLine).toBeVisible();
  await expect
    .poll(async () => before.loggingLine.equals(await besideLine(loggingLine)), "the line that logged looks as it did")
    .toBe(false);
  expect(before.otherLine.equals(await besideLine(otherLine)), "another line looks as it did").toBe(true);

  // And the battle is held at the moment it was written.
  await backToTheBattle(page).click();
  await expect(clock(page)).toHaveText(/^tick 25 \//);
});

test("read a sample robot's program, then watch all eight sample robots fight", async ({ page }) => {
  await openGame(page);
  const list = page.getByRole("list", { name: "Sample robots" });
  await expect(list.getByRole("listitem")).toHaveText([
    "Sitting Ducklevel 1",
    "Spinnerlevel 2",
    "Wall-huggerlevel 3",
    "Dodgerlevel 4",
    "Bulllevel 5",
    "Guardlevel 6",
    "Scavengerlevel 7",
    "Hunterlevel 8",
  ]);
  await list.getByRole("button", { name: /^Bull/ }).click();
  await expect(editor(page).getByText("// Bull closes in, lines up and charges")).toBeVisible();

  // With a sample's program on show no robot of the player's enters, so all eight have a place.
  const added = ["Wall-hugger", "Dodger", "Bull", "Guard", "Scavenger", "Hunter"];
  for (const name of added) await page.getByRole("button", { name: `One more ${name}` }).click();
  await expect(page.getByRole("heading", { name: "Robots · 8 of 8" })).toBeVisible();

  const result = await runToResult(page);
  for (const name of ["Sitting Duck", "Spinner", ...added])
    await expect(result.getByRole("cell", { name, exact: true })).toBeVisible();
});
