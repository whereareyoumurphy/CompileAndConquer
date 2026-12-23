import { describe, expect, it } from "vitest";
import { openField, runBattle, type Controls, type Recording } from "./index.ts";

/** Runs one robot for `ticks` ticks and returns its state at the end of each tick (index 0 is the start). */
function drive(ticks: number, onTick: (controls: Controls) => void, seed = 1) {
  const recording: Recording = runBattle({
    arena: openField,
    robots: [{ name: "Walker", onTick }],
    seed,
    timeLimit: ticks,
  });
  return recording.frames.map((f) => f.robots[0]!);
}

const headings = (states: { heading: number }[], from: number, to: number) =>
  states.slice(from, to + 1).map((s) => Math.round(s.heading * 1000) / 1000);

// Turning to a heading takes at most 30 ticks (180° at 6° per tick), so every
// test below first spends 30 ticks squaring the robot up to a known heading.
const SETTLED = 30;

describe("turning", () => {
  it("turns to a heading at 6° per tick, then holds it", () => {
    const states = drive(SETTLED + 17, (c) => {
      if (c.battle.tick <= SETTLED) c.turnTo(0);
      else c.turnTo(90);
    });
    expect(states[SETTLED]!.heading).toBe(0);
    expect(headings(states, SETTLED + 1, SETTLED + 17)).toEqual([
      6, 12, 18, 24, 30, 36, 42, 48, 54, 60, 66, 72, 78, 84, 90, 90, 90,
    ]);
  });

  it("takes the shortest way round, through north if need be", () => {
    const states = drive(SETTLED + 6, (c) => {
      if (c.battle.tick <= SETTLED) c.turnTo(10);
      else c.turnTo(340);
    });
    expect(headings(states, SETTLED, SETTLED + 6)).toEqual([10, 4, 358, 352, 346, 340, 340]);
  });

  it("finishes a turn with a part step rather than overshooting", () => {
    const states = drive(SETTLED + 3, (c) => {
      if (c.battle.tick <= SETTLED) c.turnTo(0);
      else c.turnTo(10);
    });
    expect(headings(states, SETTLED + 1, SETTLED + 3)).toEqual([6, 10, 10]);
  });

  it("keeps turning on later ticks once asked: a turn is a standing order", () => {
    const states = drive(SETTLED + 4, (c) => {
      if (c.battle.tick <= SETTLED) c.turnTo(0);
      else if (c.battle.tick === SETTLED + 1) c.turnTo(24);
    });
    expect(headings(states, SETTLED + 1, SETTLED + 4)).toEqual([6, 12, 18, 24]);
  });

  it("fixes the target of a turn-by when it is requested", () => {
    const states = drive(SETTLED + 6, (c) => {
      if (c.battle.tick <= SETTLED) c.turnTo(0);
      else if (c.battle.tick === SETTLED + 1) c.turnBy(-20);
    });
    expect(headings(states, SETTLED + 1, SETTLED + 6)).toEqual([354, 348, 342, 340, 340, 340]);
  });
});

const speeds = (states: { speed: number }[], from: number, to: number) => states.slice(from, to + 1).map((s) => s.speed);

/** Faces east or west, whichever way has the most room, and reports which. */
function faceOpenGround(c: Controls): 90 | 270 {
  const heading = c.robot.x < c.battle.arenaWidth / 2 ? 90 : 270;
  c.turnTo(heading);
  return heading;
}

