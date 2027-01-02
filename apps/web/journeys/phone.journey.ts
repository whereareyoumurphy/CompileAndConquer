import { readFile } from "node:fs/promises";
import { gunzipSync, gzipSync } from "node:zlib";
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  backToTheCode,
  choose,
  editor,
  holdAtStart,
  message,
  moment,
  openGame,
  robotFile,
  runToResult,
  skipToResult,
  writeProgram,
} from "./playground.ts";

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
const commentary = (page: Page) => page.getByRole("status", { name: "Commentary" });
const arena = (page: Page) => page.getByRole("region", { name: "Battle" }).locator("canvas").first();
const sheet = (page: Page) => page.getByRole("region", { name: "Readings, log and commentary" });
const sheetTab = (page: Page) => sheet(page).getByRole("tab", { selected: true });
/** Opens the sheet by the latest line of commentary. */
const tapCommentary = (page: Page) => page.getByRole("button", { name: "Read the whole commentary" }).tap();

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
  expect(await arena(page).boundingBox()).toEqual({ x: 0, y: 0, ...UPRIGHT });
  await expect(camera(page)).toHaveText("Action");
  await expect(robots(page).getByRole("button")).toHaveCount(7);
  await expect(clock(page)).not.toHaveText("0:00");
  await expect(commentary(page)).not.toBeEmpty();

  // Choosing a robot follows it.
  await robots(page).getByRole("button", { name: "Guard" }).tap();
  await expect(camera(page)).toHaveText("Robot");
  await page.getByRole("button", { name: "Pause" }).tap();
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();

  // Tapping it again opens its readings, in the lower half, and the arena moves up.
  await robots(page).getByRole("button", { name: "Guard" }).tap();
  await expect(sheet(page).getByRole("heading")).toHaveText("Guard");
  await expect(sheetTab(page)).toHaveText("Readings");
  await expect(sheet(page).getByLabel("Guard's readings")).toContainText("Energy");
  expect(await sheet(page).boundingBox()).toEqual({ x: 0, y: 390, width: 412, height: 390 });
  await expect.poll(() => arena(page).boundingBox()).toEqual({ x: 0, y: 0, width: 412, height: 390 });
  await sheet(page).getByRole("tab", { name: "Log" }).tap();
  await expect(sheet(page)).toContainText("Nothing was logged in this battle.");
  await sheet(page).getByRole("button", { name: "Close" }).tap();
  await expect(sheet(page)).toBeHidden();
  await expect.poll(() => arena(page).boundingBox()).toEqual({ x: 0, y: 0, ...UPRIGHT });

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
  await holdAtStart(page);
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
  await holdAtStart(page);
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
  expect(Math.round((await cancel.boundingBox())!.height), "large enough for a finger").toBeGreaterThanOrEqual(44);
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
  await page
    .getByRole("dialog", { name: "Place 3" })
    .getByRole("button", { name: /^Robot 1/ })
    .tap();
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
  await other
    .getByRole("dialog", { name: "Place 1" })
    .getByRole("button", { name: /^Robot 2/ })
    .tap();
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
  await holdAtStart(page);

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
  // What a tap on its near end would be on.
  const under = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x!, y!)?.closest("button")?.ariaLabel ?? null,
    [line.x + 20, line.y + 5],
  );
  expect(under, "the button over the commentary").toBe("Read the whole commentary");
  await robots(page).getByRole("button", { name: "Hunter" }).tap();
  await expect(robots(page).getByRole("button", { name: "Hunter", pressed: true })).toBeInViewport({ ratio: 1 });
});

test("the line of commentary opens the whole of it, and a line there goes to its moment", async ({ page }) => {
  await openPhone(page);
  await watch(page);
  await moment(page).fill((await moment(page).getAttribute("max"))!);
  await tapCommentary(page);
  await expect(sheetTab(page)).toHaveText("Commentary");
  const lines = sheet(page).getByRole("list", { name: "Commentary" }).getByRole("listitem");
  expect(await lines.count()).toBeGreaterThan(5);
  await expect(lines.last(), "the latest is in sight").toBeInViewport();
  await expect(commentary(page), "the latest line is still in sight").toBeVisible();

  await lines.first().scrollIntoViewIfNeeded();
  const when = (await lines.first().getByRole("button").innerText()).trim();
  await lines.first().tap();
  // Not always that very line: a ramming has two in the same tick, and the latest is the second.
  await expect(commentary(page)).toContainText(when);
  await expect(clock(page)).toHaveText(when);
  // It is paused there, and can be played from the sheet.
  await sheet(page).getByRole("button", { name: "Play" }).tap();
  await expect(sheet(page).getByRole("button", { name: "Pause" })).toBeVisible();

  // No robot has been chosen, so there are no readings to show.
  await sheet(page).getByRole("tab", { name: "Readings" }).tap();
  await expect(sheet(page)).toContainText("Tap a robot to see its readings.");

  // A tap on empty floor hides it with the rest, and another brings it back.
  await page.getByRole("group", { name: "Camera" }).getByRole("button", { name: "Arena" }).tap();
  await page.touchscreen.tap(20, 75);
  await expect(sheet(page)).toBeHidden();
  await expect(commentary(page)).toBeVisible();
  await page.touchscreen.tap(20, 75);
  await expect(sheet(page)).toBeVisible();
});

