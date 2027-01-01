import { expect, type Locator, type Page } from "@playwright/test";

// What the journeys share: the steps a player takes on the way to something else.

/** Opens the game as a new player, who is given a robot with its program open in the editor. */
export async function openGame(page: Page) {
  await page.goto("/");
  await expect(editor(page)).toBeVisible();
}

/** Where the open program is written. */
export const editor = (page: Page) => page.getByRole("region", { name: "Program" });

/**
 * The key the editor takes for its commands. It goes by what the browser says it runs on, and Playwright's
 * WebKit says a Mac wherever it is.
 */
export const editorKey = async (page: Page) =>
  (await page.evaluate(() => navigator.userAgent.includes("Macintosh"))) ? "Meta" : "Control";

/**
 * Puts a program in the editor in place of the one that is there. It should begin with a comment: the editor
 * takes text that begins with an opening bracket's line for typing, and adds a closing bracket of its own.
 */
export async function writeProgram(page: Page, program: string) {
  await editor(page).getByRole("textbox").focus();
  await page.keyboard.press(`${await editorKey(page)}+A`);
  if (page.context().browser()?.browserType().name() === "firefox") await paste(page, program);
  else await page.keyboard.insertText(program);
}

/** Pastes text where the keyboard is. For Firefox, where Playwright's insertText enters more than one line twice over. */
async function paste(page: Page, text: string) {
  const writing = await page.evaluateHandle(() => document.activeElement as HTMLElement);
  const copied = await page.evaluateHandle((value) => {
    const field = document.body.appendChild(document.createElement("textarea"));
    field.value = value;
    field.select();
    return field;
  }, text);
  await page.keyboard.press("ControlOrMeta+C");
  await copied.evaluate((field) => field.remove());
  await writing.evaluate((element) => element.focus());
  await page.keyboard.press("ControlOrMeta+V");
}

/** A picture of the empty space just after a line of the program, which shows whether the line is highlighted. */
export async function besideLine(line: Locator) {
  // The editor draws a line afresh when its colours arrive, so one just found may be gone before it is measured.
  let box: Awaited<ReturnType<Locator["boundingBox"]>> = null;
  await expect.poll(async () => (box = await line.boundingBox()), "where the line is").not.toBeNull();
  const { x, y, width, height } = box!;
  return line.page().screenshot({ clip: { x: x + width + 20, y: y + 4, width: 40, height: height - 8 } });
}

/** The way back to the code screen from the battle screen, and to the battle screen from there. */
export const backToTheCode = (page: Page) => page.getByRole("button", { name: "Back to the code" });
export const backToTheBattle = (page: Page) => page.getByRole("button", { name: "Back to the battle" });

/** What the clock of the battle on show says: the tick, of how many, and the time. */
export const clock = (page: Page) => page.getByText(/^tick \d+ \/ \d+ · \d+:\d\d$/);

/** The bar that goes to any moment of the battle on show. */
export const moment = (page: Page) => page.getByLabel("Moment of the battle");

/** Runs a battle, and goes to its result without watching it through. Gives the result. */
export async function runToResult(page: Page) {
  await page.getByRole("button", { name: "Run" }).click();
  return skipToResult(page);
}

/**
 * Goes to the beginning of a battle just run, and holds it there. Waits for it to be playing first: sent to
 * tick 0 in the moment before it starts by itself, it would still start.
 */
export async function holdAtStart(page: Page) {
  await page.getByRole("button", { name: "Pause" }).click();
  await moment(page).fill("0");
}

/** Goes to the result of the battle on show. */
export async function skipToResult(page: Page) {
  await page.getByRole("button", { name: "Skip to result" }).click();
  const result = page.getByRole("region", { name: "Result" });
  await expect(result).toBeVisible();
  return result;
}

const at = "2026-12-01T10:00:00.000Z";

/** A robot file as the game writes one, with one robot that has these programs as its versions. */
export function robotFile(id: string, name: string, ...programs: string[]) {
  const versions = programs.map((program, i) => ({
    id: `${id}-${i + 1}`,
    number: i + 1,
    program,
    created: at,
    edited: at,
  }));
  const robots = [{ id, name, created: at, edited: at, versions }];
  // Named as no robot file is: what is in it decides.
  return {
    name: "from-a-friend.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(JSON.stringify({ robotsFormatVersion: 2, exported: at, robots })),
  };
}

/** Presses a button that asks for a file, and gives it one: what is in it, or where it is. */
export async function choose(page: Page, button: string, file: ReturnType<typeof robotFile> | string) {
  const choosing = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: button, exact: true }).click();
  await (await choosing).setFiles(file);
}

/** What the player was told, with this in it. The code editor has alerts of its own, which are empty. */
export const message = (page: Page, text: string) => page.getByRole("alert").filter({ hasText: text });
