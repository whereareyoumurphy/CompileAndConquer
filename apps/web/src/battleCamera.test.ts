import type { Recording } from "@compile-and-conquer/engine";
import { defaultRuleset, openField, systemArenas } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { battleCamera, cameraBetween, closeCamera, robotAt } from "./battleCamera.ts";
import { between, ROBOT_SIZE } from "./follow.ts";
import { PHONE_ROBOT_SCALE, ROBOT_HEIGHT, robotHeight } from "./look/theme.ts";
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

describe("the camera on a whole arena with part of the view covered", () => {
  const sideways = { width: 860, height: 380 };
  const upright = { width: 412, height: 780 };

  it("keeps the arena, and the largest robots at its edges, clear of what covers the view", () => {
    for (const arena of systemArenas) {
      for (const [view, clear] of [
        [sideways, { top: 56, left: 110, bottom: 0, right: 0 }],
        [upright, { top: 56, left: 0, bottom: 170, right: 0 }],
      ] as const) {
        const camera = battleCamera(arena, view, { clear, robotScale: PHONE_ROBOT_SCALE });
        for (const x of [0, arena.width])
          for (const y of [0, arena.height])
            for (const height of [0, robotHeight(PHONE_ROBOT_SCALE)]) {
              const at = camera.project({ x, y }, height);
              const where = `${arena.name} at ${view.width}x${view.height}: ${x},${y},${height}`;
              expect(at.x, where).toBeGreaterThanOrEqual(clear.left);
              expect(at.x, where).toBeLessThanOrEqual(view.width - clear.right);
              expect(at.y, where).toBeGreaterThanOrEqual(clear.top);
              expect(at.y, where).toBeLessThanOrEqual(view.height - clear.bottom);
            }
        // What is under a point of the view is still found, for a tap.
        const place = camera.floorAt(camera.project({ x: 350, y: 620 }));
        expect(place.x).toBeCloseTo(350, 4);
        expect(place.y).toBeCloseTo(620, 4);
      }
    }
  });

  it("fills more of an upright view from higher up", () => {
    const down = (tilt?: number) => {
      const { project } = battleCamera(openField, upright, tilt === undefined ? {} : { tilt });
      return project({ x: 500, y: 0 }).y - project({ x: 500, y: 1000 }).y;
    };
    expect(down(66)).toBeGreaterThan(1.1 * down());
    // The angle itself: a camera 66 degrees above level.
    const { camera } = battleCamera(openField, upright, { tilt: 66 });
    const along = Math.hypot(camera.position.x - 500, camera.position.z + 500);
    expect((Math.atan2(camera.position.y, along) * 180) / Math.PI).toBeCloseTo(66, 6);
  });

  it("begins and ends a move to another camera exactly where each of them is", () => {
    const from = battleCamera(openField, sideways, { clear: { top: 56, left: 110, bottom: 0, right: 0 } });
    const to = closeCamera({ x: 300, y: 600, size: 420 }, sideways);
    for (const [part, end] of [
      [0, from],
      [1, to],
    ] as const) {
      const at = cameraBetween(from, to, part, sideways).project({ x: 350, y: 620 }, 20);
      expect(at.x).toBeCloseTo(end.project({ x: 350, y: 620 }, 20).x, 6);
      expect(at.y).toBeCloseTo(end.project({ x: 350, y: 620 }, 20).y, 6);
    }
  });
});

