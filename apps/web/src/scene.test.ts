import type { Recording } from "@compile-and-conquer/engine";
import { defaultRuleset, divide, openField, pillars } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { sceneAt } from "./scene.ts";

/** A robot that has not been hurt and has not fired. */
const FRESH = {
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
const NO_RESULT: Recording["result"] = { ended: "time-limit", ticks: 0, ranking: [], statistics: [] };

/** A hand-written recording of two robots over three ticks. */
const recording: Recording = {
  header: {
    formatVersion: 2,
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
    {
      tick: 0,
      projectiles: [],
      mines: [],
      replenishment: null,
      draining: false,
      happened: [],
      robots: [
        { x: 100, y: 100, heading: 90, turretHeading: 90, radarHeading: 90, speed: 0, ...FRESH },
        { x: 500, y: 500, heading: 350, turretHeading: 350, radarHeading: 90, speed: 0, ...FRESH },
      ],
    },
    {
      tick: 1,
      projectiles: [],
      mines: [],
      replenishment: null,
      draining: false,
      happened: [],
      robots: [
        { x: 104, y: 100, heading: 90, turretHeading: 102, radarHeading: 90, speed: 4, ...FRESH },
        { x: 500, y: 500, heading: 356, turretHeading: 350, radarHeading: 90, speed: 0, ...FRESH },
      ],
    },
    {
      tick: 2,
      projectiles: [],
      mines: [],
      replenishment: null,
      draining: false,
      // Alpha looked east from where it stood at the end of tick 1.
      happened: [{ type: "scan", robot: 0, heading: 90, width: 20 }],
      robots: [
        { x: 110, y: 102, heading: 96, turretHeading: 114, radarHeading: 90, speed: 6, ...FRESH },
        { x: 500, y: 500, heading: 2, turretHeading: 350, radarHeading: 90, speed: 0, ...FRESH },
      ],
    },
    {
      tick: 3,
      projectiles: [],
      mines: [],
      replenishment: null,
      draining: false,
      happened: [],
      robots: [
        { x: 116, y: 104, heading: 102, turretHeading: 120, radarHeading: 90, speed: 6, ...FRESH },
        { x: 500, y: 500, heading: 8, turretHeading: 2, radarHeading: 90, speed: 0, ...FRESH },
      ],
    },
  ],
  result: NO_RESULT,
  private: [],
};

describe("the scene at a moment of a recording", () => {
  it("is the recorded frame on a whole tick", () => {
    expect(sceneAt(recording, 2)).toEqual({
      arena: { width: 1000, height: 1000, walls: [], replenishmentSpots: openField.replenishmentSpots },
      robotRadius: 20,
      robotScale: 1.25,
      robots: [
        {
          name: "Alpha",
          x: 110,
          y: 102,
          heading: 96,
          turretHeading: 114,
          health: 100,
          energy: 100,
          shield: null,
          charging: false,
          destroyed: false,
          flash: 0,
          wear: "none",
          selected: false,
        },
        {
          name: "Beta",
          x: 500,
          y: 500,
          heading: 2,
          turretHeading: 350,
          health: 100,
          energy: 100,
          shield: null,
          charging: false,
          destroyed: false,
          flash: 0,
          wear: "none",
          selected: false,
        },
      ],
      scans: [],
      projectiles: [],
      mines: [],
      replenishment: null,
      blasts: [],
      impacts: [],
      smoke: [],
      sparks: [],
      damages: [],
      trails: [],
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

  it("carries the arena's size, walls and replenishment spots, to be drawn under the robots", () => {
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
      replenishmentSpots: [
        { x: 500, y: 500 },
        { x: 500, y: 200 },
        { x: 500, y: 800 },
        { x: 200, y: 500 },
        { x: 800, y: 500 },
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
const headingFrom = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  (Math.atan2(b.x - a.x, b.y - a.y) * 180) / Math.PI;

/** Alpha is the robot being watched. */
const WATCHING_ALPHA = { selected: 0 };

describe("the radar arcs in a scene", () => {
  it("are the selected robot's, every robot's or none, as asked", () => {
    // Both robots look in tick 2.
    const both: Recording = {
      ...recording,
      frames: recording.frames.map((frame) =>
        frame.tick === 2
          ? { ...frame, happened: [...frame.happened, { type: "scan", robot: 1, heading: 180, width: 45 }] }
          : frame,
      ),
    };
    expect(sceneAt(both, 1.5, { selected: 0 }).scans.map((scan) => scan.robot)).toEqual([0]);
    expect(sceneAt(both, 1.5, { selected: 1 }).scans.map((scan) => scan.robot)).toEqual([1]);
    expect(sceneAt(both, 1.5).scans).toEqual([]);
    expect(sceneAt(both, 1.5, { selected: 1, radar: "chosen" }).scans.map((scan) => scan.robot)).toEqual([1]);
    expect(sceneAt(both, 1.5, { selected: 1, radar: "all" }).scans.map((scan) => scan.robot)).toEqual([0, 1]);
    expect(sceneAt(both, 1.5, { radar: "all" }).scans).toHaveLength(2);
    expect(sceneAt(both, 1.5, { selected: 1, radar: "off" }).scans).toEqual([]);
  });

  /**
   * Alpha drives east from (300, 500) at 4 a tick. It scans 20° wide in tick 1 and 40° wide in tick 2, the radar turning
   * from 340° by 20° and then 30°, and makes no scan after that, until one in tick 14.
   */
  const sweeping: Recording = {
    ...recording,
    frames: Array.from({ length: 17 }, (_, tick) => ({
      ...recording.frames[0]!,
      tick,
      happened:
        tick === 1
          ? [{ type: "scan" as const, robot: 0, heading: 0, width: 20 }]
          : tick === 2 || tick === 14
            ? [{ type: "scan" as const, robot: 0, heading: 30, width: 40 }]
            : [],
      robots: [
        {
          ...recording.frames[0]!.robots[0]!,
          x: 300 + 4 * tick,
          y: 500,
          radarHeading: [340, 0][tick] ?? 30,
        },
        recording.frames[0]!.robots[1]!,
      ],
    })),
  };
  const arcAt = (time: number) => {
    const { scans } = sceneAt(sweeping, time, WATCHING_ALPHA);
    expect(scans.length).toBeLessThan(2);
    return scans[0] && { ...scans[0], outline: undefined };
  };

  it("sweep with the radar from one tick's heading to the next, and go with their robot", () => {
    expect(arcAt(1)).toMatchObject({ robot: 0, x: 304, y: 500, heading: 0, width: 20, strength: 1 });
    expect(arcAt(1.5)).toMatchObject({ x: 306, heading: 15, width: 30, strength: 1 });
    expect(arcAt(2)).toMatchObject({ x: 308, heading: 30, width: 40, strength: 1 });
    // Through north, the short way round, coming up from nothing as the first scan is made.
    expect(arcAt(0)).toBeUndefined();
    expect(arcAt(0.25)).toMatchObject({ x: 301, heading: 345, width: 20, strength: 0.25 });
  });

  it("fade out where they were once no scan is made, and are gone in 8 ticks", () => {
    for (const [time, strength] of [
      [3, 7 / 8],
      [6, 1 / 2],
      [9.5, 1 / 16],
    ] as const)
      expect(arcAt(time)).toMatchObject({
        x: 308,
        y: 500,
        heading: 30,
        width: 40,
        strength: expect.closeTo(strength, 9),
      });
    for (const time of [10, 11, 13]) expect(arcAt(time)).toBeUndefined();
    // The next one comes up where the robot now is.
    expect(arcAt(13.5)).toMatchObject({ x: 354, heading: 30, width: 40, strength: 0.5 });
  });

  it("never jump, whether scans come every tick or with gaps", () => {
    const gappy: Recording = {
      ...sweeping,
      frames: sweeping.frames.map((frame) => ({
        ...frame,
        happened: frame.tick % 3 === 1 ? [{ type: "scan" as const, robot: 0, heading: 30, width: 40 }] : [],
      })),
    };
    let before = sceneAt(gappy, 0.01, WATCHING_ALPHA).scans[0]!;
    for (let time = 0.02; time < 16; time += 0.01) {
      const [scan] = sceneAt(gappy, time, WATCHING_ALPHA).scans;
      expect(Math.abs(scan!.x - before.x), `x at ${time}`).toBeLessThan(0.2);
      expect(Math.abs(scan!.strength - before.strength), `strength at ${time}`).toBeLessThan(0.02);
      before = scan!;
    }
  });

  it("leave nothing at the very end of a battle, where they would never fade", () => {
    expect(arcAt(15.9)).toBeDefined();
    expect(arcAt(16)).toBeUndefined();
  });

  it("have an outline that fans out from the robot across the arc to the radar's range", () => {
    const [scan] = sceneAt(recording, 2, WATCHING_ALPHA).scans;
    const [origin, ...rim] = scan!.outline;
    expect(origin).toEqual({ x: 110, y: 102 });
    // From 80° round to 100°, in steps no coarser than a degree.
    expect(headingFrom(origin!, rim[0]!)).toBeCloseTo(80, 9);
    expect(headingFrom(origin!, rim.at(-1)!)).toBeCloseTo(100, 9);
    expect(rim.length).toBeGreaterThanOrEqual(21);
    // Everything level with the robot or above it reaches the full 600.
    for (const point of rim.filter((p) => p.y >= 102)) expect(distance(origin!, point)).toBeCloseTo(600, 9);
  });

  it("are cut off at the boundary", () => {
    const [scan] = sceneAt(recording, 2, WATCHING_ALPHA).scans;
    const [origin, ...rim] = scan!.outline;
    // Alpha is 102 above the bottom boundary: its lowest ray, 10° below level, meets it 587.4 away.
    expect(rim.at(-1)!.y).toBeCloseTo(0, 9);
    expect(distance(origin!, rim.at(-1)!)).toBeCloseTo(102 / Math.sin((10 * Math.PI) / 180), 6);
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
        {
          tick: 0,
          projectiles: [],
          mines: [],
          replenishment: null,
          draining: false,
          happened: [],
          robots: [{ x: 100, y: 300, heading: 0, turretHeading: 0, radarHeading: 90, speed: 0, ...FRESH }],
        },
        {
          tick: 1,
          projectiles: [],
          mines: [],
          replenishment: null,
          draining: false,
          happened: [{ type: "scan", robot: 0, heading: 90, width: 20 }],
          robots: [{ x: 100, y: 300, heading: 0, turretHeading: 0, radarHeading: 90, speed: 0, ...FRESH }],
        },
      ],
      result: NO_RESULT,
      private: [],
    };
    const [, ...rim] = sceneAt(facingPillar, 0.5, WATCHING_ALPHA).scans[0]!.outline;
    // 150 away, a 20° arc is 53 across: all of it lands on the pillar's 100-unit side.
    for (const point of rim) expect(point.x).toBeCloseTo(250, 9);
    expect(rim[0]!.y).toBeCloseTo(300 + 150 * Math.tan((10 * Math.PI) / 180), 9);

    // Looking 45° wide instead, the outer rays pass the pillar and run on; none ends inside a wall.
    const wide: Recording = {
      ...facingPillar,
      frames: [
        facingPillar.frames[0]!,
        { ...facingPillar.frames[1]!, happened: [{ type: "scan", robot: 0, heading: 90, width: 45 }] },
      ],
    };
    const [origin, ...wideRim] = sceneAt(wide, 0.5, WATCHING_ALPHA).scans[0]!.outline;
    expect(wideRim.some((p) => distance(origin!, p) > 400)).toBe(true);
    expect(wideRim.some((p) => Math.abs(p.x - 250) < 1e-9)).toBe(true);
    for (const point of wideRim) {
      const inside = pillars.walls.some(
        (w) =>
          point.x > w.x + 1e-9 &&
          point.x < w.x + w.width - 1e-9 &&
          point.y > w.y + 1e-9 &&
          point.y < w.y + w.height - 1e-9,
      );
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
    12: [{ type: "destroyed", robot: 1, by: [{ robot: 0, weapon: "gun" }] }],
  };
  const betaHealth = (tick: number) => (tick < 4 ? 100 : tick < 5 ? 95 : tick < 12 ? 76 : 0);
  return {
    header: {
      ...recording.header,
      timeLimit: 20,
      robots: [
        { name: "Alpha", x: 100, y: 30, heading: 0 },
        { name: "Beta", x: 200, y: 30, heading: 0 },
      ],
    },
    frames: Array.from({ length: 21 }, (_, tick) => ({
      tick,
      robots: [
        { x: 100, y: 30, heading: 0, turretHeading: 90, radarHeading: 90, speed: 0, ...FRESH },
        {
          x: 200,
          y: 30,
          heading: 0,
          turretHeading: 180,
          radarHeading: 90,
          speed: 0,
          ...FRESH,
          health: betaHealth(tick),
        },
      ],
      projectiles: flights[tick] ?? [],
      mines: [],
      replenishment: null,
      draining: false,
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
    const gunShots = (time: number) =>
      sceneAt(fight, time)
        .projectiles.filter((p) => p.weapon === "gun")
        .map(place);
    expect(gunShots(3.5)).toEqual([[170, 30]]);
    expect(gunShots(3.95)).toEqual([[179, 30]]);
    expect(gunShots(4)).toEqual([]);
  });

  it("fly on to where a missile explodes, which may be part-way through the tick", () => {
    // From y 6 the missile has 6 to go to the boundary: three quarters of a tick at 8 a tick.
    const missiles = (time: number) =>
      sceneAt(fight, time)
        .projectiles.filter((p) => p.weapon === "missile")
        .map(place);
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
      frames: fight.frames.map((f) => ({
        ...f,
        happened: [],
        projectiles: f.tick === 1 ? [{ id: 7, weapon: "gun", owner: 0, x: 240, y: 300, heading: 90 }] : [],
        mines: [],
        replenishment: null,
        draining: false,
      })),
    };
    expect(sceneAt(walled, 1.25).projectiles.map(place)).toEqual([[245, 300]]);
    expect(sceneAt(walled, 1.5).projectiles).toEqual([]);
    expect(sceneAt(walled, 1.75).projectiles).toEqual([]);
  });

  it("are the last frame's at the end of the recording", () => {
    const cut: Recording = { ...fight, frames: fight.frames.slice(0, 3) };
    expect(sceneAt(cut, 2).projectiles).toHaveLength(2);
    // Past it the battle is over, and none is left hanging in the air.
    expect(sceneAt(cut, 2.1).projectiles).toEqual([]);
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

describe("the selected robot in a scene", () => {
  it("is marked, and no robot is when none is selected", () => {
    expect(sceneAt(fight, 3, { selected: 1 }).robots.map((robot) => robot.selected)).toEqual([false, true]);
    expect(sceneAt(fight, 3).robots.map((robot) => robot.selected)).toEqual([false, false]);
  });
});

describe("the damage numbers in a scene", () => {
  it("appear over a robot when it is hurt and age over 24 ticks, the latest first", () => {
    expect(sceneAt(fight, 3.9).damages).toEqual([]);
    // Beta, at (200, 30), loses 5 to the gun in tick 4 and 19 to its own missile in tick 5.
    expect(sceneAt(fight, 4).damages).toEqual([{ x: 200, y: 30, amount: 5, weapon: "gun", age: 0 }]);
    expect(sceneAt(fight, 11).damages).toEqual([
      { x: 200, y: 30, amount: 19, weapon: "missile", age: 0.25 },
      { x: 200, y: 30, amount: 5, weapon: "gun", age: 7 / 24 },
    ]);
    expect(sceneAt(fight, 16).damages[1]).toMatchObject({ amount: 5, age: 0.5 });
  });

  it("leave out a hit that cost nothing", () => {
    // The hit in tick 11 found Beta with nothing left to lose.
    expect(sceneAt(fight, 11).damages.map((damage) => damage.amount)).toEqual([19, 5]);
  });

  it("are one number for all that a robot lost in a tick, so that none is drawn over another", () => {
    // In tick 5 Beta is also hit by Alpha's gun, and Alpha is caught by the blast.
    const crowded = structuredClone(fight);
    crowded.frames[5]!.happened.push(
      { type: "hit", robot: 1, by: 0, weapon: "gun", projectile: 7, damage: 5, bearing: 270, x: 180, y: 30 },
      { type: "hit", robot: 0, by: 1, weapon: "missile", projectile: 2, damage: 2.5, bearing: 90, x: 200, y: 0 },
    );
    expect(sceneAt(crowded, 5).damages.filter((damage) => damage.age === 0)).toEqual([
      // A missile's share makes it a missile's number.
      { x: 200, y: 30, amount: 24, weapon: "missile", age: 0 },
      { x: 100, y: 30, amount: 2.5, weapon: "missile", age: 0 },
    ]);
  });

  it("stay where the robot was when it was hurt", () => {
    const moved = structuredClone(fight);
    for (const frame of moved.frames) if (frame.tick > 4) frame.robots[1]!.x = 300;
    expect(sceneAt(moved, 6).damages.map(({ x, amount }) => [x, amount])).toEqual([
      [300, 19],
      [200, 5],
    ]);
  });
});

describe("the trails in a scene", () => {
  it("are not there unless asked for", () => {
    expect(sceneAt(recording, 2.5).trails).toEqual([]);
  });

  it("follow each robot from where it has been to where it is at that moment", () => {
    const [alpha, beta] = sceneAt(recording, 2.5, { trails: true }).trails;
    expect(alpha).toEqual({
      robot: 0,
      points: [
        { x: 100, y: 100 },
        { x: 104, y: 100 },
        { x: 110, y: 102 },
        { x: 113, y: 103 },
      ],
    });
    expect(beta!.robot).toBe(1);
    expect(sceneAt(recording, 0, { trails: true }).trails[0]!.points).toEqual([{ x: 100, y: 100 }]);
  });

  it("reach back 60 ticks and no further", () => {
    // A robot that moves one unit east every tick, for 100 ticks.
    const march: Recording = {
      ...recording,
      header: { ...recording.header, robots: [recording.header.robots[0]!] },
      frames: Array.from({ length: 101 }, (_, tick) => ({
        tick,
        projectiles: [],
        mines: [],
        replenishment: null,
        draining: false,
        happened: [],
        robots: [{ x: 100 + tick, y: 100, heading: 90, turretHeading: 90, radarHeading: 90, speed: 1, ...FRESH }],
      })),
    };
    const { points } = sceneAt(march, 80, { trails: true }).trails[0]!;
    expect(points[0]).toEqual({ x: 120, y: 100 });
    expect(points.at(-1)).toEqual({ x: 180, y: 100 });
    expect(points).toHaveLength(61);
  });

  it("are not drawn for a destroyed robot", () => {
    expect(sceneAt(fight, 11, { trails: true }).trails.map((trail) => trail.robot)).toEqual([0, 1]);
    expect(sceneAt(fight, 12, { trails: true }).trails.map((trail) => trail.robot)).toEqual([0]);
  });
});

/**
 * A robot alone in Open field, moving 4 east every tick from (100, 500) until it is destroyed in tick 200.
 * It has 60 health from tick 20, 59 from tick 60, 30 from tick 100 and 29 from tick 140.
 */
const wearingDown: Recording = {
  ...recording,
  header: { ...recording.header, robots: [recording.header.robots[0]!] },
  frames: Array.from({ length: 301 }, (_, tick) => ({
    tick,
    projectiles: [],
    mines: [],
    replenishment: null,
    draining: false,
    happened:
      tick === 200 ? [{ type: "destroyed" as const, robot: 0, by: [{ robot: 0, weapon: "missile" as const }] }] : [],
    robots: [
      {
        x: 100 + 4 * Math.min(200, tick),
        y: 500,
        heading: 90,
        turretHeading: 90,
        radarHeading: 90,
        speed: 4,
        ...FRESH,
        health: tick < 20 ? 100 : tick < 60 ? 60 : tick < 100 ? 59 : tick < 140 ? 30 : tick < 200 ? 29 : 0,
      },
    ],
  })),
};

describe("the damage to be seen on a robot", () => {
  it("shows below 60% health, and shows more below 30%", () => {
    const wear = (time: number) => sceneAt(wearingDown, time).robots[0]!.wear;
    expect([0, 20, 59.9, 60, 100, 139.9, 140, 199, 200, 300].map(wear)).toEqual([
      "none",
      "none",
      "none",
      "scorched",
      "scorched",
      "scorched",
      "torn",
      "torn",
      "torn",
      "torn",
    ]);
  });

  it("is measured against the health a battle starts with", () => {
    const tougher = structuredClone(wearingDown);
    tougher.header.ruleset = { ...defaultRuleset, startHealth: 200 };
    // 60 of 200 is 30%, and 59 is just below it.
    expect([20, 60].map((time) => sceneAt(tougher, time).robots[0]!.wear)).toEqual(["scorched", "torn"]);
  });
});

/** The fight, with nothing more happening for 80 ticks after it. */
const fightAndAfter: Recording = {
  ...fight,
  frames: Array.from({ length: 101 }, (_, tick) => fight.frames[tick] ?? { ...fight.frames[20]!, tick }),
};

describe("the smoke in a scene", () => {
  const smoke = (time: number, source: string) => sceneAt(wearingDown, time).smoke.filter((s) => s.source === source);

  it("comes from a robot below 60% health, and is another smoke below 30%", () => {
    expect(sceneAt(wearingDown, 59.9).smoke).toEqual([]);
    expect(smoke(100, "scorched").length).toBeGreaterThan(0);
    expect(smoke(139, "burning")).toEqual([]);
    expect(smoke(190, "burning").length).toBeGreaterThan(smoke(100, "scorched").length);
    expect(smoke(190, "scorched")).toEqual([]);
  });

  it("is left behind where the robot was when it gave it off", () => {
    for (const { x, y, age } of smoke(110, "scorched")) {
      // Never ahead of the robot, at x 540, by more than the few units smoke is scattered over.
      expect(x).toBeLessThan(540 + 8);
      expect(Math.abs(y - 500)).toBeLessThan(8);
      expect(age).toBeGreaterThanOrEqual(0);
      expect(age).toBeLessThan(1);
    }
    expect(Math.min(...smoke(110, "scorched").map(({ x }) => x))).toBeLessThan(540 - 60);
  });

  it("trails behind a missile, and hangs there after the missile is gone", () => {
    // Beta's missile flies south from y 30, and explodes at y 0 in tick 5.
    const trail = (time: number) => sceneAt(fightAndAfter, time).smoke.filter((s) => s.source === "missile");
    expect(trail(1.5)).toEqual([]);
    expect(trail(4.5)).toHaveLength(3);
    for (const { x, y } of trail(4.5)) {
      expect(Math.abs(x - 200)).toBeLessThan(6);
      expect(y).toBeGreaterThan(0);
    }
    expect(trail(9)).toHaveLength(3);
    expect(trail(60)).toEqual([]);
  });

  it("is not left by a gun shot", () => {
    expect(sceneAt(fight, 1).smoke).toEqual([]);
    expect(sceneAt(fight, 1).projectiles).toHaveLength(1);
  });

  it("billows from a blast, within its reach", () => {
    const billows = (time: number) => sceneAt(fightAndAfter, time).smoke.filter((s) => s.source === "blast");
    expect(billows(4.9)).toEqual([]);
    expect(billows(5).length).toBeGreaterThan(3);
    // Later the smoke of Beta being destroyed in tick 12 is there as well.
    for (const puff of billows(11.9)) expect(distance(puff, { x: 200, y: 0 })).toBeLessThanOrEqual(40);
    expect(billows(80)).toEqual([]);
  });

  it("goes on past the end from a robot still standing, with sparks as well below 30% health", () => {
    const standing: Recording = { ...wearingDown, frames: wearingDown.frames.slice(0, 151) };
    const later = Array.from({ length: 80 }, (_, i) => sceneAt(standing, 190 + i));
    for (const { smoke: puffs } of later) expect(puffs.some(({ source }) => source === "burning")).toBe(true);
    expect(later.some(({ sparks }) => sparks.length > 0)).toBe(true);
  });

  it("clears once a robot has been destroyed", () => {
    expect(sceneAt(wearingDown, 210).smoke.length).toBeGreaterThan(0);
    expect(sceneAt(wearingDown, 290).smoke).toEqual([]);
  });
});

describe("the impacts and sparks in a scene", () => {
  it("are where a gun shot strikes a robot, with sparks thrown back the way it came", () => {
    // Alpha's shot strikes Beta's west side, at (180, 30), in tick 4.
    expect(sceneAt(fight, 3.9).impacts).toEqual([]);
    expect(sceneAt(fight, 4).impacts).toMatchObject([{ x: 180, y: 30, strength: 1 }]);
    const { impacts, sparks } = sceneAt(fight, 4.9);
    expect(impacts[0]!.strength).toBeLessThan(1);
    expect(sparks.length).toBeGreaterThan(2);
    for (const spark of sparks) expect(spark.x).toBeLessThan(180);
  });

  it("are where a gun shot strikes the boundary or a wall, which nothing in the recording says", () => {
    // Alpha's second shot flies west and meets the boundary in tick 10.
    expect(sceneAt(fight, 9.9).impacts).toEqual([]);
    const { impacts, sparks } = sceneAt(fight, 10.5);
    expect(impacts).toHaveLength(1);
    expect(place(impacts[0]!)).toEqual([0, 30]);
    expect(sparks.filter((spark) => spark.x > 0 && spark.x < 40).length).toBeGreaterThan(2);
  });

  it("are also where a gun shot strikes a wall in the tick it is fired, which leaves no shot in flight", () => {
    // Alpha, 10 from the west boundary, fires at it in tick 1.
    const close = structuredClone(fight);
    for (const { robots } of close.frames) Object.assign(robots[0]!, { x: 10, turretHeading: 270 });
    for (const frame of close.frames) frame.projectiles = [];
    const { impacts } = sceneAt(close, 1);
    expect(impacts.map(place)).toEqual([[0, 30]]);
    // The shot that strikes Beta in the tick it is fired flashes on Beta only.
    close.frames[1]!.happened.push({
      type: "hit",
      robot: 1,
      by: 0,
      weapon: "gun",
      projectile: 1,
      damage: 5,
      bearing: 270,
      x: 180,
      y: 30,
    });
    expect(sceneAt(close, 1).impacts.map(place)).toEqual([[180, 30]]);
  });

  it("are not left hanging over the wreck when the battle ends as a robot is destroyed", () => {
    const over: Recording = { ...wearingDown, frames: wearingDown.frames.slice(0, 201) };
    for (const time of [200, 250]) {
      const { impacts, sparks, robots } = sceneAt(over, time);
      expect(robots[0]!.destroyed).toBe(true);
      expect(impacts).toEqual([]);
      expect(sparks.filter((spark) => spark.age === 0)).toEqual([]);
    }
  });

  it("play out past the end when a robot is destroyed in the last tick, and are then gone", () => {
    const over: Recording = { ...wearingDown, frames: wearingDown.frames.slice(0, 201) };
    expect(sceneAt(over, 201).impacts).toMatchObject([{ x: 900, y: 500, strength: 0.8 }]);
    expect(sceneAt(over, 202).sparks.length).toBeGreaterThan(5);
    expect(sceneAt(over, 210).smoke.some(({ source }) => source === "blast")).toBe(true);
    expect(sceneAt(over, 201).robots[0]).toMatchObject({ x: 900, y: 500, destroyed: true });
    const { impacts, sparks, smoke } = sceneAt(over, 240);
    expect({ impacts, sparks, smoke }).toEqual({ impacts: [], sparks: [], smoke: [] });
  });

  it("lets a hit in the last tick fade past the end: its number, its blast and the robot's flash", () => {
    const cut: Recording = { ...fight, frames: fight.frames.slice(0, 6) };
    const [atEnd, after, later] = [5, 8, 40].map((time) => sceneAt(cut, time));
    expect(atEnd!.damages[0]!.age).toBe(0);
    expect(after!.damages[0]!.age).toBe(3 / 24);
    expect(after!.blasts[0]!.strength).toBe(0.5);
    expect(after!.robots[1]!.flash).toBeLessThan(atEnd!.robots[1]!.flash);
    expect(later!.damages).toEqual([]);
    expect(later!.blasts).toEqual([]);
    expect(later!.robots[1]!.flash).toBe(0);
  });

  it("fly from a blast every way", () => {
    const { sparks } = sceneAt(fight, 6);
    expect(sparks.some((spark) => spark.x > 205)).toBe(true);
    expect(sparks.some((spark) => spark.x < 195)).toBe(true);
  });

  it("fly now and then from a robot below 30% health, and from no other", () => {
    const sparking = (from: number, to: number) =>
      Array.from({ length: to - from }, (_, i) => sceneAt(wearingDown, from + i)).filter((s) => s.sparks.length > 0);
    expect(sparking(0, 140)).toEqual([]);
    expect(sparking(140, 200).length).toBeGreaterThan(5);
    expect(sparking(140, 200).length).toBeLessThan(55);
    expect(sparking(230, 300)).toEqual([]);
  });

  it("mark the moment a robot is destroyed", () => {
    expect(sceneAt(wearingDown, 199.9).impacts).toEqual([]);
    expect(sceneAt(wearingDown, 200).impacts).toMatchObject([{ x: 900, y: 500, strength: 1 }]);
    expect(sceneAt(wearingDown, 202).sparks.length).toBeGreaterThan(5);
  });
});

describe("the effects in a scene", () => {
  it("are the same however the moment was come to", () => {
    const straightThere = sceneAt(structuredClone(wearingDown), 170.4);
    for (let time = 0; time < 300; time += 7.3) sceneAt(wearingDown, time);
    expect(sceneAt(wearingDown, 170.4)).toEqual(straightThere);
  });
});

describe("a shield in the scene", () => {
  /** Alpha over 14 ticks: its shield up from tick 1 to tick 3, turning, and lowered in tick 4. */
  const shielded = (change: (frames: Recording["frames"]) => void = () => {}): Recording => {
    const headings = [null, 350, 2, 14];
    const frames = Array.from({ length: 15 }, (_, tick) => ({
      tick,
      projectiles: [],
      mines: [],
      replenishment: null,
      draining: false,
      happened: [],
      robots: [
        { ...recording.frames[0]!.robots[0]!, energy: 100 - tick, shieldHeading: headings[tick] ?? null },
        recording.frames[0]!.robots[1]!,
      ],
    }));
    change(frames);
    return { ...recording, frames };
  };
  const shieldAt = (time: number, of = shielded()) => sceneAt(of, time).robots[0]!.shield;

  it("points along its heading while it is up, turning smoothly the shorter way round", () => {
    expect(shieldAt(0.9)).toBeNull();
    expect(shieldAt(1)).toEqual({ heading: 350, strength: 1 });
    expect(shieldAt(1.5)).toEqual({ heading: 356, strength: 1 });
    expect(shieldAt(3)).toEqual({ heading: 14, strength: 1 });
    expect(sceneAt(shielded(), 3).robots[1]!.shield).toBeNull();
  });

  it("fades for 8 ticks after it drops, where it last pointed", () => {
    expect(shieldAt(4)).toEqual({ heading: 14, strength: 1 });
    expect(shieldAt(6)).toEqual({ heading: 14, strength: 0.75 });
    expect(shieldAt(11)).toEqual({ heading: 14, strength: 0.125 });
    expect(shieldAt(12)).toBeNull();
  });

  it("fades too when it ran out of energy in the very tick it was raised", () => {
    const spent = shielded((frames) => {
      for (const frame of frames) frame.robots[0]!.shieldHeading = null;
      frames[2]!.happened.push({ type: "shieldOut", robot: 0, heading: 77 });
    });
    expect(shieldAt(1.9, spent)).toBeNull();
    expect(shieldAt(4, spent)).toEqual({ heading: 77, strength: 0.75 });
  });

  it("fades too over a robot destroyed while it was up", () => {
    const fallen = shielded((frames) => {
      for (const frame of frames.slice(4)) frame.robots[0]!.health = 0;
    });
    expect(shieldAt(6, fallen)).toEqual({ heading: 14, strength: 0.75 });
    expect(shieldAt(12, fallen)).toBeNull();
  });

  it("leaves nothing when it drops in the very last tick, until time goes on past the end", () => {
    const destroyedAtTheEnd = shielded((frames) => {
      frames.length = 5;
      frames[4]!.robots[0]!.health = 0;
    });
    expect(shieldAt(3.9, destroyedAtTheEnd)).toEqual({ heading: 14, strength: 1 });
    expect(shieldAt(4, destroyedAtTheEnd)).toBeNull();
    // Past the end there is time.
    expect(shieldAt(6, destroyedAtTheEnd)).toEqual({ heading: 14, strength: 0.75 });
    expect(shieldAt(12, destroyedAtTheEnd)).toBeNull();
    const loweredAtTheEnd = shielded((frames) => {
      frames.length = 5;
    });
    expect(shieldAt(4, loweredAtTheEnd)).toBeNull();
  });

  it("comes with its robot's energy", () => {
    expect(sceneAt(shielded(), 5.5).robots[0]!.energy).toBe(95);
  });

  it("is where a gun shot it stopped is seen to strike, and costs no health", () => {
    const stopping = shielded((frames) => {
      frames[1]!.projectiles.push({ id: 5, weapon: "gun", owner: 1, x: 130, y: 100, heading: 270 });
      frames[2]!.happened.push({
        type: "shieldHit",
        robot: 0,
        by: 1,
        weapon: "gun",
        projectile: 5,
        damage: 5,
        bearing: 90,
        x: 120,
        y: 100,
      });
    });
    // It flies the 10 units to the shield in half a tick, and no further.
    expect(sceneAt(stopping, 1.4).projectiles).toHaveLength(1);
    expect(sceneAt(stopping, 1.6).projectiles).toHaveLength(0);
    const { impacts, sparks, damages, robots } = sceneAt(stopping, 2);
    expect(impacts).toMatchObject([{ x: 120, y: 100 }]);
    expect(sparks.length).toBeGreaterThan(0);
    expect(damages).toEqual([]);
    expect(robots[0]!.flash).toBe(0);
  });
});

describe("a charge in the scene", () => {
  /** Alpha charges in tick 3, and has rammed something by the end of tick `ends`. */
  const charged = (ends: number): Recording => ({
    ...recording,
    frames: Array.from({ length: 15 }, (_, tick) => ({
      tick,
      projectiles: [],
      mines: [],
      replenishment: null,
      draining: false,
      happened: tick === 3 ? [{ type: "charge", robot: 0 }] : [],
      robots: [
        { ...recording.frames[0]!.robots[0]!, chargeTicks: tick >= 3 && tick < ends ? 26 - tick : 0 },
        recording.frames[0]!.robots[1]!,
      ],
    })),
  });
  const during = (ends: number, times: number[]) => times.filter((t) => sceneAt(charged(ends), t).robots[0]!.charging);

  it("shows from the start of the tick it begins in until it ends, and only for the robot that charges", () => {
    expect(during(6, [1.9, 2, 2.1, 3, 4.5, 5.9, 6, 6.1])).toEqual([2.1, 3, 4.5, 5.9]);
    expect(sceneAt(charged(6), 4.5).robots[1]!.charging).toBe(false);
  });

  it("shows even when it is over in the very tick it began in", () => {
    expect(during(3, [2, 2.5, 3, 3.5])).toEqual([2.5]);
  });
});

describe("a ramming in the scene", () => {
  it("floats what it cost over each robot, and makes both flash", () => {
    const rammed: Recording = {
      ...recording,
      frames: recording.frames.map((frame) => ({
        ...frame,
        happened:
          frame.tick === 1
            ? [
                { type: "hit", robot: 1, by: 0, weapon: "ramming", damage: 24, bearing: 270, x: 300, y: 300 },
                { type: "hit", robot: 0, by: 0, weapon: "ramming", damage: 15, bearing: 90, x: 300, y: 300 },
              ]
            : [],
      })),
    };
    const { damages, robots } = sceneAt(rammed, 1);
    expect(damages).toMatchObject([
      { x: 500, y: 500, amount: 24, weapon: "ramming" },
      { x: 104, y: 100, amount: 15, weapon: "ramming" },
    ]);
    expect(robots.map(({ flash }) => flash)).toEqual([1, 1]);
  });
});

describe("a mine in the scene", () => {
  /** Alpha's mine lies at (300, 300) from tick 2, is live from tick 5, and goes off in tick 9. Beta's lies on. */
  const mined: Recording = {
    ...recording,
    frames: Array.from({ length: 41 }, (_, tick) => ({
      ...recording.frames[0]!,
      tick,
      mines: [
        ...(tick >= 2 && tick < 9 ? [{ id: 1, owner: 0, x: 300, y: 300, liveAt: 5 }] : []),
        { id: 2, owner: 1, x: 700, y: 700, liveAt: 1 },
      ],
      happened: tick === 9 ? [{ type: "mineBlast" as const, robot: 0, mine: 1, x: 300, y: 300 }] : [],
    })),
  };
  const alphas = (time: number) => sceneAt(mined, time).mines.filter(({ owner }) => owner === 0);

  it("lies there from the end of the tick it is laid in until it goes off, and says when it is live", () => {
    const waiting = { owner: 0, x: 300, y: 300, live: false };
    expect(alphas(1.9)).toEqual([]);
    for (const time of [2, 4.9]) expect(alphas(time)).toEqual([waiting]);
    for (const time of [5, 8.9]) expect(alphas(time)).toEqual([{ ...waiting, live: true }]);
    expect(alphas(9)).toEqual([]);
    expect(sceneAt(mined, 9).mines).toEqual([{ owner: 1, x: 700, y: 700, live: true }]);
  });

  it("has a blast that spreads to its own 60 units, not a missile's 40, with smoke and sparks", () => {
    const { blasts } = sceneAt(mined, 12);
    expect(blasts).toEqual([{ x: 300, y: 300, radius: 30, strength: 0.5 }]);
    const { smoke, sparks } = sceneAt(mined, 11);
    expect(smoke.length).toBeGreaterThan(0);
    for (const puff of smoke) expect(Math.hypot(puff.x - 300, puff.y - 300)).toBeLessThanOrEqual(60);
    expect(sparks.length).toBeGreaterThan(0);
  });
});

describe("a replenishment in the scene", () => {
  /** A repair lies in the middle from the end of tick 2 until Alpha takes it in tick 9. */
  const supplied: Recording = {
    ...recording,
    frames: Array.from({ length: 21 }, (_, tick) => ({
      ...recording.frames[0]!,
      tick,
      replenishment: tick >= 2 && tick < 9 ? { kind: "repair" as const, x: 500, y: 500 } : null,
    })),
  };

  it("lies there, of its kind, from the end of the tick it appears in until it is taken", () => {
    const at = (time: number) => sceneAt(supplied, time).replenishment;
    expect([0, 1.9, 9, 20].map(at)).toEqual([null, null, null, null]);
    for (const time of [2, 5.5, 8.9]) expect(at(time)).toEqual({ kind: "repair", x: 500, y: 500 });
  });
});