test("sideways, the sheet takes the right side and the robots' buttons stay", async ({ page }) => {
  await page.setViewportSize(SIDEWAYS);
  await openPhone(page);
  await watch(page);
  await robots(page).getByRole("button", { name: "Guard" }).tap();
  await expect(sheet(page)).toBeHidden();
  await robots(page).getByRole("button", { name: "Guard" }).tap();
  expect(await sheet(page).boundingBox()).toEqual({ x: 530, y: 0, width: 330, height: 380 });
  await expect.poll(() => arena(page).boundingBox()).toEqual({ x: 0, y: 0, width: 530, height: 380 });
  // Another robot's readings take the place of the first's.
  await robots(page).getByRole("button", { name: "Bull" }).tap();
  await expect(sheet(page).getByLabel("Bull's readings")).toBeVisible();
});

test("the result covers the screen, and a robot tapped in it opens the rest", async ({ page }) => {
  await openPhone(page);
  await watch(page);
  const result = await skipFromOptions(page);
  expect(await result.boundingBox()).toEqual({ x: 0, y: 0, ...UPRIGHT });
  await expect(result.getByRole("columnheader")).toHaveText(["", "Robot", "Health", "Damage dealt", "Kills"]);
  await result.getByRole("button", { name: "Hunter" }).tap();
  const details = result.getByRole("table", { name: "Hunter's details" });
  await expect(details).toContainText("Missiles");
  for (const words of ["Damage taken", "Survived", "Shield", "Repairs taken", "Health lost to the drain"])
    await expect(result).toContainText(words);
  // Nothing of it is off the side of the screen.
  expect(
    await result.evaluate(
      (all) =>
        [...all.querySelectorAll("*")].filter(
          (e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== "visible",
        ).length,
    ),
  ).toBe(0);
});

/** Has the page told that it has gone out of sight, as when the player changes app or locks the phone, or that it is back. */
const putAway = (page: Page, away: boolean) =>
  page.evaluate((hidden) => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => (hidden ? "hidden" : "visible"),
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, away);

test("a battle pauses when the player leaves the game, and waits for them to press play", async ({ page }) => {
  await openPhone(page);
  await watch(page);
  await expect(clock(page)).not.toHaveText("0:00");
  await putAway(page, true);
  await putAway(page, false);
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
  const at = await moment(page).inputValue();
  await page.waitForTimeout(500);
  await expect(moment(page)).toHaveValue(at);
  await page.getByRole("button", { name: "Play" }).tap();
  await expect(moment(page)).not.toHaveValue(at);
});

/** Runs the battle set up, and has it still being computed until what this gives is called. */
async function runHeldBack(page: Page) {
  let letGo = () => {};
  const held = new Promise<void>((resolve) => (letGo = resolve));
  await page.route(/battleWorker/, async (route) => {
    await held;
    await route.continue();
  });
  await run(page).tap();
  await expect(page.getByRole("progressbar", { name: "Battle computed" })).toBeVisible();
  return letGo;
}

test("a battle that is ready while the player is away waits at the start for them to press play", async ({ page }) => {
  await openPhone(page);
  const letGo = await runHeldBack(page);
  await putAway(page, true);
  letGo();
  await expect(clock(page)).toBeVisible();
  await putAway(page, false);
  await page.waitForTimeout(500);
  await expect(moment(page)).toHaveValue("0");
  await expect(clock(page)).toHaveText("0:00");
  await page.getByRole("button", { name: "Play" }).tap();
  await expect(moment(page)).not.toHaveValue("0");
});

test("a battle starts by itself if the player is back before it is ready", async ({ page }) => {
  await openPhone(page);
  const letGo = await runHeldBack(page);
  await putAway(page, true);
  await putAway(page, false);
  letGo();
  await expect(clock(page)).toBeVisible();
  await expect(moment(page)).not.toHaveValue("0");
});

/** What a browser does when it is asked to keep the screen awake. */
type WakeAnswer = "holds" | "refuses" | "lets go at once";

/** The stand-in for the browser's own way of keeping the screen awake. */
interface WakeStandIn {
  asked: number;
  answer: WakeAnswer;
  held: () => number;
  letGo: () => void;
}

/**
 * Puts a stand-in for the browser's own way of keeping the screen awake in the page, before it opens: the browser's
 * does not say what is held, and cannot be made to let go.
 */
async function watchScreen(page: Page) {
  await page.addInitScript(() => {
    const held = new Set<EventTarget>();
    const standIn: WakeStandIn = {
      asked: 0,
      answer: "holds",
      held: () => held.size,
      letGo: () => {
        // The game may ask again on being told, and what it is then given is not let go.
        const letGoOf = new Set(held);
        held.clear();
        for (const lock of letGoOf) lock.dispatchEvent(new Event("release"));
      },
    };
    Object.defineProperty(navigator, "wakeLock", {
      value: {
        request: async () => {
          standIn.asked++;
          if (standIn.answer === "refuses") throw new DOMException("Low battery", "NotAllowedError");
          const lock = Object.assign(new EventTarget(), {
            release: async () => {
              if (held.delete(lock)) lock.dispatchEvent(new Event("release"));
            },
          });
          held.add(lock);
          if (standIn.answer === "lets go at once") setTimeout(standIn.letGo);
          return lock;
        },
      },
    });
    Object.assign(window, { wakeStandIn: standIn });
  });
  const inPage = () => page.evaluateHandle(() => (window as unknown as { wakeStandIn: WakeStandIn }).wakeStandIn);
  return {
    held: async () => (await inPage()).evaluate((standIn) => standIn.held()),
    asked: async () => (await inPage()).evaluate((standIn) => standIn.asked),
    /** The browser lets go of the screen, and from then on answers as told. */
    letGo: async (answer: WakeAnswer) =>
      (await inPage()).evaluate((standIn, then) => {
        standIn.answer = then;
        standIn.letGo();
      }, answer),
  };
}

/** Waits until the battle has played for two seconds or more. */
const playedAWhile = (page: Page) => expect(clock(page)).not.toHaveText(/^0:0[01]$/);

/** Has the screen held for long enough that the browser letting go of it would not be taken for a refusal. */
const heldAWhile = (page: Page) => page.waitForTimeout(1200);

test("the screen is kept awake while a battle plays, and not otherwise", async ({ page }) => {
  const { held, asked } = await watchScreen(page);
  await openPhone(page);
  expect(await held()).toBe(0);
  await watch(page);
  await expect.poll(held).toBe(1);
  await page.getByRole("button", { name: "Pause" }).tap();
  await expect.poll(held).toBe(0);
  await page.getByRole("button", { name: "Play" }).tap();
  await expect.poll(held).toBe(1);
  await heldAWhile(page);
  await page.getByRole("button", { name: "Leave the battle" }).tap();
  await expect.poll(held).toBe(0);
  // Letting go of it is not taken for the browser doing so.
  await page.waitForTimeout(500);
  expect(await held()).toBe(0);
  expect(await asked()).toBe(2);
});

test("the screen is asked for again if the browser lets go of it partway through a battle", async ({ page }) => {
  const { held, asked, letGo } = await watchScreen(page);
  await openPhone(page);
  await watch(page);
  await playedAWhile(page);
  await letGo("holds");
  await expect.poll(held).toBe(1);
  expect(await asked()).toBe(2);

  // The one asked for again is let go in its turn.
  await heldAWhile(page);
  await page.getByRole("button", { name: "Pause" }).tap();
  await expect.poll(held).toBe(0);
  await page.waitForTimeout(500);
  expect(await asked()).toBe(2);
});

for (const answer of ["refuses", "lets go at once"] as const)
  test(`the battle plays on, and the screen is not asked for over and over, if the browser ${answer}`, async ({
    page,
  }) => {
    const { held, asked, letGo } = await watchScreen(page);
    await openPhone(page);
    await watch(page);
    await playedAWhile(page);
    await letGo(answer);
    await expect.poll(asked).toBe(2);
    const at = await moment(page).inputValue();
    await page.waitForTimeout(1500);
    expect(await asked()).toBe(2);
    expect(await held()).toBe(0);
    await expect(moment(page)).not.toHaveValue(at);
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();

    // The next time the player presses play, it is asked for as at first.
    await page.getByRole("button", { name: "Pause" }).tap();
    await page.getByRole("button", { name: "Play" }).tap();
    await expect.poll(asked).toBe(3);
  });

test("the screen is not asked for again when the battle ends or the game goes out of sight", async ({ page }) => {
  const { held, asked, letGo } = await watchScreen(page);
  await openPhone(page);
  await watch(page);
  await playedAWhile(page);
  // The browser lets go of it before it tells the page that it is out of sight.
  await page.evaluate(() =>
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" }),
  );
  await letGo("holds");
  await putAway(page, true);
  await putAway(page, false);
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
  await page.waitForTimeout(500);
  expect(await asked()).toBe(1);

  await page.getByRole("button", { name: "Play" }).tap();
  await expect.poll(held).toBe(1);
  await heldAWhile(page);
  await skipFromOptions(page);
  await expect.poll(held).toBe(0);
  await page.waitForTimeout(500);
  expect(await asked()).toBe(2);
});

/** The rows of the log in the sheet. */
const logRows = (page: Page) => sheet(page).getByRole("list", { name: "Log" }).getByRole("listitem");
const latestRow = (page: Page) => sheet(page).locator("[aria-current]");
/** Which entry a row of the long log is. */
const entryIn = async (row: Locator) => Number(/entry (\d+)/.exec(await row.innerText())![1]);
/** The row the keyboard is on. */
const focusedRow = (page: Page) => logRows(page).filter({ has: page.locator(":focus") });

/** Opens a log of thousands of entries, numbered from 0, ten for each tick. The battle is held at tick 300. */
async function openLongLog(page: Page) {
  await page.setViewportSize(COMPUTER);
  await openGame(page);
  await writeProgram(page, "// wordy\nlet n = 0;\nonTick(() => { for (let i = 0; i < 10; i++) log('entry', n++); });");
  await page.setViewportSize(UPRIGHT);
  for (const place of [7, 6, 5, 4, 3, 2]) {
    await places(page).nth(place).tap();
    await page.getByRole("dialog").getByRole("button", { name: "Empty it" }).tap();
  }
  await places(page).nth(1).tap();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Robot 1/ })
    .tap();
  await watch(page);
  await page.getByRole("button", { name: "Pause" }).tap();
  await moment(page).fill("300");
  await robots(page).getByRole("button", { name: "Robot 1" }).tap();
  await sheet(page).getByRole("tab", { name: "Log" }).tap();
  await expect(logRows(page)).toHaveCount(60);
  await expect(latestRow(page)).toBeInViewport();
}

