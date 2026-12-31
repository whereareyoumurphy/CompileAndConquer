import { expect, test, type Page } from "@playwright/test";
import { editor, openGame, skipToResult, writeProgram } from "./playground.ts";

// The game on a phone's screen, by touch.
const UPRIGHT = { width: 412, height: 780 };
const SIDEWAYS = { width: 860, height: 380 };
const COMPUTER = { width: 1440, height: 900 };
test.use({ viewport: UPRIGHT, hasTouch: true });

const samples = ["Sitting Duck", "Spinner", "Wall-hugger", "Dodger", "Bull", "Guard", "Scavenger", "Hunter"];

const places = (page: Page) => page.getByRole("group", { name: "Places" }).getByRole("button");
const run = (page: Page) => page.getByRole("button", { name: "Run", exact: true });
const camera = (page: Page) => page.getByRole("group", { name: "Camera" }).getByRole("button", { pressed: true });
const robots = (page: Page) => page.getByRole("group", { name: "Robots" });
const clock = (page: Page) => page.getByRole("timer");
const moment = (page: Page) => page.getByLabel("Moment of the battle");
const commentary = (page: Page) => page.getByRole("status", { name: "Commentary" });

/** Opens the game on a phone. */
async function openPhone(page: Page) {
  await page.goto("/");
  await expect(places(page)).toHaveCount(8);
}

/** Runs the battle set up, and waits for it to be on show. */
async function watch(page: Page) {
  await run(page).tap();
  await expect(clock(page)).toBeVisible();
}

/** What the browser has stored of the player's robots, or of what is remembered beside them, without the game's help. */
const stored = (page: Page, store: "robots" | "remembered" = "robots") =>
  page.evaluate(
    (name) =>
      new Promise<unknown>((resolve, reject) => {
        const opening = indexedDB.open("compile-and-conquer");
        opening.onerror = () => reject(opening.error!);
        opening.onsuccess = () => {
          const reading = opening.result.transaction(name).objectStore(name).getAll();
          reading.onsuccess = () => {
            opening.result.close();
            resolve(reading.result);
          };
        };
      }),
    store,
  );

test("set up a battle by touch and watch it", async ({ page }) => {
  const editorFiles: string[] = [];
  page.on("request", (request) => {
    if (/ProgramEditor|programLanguage|monaco|ts\.worker/i.test(request.url())) editorFiles.push(request.url());
  });
  await openPhone(page);
  await expect(page.getByText("Robots are written on a computer. Import brings yours here.")).toBeVisible();
  await expect(places(page)).toHaveText(samples.map((name, i) => `${i + 1}${name}`));
  await expect(page.getByRole("button", { name: "Pillars", pressed: true })).toBeVisible();
  await expect(page.getByText("3 min", { exact: true })).toBeVisible();

  // Another robot in the first place, the second emptied, and another arena and time limit.
  await places(page).nth(0).tap();
  const picker = page.getByRole("dialog", { name: "Place 1" });
  await expect(picker.getByRole("button", { name: "Hunter" })).toContainText("Locks on, shields, fetches repairs");
  await picker.getByRole("button", { name: "Hunter" }).tap();
  await expect(picker).toBeHidden();
  await places(page).nth(1).tap();
  await page.getByRole("dialog", { name: "Place 2" }).getByRole("button", { name: "Empty it" }).tap();
  const lineUp = ["Hunter", "Wall-hugger", "Dodger", "Bull", "Guard", "Scavenger", "Hunter"];
  await expect(places(page)).toHaveText([...lineUp.map((name, i) => `${i + 1}${name}`), "+"]);
  await page.getByRole("button", { name: "Divide" }).tap();
  await page.getByRole("button", { name: "Shorter" }).tap();

  // It is what the next visit begins with, once it has been written.
  await expect.poll(() => stored(page, "remembered")).toMatchObject([{ arena: "Divide", minutes: 2 }]);
  await page.reload();
  await expect(places(page)).toHaveText([...lineUp.map((name, i) => `${i + 1}${name}`), "+"]);
  await expect(page.getByRole("button", { name: "Divide", pressed: true })).toBeVisible();
  await expect(page.getByText("2 min", { exact: true })).toBeVisible();

  await watch(page);
  // The arena fills the screen. None of the robots is the player's, so the action is followed.
  const arena = page.getByRole("region", { name: "Battle" }).locator("canvas").first();
  expect(await arena.boundingBox()).toEqual({ x: 0, y: 0, ...UPRIGHT });
  await expect(camera(page)).toHaveText("Action");
  await expect(robots(page).getByRole("button")).toHaveCount(7);
  await expect(clock(page)).not.toHaveText("0:00");
  await expect(commentary(page)).not.toBeEmpty();

  // Choosing a robot follows it.
  await robots(page).getByRole("button", { name: "Guard" }).tap();
  await expect(camera(page)).toHaveText("Robot");
  await page.getByRole("button", { name: "Pause" }).tap();
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();

  const result = await skipFromOptions(page);
  await expect(result.getByRole("row")).toHaveCount(8);
  await result.getByRole("button", { name: "Change setup" }).tap();
  await expect(run(page)).toBeVisible();
  expect(editorFiles, "the editor is not loaded").toEqual([]);
  expect(await stored(page), "no robot is made").toEqual([]);
});

