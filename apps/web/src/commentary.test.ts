import { defaultRuleset, openField, type Frame, type Happening, type Recording } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { commentary, destructions } from "./commentary.ts";

const robot = {
  x: 100,
  y: 100,
  heading: 0,
  turretHeading: 0,
  radarHeading: 0,
  speed: 0,
  health: 100,
  gunAmmo: 100,
  missileAmmo: 8,
  gunReload: 0,
  missileReload: 0,
  mineAmmo: 3,
  mineReload: 0,
  energy: 100,
  shieldHeading: null,
  shieldWait: 0,
  chargeTicks: 0,
};
const names = ["Hunter", "Dodger", "Spinner"];
/** Hunter dealt the most damage. */
const statistics = [70, 20, 5].map((damageDealt) => ({
  health: 50,
  damageDealt,
  damageTaken: 50,
  damageToSelf: 0,
  kills: 0,
  gun: { fired: 0, hit: 0, damage: 0 },
  missile: { fired: 0, hit: 0, damage: 0 },
  mine: { fired: 0, hit: 0, damage: 0 },
  charge: { fired: 0, hit: 0, damage: 0 },
  shield: { hits: 0, damage: 0 },
  lostToDrain: 0,
  replenishments: { repairs: 0, ammunition: 0 },
  ticksSurvived: 0,
}));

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
    mines: [],
    replenishment: null,
    draining: false,
    happened: events,
    robots: names.map(() => robot),
  }));
  return {
    header: {
      formatVersion: 2,
      ruleset: defaultRuleset,
      quickjsVersion: "none: written by hand",
      arena: openField,
      seed: 1,
      timeLimit: happened.length,
      robots: names.map((name) => ({ name, x: 100, y: 100, heading: 0 })),
    },
    frames,
    result: { ended, ticks: happened.length, ranking, statistics },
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

/** What a ramming did to one of the two robots in it. */
const rammed = (robot: number, by: number, damage: number): Happening => ({
  type: "hit",
  robot,
  by,
  weapon: "ramming",
  damage,
  bearing: 0,
  x: 0,
  y: 0,
});

/** What a mine's blast did to a robot. */
const mined = (robot: number, by: number, damage: number): Happening => ({
  type: "hit",
  robot,
  by,
  weapon: "mine",
  mine: 1,
  damage,
  bearing: 0,
  x: 0,
  y: 0,
});

const destroyed = (robot: number, by: number, weapon: "gun" | "missile" | "mine" | "ramming"): Happening => ({
  type: "destroyed",
  robot,
  by: [{ robot: by, weapon }],
});
/** Gives a robot some health at the end of a tick. Until then every robot has all of it. */
const setHealth = (recording: Recording, tick: number, robot: number, health: number) => {
  recording.frames[tick]!.robots[robot] = { ...recording.frames[tick]!.robots[robot]!, health };
};

/** A hit a shield stopped. */
const stopped = (robot: number, by: number, weapon: "gun" | "missile"): Happening => ({
  type: "shieldHit",
  robot,
  by,
  weapon,
  projectile: 1,
  damage: 5,
  bearing: 0,
  x: 0,
  y: 0,
});

describe("the commentary on a battle", () => {
  it("tells of a shield stopping a missile or running out of energy, and of nothing else about shields", () => {
    const recording = recordingOf([
      [stopped(1, 0, "gun")],
      [stopped(1, 0, "missile"), hit(2, 0, "missile", 10)],
      [stopped(1, 1, "missile"), { type: "shieldOut", robot: 1, heading: 90 }],
    ]);
    // Up from tick 1 until it runs out.
    for (const tick of [1, 2]) recording.frames[tick]!.robots[1] = { ...robot, shieldHeading: 90 };
    expect(commentary(recording).slice(0, -1)).toEqual([
      { tick: 2, robot: 1, text: "Dodger's shield stops Hunter's missile" },
      { tick: 2, robot: 0, text: "Hunter's missile hits Spinner (-10)" },
      { tick: 3, robot: 1, text: "Dodger's shield stops its own missile" },
      { tick: 3, robot: 1, text: "Dodger's shield runs out of energy" },
    ]);
  });

  it("tells of missiles that do damage and robots destroyed, with who did it and how, in order", () => {
    const recording = recordingOf([
      [{ type: "shot", robot: 0, weapon: "missile", projectile: 1 }],
      [],
      [{ type: "blast", robot: 0, projectile: 1, x: 0, y: 0 }, hit(1, 0, "missile", 25), hit(2, 0, "missile", 12.5)],
      [hit(1, 2, "gun", 5)],
      [hit(1, 0, "gun", 5), destroyed(1, 0, "gun")],
      [hit(2, 0, "missile", 20), destroyed(2, 0, "missile")],
    ]);
    expect(commentary(recording).slice(0, -1)).toEqual([
      { tick: 3, robot: 0, text: "Hunter's missile hits Dodger (-25)" },
      { tick: 3, robot: 0, text: "Hunter's missile hits Spinner (-12.5)" },
      { tick: 5, robot: 0, text: "Hunter destroys Dodger with its gun" },
      { tick: 6, robot: 0, text: "Hunter's missile hits Spinner (-20)" },
      { tick: 6, robot: 0, text: "Hunter destroys Spinner with its missile" },
    ]);
  });

  it("names every robot that gets the kill, in one line, when several are level", () => {
    const together = (...robots: number[]): Happening => ({
      type: "destroyed",
      robot: 2,
      by: robots.map((robot) => ({ robot, weapon: robot === 0 ? "gun" : "mine" })),
    });
    // Shares are rounded to one decimal place, here as everywhere.
    const recording = recordingOf([[hit(2, 0, "missile", 10 / 3), hit(2, 1, "missile", 10 / 3), together(0, 1)]]);
    expect(commentary(recording).slice(0, -1)).toEqual([
      { tick: 1, robot: 0, text: "Hunter's missile hits Spinner (-3.3)" },
      { tick: 1, robot: 1, text: "Dodger's missile hits Spinner (-3.3)" },
      { tick: 1, robot: null, text: "Hunter and Dodger destroy Spinner together" },
    ]);
  });

  it("tells of ramming that does damage, to either robot, and of who it destroys", () => {
    const recording = recordingOf([
      [{ type: "charge", robot: 0 }],
      [rammed(1, 0, 24), rammed(0, 0, 15)],
      [rammed(1, 2, 48), rammed(2, 1, 48)],
      // Too slow to do any damage.
      [rammed(1, 0, 0), rammed(0, 0, 0)],
      [rammed(1, 0, 24), rammed(0, 0, 15), destroyed(1, 0, "ramming"), destroyed(0, 0, "ramming")],
    ]);
    expect(commentary(recording).slice(0, -1)).toEqual([
      { tick: 2, robot: 0, text: "Hunter rams Dodger (-24)" },
      { tick: 2, robot: 0, text: "Hunter is hurt by its own ramming (-15)" },
      { tick: 3, robot: 2, text: "Spinner rams Dodger (-48)" },
      { tick: 3, robot: 1, text: "Dodger rams Spinner (-48)" },
      { tick: 5, robot: 0, text: "Hunter rams Dodger (-24)" },
      { tick: 5, robot: 0, text: "Hunter is hurt by its own ramming (-15)" },
      { tick: 5, robot: 0, text: "Hunter destroys Dodger by ramming" },
      { tick: 5, robot: 0, text: "Hunter destroys itself by ramming" },
    ]);
  });

  it("tells of mines that do damage, to the robot that laid them too, and of who they destroy, but not of any laid", () => {
    const recording = recordingOf([
      [{ type: "mineLaid", robot: 0, mine: 1 }],
      [{ type: "mineBlast", robot: 0, mine: 1, x: 0, y: 0 }, mined(1, 0, 29), mined(0, 0, 20)],
      [{ type: "mineBlast", robot: 0, mine: 2, x: 0, y: 0 }],
      [mined(1, 0, 35), destroyed(1, 0, "mine"), mined(0, 0, 35), destroyed(0, 0, "mine")],
    ]);
    expect(commentary(recording).slice(0, -1)).toEqual([
      { tick: 2, robot: 0, text: "Hunter's mine hits Dodger (-29)" },
      { tick: 2, robot: 0, text: "Hunter is caught by its own mine (-20)" },
      { tick: 4, robot: 0, text: "Hunter's mine hits Dodger (-35)" },
      { tick: 4, robot: 0, text: "Hunter is caught by its own mine (-35)" },
      { tick: 4, robot: 0, text: "Hunter destroys Dodger with its mine" },
      { tick: 4, robot: 0, text: "Hunter destroys itself with its own mine" },
    ]);
  });

  it("tells of each replenishment taken, by kind, with the health a repair really restored", () => {
    const nothing = { health: 0, gunAmmo: 0, missileAmmo: 0, mineAmmo: 0 };
    const recording = recordingOf([
      [{ type: "replenished", robot: 0, kind: "repair", gained: { ...nothing, health: 25 } }],
      [
        { type: "replenished", robot: 1, kind: "ammunition", gained: { ...nothing, gunAmmo: 3 } },
        { type: "replenished", robot: 2, kind: "ammunition", gained: { ...nothing, mineAmmo: 1 } },
      ],
      [hit(1, 0, "missile", 8), { type: "replenished", robot: 1, kind: "repair", gained: { ...nothing, health: 8 } }],
    ]);
    expect(commentary(recording).slice(0, -1)).toEqual([
      { tick: 1, robot: 0, text: "Hunter repairs 25 health" },
      { tick: 2, robot: 1, text: "Dodger picks up ammunition" },
      { tick: 2, robot: 2, text: "Spinner picks up ammunition" },
      { tick: 3, robot: 0, text: "Hunter's missile hits Dodger (-8)" },
      { tick: 3, robot: 1, text: "Dodger repairs 8 health" },
    ]);
  });

  it("tells of a robot becoming damaged even when a repair in the same tick makes up for it", () => {
    const gained = { health: 25, gunAmmo: 0, missileAmmo: 0, mineAmmo: 0 };
    const recording = recordingOf([[hit(1, 0, "gun", 5), { type: "replenished", robot: 1, kind: "repair", gained }]]);
    // It fell to 57 before the repair.
    setHealth(recording, 1, 1, 82);
    expect(commentary(recording).slice(0, -1)).toEqual([
      { tick: 1, robot: 1, text: "Dodger is damaged" },
      { tick: 1, robot: 1, text: "Dodger repairs 25 health" },
    ]);
  });

  it("says when a robot is caught in its own blast, and when that destroys it", () => {
    const recording = recordingOf([
      [{ type: "blast", robot: 2, projectile: 4, x: 0, y: 0 }, hit(2, 2, "missile", 8.26)],
      [hit(2, 2, "missile", 25), destroyed(2, 2, "missile")],
    ]);
    expect(commentary(recording).slice(0, -1)).toEqual([
      { tick: 1, robot: 2, text: "Spinner is caught in its own blast (-8.3)" },
      { tick: 2, robot: 2, text: "Spinner is caught in its own blast (-25)" },
      { tick: 2, robot: 2, text: "Spinner destroys itself with its own missile" },
    ]);
  });

  it("says when a robot first falls below 60% of its health, and below 30%", () => {
    const recording = recordingOf([[hit(1, 0, "gun", 5)], [], [], [], [], []]);
    // At 60 and at 30 it has not fallen below; and what has been said once is not said again, even if it recovers.
    [60, 59, 80, 30, 29, 29].forEach((health, i) => setHealth(recording, i + 1, 1, health));
    expect(commentary(recording).slice(0, -1)).toEqual([
      { tick: 2, robot: 1, text: "Dodger is damaged" },
      { tick: 5, robot: 1, text: "Dodger is badly damaged" },
    ]);
  });

  it("does not repeat a mark when a robot recovers above it and falls again", () => {
    const recording = recordingOf([[], [], [], [], []]);
    [25, 70, 50, 90, 20].forEach((health, i) => setHealth(recording, i + 1, 1, health));
    expect(commentary(recording).slice(0, -1)).toEqual([{ tick: 1, robot: 1, text: "Dodger is badly damaged" }]);
  });

  it("tells a fall between the hit that caused it and any robot destroyed, and only the worst of it", () => {
    const recording = recordingOf([[hit(1, 0, "missile", 75), hit(2, 0, "missile", 100), destroyed(2, 0, "missile")]]);
    setHealth(recording, 1, 1, 25);
    setHealth(recording, 1, 2, 0);
    // Dodger passed both marks at once, and Spinner did too on its way to being destroyed.
    expect(commentary(recording).map(({ text }) => text)).toEqual([
      "Hunter's missile hits Dodger (-75)",
      "Hunter's missile hits Spinner (-100)",
      "Dodger is badly damaged",
      "Hunter destroys Spinner with its missile",
      "Time is up: Hunter wins on damage dealt",
    ]);
  });

  it("tells of the drain starting and stopping, each time, after all else in the tick", () => {
    const recording = recordingOf([[], [destroyed(2, 0, "gun")], [], [hit(1, 0, "gun", 5)], [], []]);
    for (const tick of [2, 3, 6]) recording.frames[tick]!.draining = true;
    expect(commentary(recording).slice(0, -1)).toEqual([
      { tick: 2, robot: 0, text: "Hunter destroys Spinner with its gun" },
      { tick: 2, robot: null, text: "The drain starts: every robot loses health until they fight" },
      { tick: 4, robot: null, text: "The drain stops" },
      { tick: 6, robot: null, text: "The drain starts: every robot loses health until they fight" },
    ]);
  });

  it("passes over what would only be noise: scans, collisions, charges, shots fired, gun hits, and blasts that did no damage", () => {
    const recording = recordingOf([
      [
        { type: "scan", robot: 0, heading: 0, width: 10 },
        { type: "collision", robot: 1, with: "boundary", bearing: 0 },
        { type: "charge", robot: 2 },
        { type: "shot", robot: 0, weapon: "gun", projectile: 1 },
        { type: "shot", robot: 0, weapon: "missile", projectile: 2 },
        hit(1, 0, "gun", 5),
        hit(1, 0, "missile", 0),
      ],
    ]);
    expect(commentary(recording)).toHaveLength(1);
  });

  it("ends by saying how the battle ended and who won", () => {
    const standing = recordingOf([[destroyed(1, 0, "gun"), destroyed(2, 0, "gun")]], "last-robot-standing", [
      { robot: 0, place: 1 },
      { robot: 1, place: 2 },
      { robot: 2, place: 2 },
    ]);
    expect(commentary(standing).at(-1)).toEqual({ tick: 1, robot: 0, text: "Hunter is the last robot standing" });

    const timeUp = recordingOf([[], []]);
    expect(commentary(timeUp).at(-1)).toEqual({ tick: 2, robot: 0, text: "Time is up: Hunter wins on damage dealt" });

    const level = structuredClone(timeUp);
    for (const robot of level.result.statistics) robot.damageDealt = 70;
    expect(commentary(level).at(-1)).toEqual({ tick: 2, robot: 0, text: "Time is up: Hunter wins on health" });

    const shared = recordingOf([[], []], "time-limit", [
      { robot: 0, place: 1 },
      { robot: 2, place: 1 },
      { robot: 1, place: 3 },
    ]);
    expect(commentary(shared).at(-1)).toEqual({
      tick: 2,
      robot: null,
      text: "Time is up: Hunter and Spinner share first place",
    });

    const drained = recordingOf([[], []], "drain");
    expect(commentary(drained).at(-1)).toEqual({
      tick: 2,
      robot: 0,
      text: "The drain ends the battle: Hunter wins on damage dealt",
    });

    const noneLeft = recordingOf(
      [[destroyed(0, 0, "gun"), destroyed(1, 0, "gun"), destroyed(2, 0, "gun")]],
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
    const recording = recordingOf([[], [destroyed(2, 0, "gun")], [], [destroyed(0, 0, "gun"), destroyed(1, 0, "gun")]]);
    expect(destructions(recording)).toEqual([
      { tick: 2, robot: 2 },
      { tick: 4, robot: 0 },
      { tick: 4, robot: 1 },
    ]);
  });
});