test("a log of thousands of entries has only some of them on the page", async ({ page }) => {
  await openLongLog(page);
  const entries = logRows(page);
  const latest = sheet(page).locator("[aria-current]");
  await expect(latest).toContainText(/entry \d*9(?!\d)/);
  await expect(latest).toBeInViewport();
  const earliest = async () => entries.first().innerText();
  const before = await earliest();
  await sheet(page).getByRole("button", { name: "Earlier" }).tap();
  await expect.poll(earliest).not.toBe(before);
  await expect(entries).toHaveCount(60);
  // Playing brings back the moment on show.
  await sheet(page).getByRole("button", { name: "Play" }).tap();
  await expect(latest).toBeInViewport();
});

test("a phone's log is one tab stop, and the arrow keys go on past the rows on the page", async ({ page }) => {
  await openLongLog(page);
  const latest = await entryIn(latestRow(page));
  test.slow(); // It takes most of a minute in Firefox, as do the two after it.
  const log = sheet(page).getByRole("tab", { name: "Log" });
  const earlier = sheet(page).getByRole("button", { name: "Earlier" });
  const later = sheet(page).getByRole("button", { name: "Later" });
  const at = moment(page);
  const before = await at.inputValue();

  await log.focus();
  await page.keyboard.press("Tab");
  await expect(earlier).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(focusedRow(page)).toContainText(`entry ${latest}`);
  await page.keyboard.press("Tab");
  await expect(later).toBeFocused();
  await expect(later).toBeInViewport();
  await page.keyboard.press("Shift+Tab");
  await expect(focusedRow(page)).toContainText(`entry ${latest}`);
  await page.keyboard.press("Shift+Tab");
  await expect(earlier).toBeFocused();
  await page.keyboard.press("Tab");

  const expectOn = async (entry: number) => {
    await expect(focusedRow(page)).toContainText(new RegExp(`entry ${entry}(?!\\d)`));
    await expect(focusedRow(page)).toBeInViewport({ ratio: 0.9 });
    await expect(logRows(page)).toHaveCount(60);
  };
  await page.keyboard.press("ArrowDown");
  await expectOn(latest + 1);
  const bottom = await entryIn(logRows(page).last());
  await logRows(page).last().getByRole("button").focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowDown");
  await expectOn(bottom + 3);
  const top = await entryIn(logRows(page).first());
  await logRows(page).first().getByRole("button").focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowUp");
  await expectOn(top - 3);
  await page.keyboard.press("End");
  await expect(later).toHaveCount(0);
  const last = await entryIn(logRows(page).last());
  expect(last).toBeGreaterThan(latest + 1000);
  await expectOn(last);
  await page.keyboard.press("ArrowDown");
  await expectOn(last);
  await page.keyboard.press("Home");
  await expectOn(0);
  await page.keyboard.press("ArrowUp");
  await expectOn(0);
  // The latest is not on the page, so from Later the way back is to the row just left.
  await page.keyboard.press("Tab");
  await expect(later).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expectOn(0);
  expect(await page.evaluate(() => document.scrollingElement!.scrollTop), "how far the page scrolled").toBe(0);
  // Moving about the log goes nowhere in the battle. Enter and Space do.
  expect(await at.inputValue()).toBe(before);
  await logRows(page).nth(44).getByRole("button").focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expectOn(45);
  await expect.poll(async () => Math.abs((await entryIn(latestRow(page))) - 45)).toBeLessThan(10);
  await page.keyboard.press("Home");
  await page.keyboard.press("Space");
  await expectOn(0);
  await expect.poll(() => entryIn(latestRow(page))).toBeLessThan(10);
});

