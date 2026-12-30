import { pillars } from "@compile-and-conquer/engine";
import { Mesh, MeshToonMaterial, Raycaster, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { battleCamera } from "./battleCamera.ts";
import { createBattleStage } from "./battleStage.ts";
import { ROBOT_HEIGHT, WALL_HEIGHT } from "./look/theme.ts";
import type { Scene, SceneRobot } from "./scene.ts";

const robot = (rest: Partial<SceneRobot> = {}): SceneRobot => ({
  name: "Alpha",
  x: 500,
  y: 200,
  heading: 0,
  turretHeading: 0,
  health: 100,
  destroyed: false,
  flash: 0,
  selected: false,
  ...rest,
});
const sceneOf = (rest: Partial<Scene> = {}): Scene => ({
  arena: pillars,
  robotRadius: 20,
  robots: [robot()],
  scans: [],
  projectiles: [],
  blasts: [],
  damages: [],
  trails: [],
  ...rest,
});

/** Sets out a scene and feels down onto it from above: what is met over a place on the floor, solid or painted. */
function setOut(scene: Scene, grid = false) {
  const stage = createBattleStage(scene.arena, scene.robotRadius, scene.robots.length);
  stage.set(scene, 0, grid, battleCamera(scene.arena, { width: 1000, height: 800 }).camera);
  stage.world.updateMatrixWorld();
  const shown: Mesh[] = [];
  stage.world.traverseVisible((thing) => {
    if (thing instanceof Mesh) shown.push(thing);
  });
  const down = new Vector3(0, -1, 0);
  const met = (x: number, y: number, solid: boolean) =>
    new Raycaster(new Vector3(x, 500, -y), down).intersectObjects(
      shown.filter((mesh) => mesh.material instanceof MeshToonMaterial === solid),
      false,
    );
  return {
    /** How high the solids reach there, or 0 where there is none. */
    height: (x: number, y: number) => Math.max(0, ...met(x, y, true).map((hit) => hit.point.y)),
    /** How many layers of paint are there. */
    paint: (x: number, y: number) => met(x, y, false).length,
  };
}

/** A place some way from (500, 200) along a compass heading. */
const from = (heading: number, reach: number): [number, number] => [
  500 + Math.sin((heading * Math.PI) / 180) * reach,
  200 + Math.cos((heading * Math.PI) / 180) * reach,
];

describe("a battle set out to be drawn", () => {
  it("has the arena's walls where they stand, and open floor between them", () => {
    const { height } = setOut(sceneOf());
    for (const [x, y] of [
      [255, 255],
      [345, 345],
      [655, 345],
      [255, 745],
      [745, 745],
    ] as const)
      expect(height(x, y)).toBeCloseTo(WALL_HEIGHT, 6);
    for (const [x, y] of [
      [240, 300],
      [360, 300],
      [500, 500],
      [300, 360],
    ] as const)
      expect(height(x, y)).toBe(0);
  });

  it("stands each robot where it is", () => {
    const { height } = setOut(sceneOf({ robots: [robot(), robot({ x: 100, y: 900 })] }));
    expect(height(500, 200)).toBeGreaterThan(ROBOT_HEIGHT * 0.75);
    expect(height(100, 900)).toBeGreaterThan(ROBOT_HEIGHT * 0.75);
    expect(height(900, 100)).toBe(0);
  });

  it("points a robot's guns along its turret's heading, whatever its own", () => {
    for (const turretHeading of [0, 60, 90, 200, 315]) {
      const { height } = setOut(sceneOf({ robots: [robot({ heading: 130, turretHeading })] }));
      const reaches = (heading: number) => [-6, 6].some((aside) => height(...from(heading + aside, 40)) > 0);
      expect(reaches(turretHeading), `ahead at ${turretHeading}`).toBe(true);
      expect(reaches(turretHeading + 180), `behind at ${turretHeading}`).toBe(false);
    }
  });

  it("marks a robot's heading with an arrow on the floor, and leaves a destroyed robot unmarked", () => {
    const elsewhere = setOut(sceneOf({ robots: [robot({ x: 100, y: 900 })] }));
    for (const heading of [80, 180, 250]) {
      const tip = from(heading, 46);
      const marked = (rest: Partial<SceneRobot>) =>
        setOut(sceneOf({ robots: [robot({ turretHeading: 0, ...rest })] })).paint(...tip) - elsewhere.paint(...tip);
      expect(marked({ heading }), `heading ${heading}`).toBeGreaterThan(0);
      expect(marked({ heading: heading + 90 }), `heading a quarter turn from ${heading}`).toBe(0);
      expect(marked({ heading, destroyed: true }), `destroyed, heading ${heading}`).toBe(0);
    }
  });

  it("has a grid only when it is asked for", () => {
    // A line runs along x 500; nothing is painted at (550, 450) but the floor itself.
    const [on, off] = [setOut(sceneOf(), true), setOut(sceneOf())];
    expect(on.paint(500.5, 450)).toBeGreaterThan(off.paint(500.5, 450));
    expect(on.paint(550, 450)).toBe(off.paint(550, 450));
  });

  it("paints a radar arc over its outline and no further", () => {
    const outline = [
      { x: 500, y: 500 },
      { x: 600, y: 600 },
      { x: 600, y: 400 },
    ];
    const { paint } = setOut(sceneOf({ scans: [{ robot: 0, x: 500, y: 500, heading: 90, width: 90, outline }] }));
    const bare = setOut(sceneOf());
    expect(paint(570, 510)).toBeGreaterThan(bare.paint(570, 510));
    expect(paint(620, 510)).toBe(bare.paint(620, 510));
    expect(paint(480, 510)).toBe(bare.paint(480, 510));
  });

  it("flies a missile where it is, along its heading", () => {
    const { height } = setOut(sceneOf({ projectiles: [{ weapon: "missile", x: 500, y: 600, heading: 90 }] }));
    expect(height(500, 600)).toBeGreaterThan(0);
    expect(height(511, 600)).toBeGreaterThan(0);
    expect(height(500, 611)).toBe(0);
  });
});
