import { expect, test, type Page } from "@playwright/test";
import { editor, editorKey, openGame, runToResult, writeProgram } from "./playground.ts";

const at = "2026-12-01T10:00:00.000Z";

/** A robot file as the game writes one, with one robot that has these programs as its versions. */
function robotFile(id: string, name: string, ...programs: string[]) {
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

async function choose(page: Page, button: string, file: ReturnType<typeof robotFile>) {
  const choosing = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: button, exact: true }).click();
  await (await choosing).setFiles(file);
}

/** What the player was told, with this in it. The code editor has alerts of its own, which are empty. */
const message = (page: Page, text: string) => page.getByRole("alert").filter({ hasText: text });

const mine = (page: Page) => page.getByRole("list", { name: "Your robots" });

test("import a robot, be told which version cannot fight, and fight with it: its name and log are only text", async ({
  page,
}) => {
  // If either were taken for markup it would put a picture on the page, which would fail to load and say so.
  const markup = (said: string) => `<img src="x:" onerror="document.title='${said}'">`;
  const broken = "// Not finished.\nonTick(() => {\n  setSpeed(3;\n});\n";
  const sound = `// Says who it is.\nlog(${JSON.stringify(markup("logged"))});\nonTick(() => setSpeed(1));\n`;
  await openGame(page);
  const title = await page.title();
  await choose(page, "Import", robotFile("friend", markup("named"), broken, sound));

  await expect(message(page, `This version cannot fight: ${markup("named")} v1 (error on line 3).`)).toBeVisible();
  await expect(
    mine(page)
      .getByRole("listitem")
      .filter({ hasText: markup("named") }),
  ).toBeVisible();
  await expect(editor(page).getByText("// Says who it is.")).toBeVisible();
  await page.getByLabel("Robot to add").selectOption("friend");
  await expect(page.getByLabel("Version to add").getByRole("option", { name: "v1 (cannot fight)" })).toBeDisabled();

  const result = await runToResult(page);
  await expect(result.getByRole("cell", { name: markup("named") })).toBeVisible();
  await page.getByRole("tab", { name: "Log" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: markup("logged") })).toBeVisible();
  await expect(page.locator("img")).toHaveCount(0);
  expect(await page.title()).toBe(title);
});

test("a robot none of whose versions can fight is shown as such, and cannot be added to a battle", async ({ page }) => {
  await openGame(page);
  await choose(page, "Import", robotFile("friend", "Wreck", "setSpeed(3;"));
  await expect(message(page, "No version of Wreck can fight.")).toBeVisible();
  await expect(mine(page).getByRole("listitem").filter({ hasText: "Wreck" })).toContainText("Cannot fight");
  await expect(page.getByLabel("Robot to add").getByRole("option", { name: "Wreck (cannot fight)" })).toBeDisabled();
});

test("import a robot that is already there: skip it, keep both, or replace it", async ({ page }) => {
  const file = robotFile("friend", "Stalker", "// As it was sent.\nonTick(() => {});\n");
  await openGame(page);
  await choose(page, "Import", file);
  await expect(editor(page).getByText("// As it was sent.")).toBeVisible();
  await choose(page, "Import", file);
  await expect(message(page, "Skipped Stalker")).toBeVisible();

  await writeProgram(page, "// Changed here.\n");
  await expect(editor(page).getByText("// Changed here.")).toBeVisible();
  await choose(page, "Import", file);
  const question = page.getByRole("dialog", { name: "A robot in from-a-friend.txt is already here" });
  await expect(question).toContainText("The one in the file is older than yours.");
  await expect(question).toContainText("changes made here will be lost");
  // Escape leaves everything as it was.
  await page.keyboard.press("Escape");
  await expect(question).toBeHidden();
  await expect(editor(page).getByText("// Changed here.")).toBeVisible();

  await choose(page, "Import", file);
  await question.getByRole("button", { name: "Keep both" }).click();
  await expect(mine(page).getByRole("listitem")).toContainText(["Robot 1", "Stalker", "Stalker 2"]);
  await expect(editor(page).getByText("// As it was sent.")).toBeVisible();

  await mine(page)
    .getByRole("button", { name: /^Stalker v1/ })
    .click();
  await expect(editor(page).getByText("// Changed here.")).toBeVisible();
  await choose(page, "Import", file);
  await question.getByRole("button", { name: "Replace" }).click();
  // The editor shows the version that came in, though it is the one that was open.
  await expect(editor(page).getByText("// As it was sent.")).toBeVisible();
  await expect(mine(page).getByRole("listitem")).toHaveCount(3);
});

