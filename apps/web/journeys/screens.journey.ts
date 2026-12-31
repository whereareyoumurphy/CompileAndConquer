import { expect, test } from "@playwright/test";
import {
  backToTheBattle,
  backToTheCode,
  clock,
  editor,
  openGame,
  runToResult,
  skipToResult,
  writeProgram,
} from "./playground.ts";

const program = `// Stands still, and logs once.
onTick(() => {
  if (battle.tick === 10) log("ten ticks in");
});
`;

test("go from the battle to the code and back, with the battle waiting where it was", async ({ page }) => {
  await openGame(page);
  await expect(backToTheBattle(page)).toBeDisabled();
  await writeProgram(page, program);

  await page.getByRole("button", { name: "Run" }).click();
  await expect(clock(page)).toHaveText(/^tick [1-9]/);
  await expect(editor(page)).toBeHidden();
  // Left while it is playing, not paused by hand.
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await backToTheCode(page).click();
  await expect(editor(page)).toBeVisible();
  await expect(clock(page)).toBeHidden();
  const left = await clock(page).textContent();
  // Long enough for playback to have moved on by many ticks, had it not been paused.
  await page.waitForTimeout(500);

  await backToTheBattle(page).click();
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
  await expect(clock(page)).toHaveText(left!);
  await expect(editor(page)).toBeHidden();

  // The last battle's log is beside the code too, and leads to its line without leaving it.
  await backToTheCode(page).click();
  await page.getByRole("listitem").filter({ hasText: "ten ticks in" }).click();
  await expect(editor(page)).toBeVisible();
  await backToTheBattle(page).click();
  await expect(clock(page)).toHaveText(/^tick 10 \//);

  // The very beginning is a place to keep like any other.
  await page.getByLabel("Moment of the battle").fill("0");
  await backToTheCode(page).click();
  await backToTheBattle(page).click();
  await page.waitForTimeout(500);
  await expect(clock(page)).toHaveText(/^tick 0 \//);

  // Selecting an entry's text, to copy it, is not a click on the entry.
  await page.getByRole("tab", { name: "Log" }).click();
  const box = (await page.getByText("ten ticks in").filter({ visible: true }).boundingBox())!;
  await page.mouse.move(box.x + 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 60, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  expect(await page.evaluate(() => getSelection()!.toString())).toMatch(/^ten/);
  await expect(clock(page)).toHaveText(/^tick 0 \//);
});

test("put the result away to see the arena, and find it again", async ({ page }) => {
  await openGame(page);
  const result = await runToResult(page);
  await expect(result.getByRole("button", { name: /Run again/ })).toHaveCount(2);
  await result.getByRole("button", { name: "Close" }).click();
  await expect(result).toBeHidden();
  await skipToResult(page);
});

test("read the reference beside the code, with the setup folded out of its way", async ({ page }) => {
  await openGame(page);
  const setup = page.getByRole("group", { name: "Battle setup" });
  await expect(setup).toBeVisible();
  await page.getByRole("tab", { name: "Reference" }).click();
  await expect(page.getByRole("region", { name: "Program reference" })).toBeVisible();
  await expect(setup).toBeHidden();
  await expect(page.getByText("Open field · 3 robots · 3 min")).toBeVisible();
  await expect(page.getByRole("button", { name: "Run" })).toBeEnabled();
  await page.getByRole("button", { name: "Change" }).click();
  await expect(setup).toBeVisible();
});

test("look up a rule in the reference, and follow it to the sample robot that shows it", async ({ page }) => {
  await openGame(page);
  await page.getByRole("tab", { name: "Reference" }).click();
  const reference = page.getByRole("region", { name: "Program reference" });
  const search = reference.getByRole("searchbox");
  const headings = reference.getByRole("heading", { level: 2 });

  // The rules are searched as well as the API, which comes first.
  await search.fill("works out shield");
  await expect(headings).toHaveText(["Energy, shield and charge"]);
  await search.fill("raiseShield");
  await expect(headings.first()).toHaveText("Actions");
  await expect(headings).toContainText(["Energy, shield and charge"]);
  await search.fill("wibble");
  await expect(reference.getByText('Nothing in the reference has "wibble".')).toBeVisible();

  await search.fill("works out shield");
  await reference.getByRole("link", { name: "Guard" }).click();
  await expect(editor(page).getByText("// Guard shields itself, and only for as long as it must")).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy as a new robot" })).toBeVisible();
  // The reference stays open beside the program.
  await expect(search).toHaveValue("works out shield");
});

test("a refused file is told of on either screen, until the message is dismissed", async ({ page }) => {
  await openGame(page);
  const chooseFile = async (button: string, name: string) => {
    const choosing = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: button }).click();
    await (await choosing).setFiles({ name, mimeType: "application/json", buffer: Buffer.from("no such thing") });
  };
  await chooseFile("Load recording", "not-a-recording.json");
  await chooseFile("Import", "not-a-robot.json");
  const recording = page.getByRole("alert").filter({ hasText: "not-a-recording.json" });
  const robot = page.getByRole("alert").filter({ hasText: "not-a-robot.json" });
  await expect(recording).toBeVisible();
  await expect(robot).toBeVisible();

  // Neither carrying on with the code nor running a battle takes a message away.
  await writeProgram(page, program);
  await page.getByRole("button", { name: "Run" }).click();
  await expect(clock(page)).toBeVisible();
  await expect(recording).toBeVisible();
  await recording.getByRole("button", { name: "Dismiss" }).click();
  await expect(recording).toBeHidden();
  await expect(robot).toBeVisible();
});

test("the view options are always in sight, and the choice of radar is remembered", async ({ page }) => {
  await openGame(page);
  await page.getByRole("button", { name: "Run" }).click();
  await expect(clock(page)).toBeVisible();
  const view = page.getByRole("group", { name: "View" });
  const pressed = async () => view.getByRole("button", { pressed: true }).allInnerTexts();
  expect(await pressed()).toEqual(["All", "Name tags"]);
  await expect(view.getByRole("button")).toHaveText([
    "Chosen",
    "All",
    "Off",
    "Name tags",
    "Closer view",
    "Grid",
    "Trails",
  ]);

  await view.getByRole("button", { name: "Off" }).click();
  await view.getByRole("button", { name: "Trails" }).click();
  expect(await pressed()).toEqual(["Off", "Name tags", "Trails"]);
  await skipToResult(page);
  await expect(view).toBeVisible();

  await page.reload();
  await expect(editor(page)).toBeVisible();
  await page.getByRole("button", { name: "Run" }).click();
  await expect(clock(page)).toBeVisible();
  expect(await pressed()).toEqual(["Off", "Name tags"]);
});

test("a battle that cannot be computed says so beside the code", async ({ page }) => {
  await page.route(/battleWorker/, (route) => route.abort());
  await openGame(page);
  await page.getByRole("button", { name: "Run" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "The battle could not be computed" })).toBeVisible();
  await expect(editor(page)).toBeVisible();
  await expect(backToTheBattle(page)).toBeDisabled();
});

test("a battle nobody fights in says when the drain is on, and that it ended the battle", async ({ page }) => {
  await openGame(page);
  await writeProgram(page, program);
  // That leaves a Sitting Duck, which does nothing either.
  await page.getByRole("button", { name: "One fewer Spinner" }).click();
  const result = await runToResult(page);
  await expect(result.getByRole("heading")).toHaveText(/^The drain ends the battle after 1:04: /);
  await result.getByRole("button", { name: "Close" }).click();
  const drain = page.getByRole("status").filter({ hasText: /^Drain$/ });
  await expect(drain).toBeVisible();
  await expect(page.getByText("The drain starts: every robot loses health until they fight")).toBeVisible();

  const moment = page.getByLabel("Moment of the battle");
  await moment.fill("359");
  await expect(drain).toBeHidden();
  await moment.fill("360");
  await expect(drain).toBeVisible();
});
