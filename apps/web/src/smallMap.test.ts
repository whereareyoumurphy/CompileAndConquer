import { divide } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { closeCamera } from "./battleCamera.ts";
import type { Scene, SceneRobot } from "./scene.ts";
import { onMap, robotOnMap, smallMap } from "./smallMap.ts";

const robot = (x: number, y: number, rest: Partial<SceneRobot> = {}): SceneRobot => ({
  name: "Alpha",
  x,
  y,
  heading: 0,
  turretHeading: 0,
  health: 100,
  energy: 100,
  shield: null,
  charging: false,
  destroyed: false,
  flash: 0,
  wear: "none",
  selected: false,
  ...rest,
});
/** Divide is 1200 by 800, with two walls. */
const sceneOf = (...robots: SceneRobot[]): Scene => ({
  arena: divide,
  robotRadius: 20,
  robotScale: 1.25,
  robots,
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
const view = { width: 1000, height: 800 };
const camera = closeCamera({ x: 300, y: 600, size: 400 }, view);

describe("the small map", () => {
  it("is the arena's shape, small, and wholly in the view", () => {
    for (const size of [view, { width: 363, height: 420 }, { width: 2400, height: 300 }]) {
      const { x, y, width, height } = smallMap(sceneOf(), camera, size);
      expect(width / height).toBeCloseTo(1.5, 6);
      expect(width).toBeLessThan(size.width / 2);
      expect(height).toBeLessThan(size.height / 2);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(size.width);
      expect(y + height).toBeLessThanOrEqual(size.height);
    }
  });

  it("can be put at the top, under what is along it, and kept smaller", () => {
    const map = smallMap(sceneOf(), camera, view, { top: 62, longest: 112 });
    expect(map.y).toBe(62);
    expect(map.x + map.width).toBe(view.width - 10);
    expect(map.width).toBeCloseTo(112, 6);
  });

  it("has the walls and every robot, the destroyed too, where they are in the arena, with the far side at the top", () => {
    const map = smallMap(
      sceneOf(robot(0, 0), robot(1200, 800, { selected: true }), robot(300, 600, { destroyed: true })),
      camera,
      view,
    );
    const { x, y, width, height } = map;
    expect(map.robots).toMatchObject([
      { x, y: y + height, selected: false, destroyed: false },
      { x: x + width, y, selected: true, destroyed: false },
      { x: x + width / 4, y: y + height / 4, selected: false, destroyed: true },
    ]);
    // Divide's walls run in from the middle of the near side and the far side, 300 of 800 long.
    expect(map.walls).toHaveLength(2);
    expect(map.walls[0]!.x).toBeCloseTo(x + (width * 590) / 1200, 6);
    expect(map.walls[0]!.y).toBeCloseTo(y + (height * 5) / 8, 6);
    expect(map.walls[0]!.height).toBeCloseTo((height * 3) / 8, 6);
    expect(map.walls[1]!.y).toBeCloseTo(y, 6);
  });

  it("outlines what the camera shows: wider at the far side, round what is followed", () => {
    const { x, y, width, height, seen } = smallMap(sceneOf(), camera, view);
    const [farLeft, farRight, nearRight, nearLeft] = seen;
    const followed = { x: x + width / 4, y: y + height / 4 };
    expect(farLeft!.y).toBeCloseTo(farRight!.y, 6);
    expect(farLeft!.y).toBeLessThan(followed.y);
    expect(nearLeft!.y).toBeGreaterThan(followed.y);
    expect(nearLeft!.x).toBeLessThan(followed.x);
    expect(nearRight!.x).toBeGreaterThan(followed.x);
    expect(farRight!.x - farLeft!.x).toBeGreaterThan(nearRight!.x - nearLeft!.x);
  });

  it("gives the robot clicked on it, the nearest, and none well clear of them", () => {
    const map = smallMap(sceneOf(robot(300, 600), robot(360, 600), robot(1000, 100)), camera, view);
    const [first, second] = map.robots;
    expect(robotOnMap(map, first!)).toBe(0);
    expect(robotOnMap(map, { x: second!.x + 3, y: second!.y - 3 })).toBe(1);
    expect(robotOnMap(map, { x: map.x + map.width / 2, y: map.y + map.height / 2 })).toBeNull();
    expect(onMap(map, { x: map.x + 1, y: map.y + 1 })).toBe(true);
    expect(onMap(map, { x: map.x - 1, y: map.y + 1 })).toBe(false);
  });
});