/** Goes to the result by the button under the view options. */
async function skipFromOptions(page: Page) {
  await page.getByRole("button", { name: "View options" }).tap();
  return skipToResult(page);
}

test("the line of commentary is the latest at the moment on show", async ({ page }) => {
  await openPhone(page);
  await watch(page);
  await moment(page).fill("0");
  await expect(commentary(page)).toHaveText("The battle begins");
  await moment(page).fill((await moment(page).getAttribute("max"))!);
  await expect(commentary(page)).toHaveText(/is the last robot standing|Time is up|The drain ends the battle|No robot/);
});

test("a tap on empty floor hides the controls but not the commentary, and another brings them back", async ({
  page,
}) => {
  await openPhone(page);
  await watch(page);
  await page.getByRole("group", { name: "Camera" }).getByRole("button", { name: "Arena" }).tap();
  await moment(page).fill("0");
  const controls = [
    page.getByRole("button", { name: "Leave the battle" }),
    clock(page),
    page.getByRole("group", { name: "Camera" }),
    page.getByRole("button", { name: "View options" }),
    robots(page),
    page.getByRole("button", { name: "Play" }),
    moment(page),
  ];
  for (const control of controls) await expect(control).toBeVisible();
  // Between the top bar and the arena's far side, where no robot can be.
  await page.touchscreen.tap(206, 75);
  for (const control of controls) await expect(control).toBeHidden();
  await expect(commentary(page)).toBeVisible();
  await page.touchscreen.tap(206, 75);
  for (const control of controls) await expect(control).toBeVisible();

  // In the closer views the map stays, and a tap on it is not a tap on the floor. It is under the top bar, at the right.
  await page.getByRole("group", { name: "Camera" }).getByRole("button", { name: "Action" }).tap();
  await page.touchscreen.tap(UPRIGHT.width - 12, 64);
  for (const control of controls) await expect(control).toBeVisible();
});

test("the view options are radar, name tags, speed and the result", async ({ page }) => {
  await openPhone(page);
  await watch(page);
  await page.getByRole("button", { name: "View options" }).tap();
  const options = page.getByRole("group", { name: "View options" });
  await expect(options.getByRole("button", { pressed: true })).toHaveText(["Chosen", "Name tags", "1×"]);
  await options.getByRole("button", { name: "All" }).tap();
  await options.getByRole("button", { name: "Name tags" }).tap();
  await options.getByRole("button", { name: "4×" }).tap();
  await expect(options.getByRole("button", { pressed: true })).toHaveText(["All", "4×"]);
  await page.getByRole("button", { name: "Close the view options" }).tap({ position: { x: 20, y: 300 } });
  await expect(options).toBeHidden();
  await expect(robots(page)).toBeVisible();
});

