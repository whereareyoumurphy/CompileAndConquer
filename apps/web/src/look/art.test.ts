import { Box3, type BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import { HOVER, robotModel, type Model } from "./art.ts";
import { ROBOT_HEIGHT, ROBOT_SCALE, WALL_HEIGHT } from "./theme.ts";

const { body, turret, waist } = robotModel("#5ad7ff", "none");
const boxOf = (geometry: BufferGeometry) =>
  new Box3().setFromBufferAttribute(geometry.getAttribute("position") as never);

describe("the model of a robot", () => {
  it("is as tall, as drawn, as the camera and the name tags take it to be", () => {
    const top = (HOVER + waist + boxOf(turret.solid).max.y) * ROBOT_SCALE;
    expect(top).toBeGreaterThan(ROBOT_HEIGHT - 4);
    expect(top).toBeLessThanOrEqual(ROBOT_HEIGHT);
  });

  it("is about twice as tall as a wall, so that a wall never hides one", () => {
    const top = (HOVER + waist + boxOf(turret.solid).max.y) * ROBOT_SCALE;
    expect(WALL_HEIGHT / top).toBeGreaterThan(0.4);
    expect(WALL_HEIGHT / top).toBeLessThan(0.6);
  });

  it("points its guns the way its turret faces, which is north before it is turned", () => {
    const { min, max } = boxOf(turret.solid);
    // North, up the arena, is towards -z. The guns reach well out in front and nothing does behind.
    expect(min.z).toBeLessThan(-30);
    expect(max.z).toBeLessThan(20);
  });

  it("has a body that hovers over the circle the rules use, which is 20 units", () => {
    const { min, max } = boxOf(body.solid);
    expect(min.y).toBeGreaterThan(-HOVER);
    for (const reach of [max.x, -min.x, max.z, -min.z]) {
      expect(reach).toBeGreaterThan(14);
      expect(reach).toBeLessThan(22);
    }
  });
});

describe("the model of a damaged robot", () => {
  /** How bright a model is, all its corners taken together. */
  const brightness = ({ solid }: Model) => {
    const parts = Array.from(solid.getAttribute("color").array);
    return parts.reduce((sum, part) => sum + part, 0) / parts.length;
  };
  const [whole, scorched, torn] = (["none", "scorched", "torn"] as const).map((wear) => robotModel("#5ad7ff", wear));

  it("is darker the more it is hurt", () => {
    for (const part of ["body", "turret"] as const) {
      expect(brightness(scorched![part])).toBeLessThan(brightness(whole![part]) * 0.9);
      expect(brightness(torn![part])).toBeLessThan(brightness(scorched![part]) * 0.9);
    }
  });

  it("has every part it started with while it is only scorched", () => {
    const corners = ({ solid }: Model) => Array.from(solid.getAttribute("position").array);
    // The burns are added; nothing that was there is gone.
    for (const part of ["body", "turret"] as const) {
      const now = new Set(corners(scorched![part]).map((at, i) => `${i % 3}:${at}`));
      expect(corners(whole![part]).filter((at, i) => !now.has(`${i % 3}:${at}`))).toEqual([]);
    }
  });

  it("has lost a shoulder's armour when it is torn, and none of it before", () => {
    const [left, right] = [
      (model: typeof whole) => -boxOf(model!.turret.solid).min.x,
      (model: typeof whole) => boxOf(model!.turret.solid).max.x,
    ];
    expect(left(scorched)).toBeCloseTo(left(whole), 6);
    expect(left(torn)).toBeLessThan(left(whole) - 4);
    expect(right(torn)).toBeCloseTo(right(whole), 6);
  });

  it("keeps the guns that show where its turret points", () => {
    for (const model of [scorched, torn])
      expect(boxOf(model!.turret.solid).min.z).toBeCloseTo(boxOf(whole!.turret.solid).min.z, 6);
  });
});
