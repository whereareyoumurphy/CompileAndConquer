import { describe, expect, it } from "vitest";
import { battle } from "./testing.ts";

const idle = "";
const eight = Array.from({ length: 8 }, () => idle);

describe("a battle in Open field", () => {
  it("returns a recording with a header and one frame per tick", () => {
    const recording = battle([idle, idle], 10);

    expect(recording.header.arena).toEqual({ name: "Open field", width: 1000, height: 1000, walls: [] });
    expect(recording.header.seed).toBe(1);
    expect(recording.header.timeLimit).toBe(10);
    expect(recording.header.robots.map((r) => r.name)).toEqual(["Robot 1", "Robot 2"]);
    // The start, then one frame for each of the 10 ticks.
    expect(recording.frames.map((f) => f.tick)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(recording.frames[10]!.robots).toHaveLength(2);
  });
});

describe("start positions", () => {
  it("are at least 200 apart and 50 from the boundary, for eight robots on any seed", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const { header } = battle(eight, 0, seed);
      for (const a of header.robots) {
        expect(a.x).toBeGreaterThanOrEqual(50);
        expect(a.x).toBeLessThanOrEqual(950);
        expect(a.y).toBeGreaterThanOrEqual(50);
        expect(a.y).toBeLessThanOrEqual(950);
        expect(a.heading).toBeGreaterThanOrEqual(0);
        expect(a.heading).toBeLessThan(360);
        for (const b of header.robots) {
          if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(200);
        }
      }
    }
  });

  it("are where the robots stand, at rest, in the first frame", () => {
    const { header, frames } = battle(eight, 0, 3);
    expect(frames[0]!.robots).toEqual(header.robots.map(({ x, y, heading }) => ({ x, y, heading, speed: 0 })));
  });

  it("change with the seed, positions and headings both", () => {
    const start = (seed: number) => battle(eight, 0, seed).header.robots;
    const a = start(1);
    const b = start(2);
    expect(a.map((r) => [r.x, r.y])).not.toEqual(b.map((r) => [r.x, r.y]));
    expect(a.map((r) => r.heading)).not.toEqual(b.map((r) => r.heading));
    expect(new Set(a.map((r) => r.heading)).size).toBeGreaterThan(1);
  });
});
