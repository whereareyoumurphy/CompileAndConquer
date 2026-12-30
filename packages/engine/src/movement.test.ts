import { describe, expect, it } from "vitest";
import { drive } from "./testing.ts";

const headings = (states: { heading: number }[], from: number, to: number) =>
  states.slice(from, to + 1).map((s) => Math.round(s.heading * 1000) / 1000);
const speeds = (states: { speed: number }[], from: number, to: number) =>
  states.slice(from, to + 1).map((s) => s.speed);

// Turning to a heading takes at most 30 ticks (180° at 6° per tick), so every
// test below first spends 30 ticks squaring the robot up to a known heading.
const SETTLED = 30;

/** Program text: face east or west, whichever way has the most room (or the other way, to reverse into it). */
const FACE_OPEN_GROUND = `const open = robot.x < battle.arenaWidth / 2 ? 90 : 270;`;
const FACE_AWAY = `const open = robot.x < battle.arenaWidth / 2 ? 270 : 90;`;
/** Which way the open ground lay for the robot that started here: +1 for east, -1 for west. */
const openSide = (start: { x: number }) => (start.x < 500 ? 1 : -1);

describe("turning", () => {
  it("turns to a heading at 6° per tick, then holds it", () => {
    const states = drive(SETTLED + 17, `onTick(() => { turnTo(battle.tick <= ${SETTLED} ? 0 : 90); });`);
    expect(states[SETTLED]!.heading).toBe(0);
    expect(headings(states, SETTLED + 1, SETTLED + 17)).toEqual([
      6, 12, 18, 24, 30, 36, 42, 48, 54, 60, 66, 72, 78, 84, 90, 90, 90,
    ]);
  });

  it("takes the shortest way round, through north if need be", () => {
    const states = drive(SETTLED + 6, `onTick(() => { turnTo(battle.tick <= ${SETTLED} ? 10 : 340); });`);
    expect(headings(states, SETTLED, SETTLED + 6)).toEqual([10, 4, 358, 352, 346, 340, 340]);
  });

  it("finishes a turn with a part step rather than overshooting", () => {
    const states = drive(SETTLED + 3, `onTick(() => { turnTo(battle.tick <= ${SETTLED} ? 0 : 10); });`);
    expect(headings(states, SETTLED + 1, SETTLED + 3)).toEqual([6, 10, 10]);
  });

  it("keeps turning on later ticks once asked: a turn is a standing order", () => {
    const states = drive(
      SETTLED + 4,
      `onTick(() => {
        if (battle.tick <= ${SETTLED}) turnTo(0);
        else if (battle.tick === ${SETTLED + 1}) turnTo(24);
      });`,
    );
    expect(headings(states, SETTLED + 1, SETTLED + 4)).toEqual([6, 12, 18, 24]);
  });

  it("fixes the target of a turn-by when it is requested", () => {
    const states = drive(
      SETTLED + 6,
      `onTick(() => {
        if (battle.tick <= ${SETTLED}) turnTo(0);
        else if (battle.tick === ${SETTLED + 1}) turnBy(-20);
      });`,
    );
    expect(headings(states, SETTLED + 1, SETTLED + 6)).toEqual([354, 348, 342, 340, 340, 340]);
  });
});

describe("speed", () => {
  it("builds by 0.5 a tick to the target speed and holds it", () => {
    const states = drive(
      SETTLED + 14,
      `${FACE_OPEN_GROUND} onTick(() => { turnTo(open); if (battle.tick > ${SETTLED}) setSpeed(6); });`,
    );
    expect(speeds(states, SETTLED, SETTLED + 14)).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6, 6]);
  });

  it("is capped at 6 forward and 3 in reverse", () => {
    const forward = drive(
      SETTLED + 20,
      `${FACE_OPEN_GROUND} onTick(() => { turnTo(open); if (battle.tick > ${SETTLED}) setSpeed(100); });`,
    );
    expect(forward.at(-1)!.speed).toBe(6);

    const reverse = drive(
      SETTLED + 20,
      `${FACE_AWAY} onTick(() => { turnTo(open); if (battle.tick > ${SETTLED}) setSpeed(-100); });`,
    );
    expect(speeds(reverse, SETTLED, SETTLED + 8)).toEqual([0, -0.5, -1, -1.5, -2, -2.5, -3, -3, -3]);
  });

  it("brakes by 1 a tick, then builds the other way by 0.5", () => {
    const states = drive(
      SETTLED + 24,
      `${FACE_OPEN_GROUND} onTick(() => {
        turnTo(open);
        if (battle.tick > ${SETTLED}) setSpeed(battle.tick <= ${SETTLED + 12} ? 6 : -3);
      });`,
    );
    expect(speeds(states, SETTLED + 12, SETTLED + 24)).toEqual([6, 5, 4, 3, 2, 1, 0, -0.5, -1, -1.5, -2, -2.5, -3]);
  });

  it("brakes from reverse by 1 a tick too", () => {
    const states = drive(
      SETTLED + 10,
      `${FACE_AWAY} onTick(() => {
        turnTo(open);
        if (battle.tick > ${SETTLED}) setSpeed(battle.tick <= ${SETTLED + 6} ? -3 : 0);
      });`,
    );
    expect(speeds(states, SETTLED + 6, SETTLED + 10)).toEqual([-3, -2, -1, 0, 0]);
  });
});