describe("speed", () => {
  it("builds by 0.5 a tick to the target speed and holds it", () => {
    const states = drive(SETTLED + 14, (c) => {
      faceOpenGround(c);
      if (c.battle.tick > SETTLED) c.setSpeed(6);
    });
    expect(speeds(states, SETTLED, SETTLED + 14)).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6, 6]);
  });

  it("is capped at 6 forward and 3 in reverse", () => {
    const forward = drive(SETTLED + 20, (c) => {
      faceOpenGround(c);
      if (c.battle.tick > SETTLED) c.setSpeed(100);
    });
    expect(forward.at(-1)!.speed).toBe(6);

    const reverse = drive(SETTLED + 20, (c) => {
      // Back away from the nearer side so there is room to reverse.
      c.turnTo(faceOpenGround(c) === 90 ? 270 : 90);
      if (c.battle.tick > SETTLED) c.setSpeed(-100);
    });
    expect(speeds(reverse, SETTLED, SETTLED + 8)).toEqual([0, -0.5, -1, -1.5, -2, -2.5, -3, -3, -3]);
  });

  it("brakes by 1 a tick, then builds the other way by 0.5", () => {
    const states = drive(SETTLED + 24, (c) => {
      faceOpenGround(c);
      if (c.battle.tick > SETTLED) c.setSpeed(c.battle.tick <= SETTLED + 12 ? 6 : -3);
    });
    expect(speeds(states, SETTLED + 12, SETTLED + 24)).toEqual([6, 5, 4, 3, 2, 1, 0, -0.5, -1, -1.5, -2, -2.5, -3]);
  });

  it("brakes from reverse by 1 a tick too", () => {
    const states = drive(SETTLED + 10, (c) => {
      c.turnTo(faceOpenGround(c) === 90 ? 270 : 90);
      if (c.battle.tick > SETTLED) c.setSpeed(c.battle.tick <= SETTLED + 6 ? -3 : 0);
    });
    expect(speeds(states, SETTLED + 6, SETTLED + 10)).toEqual([-3, -2, -1, 0, 0]);
  });
});

describe("moving", () => {
  it("carries the robot along its heading by its speed each tick: 90° is +x", () => {
    let facing = 0;
    const states = drive(SETTLED + 4, (c) => {
      facing = faceOpenGround(c);
      if (c.battle.tick > SETTLED) c.setSpeed(6);
    });
    const start = states[SETTLED]!;
    const sign = facing === 90 ? 1 : -1;
    // Speeds 0.5, 1, 1.5, 2 give distances 0.5, 1.5, 3, 5.
    expect(states.slice(SETTLED + 1).map((s) => (s.x - start.x) * sign)).toEqual([0.5, 1.5, 3, 5]);
    for (const s of states.slice(SETTLED + 1)) expect(s.y).toBeCloseTo(start.y, 9);
  });

  it("treats heading 0 as up the y axis and 180 as down", () => {
    let facing = 0;
    const states = drive(SETTLED + 2, (c) => {
      facing = c.robot.y < c.battle.arenaHeight / 2 ? 0 : 180;
      c.turnTo(facing);
      if (c.battle.tick > SETTLED) c.setSpeed(6);
    });
    const start = states[SETTLED]!;
    expect(states[SETTLED + 2]!.y - start.y).toBeCloseTo(facing === 0 ? 1.5 : -1.5, 9);
    expect(states[SETTLED + 2]!.x).toBeCloseTo(start.x, 9);
  });

  it("goes backwards at a negative speed", () => {
    let facing = 0;
    const states = drive(SETTLED + 2, (c) => {
      facing = faceOpenGround(c) === 90 ? 270 : 90;
      c.turnTo(facing);
      if (c.battle.tick > SETTLED) c.setSpeed(-3);
    });
    const start = states[SETTLED]!;
    // Facing west and reversing moves east, and the other way about.
    expect(states[SETTLED + 2]!.x - start.x).toBeCloseTo(facing === 270 ? 1.5 : -1.5, 9);
  });

  it("turns before it moves within a tick", () => {
    const states = drive(SETTLED + 13, (c) => {
      if (c.battle.tick <= SETTLED) return void c.turnTo(c.robot.y < c.battle.arenaHeight / 2 ? 0 : 180);
      c.setSpeed(6);
      if (c.battle.tick === SETTLED + 13) c.turnBy(90);
    });
    const before = states[SETTLED + 12]!;
    const after = states[SETTLED + 13]!;
    expect(before.speed).toBe(6);
    // 6 units along a heading 6° off the old one: 6·sin 6° sideways, 6·cos 6° onwards.
    expect(Math.abs(after.x - before.x)).toBeCloseTo(0.62717, 4);
    expect(Math.abs(after.y - before.y)).toBeCloseTo(5.96713, 4);
  });
});

