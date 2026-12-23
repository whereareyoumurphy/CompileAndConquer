import type { Recording } from "@battle-arena/engine";
import { defaultRuleset, divide, openField, pillars } from "@battle-arena/engine";
import { describe, expect, it } from "vitest";
import { sceneAt } from "./scene.ts";

/** A hand-written recording of two robots over three ticks. */
const recording: Recording = {
  header: {
    formatVersion: 1,
    ruleset: defaultRuleset,
    quickjsVersion: "none: written by hand",
    arena: openField,
    seed: 1,
    timeLimit: 3,
    robots: [
      { name: "Alpha", x: 100, y: 100, heading: 90 },
      { name: "Beta", x: 500, y: 500, heading: 350 },
    ],
  },
  frames: [
    { tick: 0, happened: [], robots: [{ x: 100, y: 100, heading: 90, turretHeading: 90, speed: 0 }, { x: 500, y: 500, heading: 350, turretHeading: 350, speed: 0 }] },
    { tick: 1, happened: [], robots: [{ x: 104, y: 100, heading: 90, turretHeading: 102, speed: 4 }, { x: 500, y: 500, heading: 356, turretHeading: 350, speed: 0 }] },
    {
      tick: 2,
      // Alpha looked east from where it stood at the end of tick 1.
      happened: [{ type: "scan", robot: 0, heading: 90, width: 20 }],
      robots: [{ x: 110, y: 102, heading: 96, turretHeading: 114, speed: 6 }, { x: 500, y: 500, heading: 2, turretHeading: 350, speed: 0 }],
    },
    { tick: 3, happened: [], robots: [{ x: 116, y: 104, heading: 102, turretHeading: 120, speed: 6 }, { x: 500, y: 500, heading: 8, turretHeading: 2, speed: 0 }] },
  ],
};

describe("the scene at a moment of a recording", () => {
  it("is the recorded frame on a whole tick", () => {
    expect(sceneAt(recording, 2)).toEqual({
      arena: { width: 1000, height: 1000, walls: [] },
      robotRadius: 20,
      robots: [
        { name: "Alpha", x: 110, y: 102, heading: 96, turretHeading: 114 },
        { name: "Beta", x: 500, y: 500, heading: 2, turretHeading: 350 },
      ],
      scans: [],
    });
  });

  it("places robots part-way between two ticks", () => {
    const alpha = sceneAt(recording, 1.25).robots[0]!;
    expect(alpha).toEqual({ name: "Alpha", x: 105.5, y: 100.5, heading: 91.5, turretHeading: 105 });
  });

  it("turns a robot through north the short way, not back round the compass", () => {
    // Beta goes from 356° to 2°: half-way is 359°, not 179°.
    expect(sceneAt(recording, 1.5).robots[1]!.heading).toBe(359);
    expect(sceneAt(recording, 1.75).robots[1]!.heading).toBe(0.5);
  });

  it("carries the arena's size and walls, to be drawn under the robots", () => {
    const inPillars: Recording = { ...recording, header: { ...recording.header, arena: pillars } };
    expect(sceneAt(inPillars, 1).arena).toEqual({
      width: 1000,
      height: 1000,
      walls: [
        { x: 250, y: 250, width: 100, height: 100 },
        { x: 650, y: 250, width: 100, height: 100 },
        { x: 250, y: 650, width: 100, height: 100 },
        { x: 650, y: 650, width: 100, height: 100 },
      ],
    });
    const inDivide: Recording = { ...recording, header: { ...recording.header, arena: divide } };
    expect(sceneAt(inDivide, 0).arena).toMatchObject({ width: 1200, height: 800 });
    expect(sceneAt(inDivide, 0).arena.walls).toHaveLength(2);
  });

  it("holds the first frame before the start and the last frame after the end", () => {
    expect(sceneAt(recording, -5)).toEqual(sceneAt(recording, 0));
    expect(sceneAt(recording, 99)).toEqual(sceneAt(recording, 3));
  });

  it("swings a turret through north the short way too", () => {
    // Beta's turret goes from 350° to 2° over the last tick.
    expect(sceneAt(recording, 2.5).robots[1]!.turretHeading).toBe(356);
    expect(sceneAt(recording, 2.75).robots[1]!.turretHeading).toBe(359);
  });
});

