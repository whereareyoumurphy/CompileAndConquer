import { describe, expect, it } from "vitest";
import { battleCamera, closeCamera } from "./battleCamera.ts";
import { ROBOT_HEIGHT, ROBOT_SCALE, robotHeight } from "./look/theme.ts";
import { nameTags, type NameTag } from "./nameTags.ts";
import type { Scene, SceneRobot } from "./scene.ts";

const robot = (name: string, x: number, y: number, rest: Partial<SceneRobot> = {}): SceneRobot => ({
  name,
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
const sceneOf = (...robots: SceneRobot[]): Scene => ({
  arena: { width: 1000, height: 1000, walls: [], replenishmentSpots: [] },
  robotRadius: 20,
  robotScale: ROBOT_SCALE,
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
const camera = battleCamera({ width: 1000, height: 1000 }, view);
/** Every letter is 7 pixels wide. */
const widthOf = (text: string) => text.length * 7;
const tagsOf = (scene: Scene, within = view, seen = camera) =>
  nameTags(scene, { startHealth: 100, startEnergy: 100 }, seen, within, widthOf);

const overlap = (a: NameTag, b: NameTag) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe("the name tags over a battle", () => {
  it("hold each robot's number, name and share of its health and energy", () => {
    const tags = tagsOf(
      sceneOf(robot("Hunter", 200, 200), robot("Spinner", 700, 600, { health: 35, energy: 12.5, selected: true })),
    );
    expect(tags.sort((a, b) => a.robot - b.robot)).toMatchObject([
      { robot: 0, number: "1", name: "Hunter", health: 1, energy: 1, selected: false },
      { robot: 1, number: "2", name: "Spinner", health: 0.35, energy: 0.125, selected: true },
    ]);
  });

  it("stand centred over their robots' heads, wide enough for the name", () => {
    const [tag] = tagsOf(sceneOf(robot("A robot with a long name", 400, 500)));
    const head = camera.project({ x: 400, y: 500 }, ROBOT_HEIGHT);
    expect(tag!.x + tag!.width / 2).toBeCloseTo(head.x, 6);
    expect(tag!.y + tag!.height).toBeLessThanOrEqual(head.y);
    expect(tag!.y + tag!.height).toBeGreaterThan(head.y - 12);
    expect(tag!.width).toBeGreaterThan(widthOf("A robot with a long name") + widthOf("1"));
  });

  it("name only the chosen robot where there is little room, and number the rest", () => {
    const tags = nameTags(
      sceneOf(robot("Hunter", 200, 200), robot("Spinner", 700, 600, { selected: true })),
      { startHealth: 100, startEnergy: 100 },
      camera,
      view,
      widthOf,
      true,
    ).sort((a, b) => a.robot - b.robot);
    expect(tags).toMatchObject([
      { number: "1", name: "" },
      { number: "2", name: "Spinner" },
    ]);
    expect(tags[0]!.width).toBeGreaterThan(widthOf("1"));
    expect(tags[0]!.width).toBeLessThan(tags[1]!.width / 1.5);
    const head = camera.project({ x: 200, y: 200 }, ROBOT_HEIGHT);
    expect(tags[0]!.x + tags[0]!.width / 2).toBeCloseTo(head.x, 6);
  });

  it("stand clear of the heads of robots drawn larger", () => {
    const [tag] = tagsOf({ ...sceneOf(robot("Hunter", 400, 500)), robotScale: 1.5 });
    expect(tag!.y + tag!.height).toBeLessThanOrEqual(camera.project({ x: 400, y: 500 }, robotHeight(1.5)).y);
  });

  it("are not there for a destroyed robot", () => {
    const tags = tagsOf(sceneOf(robot("Hunter", 200, 200, { destroyed: true, health: 0 }), robot("Spinner", 700, 600)));
    expect(tags.map((tag) => tag.name)).toEqual(["Spinner"]);
  });

  it("are not there for a robot out of view, before, beside or behind the camera", () => {
    const seen = closeCamera({ x: 500, y: 700, size: 420 }, view);
    const names = tagsOf(
      sceneOf(
        robot("Seen", 560, 720),
        robot("Left", 50, 700),
        robot("Right", 960, 700),
        robot("Beyond", 500, 1200),
        robot("Near", 500, 380),
        robot("Behind", 500, 40),
      ),
      view,
      seen,
    ).map((tag) => tag.name);
    expect(names).toEqual(["Seen"]);
  });

  it("never cover each other, and stay in view, however the robots crowd", () => {
    const small = { width: 363, height: 420 };
    const seen = battleCamera({ width: 1000, height: 1000 }, small);
    for (const [x, y] of [
      [500, 500],
      [30, 970],
      [970, 970],
      [30, 30],
    ] as const) {
      const crowd = Array.from({ length: 8 }, (_, i) => robot(`Wall-hugger ${i}`, x + (i % 3) * 10, y - (i >> 1) * 10));
      const tags = tagsOf(sceneOf(...crowd), small, seen);
      expect(tags).toHaveLength(8);
      tags.forEach((tag, i) => {
        expect(tag.x).toBeGreaterThanOrEqual(0);
        expect(tag.x + tag.width).toBeLessThanOrEqual(small.width);
        expect(tag.y).toBeGreaterThanOrEqual(0);
        expect(tag.y + tag.height).toBeLessThanOrEqual(small.height);
        for (const other of tags.slice(i + 1)) expect(overlap(tag, other), `${tag.name}, ${other.name}`).toBe(false);
      });
    }
  });
});
