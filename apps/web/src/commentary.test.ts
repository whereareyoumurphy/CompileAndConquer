import { defaultRuleset, openField, type Frame, type Happening, type Recording } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { commentary, destructions } from "./commentary.ts";

const robot = { x: 100, y: 100, heading: 0, turretHeading: 0, speed: 0, health: 100, gunAmmo: 100, missileAmmo: 8 };
const names = ["Hunter", "Dodger", "Spinner"];

/** A recording in which the given things happened, tick by tick from tick 1. Only what happened matters here. */
function recordingOf(
  happened: Happening[][],
  ended: Recording["result"]["ended"] = "time-limit",
  ranking = [
    { robot: 0, place: 1 },
    { robot: 1, place: 2 },
    { robot: 2, place: 3 },
  ],
): Recording {
  const frames: Frame[] = [[], ...happened].map((events, tick) => ({
    tick,
    projectiles: [],
    happened: events,
    robots: names.map(() => robot),
  }));
  return {
    header: {
      formatVersion: 1,
      ruleset: defaultRuleset,
      quickjsVersion: "none: written by hand",
      arena: openField,
      seed: 1,
      timeLimit: happened.length,
      robots: names.map((name) => ({ name, x: 100, y: 100, heading: 0 })),
    },
    frames,
    result: { ended, ticks: happened.length, ranking, statistics: [] },
    private: [],
  };
}
const hit = (robot: number, by: number, weapon: "gun" | "missile", damage: number): Happening => ({
  type: "hit",
  robot,
  by,
  weapon,
  projectile: 1,
  damage,
  bearing: 0,
  x: 0,
  y: 0,
});

describe("the commentary on a battle", () => {
  it("tells of missiles launched, shots that hurt, and robots destroyed, in plain words and in order", () => {
    const recording = recordingOf([
      [{ type: "shot", robot: 0, weapon: "missile", projectile: 1 }],
      [],
      [{ type: "blast", robot: 0, projectile: 1, x: 0, y: 0 }, hit(1, 0, "missile", 25), hit(2, 0, "missile", 12.5)],
      [hit(1, 2, "gun", 5)],
      [hit(1, 0, "gun", 5), { type: "destroyed", robot: 1 }],
    ]);
    expect(commentary(recording).slice(0, -1)).toEqual([
      { tick: 1, robot: 0, text: "Hunter launches a missile" },
      { tick: 3, robot: 0, text: "Hunter's missile hits Dodger (-25)" },
      { tick: 3, robot: 0, text: "Hunter's missile hits Spinner (-12.5)" },
      { tick: 4, robot: 2, text: "Spinner's gun hits Dodger (-5)" },
      { tick: 5, robot: 0, text: "Hunter's gun hits Dodger (-5)" },
      { tick: 5, robot: 1, text: "Dodger is destroyed" },
    ]);
  });

  it("says when a robot is caught in its own blast", () => {
    const recording = recordingOf([
      [{ type: "blast", robot: 2, projectile: 4, x: 0, y: 0 }, hit(2, 2, "missile", 8.26)],
    ]);
    expect(commentary(recording)[0]).toEqual({ tick: 1, robot: 2, text: "Spinner is caught in its own blast (-8.3)" });
  });

  it("passes over what would only be noise: scans, collisions, gun shots fired, and hits that did no damage", () => {
    const recording = recordingOf([
      [
        { type: "scan", robot: 0, heading: 0, width: 10 },
        { type: "collision", robot: 1, with: "boundary", bearing: 0 },
        { type: "shot", robot: 0, weapon: "gun", projectile: 1 },
        hit(1, 0, "missile", 0),
      ],
    ]);
    expect(commentary(recording)).toHaveLength(1);
  });

  it("ends by saying how the battle ended and who won", () => {
    const standing = recordingOf(
      [
        [
          { type: "destroyed", robot: 1 },
          { type: "destroyed", robot: 2 },
        ],
      ],
      "last-robot-standing",
      [
        { robot: 0, place: 1 },
        { robot: 1, place: 2 },
        { robot: 2, place: 2 },
      ],
    );
    expect(commentary(standing).at(-1)).toEqual({ tick: 1, robot: 0, text: "Hunter is the last robot standing" });

    const timeUp = recordingOf([[], []]);
    expect(commentary(timeUp).at(-1)).toEqual({ tick: 2, robot: 0, text: "Time is up. Hunter wins" });

    const shared = recordingOf([[], []], "time-limit", [
      { robot: 0, place: 1 },
      { robot: 2, place: 1 },
      { robot: 1, place: 3 },
    ]);
    expect(commentary(shared).at(-1)).toEqual({
      tick: 2,
      robot: null,
      text: "Time is up. Hunter and Spinner share first place",
    });

    const noneLeft = recordingOf(
      [
        [
          { type: "destroyed", robot: 0 },
          { type: "destroyed", robot: 1 },
          { type: "destroyed", robot: 2 },
        ],
      ],
      "last-robot-standing",
      [
        { robot: 0, place: 1 },
        { robot: 1, place: 1 },
        { robot: 2, place: 1 },
      ],
    );
    expect(commentary(noneLeft).at(-1)).toEqual({ tick: 1, robot: null, text: "No robot is left standing" });
  });
});

describe("where robots were destroyed in a battle", () => {
  it("is each robot's tick, in order, for the marks on the scrub bar", () => {
    const recording = recordingOf([
      [],
      [{ type: "destroyed", robot: 2 }],
      [],
      [
        { type: "destroyed", robot: 0 },
        { type: "destroyed", robot: 1 },
      ],
    ]);
    expect(destructions(recording)).toEqual([
      { tick: 2, robot: 2 },
      { tick: 4, robot: 0 },
      { tick: 4, robot: 1 },
    ]);
  });
});
