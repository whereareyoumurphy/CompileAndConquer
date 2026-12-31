import { describe, expect, it } from "vitest";
import { divide, openField, pillars, type Arena, type Wall } from "./arena.ts";
import { battle } from "./testing.ts";

const idle = "";
const eight = Array.from({ length: 8 }, () => idle);

describe("a battle in Open field", () => {
  it("returns a recording with a header and one frame per tick", () => {
    const recording = battle([idle, idle], 10);

    expect(recording.header.arena).toEqual(openField);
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

  it("are where the robots stand, at rest, unharmed, fully armed and with the turret and the radar aligned with the body, in the first frame", () => {
    const { header, frames } = battle(eight, 0, 3);
    expect(frames[0]!.robots).toEqual(
      header.robots.map(({ x, y, heading }) => ({
        x,
        y,
        heading,
        turretHeading: heading,
        radarHeading: heading,
        speed: 0,
        health: 100,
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
    );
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

/** The distance from a point to the nearest part of a wall, worked out the long way: zero inside it. */
function distanceToWall(point: { x: number; y: number }, wall: Wall): number {
  const nearestX = Math.min(Math.max(point.x, wall.x), wall.x + wall.width);
  const nearestY = Math.min(Math.max(point.y, wall.y), wall.y + wall.height);
  return Math.hypot(point.x - nearestX, point.y - nearestY);
}

describe("start positions in an arena with walls", () => {
  // The block leaves a strip up the left side, with room for four robots, and round the rest a way only just wide
  // enough to start in: chance never finds room there for the other four.
  const ring: Arena = {
    name: "Ring",
    width: 800,
    height: 800,
    walls: [{ x: 200, y: 100, width: 500, height: 600 }],
    replenishmentSpots: [
      { x: 100, y: 100 },
      { x: 100, y: 350 },
      { x: 100, y: 600 },
    ],
  };

  for (const arena of [pillars, divide, ring]) {
    it(`keep 50 from every wall and the boundary, and 200 apart, in ${arena.name}`, () => {
      for (let seed = 1; seed <= 30; seed++) {
        const { header } = battle(eight, 0, seed, arena);
        expect(header.robots).toHaveLength(8);
        for (const a of header.robots) {
          expect(a.x).toBeGreaterThanOrEqual(50);
          expect(a.x).toBeLessThanOrEqual(arena.width - 50);
          expect(a.y).toBeGreaterThanOrEqual(50);
          expect(a.y).toBeLessThanOrEqual(arena.height - 50);
          for (const wall of arena.walls) expect(distanceToWall(a, wall)).toBeGreaterThanOrEqual(50);
          for (const b of header.robots) {
            if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(200);
          }
        }
      }
    });
  }

  it("still change with the seed where there is barely room, and repeat for the same seed", () => {
    const places = (seed: number) => battle(eight, 0, seed, ring).header.robots.map((r) => [r.x, r.y, r.heading]);
    expect(places(1)).toEqual(places(1));
    expect(places(1)).not.toEqual(places(2));
  });
});

describe("an invalid arena", () => {
  it("is refused, with the rules it breaks", () => {
    const slit: Arena = {
      name: "Slit",
      width: 1000,
      height: 1000,
      walls: [{ x: 30, y: 400, width: 100, height: 100 }],
      replenishmentSpots: [],
    };
    expect(() => battle([idle], 10, 1, slit)).toThrow(/Slit.*gap between wall 1 and the boundary/s);
    const tiny: Arena = { name: "Tiny", width: 400, height: 400, walls: [], replenishmentSpots: [] };
    expect(() => battle([idle], 10, 1, tiny)).toThrow(/Tiny.*800 to 1200/s);
  });
});