describe("the closer camera", () => {
  const focus = { x: 300, y: 600, size: 420 };

  it("looks at the middle of what it follows, square-on", () => {
    for (const view of VIEWS) {
      const { project } = closeCamera(focus, view);
      const middle = project(focus);
      expect(middle.x).toBeCloseTo(view.width / 2, 6);
      expect(middle.y).toBeCloseTo(view.height / 2, 6);
      expect(project({ x: 200, y: 600 }).y).toBeCloseTo(project({ x: 400, y: 600 }).y, 6);
    }
  });

  it("holds both robots of a fight, whichever way they are apart and whatever shape the view is", () => {
    for (const view of VIEWS) {
      for (const [dx, dy] of [
        [80, 0],
        [0, 80],
        [80, 80],
        [250, 0],
        [0, 250],
        [250, 250],
        [500, 0],
        [0, 500],
      ] as const) {
        const { project } = closeCamera(between({ x: 500 - dx, y: 500 - dy }, { x: 500 + dx, y: 500 + dy }), view);
        for (const side of [-1, 1])
          for (const height of [0, ROBOT_HEIGHT]) {
            const at = project({ x: 500 + side * dx, y: 500 + side * dy }, height);
            const where = `${dx},${dy} at ${view.width}x${view.height}`;
            expect(at.x, where).toBeGreaterThan(0);
            expect(at.x, where).toBeLessThan(view.width);
            expect(at.y, where).toBeGreaterThan(0);
            expect(at.y, where).toBeLessThan(view.height);
          }
      }
    }
  });

  it("draws a followed robot larger than the camera on the whole arena does", () => {
    for (const view of VIEWS) {
      const across = ({ project }: ReturnType<typeof closeCamera>) =>
        project({ x: 320, y: 600 }).x - project({ x: 280, y: 600 }).x;
      const closer = across(closeCamera({ ...focus, size: ROBOT_SIZE }, view));
      expect(closer, `${view.width}x${view.height}`).toBeGreaterThan(1.4 * across(battleCamera(openField, view)));
    }
  });
});

describe("the floor at a point of the view", () => {
  it("is the place seen there, from either camera", () => {
    const view = { width: 900, height: 700 };
    for (const camera of [battleCamera(openField, view), closeCamera({ x: 300, y: 600, size: 420 }, view)]) {
      for (const point of [
        { x: 0, y: 0 },
        { x: 900, y: 700 },
        { x: 200, y: 500 },
      ]) {
        const seen = camera.project(camera.floorAt(point));
        expect(seen.x).toBeCloseTo(point.x, 4);
        expect(seen.y).toBeCloseTo(point.y, 4);
      }
      const place = camera.floorAt(camera.project({ x: 350, y: 620 }));
      expect(place.x).toBeCloseTo(350, 4);
      expect(place.y).toBeCloseTo(620, 4);
    }
  });
});

/** Robots standing still where they are put; the last may be destroyed. */
const standing = (places: { x: number; y: number }[], destroyed = false, robotScale?: number) => {
  const recording: Recording = {
    header: {
      formatVersion: 2,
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
        mines: [],
        replenishment: null,
        draining: false,
        happened: [],
        robots: places.map((place, i) => ({
          ...place,
          heading: 0,
          turretHeading: 0,
          radarHeading: 0,
          speed: 0,
          health: destroyed && i === places.length - 1 ? 0 : 100,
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
        })),
      },
    ],
    result: { ended: "time-limit", ticks: 0, ranking: [], statistics: [] },
    private: [],
  };
  return sceneAt(recording, 0, { ...(robotScale !== undefined && { robotScale }) });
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

  it("is found further out where robots are drawn larger", () => {
    const at = [{ x: 500, y: 500 }];
    expect(pick(standing(at), 541, 500)).toBeNull();
    expect(pick(standing(at, false, PHONE_ROBOT_SCALE), 541, 500)).toBe(0);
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

  it("is found in the closer view too, and never one behind the camera", () => {
    const view = { width: 1000, height: 800 };
    const closer = closeCamera({ x: 500, y: 900, size: 420 }, view);
    const scene = standing([
      { x: 560, y: 880 },
      { x: 500, y: 100 },
      { x: 500, y: 330 },
      { x: 480, y: 250 },
    ]);
    expect(robotAt(scene, closer, closer.project({ x: 560, y: 880 }, 25))).toBe(0);
    for (let x = 0; x <= view.width; x += 20)
      for (let y = 0; y <= view.height; y += 20) expect(robotAt(scene, closer, { x, y }) ?? 0, `at ${x},${y}`).toBe(0);
  });
});
