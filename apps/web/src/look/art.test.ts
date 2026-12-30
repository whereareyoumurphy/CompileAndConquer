import { Box3, type BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import { HOVER, robotModel } from "./art.ts";
import { ROBOT_HEIGHT, ROBOT_SCALE, WALL_HEIGHT } from "./theme.ts";

const { lower, upper, waist } = robotModel("#5ad7ff");
const boxOf = (geometry: BufferGeometry) =>
  new Box3().setFromBufferAttribute(geometry.getAttribute("position") as never);

describe("the model of a robot", () => {
  it("is as tall, as drawn, as the camera and the name tags take it to be", () => {
    const top = (HOVER + waist + boxOf(upper.solid).max.y) * ROBOT_SCALE;
    expect(top).toBeGreaterThan(ROBOT_HEIGHT - 4);
    expect(top).toBeLessThanOrEqual(ROBOT_HEIGHT);
  });

  it("is about twice as tall as a wall, so that a wall never hides one", () => {
    const top = (HOVER + waist + boxOf(upper.solid).max.y) * ROBOT_SCALE;
    expect(WALL_HEIGHT / top).toBeGreaterThan(0.4);
    expect(WALL_HEIGHT / top).toBeLessThan(0.6);
  });

  it("points its guns the way the upper body faces, which is north before it is turned", () => {
    const { min, max } = boxOf(upper.solid);
    // North, up the arena, is towards -z. The guns reach well out in front and nothing does behind.
    expect(min.z).toBeLessThan(-30);
    expect(max.z).toBeLessThan(20);
  });

  it("has a lower body that hovers over the circle the rules use, which is 20 units", () => {
    const { min, max } = boxOf(lower.solid);
    expect(min.y).toBeGreaterThan(-HOVER);
    for (const reach of [max.x, -min.x, max.z, -min.z]) {
      expect(reach).toBeGreaterThan(14);
      expect(reach).toBeLessThan(22);
    }
  });
});