test("a battle being computed shows how far it is, and can be cancelled", async ({ page }) => {
  // The worker never arrives, so the battle is never done.
  await page.route(/battleWorker/, () => {});
  await openPhone(page);
  await run(page).tap();
  await expect(page.getByRole("progressbar", { name: "Battle computed" })).toBeVisible();
  const cancel = page.getByRole("button", { name: "Cancel" });
  expect((await cancel.boundingBox())!.height, "large enough for a finger").toBeGreaterThanOrEqual(44);
  await cancel.tap();
  await expect(run(page)).toBeEnabled();
  await expect(places(page).nth(7)).toContainText("Hunter");
});

test("sideways, a battle starts with the whole arena and everything round it in sight", async ({ page }) => {
  await page.setViewportSize(SIDEWAYS);
  await openPhone(page);
  await expect(run(page)).toBeInViewport({ ratio: 1 });
  await watch(page);
  await expect(camera(page)).toHaveText("Arena");
  const boxes = await Promise.all(
    (await robots(page).getByRole("button").all()).map(async (button) => (await button.boundingBox())!),
  );
  expect(new Set(boxes.map(({ x }) => Math.round(x))).size, "two columns").toBe(2);
  expect(new Set(boxes.map(({ y }) => Math.round(y))).size, "four rows").toBe(4);
  for (const box of boxes) {
    expect(Math.round(box.height)).toBeGreaterThanOrEqual(44);
    expect(box.y + box.height).toBeLessThanOrEqual(SIDEWAYS.height);
  }
  // As the phone is turned, the camera stays as it was.
  await page.setViewportSize(UPRIGHT);
  await expect(camera(page)).toHaveText("Arena");
});

test("everything fits on the smallest phones", async ({ page }) => {
  const small = { width: 320, height: 568 };
  await page.setViewportSize(small);
  await openPhone(page);
  await expect(run(page)).toBeInViewport({ ratio: 1 });
  // Two that do nothing: the drain starts, and its label needs room as well.
  while (
    await places(page)
      .filter({ hasText: /^[3-8]/ })
      .count()
  ) {
    await places(page).nth(2).tap();
    await page.getByRole("dialog").getByRole("button", { name: "Empty it" }).tap();
  }
  await places(page).nth(1).tap();
  await page.getByRole("dialog").getByRole("button", { name: "Sitting Duck" }).tap();
  await watch(page);
  await moment(page).fill("400");
  await expect(page.getByRole("status").filter({ hasText: /^Drain$/ })).toBeVisible();
  for (const size of [small, { width: 568, height: 320 }]) {
    await page.setViewportSize(size);
    for (const button of await page.getByRole("region", { name: "Battle" }).getByRole("button").all())
      await expect(button).toBeInViewport({ ratio: 1 });
  }
});

test("a window made small and large again keeps the robots, and the battle on show", async ({ page }) => {
  await page.setViewportSize(COMPUTER);
  await openGame(page);
  const before = await stored(page);
  expect(before).toHaveLength(1);

  for (const size of [
    { width: 899, height: 900 },
    { width: 1440, height: 499 },
  ]) {
    await page.setViewportSize(size);
    await expect(places(page)).toHaveCount(8);
    await expect(editor(page)).toBeHidden();
    await page.setViewportSize({ width: 900, height: 500 });
    await expect(editor(page)).toBeVisible();
  }
  expect(await stored(page)).toEqual(before);

  // The player's own robot can be given a place, and is the one followed upright.
  await page.setViewportSize(UPRIGHT);
  await places(page).nth(2).tap();
  await page.getByRole("dialog", { name: "Place 3" }).getByRole("button", { name: "Robot 1" }).tap();
  await watch(page);
  await expect(camera(page)).toHaveText("Robot");
  await expect(robots(page).getByRole("button", { pressed: true })).toHaveAccessibleName("Robot 1");
  await page.getByRole("button", { name: "Pause" }).tap();
  const at = await moment(page).inputValue();
  await page.setViewportSize(COMPUTER);
  await expect(page.getByText(new RegExp(`^tick ${at} / `))).toBeVisible();
  await page.setViewportSize(UPRIGHT);
  await expect(moment(page)).toHaveValue(at);
  expect(await stored(page)).toEqual(before);
});

