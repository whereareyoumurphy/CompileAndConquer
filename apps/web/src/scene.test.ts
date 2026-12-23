import type { Recording } from "@battle-arena/engine";
import { defaultRuleset, divide, openField, pillars } from "@battle-arena/engine";
import { describe, expect, it } from "vitest";
import { sceneAt } from "./scene.ts";

/** A robot that has not been hurt and has not fired. */
const FRESH = { health: 100, gunAmmo: 100, missileAmmo: 8 };
const NO_RESULT: Recording["result"] = { ended: "time-limit", ticks: 0, ranking: [], statistics: [] };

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
    { tick: 0, projectiles: [], happened: [], robots: [{ x: 100, y: 100, heading: 90, turretHeading: 90, speed: 0, ...FRESH }, { x: 500, y: 500, heading: 350, turretHeading: 350, speed: 0, ...FRESH }] },
    { tick: 1, projectiles: [], happened: [], robots: [{ x: 104, y: 100, heading: 90, turretHeading: 102, speed: 4, ...FRESH }, { x: 500, y: 500, heading: 356, turretHeading: 350, speed: 0, ...FRESH }] },
    {
      tick: 2,
      projectiles: [],
      // Alpha looked east from where it stood at the end of tick 1.
      happened: [{ type: "scan", robot: 0, heading: 90, width: 20 }],
      robots: [{ x: 110, y: 102, heading: 96, turretHeading: 114, speed: 6, ...FRESH }, { x: 500, y: 500, heading: 2, turretHeading: 350, speed: 0, ...FRESH }],
    },
    { tick: 3, projectiles: [], happened: [], robots: [{ x: 116, y: 104, heading: 102, turretHeading: 120, speed: 6, ...FRESH }, { x: 500, y: 500, heading: 8, turretHeading: 2, speed: 0, ...FRESH }] },
  ],
  result: NO_RESULT,
  private: [],
};

