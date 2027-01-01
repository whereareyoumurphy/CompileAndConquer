import { expect, test, type Page } from "@playwright/test";
import { backToTheCode, clock, editor, holdAtStart, openGame, runToResult, writeProgram } from "./playground.ts";

const program = `// Logs, spends its budget, and has a type problem.
let word: number = "ready";
onTick(() => {
  if (battle.tick === 10) log("ten ticks in", word === "ready");
});
`;

/** Goes to a moment of the battle on show, and holds it there. */
const goToTick = async (page: Page, tick: number) => {
  await page.getByLabel("Moment of the battle").fill(String(tick));
  await expect(clock(page)).toHaveText(new RegExp(`^tick ${tick} /`));
};

test("the lettering comes with the game, and code is never joined up", async ({ page, baseURL }) => {
  const elsewhere: string[] = [];
  page.on("request", (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith(baseURL!)) elsewhere.push(request.url());
  });
  await openGame(page);
  await writeProgram(page, program);
  await runToResult(page);
  await page.getByRole("tab", { name: "Log" }).click();
  const log = page.getByText("ten ticks in").filter({ visible: true });
  const lettering = (element: Element) => {
    const { fontFamily, fontVariantLigatures, fontFeatureSettings } = getComputedStyle(element);
    const joined = fontVariantLigatures !== "none" && !/"calt" 0|"calt" off/.test(fontFeatureSettings);
    return { font: fontFamily.split(",")[0]!.replaceAll('"', ""), joined };
  };
  expect((await page.getByRole("heading", { level: 2 }).last().evaluate(lettering)).font).toBe("Chakra Petch");
  expect((await page.getByRole("button", { name: "Skip to result" }).evaluate(lettering)).font).toBe("Chakra Petch");
  expect((await page.getByLabel("Robot 1's readings").evaluate(lettering)).font).toBe("Chakra Petch");
  expect(await log.evaluate(lettering)).toEqual({ font: "JetBrains Mono", joined: false });

  await backToTheCode(page).click();
  const code = editor(page).getByText('log("ten ticks in"');
  expect(await code.evaluate(lettering)).toEqual({ font: "JetBrains Mono", joined: false });
  const loaded = await page.evaluate(() =>
    [...document.fonts].filter(({ status }) => status === "loaded").map(({ family }) => family.replaceAll('"', "")),
  );
  expect(loaded).toEqual(expect.arrayContaining(["Chakra Petch", "JetBrains Mono"]));
  expect(elsewhere, "nothing is fetched from another site").toEqual([]);
  for (const licence of ["chakra-petch", "jetbrains-mono"])
    expect(await (await page.request.get(`/licences/${licence}.txt`)).text()).toContain("SIL Open Font License");
});

test("health, energy, weapons and budget each say their number beside their bar", async ({ page }) => {
  await openGame(page);
  await page.getByRole("button", { name: "Run" }).click();
  await holdAtStart(page);
  const readings = page.getByLabel("Robot 1's readings");
  const reading = (name: string) => readings.locator("div").filter({ has: page.getByText(name, { exact: true }) });
  await expect(reading("Health")).toHaveText("Health100");
  await expect(reading("Energy")).toHaveText("Energy100");
  await expect(reading("Shield")).toHaveText("Shieldready");
  await expect(reading("Charge")).toHaveText("Chargeready");
  await expect(reading("Gun")).toHaveText("Gun100, ready");
  await expect(reading("Missiles")).toHaveText("Missiles8, ready");
  await expect(reading("Mines")).toHaveText("Mines3, ready");
  await expect(reading("Budget")).toHaveText(/^Budget\d+ of 50 in setup$/);
  await goToTick(page, 1);
  await expect(reading("Budget")).toHaveText(/^Budget\d of 5$/);
});