describe("moving", () => {
  it("carries the robot along its heading by its speed each tick: 90° is +x", () => {
    const states = drive(
      SETTLED + 4,
      `${FACE_OPEN_GROUND} onTick(() => { turnTo(open); if (battle.tick > ${SETTLED}) setSpeed(6); });`,
    );
    const start = states[SETTLED]!;
    const sign = openSide(start);
    // Speeds 0.5, 1, 1.5, 2 give distances 0.5, 1.5, 3, 5.
    const travelled = states.slice(SETTLED + 1).map((s) => (s.x - start.x) * sign);
    [0.5, 1.5, 3, 5].forEach((distance, i) => expect(travelled[i]).toBeCloseTo(distance, 9));
    for (const s of states.slice(SETTLED + 1)) expect(s.y).toBeCloseTo(start.y, 9);
  });

  it("treats heading 0 as up the y axis and 180 as down", () => {
    const states = drive(
      SETTLED + 2,
      `const facing = robot.y < battle.arenaHeight / 2 ? 0 : 180;
      onTick(() => { turnTo(facing); if (battle.tick > ${SETTLED}) setSpeed(6); });`,
    );
    const start = states[SETTLED]!;
    expect(states[SETTLED + 2]!.y - start.y).toBeCloseTo(start.y < 500 ? 1.5 : -1.5, 9);
    expect(states[SETTLED + 2]!.x).toBeCloseTo(start.x, 9);
  });

  it("goes backwards at a negative speed", () => {
    const states = drive(
      SETTLED + 2,
      `${FACE_AWAY} onTick(() => { turnTo(open); if (battle.tick > ${SETTLED}) setSpeed(-3); });`,
    );
    const start = states[SETTLED]!;
    // Facing away from the open ground and reversing moves into it.
    expect((states[SETTLED + 2]!.x - start.x) * openSide(start)).toBeCloseTo(1.5, 9);
  });

  it("turns before it moves within a tick", () => {
    const states = drive(
      SETTLED + 13,
      `const facing = robot.y < battle.arenaHeight / 2 ? 0 : 180;
      onTick(() => {
        if (battle.tick <= ${SETTLED}) { turnTo(facing); return; }
        setSpeed(6);
        if (battle.tick === ${SETTLED + 13}) turnBy(90);
      });`,
    );
    const before = states[SETTLED + 12]!;
    const after = states[SETTLED + 13]!;
    expect(before.speed).toBe(6);
    // 6 units along a heading 6° off the old one: 6·sin 6° sideways, 6·cos 6° onwards.
    expect(Math.abs(after.x - before.x)).toBeCloseTo(0.62717, 4);
    expect(Math.abs(after.y - before.y)).toBeCloseTo(5.96713, 4);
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
  const fullSpeedOn = (heading: number) =>
    `onTick(() => { turnTo(${heading}); if (battle.tick > ${SETTLED}) setSpeed(6); });`;

  for (const { heading, axis, limit } of sides) {
    it(`stops a robot dead when it drives into it heading ${heading}°`, () => {
      const states = drive(250, fullSpeedOn(heading));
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
    const states = drive(250, fullSpeedOn(90));
    const arrived = states.findIndex((s) => s.x > 979.999);
    expect(states[arrived - 1]!.speed).toBe(6);
    expect(states[arrived - 1]!.x).toBeGreaterThan(974);
    expect(states[arrived]!.speed).toBe(0);
  });

  it("does not let a robot slide along it", () => {
    const states = drive(400, fullSpeedOn(45));
    const last = states.at(-1)!;
    expect(Math.max(last.x, last.y)).toBeCloseTo(980, 9);
    for (const s of states.slice(-100)) {
      expect(s.x).toBe(last.x);
      expect(s.y).toBe(last.y);
    }
  });

  it("lets a robot back away again", () => {
    const states = drive(
      260,
      `onTick(() => { turnTo(90); if (battle.tick > ${SETTLED}) setSpeed(battle.tick <= 250 ? 6 : -3); });`,
    );
    expect(states[250]!.x).toBeCloseTo(980, 9);
    // Reversing at 0.5, 1, 1.5, ... for 10 ticks covers 0.5 × (1 + 2 + … + 6) + 3 × 4 = 22.5.
    expect(states[260]!.x).toBeCloseTo(957.5, 9);
  });

  it("lets a robot resting against it drive off along it", () => {
    // Into the top boundary heading north, then east along it.
    const states = drive(
      300,
      `onTick(() => {
        turnTo(battle.tick <= 250 ? 0 : 90);
        if (battle.tick > ${SETTLED}) setSpeed(battle.tick <= 250 ? 6 : robot.heading === 90 ? 6 : 0);
      });`,
      5,
    );
    expect(states[250]!.y).toBeCloseTo(980, 9);
    expect(states[250]!.x).toBeLessThan(700);
    expect(states[300]!.y).toBeCloseTo(980, 9);
    expect(states[300]!.x - states[250]!.x).toBeGreaterThan(100);
  });
});
