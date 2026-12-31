import { defaultRuleset, openField, type Frame, type Happening, type Recording } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { followIn } from "./follow.ts";

type Place = [x: number, y: number];

/** A battle written by hand: where each robot is at each tick, and who hits whom, as [tick, by, robot]. */
function battle(
  ticks: number,
  robots: ((tick: number) => Place)[],
  hits: [number, number, number][] = [],
  destroyed: Record<number, number> = {},
): Recording {
  const frames = Array.from({ length: ticks + 1 }, (_, tick): Frame => ({
    tick,
    projectiles: [],
    mines: [],
    replenishment: null,
    draining: false,
    happened: hits
      .filter(([at]) => at === tick)
      .map(([, by, robot]): Happening => ({
        type: "hit",
        robot,
        by,
        weapon: "gun",
        projectile: tick,
        damage: 4,
        bearing: 0,
        x: 0,
        y: 0,
      })),
    robots: robots.map((at, i) => {
      const [x, y] = at(tick);
      return {
        x,
        y,
        heading: 0,
        turretHeading: 0,
        radarHeading: 0,
        speed: 0,
        health: tick >= (destroyed[i] ?? Infinity) ? 0 : 100,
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
    }),
  }));
  return {
    header: {
      formatVersion: 2,
      ruleset: defaultRuleset,
      quickjsVersion: "none: written by hand",
      arena: openField,
      seed: 1,
      timeLimit: ticks,
      robots: robots.map((at, i) => ({ name: `Robot ${i + 1}`, x: at(0)[0], y: at(0)[1], heading: 0 })),
    },
    frames,
    result: { ended: "time-limit", ticks, ranking: [], statistics: [] },
    private: [],
  };
}
const still = (x: number, y: number) => (): Place => [x, y];

describe("following a robot", () => {
  it("keeps to where the chosen robot is", () => {
    const follow = followIn(battle(300, [still(100, 100), (tick) => [200 + 2 * tick, 700]]));
    expect(follow(150, 1)).toMatchObject({ x: 500, y: 700 });
    expect(follow(150.5, 1).x).toBeCloseTo(501, 6);
    expect(follow(150, 0)).toMatchObject({ x: 100, y: 100 });
  });

  it("rounds off a sudden turn, and is never far from the robot", () => {
    // Out and straight back again at the top speed there is.
    const speed = defaultRuleset.topSpeedForward;
    const x = (tick: number) => 200 + speed * (100 - Math.abs(tick - 100));
    const follow = followIn(battle(200, [(tick) => [x(tick), 500]]));
    let before = follow(0, 0).x;
    let step = follow(0.5, 0).x - before;
    for (let time = 0.5; time <= 200; time += 0.5) {
      const now = follow(time, 0).x;
      expect(Math.abs(now - before - step), `at ${time}`).toBeLessThan(speed / 5);
      step = now - before;
      before = now;
      expect(Math.abs(now - x(time)), `at ${time}`).toBeLessThan(60);
    }
  });
});

describe("following the action", () => {
  it("looks between the two robots in a fight, and wide enough to hold both", () => {
    const follow = followIn(
      battle(
        200,
        [still(100, 900), still(300, 200), still(700, 400)],
        [
          [50, 1, 2],
          [60, 2, 1],
        ],
      ),
    );
    const { x, y, size } = follow(100, null);
    expect(x).toBeCloseTo(500, 6);
    expect(y).toBeCloseTo(300, 6);
    expect(size).toBeGreaterThan(400 + 2 * 60);
    expect(size).toBeLessThan(800);
  });

  it("waits with the robots who will fight first", () => {
    const follow = followIn(battle(400, [still(100, 900), still(300, 200), still(700, 400)], [[390, 1, 2]]));
    expect(follow(0, null).x).toBeCloseTo(500, 6);
  });

  it("moves from one fight to the next without a jump", () => {
    const follow = followIn(
      battle(
        400,
        [still(100, 100), still(200, 100), still(800, 900), still(900, 900)],
        [
          [50, 0, 1],
          [200, 2, 3],
        ],
      ),
    );
    expect(follow(100, null).x).toBeCloseTo(150, 6);
    expect(follow(300, null).x).toBeCloseTo(850, 6);
    for (let time = 0; time < 400; time += 0.5)
      expect(Math.abs(follow(time + 0.5, null).x - follow(time, null).x), `at ${time}`).toBeLessThan(10);
  });

  it("leaves a wreck for the winner of the fight and the nearest robot still fighting", () => {
    const follow = followIn(
      battle(600, [still(100, 100), still(200, 100), still(900, 900), still(500, 100)], [[100, 0, 1]], { 1: 100 }),
    );
    // Still on the fight as the robot falls, if already on the way.
    expect(follow(100, null).x).toBeLessThan(180);
    expect(follow(400, null)).toMatchObject({ x: 300, y: 100 });
  });

  it("stays with the last fight when nobody else is left", () => {
    const follow = followIn(battle(600, [still(100, 100), still(200, 100)], [[100, 0, 1]], { 1: 100 }));
    expect(follow(600, null).x).toBeCloseTo(150, 6);
  });

  it("never comes too near, however quickly fights change as a battle ends", () => {
    const follow = followIn(
      battle(
        20,
        [still(100, 100), still(900, 900), still(480, 500), still(520, 500)],
        [
          [1, 2, 3],
          [8, 0, 1],
          [14, 2, 3],
        ],
      ),
    );
    for (let time = 0; time <= 20; time++) expect(follow(time, null).size, `at ${time}`).toBeGreaterThanOrEqual(340);
  });

  it("does not take a robot caught in its own blast for a fight", () => {
    const follow = followIn(
      battle(
        400,
        [still(100, 100), still(200, 100), still(800, 900)],
        [
          [50, 0, 1],
          [200, 2, 2],
        ],
      ),
    );
    expect(follow(300, null).x).toBeCloseTo(150, 6);
  });

  it("is the whole arena when nobody fights", () => {
    const follow = followIn(battle(10, [still(100, 100), still(200, 100)]));
    expect(follow(5, null)).toEqual({ x: 500, y: 500, size: 1000 });
  });
});

it("holds still past either end of the recording", () => {
  const follow = followIn(battle(20, [(tick) => [100 + tick, 100], still(500, 500)], [[5, 0, 1]]));
  for (const robot of [0, null]) {
    expect(follow(-3, robot)).toEqual(follow(0, robot));
    expect(follow(25, robot)).toEqual(follow(20, robot));
  }
});

describe("leaving a wreck", () => {
  // The robot followed is destroyed at tick 100, far from the fight that goes on.
  const recording = battle(
    400,
    [still(100, 100), still(600, 800), still(800, 800)],
    [
      [50, 1, 2],
      [100, 1, 0],
      [101, 1, 2],
    ],
    { 0: 100 },
  );

  it("goes from a robot to the action two seconds after it is destroyed", () => {
    const follow = followIn(recording, { leaveWrecks: true });
    for (const time of [0, 100, 147]) expect(follow(time, 0), `at ${time}`).toMatchObject({ x: 100, y: 100 });
    expect(follow(200, 0)).toEqual(follow(200, null));
    expect(follow(200, 0).x).toBeCloseTo(700, 6);
  });

  it("moves there without a jump, and is back with the robot at a moment before", () => {
    const follow = followIn(recording, { leaveWrecks: true });
    for (let time = 140; time < 200; time += 0.5)
      expect(Math.abs(follow(time + 0.5, 0).x - follow(time, 0).x), `at ${time}`).toBeLessThan(60);
    expect(follow(60, 0)).toMatchObject({ x: 100, y: 100 });
  });

  it("stays with a robot that is never destroyed, and with a wreck unless asked not to", () => {
    expect(followIn(recording, { leaveWrecks: true })(300, 1)).toMatchObject({ x: 600, y: 800 });
    expect(followIn(recording)(300, 0)).toMatchObject({ x: 100, y: 100 });
  });
});
