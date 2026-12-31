import { defaultRuleset, type Ruleset } from "@compile-and-conquer/engine";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { apiReference } from "./apiReference.ts";
import { ReferencePanel } from "./ReferencePanel.tsx";
import robotApi from "./robotApi.d.ts?raw";
import { sampleRobots } from "./sampleRobots.ts";

/** The reference as a player first sees it, under a ruleset. */
const markup = (rules: Ruleset = defaultRuleset) =>
  renderToStaticMarkup(<ReferencePanel rules={rules} onSample={() => {}} />);

/** What is read in a piece of markup, without the tags. */
const words = (html: string) =>
  html
    .replaceAll("<!-- -->", "")
    .replaceAll(/<[^>]*>/g, " ")
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&")
    .replaceAll(/\s+/g, " ");

/** The markup of each section, by its title. */
const sections = new Map(
  markup()
    .split("<h2 ")
    .slice(1)
    .map((section) => [words(/>(.*?)<\/h2>/.exec(section)![1]!), section]),
);
const section = (title: string) => {
  const found = sections.get(title);
  if (found === undefined) throw new Error(`The reference has no section "${title}".`);
  return found;
};
const samplesIn = (html: string) => [...html.matchAll(/href="#sample-([^"]+)"/g)].map(([, name]) => name!);

describe("the reference", () => {
  it("has a section for every part of the rules, and its contents lead to each", () => {
    expect([...sections.keys()]).toEqual([
      "How a program works",
      "Order within a tick",
      "The arena and headings",
      "Moving and aiming",
      "Collisions",
      "The radar",
      "Weapons",
      "Mines and replenishments",
      "Energy, shield and charge",
      "How a battle ends",
      "Events",
      "Replies and refusals",
      "The budget, errors and the log",
      "What catches people out",
      "Handlers",
      "Actions",
      "Readings",
      "Helpers",
      "What actions and scans answer",
    ]);
    const all = markup();
    const linked = [...all.matchAll(/href="#(reference-[^"]+)"/g)].map(([, id]) => id);
    expect(linked).toEqual([...sections.keys()].map((title) => `reference-${title}`));
    for (const id of linked) expect(all).toContain(`id="${id}"`);
  });

  it("takes every number from the ruleset", () => {
    // Under a ruleset in which every number is another one, every number on the page has to change too.
    const other = Object.fromEntries(Object.entries(defaultRuleset).map(([name, value]) => [name, value * 2]));
    /** The numbers that are not the ruleset's, each in the words it is found in. */
    const NOT_RULES = [
      /0 is up, 90 is right, 180 is down, 270 is left/g,
      /24 ticks a second/g,
      /more than 100 brackets/gi,
      /about 15 default values/g,
      // What the declarations say of values, rather than of rules.
      /0 is up, increasing clockwise/g,
      /0 while it is down/g,
      /0 when (it is loaded|it need not wait|not charging)/g,
      /At 0 it is destroyed/g,
      /0 during setup/g,
      /from 0 up to \(not including\) 1/g,
      /-180 to 180/g,
    ];
    const numbers = (rules: Ruleset) => {
      // The starter program is a program, not a statement of the rules.
      const text = words(markup(rules).replace(/<pre.*?<\/pre>/s, ""));
      const left = NOT_RULES.reduce((rest, phrase) => rest.replaceAll(phrase, ""), text);
      return [...left.matchAll(/(?<![\w#])\d[\d.,]*/g)].map((found) => ({
        number: found[0],
        where: left.slice(Math.max(0, found.index - 40), found.index + 30),
      }));
    };
    const [now, then] = [numbers(defaultRuleset), numbers(other as unknown as Ruleset)];
    expect(now.length).toBeGreaterThan(100);
    expect(then.length).toBe(now.length);
    expect(now.filter(({ number }, i) => number === then[i]!.number).map(({ where }) => where)).toEqual([]);
  });

  it("explains every reason for a refusal", () => {
    const refusal = apiReference(robotApi)
      .flatMap(({ entries }) => entries)
      .find(({ name }) => name === "Refusal")!;
    const reasons = [...refusal.signature.matchAll(/"([\w-]+)"/g)].map(([, reason]) => reason!);
    expect(reasons.length).toBeGreaterThan(5);
    const rows = section("Replies and refusals")
      .split("<tr>")
      .slice(1)
      .map((row) => /^<th>(.*?)<\/th><td>(.*?)<\/td>/.exec(row)!.slice(1).map(words));
    expect(rows.map(([reason]) => reason!.trim()).sort()).toEqual(reasons.map((reason) => `"${reason}"`).sort());
    for (const [reason, why] of rows) expect(why, reason).toMatch(/\w+ .+\./);
  });

  it("links only to sample robots that exist, and to every one that shows a mechanic", () => {
    const linked = samplesIn(markup());
    const names = sampleRobots.map(({ name }) => name);
    expect(linked.filter((name) => !names.includes(name))).toEqual([]);
    // The Sitting Duck does nothing, and so shows nothing.
    expect([...new Set(linked)].sort()).toEqual(names.filter((name) => name !== "Sitting Duck").sort());
  });

  it.each([
    ["Moving and aiming", ["Wall-hugger", "Dodger"]],
    ["The radar", ["Spinner"]],
    ["Weapons", ["Spinner", "Hunter"]],
    ["Mines and replenishments", ["Scavenger"]],
    ["Energy, shield and charge", ["Guard", "Bull"]],
  ])("links from %s to the sample robots that show it: %j", (title, samples) => {
    expect(samplesIn(section(title))).toEqual(expect.arrayContaining(samples));
  });

  it("tells the order within a tick in the ruleset's eleven steps", () => {
    const steps = [...section("Order within a tick").matchAll(/<li>(.*?)<\/li>/g)].map(([, step]) => words(step!));
    const about = [
      /programs? run/,
      /Shields go up or down/,
      /turn/,
      /move/,
      /mines are laid/,
      /damage/,
      /Energy refills/,
      /destroyed/,
      /replenishment/,
      /drain/,
      /over/,
    ];
    expect(steps).toHaveLength(about.length);
    for (const [i, pattern] of about.entries()) expect(steps[i]).toMatch(pattern);
  });

  it.each([
    ["being trapped in a corner", /corner/],
    ["a search that does not step on from the scan's heading", /seen\.heading/],
    ["a shield that stops its own weapons", /neither fire nor reload/],
    ["a charge that cannot be steered", /steer/],
    ["a robot's own mines", /own mines/],
  ])("warns of what catches people out: %s", (_, warning) => {
    expect(words(section("What catches people out"))).toMatch(warning);
  });
});