test("in a narrow window the robots wait behind a button, and the code keeps its room", async ({ page }) => {
  await openGame(page);
  const robots = page.getByRole("region", { name: "Robots" });
  const toggle = page.getByRole("button", { name: "Robots", exact: true });
  await expect(robots).toBeVisible();
  await expect(toggle).toBeHidden();

  await page.setViewportSize({ width: 1024, height: 720 });
  await expect(robots).toBeHidden();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  const room = (await editor(page).boundingBox())!.width;
  expect(room).toBeGreaterThan(600);

  // From the keyboard: opened, and put away with nothing chosen.
  await toggle.press("Enter");
  await expect(robots).toBeVisible();
  expect((await editor(page).boundingBox())!.width).toBe(room);
  await expect(robots.getByRole("button", { name: /^Robot 1/ })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(robots).toBeHidden();
  await expect(toggle).toBeFocused();

  // Choosing a robot is what it was opened for, so it goes away by itself.
  await toggle.click();
  await robots.getByRole("button", { name: /^Spinner/ }).click();
  await expect(robots).toBeHidden();
  await expect(page.getByRole("button", { name: "Copy as a new robot" })).toBeVisible();
  await expect(toggle).toBeFocused();

  // So does going elsewhere, and a second press of its button.
  await toggle.click();
  await expect(robots).toBeVisible();
  await toggle.click();
  await expect(robots).toBeHidden();
  await toggle.click();
  await page.getByRole("tab", { name: "Reference" }).click();
  await expect(robots).toBeHidden();
});

test("in a narrow window the robots list can be put away wherever the keyboard is", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 720 });
  await openGame(page);
  const robots = page.getByRole("region", { name: "Robots" });
  const toggle = page.getByRole("button", { name: "Robots", exact: true });

  // Backing up puts the button out of use while it is done, and the keyboard is then nowhere.
  await toggle.press("Enter");
  const saved = page.waitForEvent("download");
  await robots.getByRole("button", { name: "Back up" }).press("Enter");
  await saved;
  await page.keyboard.press("Escape");
  await expect(robots).toBeHidden();

  // A click on something that takes no keyboard is going elsewhere too.
  await toggle.click();
  await page.getByRole("heading", { name: "Next battle" }).click();
  await expect(robots).toBeHidden();

  // The button keeps the keyboard when there was no robot, and so no editor, until now.
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Delete Robot 1" }).click();
  await expect(page.getByText("Make a robot and its program opens here.")).toBeVisible();
  await toggle.press("Enter");
  await robots.getByRole("button", { name: "New robot" }).press("Enter");
  await expect(editor(page)).toBeVisible();
  await expect(robots).toBeHidden();
  await expect(toggle).toBeFocused();
});

test("in a narrow window robots that cannot be read are told of, and the list can still be put away", async ({
  page,
}) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new Error("no storage");
    };
  });
  await page.setViewportSize({ width: 1024, height: 720 });
  await page.goto("/");
  await expect(page.getByText(/could not be read from this browser's storage/)).toBeVisible();
  await page
    .getByRole("region", { name: "Robots" })
    .getByRole("button", { name: /^Spinner/ })
    .click();
  await expect(page.getByRole("region", { name: "Robots" })).toBeHidden();
  await expect(editor(page)).toBeVisible();
});

test("the editor's own menu can be read, and is not cut off by the panel round the code", async ({ page }) => {
  await openGame(page);
  const box = (await editor(page).boundingBox())!;
  await page.mouse.click(box.x + box.width - 30, box.y + 200, { button: "right" });
  const item = page.getByRole("menuitem", { name: /Command Palette/ });
  await expect(item).toBeVisible();
  const menu = await item.evaluate((element) => {
    const { color, backgroundColor } = getComputedStyle(element.closest(".monaco-scrollable-element")!);
    return { color, backgroundColor };
  });
  expect(menu.backgroundColor).toBe("rgb(19, 29, 43)");
  expect(menu.color).toBe("rgb(240, 240, 240)");
  // Both of its ends can be pressed.
  const { width, height } = (await item.boundingBox())!;
  for (const x of [6, width - 6]) await item.click({ position: { x, y: height / 2 }, trial: true, timeout: 3000 });
});

/**
 * Goes through the page with the Tab key, once round, and gives what can be operated but was never reached, and
 * what was reached without showing it.
 */
async function missedByKeyboard(page: Page) {
  await page.evaluate(() => {
    // Tab goes on from the last place reached, so the round starts from the top of the page.
    const top = document.body.insertBefore(document.createElement("span"), document.body.firstChild);
    top.tabIndex = -1;
    top.focus();
    top.remove();
    document.querySelectorAll("[data-reached]").forEach((element) => element.removeAttribute("data-reached"));
  });
  const unmarked: string[] = [];
  for (let presses = 0; presses < 200; presses++) {
    await page.keyboard.press("Tab");
    const at = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement | null;
      if (!element || element === document.body) return { round: true, unmarked: null };
      if (element.dataset.reached !== undefined) return { round: true, unmarked: null };
      element.dataset.reached = "";
      const { outlineStyle, outlineWidth } = getComputedStyle(element);
      // The code editor shows where typing goes with a cursor of its own.
      const shows = (outlineStyle !== "none" && parseFloat(outlineWidth) >= 2) || element.closest(".monaco-editor");
      return { round: false, unmarked: shows ? null : element.outerHTML.slice(0, 120) };
    });
    if (at.round) break;
    if (at.unmarked) unmarked.push(at.unmarked);
  }
  const missed = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("button, select, input, a[href]")]
      .filter((element) => element.checkVisibility() && !element.closest(".monaco-editor"))
      .filter((element) => !(element as HTMLButtonElement).disabled && element.dataset.reached === undefined)
      // The arrow keys go from tab to tab.
      .filter((element) => element.role !== "tab" || element.ariaSelected === "true")
      .map((element) => element.outerHTML.slice(0, 120)),
  );
  return { missed, unmarked };
}

