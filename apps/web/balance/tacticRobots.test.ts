import { loadSandbox, runBattle, systemArenas, type Arena, type Recording } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { sampleNamed, TIME_LIMIT } from "../src/sampleTrials.ts";
import { tacticRobots } from "./tacticRobots.ts";

// That each one-tactic robot does play its tactic. How well it does is for the nightly reports.

const sandbox = await loadSandbox();
const hunter = sampleNamed("Hunter");
const robots = tacticRobots(sandbox);

/** Each robot's battles, fought once for all the tests that ask about them. */
const fought = new Map<string, { arena: Arena; recording: Recording }[]>();

/** A few battles of a robot, entered first, against Hunter in each arena. */
function battlesOf(name: string): { arena: Arena; recording: Recording }[] {
  const before = fought.get(name);
  if (before) return before;
  const robot = name === "Hunter" ? { ...hunter, name: "Another Hunter" } : robots.find((one) => one.name === name);
  if (!robot) throw new Error(`There is no one-tactic robot called "${name}".`);
  const battles = systemArenas.flatMap((arena) =>
    [1, 2].map((seed) => ({
      arena,
      recording: runBattle({ arena, robots: [robot, hunter], seed, timeLimit: TIME_LIMIT }, sandbox),
    })),
  );
  fought.set(name, battles);
  return battles;
}

/** What the robot did in its battles: a count of each kind of happening, its shots by weapon. */
function deedsOf(name: string): Record<string, number> {
  const deeds: Record<string, number> = {};
  for (const { recording } of battlesOf(name))
    for (const { happened } of recording.frames)
      for (const happening of happened) {
        if (happening.robot !== 0) continue;
        const deed = happening.type === "shot" ? happening.weapon : happening.type;
        deeds[deed] = (deeds[deed] ?? 0) + 1;
      }
  return deeds;
}

/** The part of its time alive, after the first 10 seconds, for which something held of a robot. */
function shareOfTime(
  name: string,
  holds: (robot: Recording["frames"][number]["robots"][number], arena: Arena) => boolean,
): number {
  let ticks = 0;
  let held = 0;
  for (const { arena, recording } of battlesOf(name))
    for (const { robots: states } of recording.frames.slice(240)) {
      if (states[0]!.health <= 0) break;
      ticks++;
      if (holds(states[0]!, arena)) held++;
    }
  return held / ticks;
}

const inCorner = ({ x, y }: { x: number; y: number }, { width, height }: Arena) =>
  Math.min(x, width - x) < 100 && Math.min(y, height - y) < 100;

describe("the one-tactic robots", () => {
  it("are those the balance was first tried with", () => {
    expect(robots.map(({ name }) => name)).toEqual([
      "Shields whenever it can",
      "Also lays mines",
      "Also charges",
      "Never shields",
      "Hits, then hides while ahead",
      "Fires only its gun",
      "Camps in a corner",
      "Fires only missiles",
      "Only hides",
    ]);
  });

  it("run without going wrong", () => {
    for (const { name } of robots)
      for (const { recording } of battlesOf(name))
        expect(
          recording.private[0]!.log.filter((entry) => "note" in entry),
          name,
        ).toEqual([]);
  }, 120_000);
});

describe("a one-tactic robot", () => {
  it("that never shields raises no shield", () => {
    expect(shareOfTime("Never shields", ({ shieldHeading }) => shieldHeading !== null)).toBe(0);
  }, 60_000);

  it("that shields whenever it can has its shield up several times as long as Hunter", () => {
    const up = (name: string) => shareOfTime(name, ({ shieldHeading }) => shieldHeading !== null);
    expect(up("Shields whenever it can")).toBeGreaterThan(3 * up("Hunter"));
  }, 60_000);

  it("fires only the weapon it is meant to", () => {
    const gunOnly = deedsOf("Fires only its gun");
    expect(gunOnly.gun).toBeGreaterThan(0);
    expect(gunOnly.missile).toBeUndefined();
    const missilesOnly = deedsOf("Fires only missiles");
    expect(missilesOnly.missile).toBeGreaterThan(0);
    expect(missilesOnly.gun).toBeUndefined();
  }, 60_000);

  it("charges or lays mines, which Hunter does not", () => {
    expect(deedsOf("Hunter")).not.toHaveProperty("charge");
    expect(deedsOf("Hunter")).not.toHaveProperty("mineLaid");
    expect(deedsOf("Also charges").charge).toBeGreaterThan(0);
    expect(deedsOf("Also lays mines").mineLaid).toBeGreaterThan(0);
  }, 60_000);

  it("that camps spends its time in a corner, and still shoots", () => {
    expect(shareOfTime("Camps in a corner", inCorner)).toBeGreaterThan(0.8);
    expect(deedsOf("Camps in a corner").gun).toBeGreaterThan(0);
  }, 60_000);

  it("that only hides is in a corner far more than Hunter, though chased out of it, and never shoots", () => {
    expect(shareOfTime("Only hides", inCorner)).toBeGreaterThan(3 * shareOfTime("Hunter", inCorner));
    const deeds = deedsOf("Only hides");
    expect(deeds.gun).toBeUndefined();
    expect(deeds.missile).toBeUndefined();
  }, 60_000);

  it("that hits and then hides shoots, and is in a corner far more than Hunter", () => {
    expect(deedsOf("Hits, then hides while ahead").gun).toBeGreaterThan(0);
    expect(shareOfTime("Hits, then hides while ahead", inCorner)).toBeGreaterThan(3 * shareOfTime("Hunter", inCorner));
  }, 60_000);
});