test("while the battle plays, a phone's log stays where the keyboard is, and follows once it has left", async ({
  page,
}) => {
  await openLongLog(page);
  test.slow();
  const log = sheet(page).getByRole("tab", { name: "Log" });
  const first = logRows(page).filter({ hasText: /entry 0(?!\d)/ });
  const goToFirst = async () => {
    await log.focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Home");
    await expect(first.getByRole("button")).toBeFocused();
  };
  // With the battle held no more entries are reached, and still the latest comes back.
  await goToFirst();
  await expect(latestRow(page)).toHaveCount(0);
  await page.keyboard.press("Shift+Tab");
  await expect(log).toBeFocused();
  await expect(latestRow(page)).toBeInViewport();

  await sheet(page).getByRole("button", { name: "Play" }).tap();
  await goToFirst();
  const passed = async () => Number(await moment(page).inputValue());
  const start = await passed();
  await expect.poll(passed).toBeGreaterThan(start + 60);
  await expect(first.getByRole("button")).toBeFocused();
  await expect(first).toBeInViewport({ ratio: 0.9 });
  await page.keyboard.press("Shift+Tab");
  await expect(latestRow(page)).toBeInViewport();

  // A tap gives a row the focus too, but does not hold the list, even once a key is pressed.
  await sheet(page).getByRole("button", { name: "Pause" }).tap();
  await latestRow(page).getByRole("button").tap();
  await page.keyboard.press("Escape");
  // Played without a press, so that the row keeps the focus.
  await sheet(page)
    .getByRole("button", { name: "Play" })
    .evaluate((play: HTMLElement) => play.click());
  const tapped = await passed();
  await expect.poll(passed).toBeGreaterThan(tapped + 60);
  await expect(latestRow(page)).toBeInViewport();

  // Nor does a click where the keyboard was holding the list lose its row to the list moving on, on the text or the tick.
  for (const part of [logRows(page).nth(5).getByText("entry 5"), logRows(page).nth(5).getByRole("button")]) {
    await goToFirst();
    const { x, y, height } = (await part.boundingBox())!;
    await page.mouse.move(x + 10, y + height / 2);
    await page.mouse.down();
    // Long enough for playback to reach more entries.
    await page.waitForTimeout(400);
    await page.mouse.up();
    await expect.poll(passed).toBeLessThan(60);
    await moment(page).evaluate((bar: HTMLInputElement) => {
      bar.value = "300";
      bar.dispatchEvent(new Event("input", { bubbles: true }));
    });
    // Until the list has caught up there may be no Earlier button, and Tab would go past the rows.
    await expect(latestRow(page)).toBeInViewport();
    await expect(sheet(page).getByRole("button", { name: "Earlier" })).toBeVisible();
    await sheet(page).getByRole("button", { name: "Play" }).tap();
  }
});

