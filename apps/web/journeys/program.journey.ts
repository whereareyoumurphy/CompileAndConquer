import { expect, test } from "@playwright/test";
import { besideLine, editor, openGame, runToResult, writeProgram } from "./playground.ts";

// Logs once, on a tick and a line that nothing else has.
const program = `// Waits a while, then says so.
onTick(() => {
  setSpeed(1);
  if (battle.tick === 25) {
    log("this is tick", battle.tick);
  }
});
`;

test("write a program, run a battle, see the result, and follow a log line back to the program", async ({ page }) => {
  await openGame(page);
  await writeProgram(page, program);
  const writer = editor(page).getByText('log("this is tick", battle.tick);');
  await expect(writer).toBeVisible();
  await expect(editor(page).getByText("No problems.")).toBeVisible();

  const result = await runToResult(page);
  // The player's robot and the two sample robots of a first battle, under a line on how it ended.
  await expect(result.getByRole("heading")).toHaveText(/ after \d+:\d\d/);
  for (const name of ["Robot 1", "Sitting Duck", "Spinner"])
    await expect(result.getByRole("cell", { name, exact: true })).toBeVisible();

  const entry = page.getByRole("listitem").filter({ hasText: "this is tick 25" });
  await expect(entry).toContainText("line 5");

  // The line is marked by its colour alone, so what is compared is how it looks: the line that
  // wrote the entry changes, and another does not.
  const another = editor(page).getByText("setSpeed(1);");
  const before = { writer: await besideLine(writer), another: await besideLine(another) };
  await entry.click();
  await expect(page.getByText(/^tick 25 \//)).toBeVisible();
  await expect.poll(async () => before.writer.equals(await besideLine(writer)), "the line looks as it did").toBe(false);
  expect(before.another.equals(await besideLine(another)), "another line looks as it did").toBe(true);
});
