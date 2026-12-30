import type { Recording } from "@compile-and-conquer/engine";
import { defaultRuleset, openField, systemArenas } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { battleCamera, robotAt } from "./battleCamera.ts";
import { ROBOT_HEIGHT } from "./look/theme.ts";
import { sceneAt } from "./scene.ts";

const VIEWS = [
  { width: 363, height: 600 },
  { width: 1400, height: 800 },
  { width: 2400, height: 500 },
  { width: 300, height: 1200 },
  { width: 40, height: 30 },
];

describe("the battle's camera", () => {
  it("shows the whole arena in a view of any shape, with robots standing at its edges", () => {
    for (const arena of systemArenas) {
      for (const view of VIEWS) {
        const camera = battleCamera(arena, view);
        for (const x of [0, arena.width / 2, arena.width])
          for (const y of [0, arena.height / 2, arena.height])
            for (const height of [0, ROBOT_HEIGHT]) {
              const at = camera.project({ x, y }, height);
              const where = `${arena.name} at ${view.width}x${view.height}: ${x},${y},${height}`;
              expect(at.x, where).toBeGreaterThanOrEqual(0);
              expect(at.x, where).toBeLessThanOrEqual(view.width);
              expect(at.y, where).toBeGreaterThanOrEqual(0);
              expect(at.y, where).toBeLessThanOrEqual(view.height);
            }
      }
    }
  });

  it("comes as near as it can: the arena reaches across the view one way or the other", () => {
    for (const arena of systemArenas) {
      for (const view of VIEWS) {
        const { project } = battleCamera(arena, view);
        const across = project({ x: arena.width, y: 0 }).x - project({ x: 0, y: 0 }).x;
        const down = project({ x: 0, y: 0 }).y - project({ x: 0, y: arena.height }, ROBOT_HEIGHT).y;
        expect(Math.max(across / view.width, down / view.height)).toBeGreaterThan(0.9);
      }
    }
  });

  it("is square-on and tilted: the near side is level, below the far side and wider than it", () => {
    const { project } = battleCamera(openField, { width: 1000, height: 800 });
    const [nearLeft, nearRight] = [project({ x: 0, y: 0 }), project({ x: 1000, y: 0 })];
    const [farLeft, farRight] = [project({ x: 0, y: 1000 }), project({ x: 1000, y: 1000 })];
    expect(nearLeft.y).toBeCloseTo(nearRight.y, 6);
    expect(farLeft.y).toBeCloseTo(farRight.y, 6);
    expect(nearLeft.x + nearRight.x).toBeCloseTo(1000, 6);
    expect(nearLeft.y).toBeGreaterThan(farLeft.y);
    expect(nearRight.x - nearLeft.x).toBeGreaterThan(farRight.x - farLeft.x);
    // What stands on the floor rises up the view.
    expect(project({ x: 500, y: 500 }, ROBOT_HEIGHT).y).toBeLessThan(project({ x: 500, y: 500 }).y);
  });
});

/** Robots standing still where they are put; the last may be destroyed. */
const standing = (places: { x: number; y: number }[], destroyed = false) => {
  const recording: Recording = {
    header: {
      formatVersion: 1,
      ruleset: defaultRuleset,
      quickjsVersion: "none: written by hand",
      arena: openField,
      seed: 1,
      timeLimit: 1,
      robots: places.map((place, i) => ({ name: `Robot ${i + 1}`, ...place, heading: 0 })),
    },
    frames: [
      {
        tick: 0,
        projectiles: [],
        happened: [],
        robots: places.map((place, i) => ({
          ...place,
          heading: 0,
          turretHeading: 0,
          speed: 0,
          health: destroyed && i === places.length - 1 ? 0 : 100,
          gunAmmo: 100,
          missileAmmo: 8,
        })),
      },
    ],
    result: { ended: "time-limit", ticks: 0, ranking: [], statistics: [] },
    private: [],
  };
  return sceneAt(recording, 0);
};

describe("the robot at a point of the view", () => {
  const camera = battleCamera(openField, { width: 1000, height: 800 });
  const pick = (scene: ReturnType<typeof standing>, x: number, y: number, height = 0) =>
    robotAt(scene, camera, camera.project({ x, y }, height));

  it("is the robot drawn there, from its feet to its head", () => {
    const scene = standing([
      { x: 110, y: 102 },
      { x: 500, y: 500 },
    ]);
    expect(pick(scene, 110, 102)).toBe(0);
    expect(pick(scene, 110, 102, 50)).toBe(0);
    expect(pick(scene, 500, 500, 25)).toBe(1);
    // The ring round its feet, and a little more, for a hand that is not quite steady.
    expect(pick(scene, 530, 500)).toBe(1);
    expect(pick(scene, 500, 470)).toBe(1);
  });

  it("is none when the point is well clear of every robot", () => {
    const scene = standing([
      { x: 110, y: 102 },
      { x: 500, y: 500 },
    ]);
    expect(pick(scene, 300, 300)).toBeNull();
    expect(pick(scene, 560, 500)).toBeNull();
  });

  it("is the nearer of two robots that are both close", () => {
    const scene = standing([
      { x: 100, y: 100 },
      { x: 150, y: 100 },
    ]);
    expect(pick(scene, 120, 100)).toBe(0);
    expect(pick(scene, 130, 100)).toBe(1);
  });

  it("can be a destroyed robot, so its log can still be read", () => {
    const scene = standing(
      [
        { x: 100, y: 100 },
        { x: 600, y: 300 },
      ],
      true,
    );
    expect(pick(scene, 600, 300)).toBe(1);
  });
});