describe("the scene at a moment of a recording", () => {
  it("is the recorded frame on a whole tick", () => {
    expect(sceneAt(recording, 2)).toEqual({
      arena: { width: 1000, height: 1000, walls: [] },
      robotRadius: 20,
      robots: [
        { name: "Alpha", x: 110, y: 102, heading: 96, turretHeading: 114, health: 100, destroyed: false, flash: 0 },
        { name: "Beta", x: 500, y: 500, heading: 2, turretHeading: 350, health: 100, destroyed: false, flash: 0 },
      ],
      scans: [],
      projectiles: [],
      blasts: [],
    });
  });

  it("places robots part-way between two ticks", () => {
    const alpha = sceneAt(recording, 1.25).robots[0]!;
    expect(alpha).toMatchObject({ name: "Alpha", x: 105.5, y: 100.5, heading: 91.5, turretHeading: 105 });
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
        { tick: 0, projectiles: [], happened: [], robots: [{ x: 100, y: 300, heading: 0, turretHeading: 0, speed: 0, ...FRESH }] },
        { tick: 1, projectiles: [], happened: [{ type: "scan", robot: 0, heading: 90, width: 20 }], robots: [{ x: 100, y: 300, heading: 0, turretHeading: 0, speed: 0, ...FRESH }] },
      ],
      result: NO_RESULT,
      private: [],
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

/**
 * A hand-written fight. Alpha stands at (100, 30) and Beta at (200, 30), near the bottom boundary; neither moves.
 *   tick 1      Alpha fires the gun east. The shot strikes Beta's edge at x 180 in tick 4.
 *   tick 2      Beta fires a missile south. It meets the boundary in tick 5 and its blast catches Beta.
 *   tick 6      Alpha fires the gun west. The boundary stops it in tick 10: nothing is listed for that.
 *   tick 11     Beta is hit with nothing left to lose, and in tick 12 is destroyed.
 */
const fight: Recording = (() => {
  type Frame = Recording["frames"][number];
  const gun = (id: number, x: number, heading: number) => ({ id, weapon: "gun" as const, owner: 0, x, y: 30, heading });
  const missile = (y: number) => ({ id: 2, weapon: "missile" as const, owner: 1, x: 200, y, heading: 180 });
  const flights: Record<number, Frame["projectiles"]> = {
    1: [gun(1, 120, 90)],
    2: [gun(1, 140, 90), missile(22)],
    3: [gun(1, 160, 90), missile(14)],
    4: [missile(6)],
    6: [gun(3, 80, 270)],
    7: [gun(3, 60, 270)],
    8: [gun(3, 40, 270)],
    9: [gun(3, 20, 270)],
  };
  const happenings: Record<number, Frame["happened"]> = {
    1: [{ type: "shot", robot: 0, weapon: "gun", projectile: 1 }],
    2: [{ type: "shot", robot: 1, weapon: "missile", projectile: 2 }],
    4: [{ type: "hit", robot: 1, by: 0, weapon: "gun", projectile: 1, damage: 5, bearing: 270, x: 180, y: 30 }],
    5: [
      { type: "blast", robot: 1, projectile: 2, x: 200, y: 0 },
      { type: "hit", robot: 1, by: 1, weapon: "missile", projectile: 2, damage: 19, bearing: 180, x: 200, y: 0 },
    ],
    6: [{ type: "shot", robot: 0, weapon: "gun", projectile: 3 }],
    11: [{ type: "hit", robot: 1, by: 0, weapon: "gun", projectile: 9, damage: 0, bearing: 270, x: 180, y: 30 }],
    12: [{ type: "destroyed", robot: 1 }],
  };
  const betaHealth = (tick: number) => (tick < 4 ? 100 : tick < 5 ? 95 : tick < 12 ? 76 : 0);
  return {
    header: { ...recording.header, timeLimit: 20, robots: [{ name: "Alpha", x: 100, y: 30, heading: 0 }, { name: "Beta", x: 200, y: 30, heading: 0 }] },
    frames: Array.from({ length: 21 }, (_, tick) => ({
      tick,
      robots: [
        { x: 100, y: 30, heading: 0, turretHeading: 90, speed: 0, ...FRESH },
        { x: 200, y: 30, heading: 0, turretHeading: 180, speed: 0, ...FRESH, health: betaHealth(tick) },
      ],
      projectiles: flights[tick] ?? [],
      happened: happenings[tick] ?? [],
    })),
    result: NO_RESULT,
    private: [],
  };
})();

const place = (p: { x: number; y: number }) => [Math.round(p.x * 1e6) / 1e6, Math.round(p.y * 1e6) / 1e6];

describe("the shots in a scene", () => {
  it("are the projectiles in flight, each with its weapon and heading", () => {
    expect(sceneAt(fight, 0).projectiles).toEqual([]);
    expect(sceneAt(fight, 2).projectiles).toEqual([
      { weapon: "gun", x: 140, y: 30, heading: 90 },
      { weapon: "missile", x: 200, y: 22, heading: 180 },
    ]);
  });

  it("move steadily between ticks", () => {
    const [shot, rocket] = sceneAt(fight, 2.25).projectiles;
    expect(place(shot!)).toEqual([145, 30]);
    expect(place(rocket!)).toEqual([200, 20]);
  });

  it("leave from the robot's centre during the tick they are fired in", () => {
    // The gun shot fired in tick 1 ends that tick 20 east of Alpha.
    expect(place(sceneAt(fight, 0.25).projectiles[0]!)).toEqual([105, 30]);
    expect(place(sceneAt(fight, 0.75).projectiles[0]!)).toEqual([115, 30]);
  });

  it("fly on to where they strike a robot, and are gone when they get there", () => {
    // From x 160 the gun shot strikes at x 180 in tick 4.
    const gunShots = (time: number) => sceneAt(fight, time).projectiles.filter((p) => p.weapon === "gun").map(place);
    expect(gunShots(3.5)).toEqual([[170, 30]]);
    expect(gunShots(3.95)).toEqual([[179, 30]]);
    expect(gunShots(4)).toEqual([]);
  });

  it("fly on to where a missile explodes, which may be part-way through the tick", () => {
    // From y 6 the missile has 6 to go to the boundary: three quarters of a tick at 8 a tick.
    const missiles = (time: number) => sceneAt(fight, time).projectiles.filter((p) => p.weapon === "missile").map(place);
    expect(missiles(4.5)).toEqual([[200, 2]]);
    expect(missiles(4.7)).toEqual([[200, 0.4]]);
    expect(missiles(4.8)).toEqual([]);
  });

  it("stop at a wall or the boundary when nothing says where they ended", () => {
    // The west-bound gun shot is at x 20 at the end of tick 9 and meets the boundary at the end of tick 10.
    const gunShots = (time: number) => sceneAt(fight, time).projectiles.map(place);
    expect(gunShots(9.5)).toEqual([[10, 30]]);
    expect(gunShots(10)).toEqual([]);
    // In Pillars a shot flying east from (240, 300) meets the pillar at x 250 half-way through the tick.
    const walled: Recording = {
      ...fight,
      header: { ...fight.header, arena: pillars },
      frames: fight.frames.map((f) => ({ ...f, happened: [], projectiles: f.tick === 1 ? [{ id: 7, weapon: "gun", owner: 0, x: 240, y: 300, heading: 90 }] : [] })),
    };
    expect(sceneAt(walled, 1.25).projectiles.map(place)).toEqual([[245, 300]]);
    expect(sceneAt(walled, 1.5).projectiles).toEqual([]);
    expect(sceneAt(walled, 1.75).projectiles).toEqual([]);
  });

  it("are the last frame's at the end of the recording", () => {
    const cut: Recording = { ...fight, frames: fight.frames.slice(0, 3) };
    expect(sceneAt(cut, 2).projectiles).toHaveLength(2);
    expect(sceneAt(cut, 99).projectiles).toEqual(sceneAt(cut, 2).projectiles);
  });
});

describe("the blasts in a scene", () => {
  it("begin when the missile explodes and spread to the blast's 40 units over six ticks, fading as they go", () => {
    expect(sceneAt(fight, 4.99).blasts).toEqual([]);
    expect(sceneAt(fight, 5).blasts).toEqual([{ x: 200, y: 0, radius: 0, strength: 1 }]);
    expect(sceneAt(fight, 8).blasts).toEqual([{ x: 200, y: 0, radius: 20, strength: 0.5 }]);
    const late = sceneAt(fight, 9.5).blasts[0]!;
    expect(late.radius).toBeCloseTo(30, 9);
    expect(late.strength).toBeCloseTo(0.25, 9);
    expect(sceneAt(fight, 11).blasts).toEqual([]);
  });
});

describe("the robots in a fight scene", () => {
  const beta = (time: number) => sceneAt(fight, time).robots[1]!;

  it("carry their health as it stood at the last tick", () => {
    expect([3.9, 4, 4.9, 5, 11.9].map((time) => beta(time).health)).toEqual([100, 95, 95, 76, 76]);
    expect(sceneAt(fight, 8).robots[0]!.health).toBe(100);
  });

  it("flash when hit, fading over six ticks", () => {
    expect(beta(3.9).flash).toBe(0);
    expect(beta(4).flash).toBe(1);
    expect(beta(4.6).flash).toBeCloseTo(0.9, 9);
    // Hit again in tick 5, the flash starts over.
    expect(beta(5).flash).toBe(1);
    expect(beta(8).flash).toBe(0.5);
    expect(beta(10.9).flash).toBeGreaterThan(0);
    // A hit that cost nothing, in tick 11, does not flash.
    expect(beta(11).flash).toBe(0);
    expect(sceneAt(fight, 5).robots[0]!.flash).toBe(0);
  });

  it("are marked destroyed from the tick they fall, and stay where they fell", () => {
    expect(beta(11.9).destroyed).toBe(false);
    expect(beta(12)).toMatchObject({ destroyed: true, health: 0, x: 200, y: 30 });
    expect(beta(20).destroyed).toBe(true);
    expect(sceneAt(fight, 20).robots[0]!.destroyed).toBe(false);
  });
});
