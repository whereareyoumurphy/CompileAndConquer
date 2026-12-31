import { divide, openField } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { arenaThumbnail } from "./arenaThumbnail.ts";

describe("an arena's thumbnail", () => {
  it("is the arena's own shape, with only its replenishment spots in it where the arena has no walls", () => {
    expect(arenaThumbnail(openField)).toEqual({
      width: 1000,
      height: 1000,
      walls: [],
      spots: [
        { x: 500, y: 500 },
        { x: 250, y: 750 },
        { x: 750, y: 750 },
        { x: 250, y: 250 },
        { x: 750, y: 250 },
      ],
    });
  });

  it("draws each wall and replenishment spot where the arena data puts it, measured down from the top as a picture is", () => {
    // Divide's walls are given from their bottom-left corners: (590, 0) and (590, 500), each 20 × 300, in an arena 800 high.
    expect(arenaThumbnail(divide)).toEqual({
      width: 1200,
      height: 800,
      walls: [
        { x: 590, y: 500, width: 20, height: 300 },
        { x: 590, y: 0, width: 20, height: 300 },
      ],
      spots: [
        { x: 600, y: 400 },
        { x: 200, y: 600 },
        { x: 200, y: 200 },
        { x: 1000, y: 600 },
        { x: 1000, y: 200 },
      ],
    });
  });
});
