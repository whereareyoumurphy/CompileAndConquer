import { divide, openField } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { arenaThumbnail } from "./arenaThumbnail.ts";

describe("an arena's thumbnail", () => {
  it("is the arena's own shape, with nothing in it where the arena has no walls", () => {
    expect(arenaThumbnail(openField)).toEqual({ width: 1000, height: 1000, walls: [] });
  });

  it("draws each wall where the arena data puts it, measured down from the top as a picture is", () => {
    // Divide's walls are given from their bottom-left corners: (590, 0) and (590, 500), each 20 × 300, in an arena 800 high.
    expect(arenaThumbnail(divide)).toEqual({
      width: 1200,
      height: 800,
      walls: [
        { x: 590, y: 500, width: 20, height: 300 },
        { x: 590, y: 0, width: 20, height: 300 },
      ],
    });
  });
});
