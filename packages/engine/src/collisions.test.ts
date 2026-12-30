import { describe, expect, it } from "vitest";
import { divide, openField, pillars, type Arena, type Wall } from "./arena.ts";
import { battle, drive } from "./testing.ts";

const RADIUS = 20;
/** Contact is exact to within rounding: a robot may sit a hair inside or outside touching distance. */
const HAIR = 1e-6;
// Any turn is finished within 30 ticks, so programs square up for 30 ticks before setting off.
const SETTLED = 30;

/** The distance from a point to the nearest part of a wall, worked out the long way: zero inside it. */
function distanceToWall(point: { x: number; y: number }, wall: Wall): number {
  const nearestX = Math.min(Math.max(point.x, wall.x), wall.x + wall.width);
  const nearestY = Math.min(Math.max(point.y, wall.y), wall.y + wall.height);
  return Math.hypot(point.x - nearestX, point.y - nearestY);
}
const apart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
/** The compass heading from one point to another. */
const headingFrom = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  (Math.atan2(b.x - a.x, b.y - a.y) * 180) / Math.PI;

const fullSpeedOn = (heading: number) =>
  `onTick(() => { turnTo(${heading}); if (battle.tick > ${SETTLED}) setSpeed(6); });`;
/** Program text: drive to a point and stop there. */
const goTo = (x: number, y: number) => `
  const dx = ${x} - robot.x, dy = ${y} - robot.y, left = Math.hypot(dx, dy);
  turnTo(Math.atan2(dx, dy) * 180 / Math.PI);
  setSpeed(Math.abs(angleTo(Math.atan2(dx, dy) * 180 / Math.PI)) > 1 ? 0 : Math.min(6, left / 4));`;
const HELPERS = `const angleTo = (h) => { const d = (((h - robot.heading) % 360) + 360) % 360; return d > 180 ? d - 360 : d; };`;

/** An arena whose one wall fills a whole side, so a robot starting anywhere can drive straight into its face. */
const sideWall = (wall: Wall): Arena => ({ name: "Side wall", width: 1000, height: 1000, walls: [wall] });
const faces = [
  { heading: 90, wall: { x: 700, y: 0, width: 300, height: 1000 }, axis: "x", stopsAt: 680 },
  { heading: 270, wall: { x: 0, y: 0, width: 300, height: 1000 }, axis: "x", stopsAt: 320 },
  { heading: 0, wall: { x: 0, y: 700, width: 1000, height: 300 }, axis: "y", stopsAt: 680 },
  { heading: 180, wall: { x: 0, y: 0, width: 1000, height: 300 }, axis: "y", stopsAt: 320 },
] as const;

