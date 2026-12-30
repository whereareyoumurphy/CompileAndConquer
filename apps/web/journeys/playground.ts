import { expect, type Locator, type Page } from "@playwright/test";

// What the journeys share: the steps a player takes on the way to something else.

/** Opens the game as a new player, who is given a robot with its program open in the editor. */
export async function openGame(page: Page) {
  await page.goto("/");
  await expect(editor(page)).toBeVisible();
}

/** Where the open program is written. */
export const editor = (page: Page) => page.getByRole("region", { name: "Program" });

/** Puts a program in the editor in place of the one that is there. */
export async function writeProgram(page: Page, program: string) {
  await editor(page).getByRole("textbox").focus();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText(program);
}

/** A picture of the empty space just after a line of the program, which shows whether the line is highlighted. */
export async function besideLine(line: Locator) {
  // The editor draws a line afresh when its colours arrive, so one just found may be gone before it is measured.
  let box: Awaited<ReturnType<Locator["boundingBox"]>> = null;
  await expect.poll(async () => (box = await line.boundingBox()), "where the line is").not.toBeNull();
  const { x, y, width, height } = box!;
  return line.page().screenshot({ clip: { x: x + width + 20, y: y + 4, width: 40, height: height - 8 } });
}

/** Runs a battle, and goes to its result without watching it through. Gives the result. */
export async function runToResult(page: Page) {
  await page.getByRole("button", { name: "Run" }).click();
  return skipToResult(page);
}

/** Goes to the result of the battle on show. */
export async function skipToResult(page: Page) {
  await page.getByRole("button", { name: "Skip to result" }).click();
  const result = page.getByRole("region", { name: "Result" });
  await expect(result).toBeVisible();
  return result;
}