test("by keyboard, Tab goes on from where Earlier and Later left off in a phone's log", async ({ page }) => {
  await openLongLog(page);
  test.slow();
  const earlier = sheet(page).getByRole("button", { name: "Earlier" });
  const later = sheet(page).getByRole("button", { name: "Later" });
  const latest = await entryIn(latestRow(page));

  const edge = await entryIn(logRows(page).last());
  await later.focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => entryIn(logRows(page).last())).toBe(edge + 30);
  await page.keyboard.press("Enter");
  await expect.poll(() => entryIn(logRows(page).last())).toBe(edge + 60);
  await expect(later).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(focusedRow(page)).toContainText(`entry ${edge + 30}`);
  await page.keyboard.press("ArrowDown");
  await expect(focusedRow(page)).toContainText(`entry ${edge + 31}`);

  await sheet(page).getByRole("tab", { name: "Log" }).focus();
  await expect(latestRow(page)).toBeInViewport();
  const top = await entryIn(logRows(page).first());
  await page.keyboard.press("Tab");
  await expect(earlier).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(() => entryIn(logRows(page).first())).toBe(top - 30);
  await page.keyboard.press("Tab");
  await expect(focusedRow(page)).toContainText(`entry ${top}`);

  // Another entry reached, and Tab goes to the latest again.
  await sheet(page).getByRole("tab", { name: "Log" }).focus();
  await expect(latestRow(page)).toBeInViewport();
  await later.focus();
  await page.keyboard.press("Enter");
  await moment(page).evaluate((bar: HTMLInputElement) => {
    bar.value = String(Number(bar.value) + 1);
    bar.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await expect.poll(() => entryIn(latestRow(page))).toBe(latest + 10);
  await page.keyboard.press("Shift+Tab");
  await expect(focusedRow(page)).toContainText(`entry ${latest + 10}`);

  // At either end the button goes, and the keyboard is on the row Tab would have gone to.
  await page.keyboard.press("Home");
  await logRows(page).last().getByRole("button").focus();
  await page.keyboard.press("ArrowDown");
  const from = await entryIn(logRows(page).first());
  expect(from).toBe(30);
  await page.keyboard.press("Shift+Tab");
  await expect(earlier).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(earlier).toHaveCount(0);
  await expect(focusedRow(page)).toContainText(/entry 30(?!\d)/);
  await page.keyboard.press("End");
  const last = await entryIn(logRows(page).last());
  await logRows(page).first().getByRole("button").focus();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Tab");
  await expect(later).toBeFocused();
  let end = await entryIn(logRows(page).last());
  while (end + 30 < last) {
    await page.keyboard.press("Enter");
    end += 30;
    await expect.poll(() => entryIn(logRows(page).last())).toBe(end);
  }
  await page.keyboard.press("Enter");
  await expect(later).toHaveCount(0);
  await expect(focusedRow(page)).toContainText(`entry ${end}`);

  // Another robot's log, and then this one afresh.
  await sheet(page).getByRole("button", { name: "Close" }).click();
  await robots(page).getByRole("button", { name: "Sitting Duck" }).click();
  await robots(page).getByRole("button", { name: "Robot 1" }).click();
  await robots(page).getByRole("button", { name: "Robot 1" }).click();
  await sheet(page).getByRole("tab", { name: "Log" }).click();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(focusedRow(page)).toContainText(`entry ${latest + 10}`);
});

test("a phone's log stays where the keyboard is after a button first clicked has gone", async ({ page }) => {
  await openLongLog(page);
  test.slow();
  const earlier = sheet(page).getByRole("button", { name: "Earlier" });
  await sheet(page).getByRole("tab", { name: "Log" }).focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Home");
  const first = () => entryIn(logRows(page).first());
  for (const from of [30, 60]) {
    await logRows(page).last().getByRole("button").focus();
    await page.keyboard.press("ArrowDown");
    await expect.poll(first).toBe(from);
  }
  await earlier.click();
  await expect.poll(first).toBe(30);
  // In Safari a click does not give a button the focus.
  await earlier.focus();
  await page.keyboard.press("Enter");
  await expect(earlier).toHaveCount(0);
  const row = logRows(page).filter({ hasText: /entry 30(?!\d)/ });
  await expect(row.getByRole("button")).toBeFocused();

  // Played without a press, so that the row keeps the focus.
  await sheet(page)
    .getByRole("button", { name: "Play" })
    .evaluate((play: HTMLElement) => play.click());
  await expect.poll(async () => Number(await moment(page).inputValue())).toBeGreaterThan(360);
  await expect(row.getByRole("button")).toBeFocused();
  await expect(row).toBeInViewport({ ratio: 0.9 });
});

/** Checks that no reading of the robot in the sheet is wider than its column, on phones of many sizes held either way. */
async function expectReadingsToFit(page: Page, robot: string) {
  const readings = sheet(page).getByLabel(`${robot}'s readings`);
  for (const [width, height] of [
    [320, 568],
    [380, 780],
    [390, 780],
    [412, 780],
    [430, 780],
    [568, 320],
    [667, 375],
    [740, 360],
    [860, 380],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(readings).toBeVisible();
    const over = await readings.evaluate((list) => {
      // In place of what they are at the moment: about as long as each comes in a battle.
      const long: Record<string, string> = {
        Gun: "99, reload 20",
        Missiles: "7, reload 120",
        Mines: "2, reload 120",
        Shield: "needs 10 energy",
        Charge: "needs 40 energy",
        Position: "1000, 1000",
      };
      return [...list.children].flatMap((reading) => {
        const name = reading.querySelector("dt")!.textContent;
        const value = reading.querySelector("dd > :last-child")!;
        const was = value.textContent;
        value.firstChild!.nodeValue = long[name] ?? was;
        const range = document.createRange();
        range.selectNodeContents(value);
        const fits = range.getBoundingClientRect().right <= reading.getBoundingClientRect().right + 1;
        value.firstChild!.nodeValue = was;
        return fits ? [] : [name];
      });
    });
    expect(over, `at ${width} x ${height}`).toEqual([]);
  }
}

/** Opens the sheet at a robot's readings. */
async function openReadings(page: Page, robot: string) {
  const button = robots(page).getByRole("button", { name: robot });
  if ((await button.getAttribute("aria-pressed")) !== "true") await button.tap();
  await button.tap();
}

test("the readings fit in the sheet, however narrow it is", async ({ page }) => {
  await openPhone(page);
  await watch(page);
  await moment(page).fill("100");
  await openReadings(page, "Guard");
  await expectReadingsToFit(page, "Guard");
});

test("the readings fit for a recording that leaves the budget out", async ({ page }) => {
  await page.setViewportSize(COMPUTER);
  await openGame(page);
  const result = await runToResult(page);
  const downloading = page.waitForEvent("download");
  await result.getByRole("button", { name: "Download recording" }).click();
  const file = JSON.parse(gunzipSync(await readFile(await (await downloading).path())).toString());
  delete file.private;
  await backToTheCode(page).click();
  const choosing = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Load recording", exact: true }).click();
  const buffer = gzipSync(JSON.stringify(file));
  await (await choosing).setFiles({ name: "no-budget.json.gz", mimeType: "application/gzip", buffer });
  await expect(page.getByText("no-budget.json.gz")).toBeVisible();

  await page.setViewportSize(UPRIGHT);
  await moment(page).fill("50");
  await openReadings(page, "Spinner");
  await expect(sheet(page)).toContainText("not in this recording");
  await expectReadingsToFit(page, "Spinner");
});

test("a sheet left open does not take the keyboard from the result", async ({ page }) => {
  await openPhone(page);
  await watch(page);
  await moment(page).fill(String(Number(await moment(page).getAttribute("max")) - 5));
  await tapCommentary(page);
  await sheet(page).getByRole("button", { name: "Play" }).tap();
  const result = page.getByRole("region", { name: "Result" });
  await expect(result).toBeVisible();
  await expect(sheet(page)).toHaveCount(0);
  await result.getByRole("button", { name: "Close" }).tap();
  await expect(sheet(page)).toBeVisible();
});

/** Opens the list of robots for a place, counted from 1. */
async function openPlace(page: Page, place: number) {
  await places(page)
    .nth(place - 1)
    .tap();
  return page.getByRole("dialog", { name: `Place ${place}` });
}
const says = (words: string) => `log(${JSON.stringify(words)});\nonTick(() => setSpeed(1));\n`;

test("import a robot on a phone, choose its version, and fight with it", async ({ page }) => {
  const editorFiles: string[] = [];
  page.on("request", (request) => {
    if (/ProgramEditor|programLanguage|monaco|ts\.worker/i.test(request.url())) editorFiles.push(request.url());
  });
  await openPhone(page);
  await choose(page, "Import", robotFile("friend", "Stalker", says("the first"), says("the second"), "setSpeed(3;"));
  await expect(message(page, "This version cannot fight: Stalker v3 (error on line 1).")).toBeVisible();
  await page.getByRole("button", { name: "Dismiss" }).tap();

  // The newest that can fight is offered, and an earlier one can be chosen instead.
  const picker = await openPlace(page, 1);
  await expect(picker.getByRole("button", { name: /^Stalker/ })).toContainText("Yours, version 2.");
  const version = picker.getByLabel("Version of Stalker");
  await expect(version.getByRole("option", { name: "v3 (cannot fight)" })).toBeDisabled();
  await version.selectOption("v1");
  await picker.getByRole("button", { name: /^Stalker/ }).tap();
  await expect(places(page).first()).toHaveText("1Stalker v1");
  // Nothing there shows a program, or takes one away.
  await openPlace(page, 1);
  await expect(version.locator("option:checked"), "the version in the place").toHaveText("v1");
  await expect(picker).not.toContainText("the first");
  await expect(page.getByRole("button", { name: /export|rename|edit|back up/i })).toHaveCount(0);
  await picker.getByRole("button", { name: "Close" }).tap();

  await watch(page);
  await expect(camera(page)).toHaveText("Robot");
  await robots(page).getByRole("button", { name: "Stalker" }).tap();
  await sheet(page).getByRole("tab", { name: "Log" }).tap();
  await expect(sheet(page)).toContainText("the first");
  expect(editorFiles, "the editor is not loaded").toEqual([]);
});

test("a robot none of whose versions can fight cannot be put in a place on a phone", async ({ page }) => {
  await openPhone(page);
  await choose(page, "Import", robotFile("friend", "Wreck", "setSpeed(3;"));
  await expect(message(page, "No version of Wreck can fight.")).toBeVisible();
  const picker = await openPlace(page, 1);
  await expect(picker.getByRole("button", { name: /^Wreck/ })).toBeDisabled();
  await expect(picker.getByRole("button", { name: /^Wreck/ })).toContainText("Cannot fight.");
});

test("import a robot that is already on the phone: skip it, keep both, or replace it", async ({ page }) => {
  await openPhone(page);
  await choose(page, "Import", robotFile("friend", "Stalker", says("old")));
  await (await openPlace(page, 1)).getByRole("button", { name: /^Stalker/ }).tap();
  await choose(page, "Import", robotFile("friend", "Stalker", says("old")));
  await expect(message(page, "Skipped Stalker")).toBeVisible();

  await choose(page, "Import", robotFile("friend", "Stalker", says("old"), says("new")));
  const question = page.getByRole("dialog", { name: "A robot in from-a-friend.txt is already here" });
  for (const button of await question.getByRole("button").all())
    expect(Math.round((await button.boundingBox())!.height), "large enough for a finger").toBeGreaterThanOrEqual(44);
  await question.getByRole("button", { name: "Keep both" }).tap();
  await expect(question).toBeHidden();
  const picker = await openPlace(page, 2);
  await picker.getByRole("button", { name: /^Stalker 2/ }).tap();
  await expect(places(page).nth(1)).toHaveText("2Stalker 2 v2");

  await choose(page, "Import", robotFile("friend", "Stalker", says("old"), says("new")));
  await question.getByRole("button", { name: "Replace" }).tap();
  // It keeps its place.
  await expect(places(page).first()).toHaveText("1Stalker v2");
});

test("a robot is deleted from a phone once that is confirmed, and its places are emptied", async ({ page }) => {
  await openPhone(page);
  await choose(page, "Import", robotFile("friend", "Stalker", says("one"), says("two")));
  for (const place of [2, 4]) await (await openPlace(page, place)).getByRole("button", { name: /^Stalker/ }).tap();
  const picker = await openPlace(page, 1);
  const question = picker.getByRole("alertdialog", { name: "Delete robot" });
  await picker.getByRole("button", { name: "Delete Stalker" }).tap();
  await expect(question).toContainText("Delete Stalker and all 2 of its versions? This cannot be undone.");
  await question.getByRole("button", { name: "Keep it" }).tap();
  await expect(question).toBeHidden();
  expect(await stored(page)).toHaveLength(1);

  await picker.getByRole("button", { name: "Delete Stalker" }).tap();
  await question.getByRole("button", { name: "Delete Stalker" }).tap();
  await expect(picker).toBeHidden();
  const left = ["Sitting Duck", "Wall-hugger", "Bull", "Guard", "Scavenger", "Hunter"];
  await expect(places(page)).toHaveText([...left.map((name, i) => `${i + 1}${name}`), "+", "+"]);
  expect(await stored(page)).toEqual([]);

  // Its places stay empty even if it comes back.
  await choose(page, "Import", robotFile("friend", "Stalker", says("one"), says("two")));
  await expect.poll(() => stored(page)).toHaveLength(1);
  await page.reload();
  await expect(places(page)).toHaveText([...left.map((name, i) => `${i + 1}${name}`), "+", "+"]);
});

test("save a recording on a phone and open it again", async ({ page }, testInfo) => {
  await openPhone(page);
  await watch(page);
  const result = await skipFromOptions(page);
  const headline = await result.getByRole("heading").innerText();
  const table = await result.getByRole("table").innerText();
  const downloading = page.waitForEvent("download");
  await result.getByRole("button", { name: "Save recording" }).tap();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^battle-pillars-seed-\d+\.json\.gz$/);
  const file = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(file);

  await page.reload();
  await expect(places(page)).toHaveCount(8);
  await choose(page, "Open recording", file);
  await expect(clock(page)).toBeVisible();
  const reopened = await skipFromOptions(page);
  await expect(reopened.getByRole("heading")).toHaveText(headline);
  expect(await reopened.getByRole("table").innerText()).toBe(table);
});

test("a file chosen with the wrong button on a phone is pointed to the right one there", async ({ page }) => {
  await openPhone(page);
  await choose(page, "Open recording", robotFile("friend", "Stalker", ""));
  await expect(message(page, "Bring it in with Import.")).toBeVisible();
  const recording = { ...robotFile("", ""), buffer: Buffer.from('{"header":{"formatVersion":1}}') };
  await choose(page, "Import", recording);
  await expect(message(page, "Open it with Open recording.")).toBeVisible();
});

test("the setup with Import and Open recording fits on the smallest phones", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openPhone(page);
  await choose(page, "Import", robotFile("friend", "Stalker with a very long name indeed", says("1"), says("2")));
  await expect.poll(() => stored(page)).toHaveLength(1);
  for (const size of [
    { width: 320, height: 568 },
    { width: 568, height: 320 },
  ]) {
    await page.setViewportSize(size);
    await expect(page.getByRole("button", { name: "Open recording" })).toBeInViewport({ ratio: 1 });
    await expect(run(page)).toBeInViewport({ ratio: 1 });
    const picker = await openPlace(page, 1);
    await picker.getByRole("button", { name: "Delete Stalker" }).tap();
    for (const control of [
      picker.getByRole("button", { name: "Delete Stalker" }).first(),
      picker.getByLabel("Version of Stalker"),
      picker.getByRole("alertdialog").getByRole("button", { name: "Delete Stalker" }),
      picker.getByRole("button", { name: "Keep it" }),
    ]) {
      await expect(control).toBeInViewport({ ratio: 1 });
      expect(Math.round((await control.boundingBox())!.height)).toBeGreaterThanOrEqual(44);
    }
    await picker.getByRole("button", { name: "Close" }).tap();
  }
});