const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
/** The compass heading from one point to another. */
const headingFrom = (a: { x: number; y: number }, b: { x: number; y: number }) => (Math.atan2(b.x - a.x, b.y - a.y) * 180) / Math.PI;

describe("the radar arcs in a scene", () => {
  it("are the scans being made at that moment, each drawn from where its robot stood when it looked", () => {
    // Alpha's scan was made in tick 2, from its position at the end of tick 1: it shows from time 1 until time 2.
    expect(sceneAt(recording, 0.99).scans).toEqual([]);
    for (const time of [1, 1.5, 1.99]) {
      const { scans } = sceneAt(recording, time);
      expect(scans).toHaveLength(1);
      expect(scans[0]).toMatchObject({ robot: 0, x: 104, y: 100, heading: 90, width: 20 });
    }
    expect(sceneAt(recording, 2).scans).toEqual([]);
    expect(sceneAt(recording, 3).scans).toEqual([]);
  });

  it("have an outline that fans out from the robot across the arc to the radar's range", () => {
    const [scan] = sceneAt(recording, 1).scans;
    const [origin, ...rim] = scan!.outline;
    expect(origin).toEqual({ x: 104, y: 100 });
    // From 80° round to 100°, in steps no coarser than a degree.
    expect(headingFrom(origin!, rim[0]!)).toBeCloseTo(80, 9);
    expect(headingFrom(origin!, rim.at(-1)!)).toBeCloseTo(100, 9);
    expect(rim.length).toBeGreaterThanOrEqual(21);
    // Everything level with the robot or above it reaches the full 600.
    for (const point of rim.filter((p) => p.y >= 100)) expect(distance(origin!, point)).toBeCloseTo(600, 9);
  });

  it("are cut off at the boundary", () => {
    const [scan] = sceneAt(recording, 1).scans;
    const [origin, ...rim] = scan!.outline;
    // Alpha is 100 above the bottom boundary: its lowest ray, 10° below level, meets it 575.9 away.
    expect(rim.at(-1)!.y).toBeCloseTo(0, 9);
    expect(distance(origin!, rim.at(-1)!)).toBeCloseTo(100 / Math.sin((10 * Math.PI) / 180), 6);
    for (const point of rim) {
      expect(point.y).toBeGreaterThanOrEqual(-1e-9);
      expect(distance(origin!, point)).toBeLessThanOrEqual(600 + 1e-9);
    }
  });

  it("are cut off at walls", () => {
    // In Pillars, a robot at (100, 300) looking east faces the left side of the pillar at x 250, y 250 to 350.
    const facingPillar: Recording = {
      header: { ...recording.header, arena: pillars, robots: [{ name: "Alpha", x: 100, y: 300, heading: 0 }] },
      frames: [
        { tick: 0, happened: [], robots: [{ x: 100, y: 300, heading: 0, turretHeading: 0, speed: 0 }] },
        { tick: 1, happened: [{ type: "scan", robot: 0, heading: 90, width: 20 }], robots: [{ x: 100, y: 300, heading: 0, turretHeading: 0, speed: 0 }] },
      ],
    };
    const [, ...rim] = sceneAt(facingPillar, 0).scans[0]!.outline;
    // 150 away, a 20° arc is 53 across: all of it lands on the pillar's 100-unit side.
    for (const point of rim) expect(point.x).toBeCloseTo(250, 9);
    expect(rim[0]!.y).toBeCloseTo(300 + 150 * Math.tan((10 * Math.PI) / 180), 9);

    // Looking 45° wide instead, the outer rays pass the pillar and run on; none ends inside a wall.
    const wide: Recording = { ...facingPillar, frames: [facingPillar.frames[0]!, { ...facingPillar.frames[1]!, happened: [{ type: "scan", robot: 0, heading: 90, width: 45 }] }] };
    const [origin, ...wideRim] = sceneAt(wide, 0).scans[0]!.outline;
    expect(wideRim.some((p) => distance(origin!, p) > 400)).toBe(true);
    expect(wideRim.some((p) => Math.abs(p.x - 250) < 1e-9)).toBe(true);
    for (const point of wideRim) {
      const inside = pillars.walls.some((w) => point.x > w.x + 1e-9 && point.x < w.x + w.width - 1e-9 && point.y > w.y + 1e-9 && point.y < w.y + w.height - 1e-9);
      expect(inside).toBe(false);
    }
  });
});