describe("what a tick handler reads", () => {
  it("is the state at the end of the previous tick", () => {
    const seen: { tick: number; x: number; speed: number }[] = [];
    const states = drive(SETTLED + 5, (c) => {
      faceOpenGround(c);
      if (c.battle.tick > SETTLED) c.setSpeed(6);
      seen.push({ tick: c.battle.tick, x: c.robot.x, speed: c.robot.speed });
    });
    expect(seen.map((s) => s.tick)).toEqual(Array.from({ length: SETTLED + 5 }, (_, i) => i + 1));
    expect(seen.map((s) => s.x)).toEqual(states.slice(0, -1).map((s) => s.x));
    expect(seen.slice(-3).map((s) => s.speed)).toEqual([1, 1.5, 2]);
  });
});

describe("the boundary", () => {
  // A robot is a circle of radius 20, so its centre can reach 20 and 980 in a 1000 × 1000 arena.
  const sides = [
    { heading: 0, axis: "y", limit: 980 },
    { heading: 90, axis: "x", limit: 980 },
    { heading: 180, axis: "y", limit: 20 },
    { heading: 270, axis: "x", limit: 20 },
  ] as const;

  for (const { heading, axis, limit } of sides) {
    it(`stops a robot dead when it drives into it heading ${heading}°`, () => {
      const states = drive(250, (c) => {
        c.turnTo(heading);
        if (c.battle.tick > SETTLED) c.setSpeed(6);
      });
      for (const s of states) {
        expect(s.x).toBeGreaterThanOrEqual(20);
        expect(s.x).toBeLessThanOrEqual(980);
        expect(s.y).toBeGreaterThanOrEqual(20);
        expect(s.y).toBeLessThanOrEqual(980);
      }
      // Still asking for full speed, it stays put against the boundary at speed zero.
      for (const s of states.slice(-10)) {
        expect(s[axis]).toBeCloseTo(limit, 9);
        expect(s.speed).toBe(0);
      }
    });
  }

  it("was reached at speed, on the tick the robot arrived", () => {
    const states = drive(250, (c) => {
      c.turnTo(90);
      if (c.battle.tick > SETTLED) c.setSpeed(6);
    });
    const arrived = states.findIndex((s) => s.x > 979.999);
    expect(states[arrived - 1]!.speed).toBe(6);
    expect(states[arrived - 1]!.x).toBeGreaterThan(974);
    expect(states[arrived]!.speed).toBe(0);
  });

  it("does not let a robot slide along it", () => {
    const states = drive(400, (c) => {
      c.turnTo(45);
      if (c.battle.tick > SETTLED) c.setSpeed(6);
    });
    const last = states.at(-1)!;
    expect(Math.max(last.x, last.y)).toBeCloseTo(980, 9);
    for (const s of states.slice(-100)) {
      expect(s.x).toBe(last.x);
      expect(s.y).toBe(last.y);
    }
  });

  it("lets a robot back away again", () => {
    const states = drive(260, (c) => {
      c.turnTo(90);
      if (c.battle.tick > SETTLED) c.setSpeed(c.battle.tick <= 250 ? 6 : -3);
    });
    expect(states[250]!.x).toBeCloseTo(980, 9);
    // Reversing at 0.5, 1, 1.5, ... for 10 ticks covers 0.5 × (1 + 2 + … + 6) + 3 × 4 = 22.5.
    expect(states[260]!.x).toBeCloseTo(957.5, 9);
  });

  it("lets a robot resting against it drive off along it", () => {
    // Into the top boundary heading north, then east along it.
    const states = drive(300, (c) => {
      c.turnTo(c.battle.tick <= 250 ? 0 : 90);
      if (c.battle.tick > SETTLED) c.setSpeed(c.battle.tick <= 250 ? 6 : c.robot.heading === 90 ? 6 : 0);
    }, 5);
    expect(states[250]!.y).toBeCloseTo(980, 9);
    expect(states[250]!.x).toBeLessThan(700);
    expect(states[300]!.y).toBeCloseTo(980, 9);
    expect(states[300]!.x - states[250]!.x).toBeGreaterThan(100);
  });
});
