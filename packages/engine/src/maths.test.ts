import { describe, expect, it } from "vitest";
import { cosDegrees, distance, headingOf, sinDegrees } from "./maths.ts";

describe("the engine's own trigonometry", () => {
  it("is exact on the compass points", () => {
    expect([0, 90, 180, 270, 360, -90, 720 + 90].map(sinDegrees)).toEqual([0, 1, 0, -1, 0, -1, 1]);
    expect([0, 90, 180, 270, 360, -90, 720 + 180].map(cosDegrees)).toEqual([1, 0, -1, 0, 1, 0, -1]);
  });

  it("knows the angles of a set square", () => {
    expect(sinDegrees(30)).toBeCloseTo(0.5, 15);
    expect(cosDegrees(60)).toBeCloseTo(0.5, 15);
    expect(sinDegrees(45)).toBeCloseTo(Math.SQRT1_2, 15);
    expect(cosDegrees(45)).toBeCloseTo(Math.SQRT1_2, 15);
    expect(sinDegrees(210)).toBeCloseTo(-0.5, 15);
    expect(cosDegrees(120)).toBeCloseTo(-0.5, 15);
  });

  it("agrees with the usual sine and cosine to the fifteenth decimal place", () => {
    let worst = 0;
    for (let i = -20000; i <= 30000; i++) {
      const degrees = i * 0.0371 + (i % 7) * 1e-9;
      // The usual functions are given the angle within one turn: converting a large angle to radians loses digits of its own.
      const radians = ((degrees % 360) * Math.PI) / 180;
      worst = Math.max(
        worst,
        Math.abs(sinDegrees(degrees) - Math.sin(radians)),
        Math.abs(cosDegrees(degrees) - Math.cos(radians)),
      );
    }
    expect(worst).toBeLessThan(2e-15);
  });

  it("keeps a heading's sine and cosine on the unit circle", () => {
    for (const degrees of [0.1, 12.5, 44.999, 45.001, 89.9, 137.2, 251.75, 359.99]) {
      expect(sinDegrees(degrees) ** 2 + cosDegrees(degrees) ** 2).toBeCloseTo(1, 15);
    }
  });
});

describe("the compass heading of a direction", () => {
  it("is exact along the axes and diagonals, clockwise from up, in (-180, 180]", () => {
    expect(headingOf(0, 1)).toBe(0);
    expect(headingOf(5, 5)).toBe(45);
    expect(headingOf(3, 0)).toBe(90);
    expect(headingOf(2, -2)).toBe(135);
    expect(headingOf(0, -7)).toBe(180);
    expect(headingOf(-2, -2)).toBe(-135);
    expect(headingOf(-3, 0)).toBe(-90);
    expect(headingOf(-1, 1)).toBe(-45);
  });

  it("is zero for no direction at all", () => {
    expect(headingOf(0, 0)).toBe(0);
  });

  it("agrees with the usual arctangent to a million-millionth of a degree", () => {
    let worst = 0;
    for (let i = 0; i < 40000; i++) {
      const dx = Math.sin(i * 12.9898) * 1000;
      const dy = Math.cos(i * 78.233) * (i % 3 === 0 ? 1 : 1000);
      worst = Math.max(worst, Math.abs(headingOf(dx, dy) - (Math.atan2(dx, dy) * 180) / Math.PI));
    }
    expect(worst).toBeLessThan(1e-12);
  });

  it("turns back into the direction it came from", () => {
    for (const degrees of [1, 22.5, 44, 46, 89, 91, 150, 179]) {
      expect(headingOf(sinDegrees(degrees), cosDegrees(degrees))).toBeCloseTo(degrees, 12);
      expect(headingOf(sinDegrees(-degrees), cosDegrees(-degrees))).toBeCloseTo(-degrees, 12);
    }
  });
});

describe("the distance along a direction", () => {
  it("is the length of its diagonal", () => {
    expect(distance(3, 4)).toBe(5);
    expect(distance(-5, 12)).toBe(13);
    expect(distance(0, 0)).toBe(0);
    expect(distance(1, 1)).toBe(Math.SQRT2);
  });
});