describe("a robot that runs into a wall", () => {
  for (const { heading, wall, axis, stopsAt } of faces) {
    it(`stops dead against its face, touching and not overlapping, heading ${heading}°`, () => {
      const states = drive(200, fullSpeedOn(heading), 1, sideWall(wall));
      for (const s of states) expect(distanceToWall(s, wall)).toBeGreaterThanOrEqual(RADIUS - HAIR);
      // Still asking for full speed, it stays put against the wall at speed zero.
      for (const s of states.slice(-10)) {
        expect(s[axis]).toBeCloseTo(stopsAt, 5);
        expect(s.speed).toBe(0);
      }
    });
  }

  it("was travelling at speed until the tick it arrived", () => {
    const { wall } = faces[0];
    const states = drive(200, fullSpeedOn(90), 1, sideWall(wall));
    const arrived = states.findIndex((s) => s.x > 680 - HAIR);
    expect(states[arrived - 1]!.speed).toBe(6);
    expect(states[arrived - 1]!.x).toBeGreaterThan(674);
    expect(states[arrived]!.speed).toBe(0);
  });

  it("does not slide along it", () => {
    const { wall } = faces[0];
    const states = drive(300, fullSpeedOn(60), 1, sideWall(wall));
    const last = states.at(-1)!;
    expect(last.x).toBeCloseTo(680, 5);
    expect(last.y).toBeLessThan(979);
    for (const s of states.slice(-100)) expect([s.x, s.y]).toEqual([last.x, last.y]);
  });

  it("can back away from it, or drive off along it", () => {
    const { wall } = faces[0];
    const backsOff = drive(
      210,
      `onTick(() => { turnTo(90); if (battle.tick > ${SETTLED}) setSpeed(battle.tick <= 200 ? 6 : -3); });`,
      1,
      sideWall(wall),
    );
    expect(backsOff[200]!.x).toBeCloseTo(680, 5);
    // Reversing at 0.5, 1, … 3, 3, 3, 3 for 10 ticks covers 22.5.
    expect(backsOff[210]!.x).toBeCloseTo(657.5, 5);

    const along = drive(
      260,
      `onTick(() => {
        const north = robot.y < 500;
        turnTo(battle.tick <= 200 ? 90 : north ? 0 : 180);
        if (battle.tick > ${SETTLED}) setSpeed(battle.tick <= 200 || robot.heading % 180 === 0 ? 6 : 0);
      });`,
      1,
      sideWall(wall),
    );
    expect(along[260]!.x).toBeCloseTo(680, 5);
    expect(Math.abs(along[260]!.y - along[200]!.y)).toBeGreaterThan(100);
  });

  it("stops dead against a corner, touching it", () => {
    // A block in the middle. The robot lines up below and left of its bottom-left corner, then drives at it.
    const block = { x: 400, y: 400, width: 200, height: 200 };
    const arena: Arena = { name: "Block", width: 1000, height: 1000, walls: [block] };
    // Pick a battle whose robot starts in the bottom-left, with a clear run to the line-up point.
    const seed = [...Array(200).keys()].find((s) => {
      const start = battle([""], 0, s, arena).header.robots[0]!;
      return start.x < 350 && start.y < 350;
    })!;
    const states = drive(
      400,
      `${HELPERS} let linedUp = false;
      onTick(() => {
        if (!linedUp) { ${goTo(300, 300)} linedUp = left < 0.01; return; }
        turnTo(45);
        setSpeed(Math.abs(angleTo(45)) > 0.001 ? 0 : 6);
      });`,
      seed,
      arena,
    );
    for (const s of states) expect(distanceToWall(s, block)).toBeGreaterThanOrEqual(RADIUS - HAIR);
    const last = states.at(-1)!;
    // It is touching the corner itself, not a face: below and to the left of the block.
    expect(apart(last, { x: 400, y: 400 })).toBeCloseTo(RADIUS, 5);
    expect(last.x).toBeLessThan(399);
    expect(last.y).toBeLessThan(399);
    expect(last.x).toBeCloseTo(last.y, 1);
    expect(last.speed).toBe(0);
    expect(states.at(-50)).toEqual(last);
  });

  it("cannot cut through the tip of a corner", () => {
    // Driving north just left of a block's side, close enough that the robot's edge would clip the corner.
    const block = { x: 400, y: 400, width: 200, height: 200 };
    const arena: Arena = { name: "Block", width: 1000, height: 1000, walls: [block] };
    const seed = [...Array(200).keys()].find((s) => {
      const start = battle([""], 0, s, arena).header.robots[0]!;
      return start.x < 350 && start.y < 350;
    })!;
    const states = drive(
      400,
      `${HELPERS} let linedUp = false;
      onTick(() => {
        if (!linedUp) { ${goTo(380.5, 300)} linedUp = left < 0.01; return; }
        turnTo(0);
        setSpeed(Math.abs(angleTo(0)) > 0.001 ? 0 : 6);
      });`,
      seed,
      arena,
    );
    for (const s of states) expect(distanceToWall(s, block)).toBeGreaterThanOrEqual(RADIUS - HAIR);
    const last = states.at(-1)!;
    expect(last.y).toBeLessThan(400);
    expect(last.speed).toBe(0);
  });
});

/** Two robots' starting positions for a seed in Open field. */
const starts = (seed: number) => battle(["", ""], 0, seed).header.robots;