test("a window made small and large again keeps the robot in the editor, even what could not be saved", async ({
  page,
}) => {
  await page.setViewportSize(COMPUTER);
  await openGame(page);
  await page.getByRole("button", { name: "New robot" }).click();
  await expect(page.getByLabel("Robot name")).toHaveValue("Robot 2");
  // From here on nothing can be written, so the editor has the only copy.
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new Error("full");
    };
  });
  await writeProgram(page, "// the only copy");
  await page.setViewportSize(UPRIGHT);
  await expect(places(page)).toHaveCount(8);
  await expect(editor(page)).toBeHidden();
  await page.setViewportSize(COMPUTER);
  await expect(page.getByLabel("Robot name")).toHaveValue("Robot 2");
  await expect(editor(page).getByText("// the only copy")).toBeVisible();
});

test("a window made small has the robots and the setup another tab has left since", async ({ page, context }) => {
  await page.setViewportSize(COMPUTER);
  await openGame(page);
  const other = await context.newPage();
  await other.setViewportSize(COMPUTER);
  await openGame(other);
  await other.getByRole("button", { name: "New robot" }).click();
  await expect(other.getByLabel("Robot name")).toHaveValue("Robot 2");
  await other.setViewportSize(UPRIGHT);
  await places(other).first().tap();
  await other.getByRole("dialog", { name: "Place 1" }).getByRole("button", { name: "Robot 2" }).tap();
  await expect
    .poll(() => stored(other, "remembered"))
    .toContainEqual(
      expect.objectContaining({
        places: expect.arrayContaining([expect.objectContaining({ robot: expect.any(String) })]),
      }),
    );

  // Made small without being gone to first, as when windows are tiled.
  await page.setViewportSize(UPRIGHT);
  await expect(places(page)).toHaveCount(8);
  await expect(places(page).first()).toContainText("Robot 2");
});

test("a window made small and large again leaves the battle on show as it was", async ({ page }) => {
  await page.setViewportSize(COMPUTER);
  await openGame(page);
  await page.getByRole("button", { name: "Run" }).click();
  await page.getByRole("button", { name: "4×" }).click();
  await moment(page).fill("0");

  await page.setViewportSize(UPRIGHT);
  await expect(clock(page)).toBeVisible();
  // Paused at the very beginning, it does not start by itself.
  await page.waitForTimeout(500);
  await expect(moment(page)).toHaveValue("0");
  await page.getByRole("button", { name: "View options" }).tap();
  await expect(page.getByRole("button", { name: "4×", pressed: true })).toBeVisible();
  const result = await skipToResult(page);
  // The battle was set up on the computer: the phone's own setup would not give the same one.
  await expect(result.getByRole("button", { name: "Run again, new start" })).toBeVisible();
  await expect(result.getByRole("button", { name: "Same start" })).toHaveCount(0);

  await page.setViewportSize(COMPUTER);
  await expect(page.getByRole("region", { name: "Result" })).toBeVisible();
  await expect(page.getByRole("button", { name: "4×", pressed: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Run again, same start" })).toBeVisible();
});

test("on a very low screen the robots' buttons scroll, and never cover the commentary", async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 280 });
  await openPhone(page);
  await watch(page);
  const line = (await commentary(page).boundingBox())!;
  // The commentary lets taps through, so what is under its near end is what a tap there would be on.
  const under = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x!, y!)?.closest("button")?.ariaLabel ?? null,
    [line.x + 20, line.y + 5],
  );
  expect(under, "the button over the commentary").toBeNull();
  await robots(page).getByRole("button", { name: "Hunter" }).tap();
  await expect(robots(page).getByRole("button", { name: "Hunter", pressed: true })).toBeInViewport({ ratio: 1 });
});