test("everything can be reached by keyboard, and shows that it has been", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "Tab goes to buttons and links in Safari only if its settings say so");
  await openGame(page);
  await writeProgram(page, program);
  await expect(editor(page).getByRole("button", { name: /not assignable/ })).toBeVisible();

  // Tab is for indenting while writing, so the editor says how to leave it.
  await expect(page.getByText(/Ctrl\+M.*Tab/)).toBeVisible();
  await editor(page).getByRole("textbox").focus();
  await page.keyboard.press("Control+M");
  expect(await missedByKeyboard(page)).toEqual({ missed: [], unmarked: [] });

  await page.setViewportSize({ width: 1024, height: 720 });
  expect(await missedByKeyboard(page)).toEqual({ missed: [], unmarked: [] });

  await runToResult(page);
  expect(await missedByKeyboard(page)).toEqual({ missed: [], unmarked: [] });
});

/** The text in sight that stands out too little from what is behind it: under 4.5 to 1, as the WCAG measures it. */
const faintText = (page: Page) =>
  page.evaluate(() => {
    const parse = (colour: string) => {
      const [r = 0, g = 0, b = 0, a = 1] = colour.match(/[\d.]+/g)?.map(Number) ?? [];
      return { rgb: [r, g, b], a };
    };
    const over = (top: { rgb: number[]; a: number }, under: number[]) =>
      top.rgb.map((value, i) => value * top.a + under[i]! * (1 - top.a));
    const luminance = (rgb: number[]) => {
      const [r, g, b] = rgb.map((value) => {
        const part = value / 255;
        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    /** The colour behind an element, with every see-through layer laid over the next. */
    const behind = (element: Element | null): number[] => {
      if (!element) return [0, 0, 0];
      const colour = parse(getComputedStyle(element).backgroundColor);
      return colour.a === 1 ? colour.rgb : over(colour, behind(element.parentElement));
    };
    const faint = new Set<string>();
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const element = texts.currentNode.parentElement!;
      const text = texts.currentNode.textContent!.trim();
      if (!text || !element.checkVisibility() || element.closest(":disabled, option, script, style")) continue;
      let opacity = 1;
      for (let at: Element | null = element; at; at = at.parentElement) opacity *= Number(getComputedStyle(at).opacity);
      const back = behind(element);
      const colour = parse(getComputedStyle(element).color);
      const [light, dark] = [luminance(over({ ...colour, a: colour.a * opacity }, back)), luminance(back)].sort(
        (a, b) => b - a,
      );
      const contrast = (light! + 0.05) / (dark! + 0.05);
      if (contrast < 4.5) faint.add(`${contrast.toFixed(2)} "${text.slice(0, 40)}"`);
    }
    return [...faint];
  });

test("all text can be read against its background", async ({ page }) => {
  await openGame(page);
  // The robot's own program has every kind of word there is to colour.
  expect(await faintText(page), "the code screen").toEqual([]);
  await writeProgram(page, `${program}const = broken;`);
  await expect(
    editor(page)
      .getByRole("button", { name: /^Error/ })
      .first(),
  ).toBeVisible();
  expect(await faintText(page), "a program with problems").toEqual([]);
  await writeProgram(page, program);
  await page.getByRole("tab", { name: "Reference" }).click();
  expect(await faintText(page), "the reference").toEqual([]);
  await page.getByRole("button", { name: "Delete" }).click();
  expect(await faintText(page), "a question").toEqual([]);
  // Eight robots, so that there is lettering on every colour a robot can have.
  await page.getByRole("button", { name: "Change" }).click();
  for (const sample of ["Hunter", "Scavenger", "Guard", "Bull", "Dodger"])
    await page.getByRole("button", { name: `One more ${sample}` }).click();

  await runToResult(page);
  expect(await faintText(page), "the result").toEqual([]);
  await goToTick(page, 5);
  expect(await faintText(page), "early in a battle").toEqual([]);
  await page.getByRole("tab", { name: "Log" }).click();
  expect(await faintText(page), "a log not reached yet").toEqual([]);
});

test("on a phone, all text can be read and everything can be reached by keyboard", async ({ page, browserName }) => {
  await page.setViewportSize({ width: 412, height: 780 });
  await page.goto("/");
  const keyboard = browserName !== "webkit";
  const check = async (where: string) => {
    expect(await faintText(page), where).toEqual([]);
    if (keyboard) expect(await missedByKeyboard(page), where).toEqual({ missed: [], unmarked: [] });
  };
  const run = page.getByRole("button", { name: "Run", exact: true });
  await expect(run).toBeVisible();
  await check("the setup");
  await page.getByRole("button", { name: "Place 1: Sitting Duck" }).click();
  expect(await faintText(page), "the robots to choose from").toEqual([]);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();

  await run.click();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.getByLabel("Moment of the battle").fill("5");
  await check("a battle");
  await page.getByRole("button", { name: "View options" }).click();
  await page.getByRole("button", { name: "Skip to result" }).click();
  await expect(page.getByRole("region", { name: "Result" })).toBeVisible();
  expect(await faintText(page), "the result").toEqual([]);
});