describe("a robot that runs into another robot", () => {
  it("stops dead touching it, and the robot it hit does not move", () => {
    const [a, b] = starts(1);
    const charge = fullSpeedOn(headingFrom(a!, b!));
    const { frames } = battle([charge, ""], 300);
    for (const f of frames) expect(apart(f.robots[0]!, f.robots[1]!)).toBeGreaterThanOrEqual(2 * RADIUS - HAIR);
    const end = frames[300]!.robots;
    expect(apart(end[0]!, end[1]!)).toBeCloseTo(2 * RADIUS, 5);
    expect(end[0]!.speed).toBe(0);
    expect(end[1]).toEqual(frames[0]!.robots[1]);
    // It arrived at speed and stopped on the tick it touched.
    const touched = frames.findIndex((f) => apart(f.robots[0]!, f.robots[1]!) < 2 * RADIUS + HAIR);
    expect(frames[touched - 1]!.robots[0]!.speed).toBe(6);
    expect(frames[touched]!.robots[0]!.speed).toBe(0);
  });

  it("stops both when they meet head-on, neither gaining from running first", () => {
    for (const seed of [1, 2, 3]) {
      const [a, b] = starts(seed);
      const { frames } = battle([fullSpeedOn(headingFrom(a!, b!)), fullSpeedOn(headingFrom(b!, a!))], 200, seed);
      for (const f of frames) expect(apart(f.robots[0]!, f.robots[1]!)).toBeGreaterThanOrEqual(2 * RADIUS - HAIR);
      const [endA, endB] = frames[200]!.robots;
      expect(apart(endA!, endB!)).toBeCloseTo(2 * RADIUS, 5);
      expect(endA!.speed).toBe(0);
      expect(endB!.speed).toBe(0);
      // They set off together at the same speed, so they meet exactly half-way.
      expect((endA!.x + endB!.x) / 2).toBeCloseTo((a!.x + b!.x) / 2, 5);
      expect((endA!.y + endB!.y) / 2).toBeCloseTo((a!.y + b!.y) / 2, 5);
      // And they stopped on the same tick.
      const stoppedAt = (i: number) => frames.findIndex((f, t) => t > SETTLED + 1 && f.robots[i]!.speed === 0);
      expect(stoppedAt(0)).toBe(stoppedAt(1));
    }
  });

  it("stops the robot it catches up with, too", () => {
    // A battle where the two start close, with open ground beyond for the one in front to run into.
    const seed = [...Array(200).keys()].find((s) => {
      const [a, b] = starts(s);
      const beyond = { x: b!.x + (b!.x - a!.x), y: b!.y + (b!.y - a!.y) };
      return apart(a!, b!) < 300 && beyond.x > 100 && beyond.x < 900 && beyond.y > 100 && beyond.y < 900;
    })!;
    const [a, b] = starts(seed);
    const heading = headingFrom(a!, b!);
    // The one in front trundles away at 1; the one behind chases at 6.
    const { frames } = battle(
      [fullSpeedOn(heading), `onTick(() => { turnTo(${heading}); if (battle.tick > ${SETTLED}) setSpeed(1); });`],
      120,
      seed,
    );
    for (const f of frames) expect(apart(f.robots[0]!, f.robots[1]!)).toBeGreaterThanOrEqual(2 * RADIUS - HAIR);
    const caught = frames.findIndex((f) => apart(f.robots[0]!, f.robots[1]!) < 2 * RADIUS + HAIR);
    expect(caught).toBeGreaterThan(SETTLED);
    expect(frames[caught - 1]!.robots.map((r) => r.speed)).toEqual([6, 1]);
    expect(frames[caught]!.robots.map((r) => r.speed)).toEqual([0, 0]);
  });

  it("lets two robots that are touching drive apart again", () => {
    const [a, b] = starts(1);
    const toAndFro = (heading: number) =>
      `onTick(() => { turnTo(${heading}); if (battle.tick > ${SETTLED}) setSpeed(battle.tick <= 200 ? 6 : -3); });`;
    const { frames } = battle([toAndFro(headingFrom(a!, b!)), toAndFro(headingFrom(b!, a!))], 210);
    expect(apart(frames[200]!.robots[0]!, frames[200]!.robots[1]!)).toBeCloseTo(2 * RADIUS, 5);
    // Each reverses 22.5 in 10 ticks.
    expect(apart(frames[210]!.robots[0]!, frames[210]!.robots[1]!)).toBeCloseTo(2 * RADIUS + 45, 5);
  });

  it("never overlaps another robot or a wall however eight robots mill about", () => {
    const milling = (quirk: number) => `
      let moving = false;
      onTick(() => {
        if (moving && robot.speed === 0) turnBy(70 + ${quirk} * 23);
        if (random() < 0.03) turnBy(random() * 180 - 90);
        moving = robot.speed !== 0;
        setSpeed(6);
      });`;
    const programs = Array.from({ length: 8 }, (_, i) => milling(i));
    for (const arena of [openField, pillars, divide]) {
      const { frames } = battle(programs, 1500, 2, arena);
      let bumps = 0;
      for (const f of frames) {
        for (const robot of f.robots) {
          for (const wall of arena.walls) expect(distanceToWall(robot, wall)).toBeGreaterThanOrEqual(RADIUS - HAIR);
        }
        for (let i = 0; i < 8; i++) {
          for (let j = i + 1; j < 8; j++) {
            const gap = apart(f.robots[i]!, f.robots[j]!);
            expect(gap).toBeGreaterThanOrEqual(2 * RADIUS - HAIR);
            if (gap < 2 * RADIUS + HAIR) bumps++;
          }
        }
      }
      // The test means nothing unless robots really did meet.
      expect(bumps).toBeGreaterThan(0);
    }
  });
});