test("a robot brought in by an answer given in a window made small can be given a place there", async ({ page }) => {
  const file = robotFile("friend", "Stalker", "// As it was sent.\nonTick(() => {});\n");
  await openGame(page);
  await choose(page, "Import", file);
  await expect(editor(page).getByText("// As it was sent.")).toBeVisible();
  await writeProgram(page, "// Changed here.\n");
  await expect(editor(page).getByText("// Changed here.")).toBeVisible();
  await choose(page, "Import", file);
  const keepBoth = page.getByRole("button", { name: "Keep both" });
  await expect(keepBoth).toBeVisible();

  await page.setViewportSize({ width: 412, height: 780 });
  const places = page.getByRole("group", { name: "Places" }).getByRole("button");
  await expect(places).toHaveCount(8);
  await keepBoth.click();
  await expect(keepBoth).toBeHidden();
  await places.first().click();
  const picker = page.getByRole("dialog", { name: "Place 1" });
  await picker.getByRole("button", { name: "Stalker 2" }).click();
  await expect(places.first()).toContainText("Stalker 2");
});

test("a robot file opened as a recording is pointed to Import", async ({ page }) => {
  await openGame(page);
  await choose(page, "Load recording", robotFile("friend", "Stalker", ""));
  await expect(message(page, "Bring it in with Import.")).toBeVisible();
});

test("what is typed while a robot is being replaced does not undo it", async ({ page }) => {
  // So many versions, each new to the game, that checking them takes a while.
  const versions = (said: string) =>
    Array.from({ length: 150 }, (_, i) => `// ${said} ${i + 1}.\n${`log(${i}, [1, 2, 3].length);\n`.repeat(150)}`);
  await openGame(page);
  await choose(page, "Import", robotFile("friend", "Stalker", ...versions("Before")));
  await expect(editor(page).getByText("// Before 150.")).toBeVisible();
  await choose(page, "Import", robotFile("friend", "Stalker", ...versions("After")));
  await page.getByRole("dialog").getByRole("button", { name: "Replace" }).click();
  await editor(page).getByRole("textbox").focus();
  await page.keyboard.type("typed", { delay: 20 });
  await expect(editor(page).getByText("// After 150.")).toBeVisible();
  // As it is kept, not only as it is shown.
  await page.reload();
  await mine(page)
    .getByRole("button", { name: /^Stalker/ })
    .click();
  await expect(editor(page).getByText("// After 150.")).toBeVisible();
});

test("an import that brings nothing in leaves the editor as it is", async ({ page }) => {
  const file = robotFile("friend", "Stalker", "// As it was sent.\nonTick(() => {});\n");
  await openGame(page);
  await choose(page, "Import", file);
  await expect(editor(page).getByText("// As it was sent.")).toBeVisible();
  await writeProgram(page, "// Changed here.\n");
  const key = await editorKey(page);
  // The editor may have taken the program in more than one step.
  const pressUntil = (keys: string, text: string) =>
    expect(async () => {
      await page.keyboard.press(keys);
      await expect(editor(page).getByText(text)).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 10_000 });
  await pressUntil(`${key}+Z`, "// As it was sent.");
  await choose(page, "Import", file);
  await expect(message(page, "Skipped Stalker")).toBeVisible();
  // What was undone can still be done again.
  await editor(page).getByRole("textbox").focus();
  await pressUntil(`${key}+Shift+Z`, "// Changed here.");
});

test("an answer given the moment the question appears is acted on", async ({ page }) => {
  await openGame(page);
  await choose(page, "Import", robotFile("friend", "Stalker", "// First.\n"));
  await expect(editor(page).getByText("// First.")).toBeVisible();
  await page.evaluate(() => {
    const watching = new MutationObserver(() => {
      const answer = [...document.querySelectorAll("dialog button")].find((button) => button.textContent === "Replace");
      if (!answer) return;
      watching.disconnect();
      (answer as HTMLButtonElement).click();
    });
    watching.observe(document.body, { childList: true, subtree: true });
  });
  await choose(page, "Import", robotFile("friend", "Stalker", "// Second.\n"));
  await expect(editor(page).getByText("// Second.")).toBeVisible();
});

test("a robot that cannot fight is never offered for a battle, even as it arrives", async ({ page }) => {
  await openGame(page);
  const offered = await page.evaluateHandle(() => {
    const seen: string[] = [];
    new MutationObserver(() => {
      for (const option of document.querySelectorAll<HTMLOptionElement>("[aria-label='Robot to add'] option"))
        if (option.textContent?.startsWith("Wreck")) seen.push(option.disabled ? "barred" : "offered");
    }).observe(document.body, { childList: true, subtree: true, attributes: true });
    return seen;
  });
  await choose(page, "Import", robotFile("friend", "Wreck", "setSpeed(3;"));
  await expect.poll(() => offered.evaluate((seen) => [...new Set(seen)])).toEqual(["barred"]);
});