test("what is imported or deleted in a window made small is so in the editor when it is large again", async ({
  page,
}) => {
  await page.setViewportSize(COMPUTER);
  await openGame(page);
  await choose(page, "Import", robotFile("friend", "Stalker", "// As it was.\n"));
  await expect(editor(page).getByText("// As it was.")).toBeVisible();

  await page.setViewportSize(UPRIGHT);
  await choose(page, "Import", robotFile("friend", "Stalker", "// Replaced.\n"));
  // The question waits while the window changes.
  const replace = page.getByRole("dialog").getByRole("button", { name: "Replace" });
  await expect(replace).toBeVisible();
  await page.setViewportSize(COMPUTER);
  await replace.click();
  await expect(editor(page).getByText("// Replaced.")).toBeVisible();

  await page.setViewportSize(UPRIGHT);
  const picker = await openPlace(page, 1);
  await picker.getByRole("button", { name: "Delete Stalker" }).tap();
  await picker.getByRole("alertdialog").getByRole("button", { name: "Delete Stalker" }).tap();
  await expect(picker).toBeHidden();
  await page.setViewportSize(COMPUTER);
  await expect(page.getByRole("list", { name: "Your robots" }).getByRole("listitem")).toHaveCount(1);
  await expect(page.getByLabel("Robot name")).toHaveValue("Robot 1");
});

test("a file chosen after its button has left the page is still opened", async ({ page }) => {
  await openPhone(page);
  const choosing = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open recording" }).tap();
  const chooser = await choosing;
  await page.setViewportSize(COMPUTER);
  await expect(editor(page)).toBeVisible();
  await chooser.setFiles(robotFile("friend", "Stalker", ""));
  await expect(message(page, "Bring it in with Import.")).toBeVisible();
});

test("a robot that could not be deleted from a phone keeps its place, and the player is told", async ({ page }) => {
  await openPhone(page);
  await choose(page, "Import", robotFile("friend", "Stalker", says("one")));
  await (await openPlace(page, 1)).getByRole("button", { name: /^Stalker/ }).tap();
  await page.evaluate(() => {
    IDBObjectStore.prototype.delete = () => {
      throw new Error("broken");
    };
  });
  const picker = await openPlace(page, 1);
  await picker.getByRole("button", { name: "Delete Stalker" }).tap();
  await picker.getByRole("alertdialog").getByRole("button", { name: "Delete Stalker" }).tap();
  // Not behind the list.
  await expect(picker).toBeHidden();
  await expect(message(page, "could not be saved to this browser's storage")).toBeVisible();
  await expect(places(page).first()).toHaveText("1Stalker v1");
});
