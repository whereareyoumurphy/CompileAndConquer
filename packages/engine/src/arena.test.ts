import { describe, expect, it } from "vitest";
import { divide, openField, pillars, systemArenas, validateArena, type Arena } from "./index.ts";

/** The rules an arena breaks, by name. */
const broken = (arena: Arena) => validateArena(arena).map((problem) => problem.rule);

describe("the system arenas", () => {
  it("are Open field, Pillars and Divide, with the sizes and walls agreed", () => {
    expect(openField).toEqual({ name: "Open field", width: 1000, height: 1000, walls: [] });
    expect(pillars).toEqual({
      name: "Pillars",
      width: 1000,
      height: 1000,
      walls: [
        { x: 250, y: 250, width: 100, height: 100 },
        { x: 650, y: 250, width: 100, height: 100 },
        { x: 250, y: 650, width: 100, height: 100 },
        { x: 650, y: 650, width: 100, height: 100 },
      ],
    });
    expect(divide).toEqual({
      name: "Divide",
      width: 1200,
      height: 800,
      walls: [
        { x: 590, y: 0, width: 20, height: 300 },
        { x: 590, y: 500, width: 20, height: 300 },
      ],
    });
    expect(systemArenas).toEqual([openField, pillars, divide]);
  });

  it("all pass the validity rules", () => {
    for (const arena of systemArenas) expect(validateArena(arena), arena.name).toEqual([]);
  });
});

/** A plain 1000 × 1000 arena with the given walls, each written [x, y, width, height]. */
const arena = (walls: [number, number, number, number][] = [], width = 1000, height = 1000): Arena => ({
  name: "Test",
  width,
  height,
  walls: walls.map(([x, y, w, h]) => ({ x, y, width: w, height: h })),
});

describe("an arena is refused when", () => {
  it("a side is shorter than 800 or longer than 1200", () => {
    expect(broken(arena([], 800, 1200))).toEqual([]);
    expect(broken(arena([], 799, 1000))).toEqual(["size"]);
    expect(broken(arena([], 1000, 1201))).toEqual(["size"]);
  });

  it("any measurement is not a whole number of units", () => {
    expect(broken(arena([], 1000.5, 1000))).toEqual(["whole-units"]);
    expect(broken(arena([[100.5, 100, 50, 50]]))).toEqual(["whole-units"]);
    expect(broken(arena([[100, 100, 50, 50.25]]))).toEqual(["whole-units"]);
    expect(broken(arena([[100, NaN, 50, 50]]))).toEqual(["whole-units"]);
  });

  it("a wall does not lie inside it", () => {
    expect(broken(arena([[0, 0, 100, 100]]))).toEqual([]);
    expect(broken(arena([[900, 900, 100, 100]]))).toEqual([]);
    expect(broken(arena([[-10, 100, 100, 100]]))).toEqual(["wall-outside"]);
    expect(broken(arena([[950, 100, 100, 100]]))).toEqual(["wall-outside"]);
    expect(broken(arena([[100, 950, 100, 100]]))).toEqual(["wall-outside"]);
  });

  it("a wall is less than 20 thick", () => {
    expect(broken(arena([[100, 100, 20, 300]]))).toEqual([]);
    expect(broken(arena([[100, 100, 19, 300]]))).toEqual(["wall-too-thin"]);
    expect(broken(arena([[100, 100, 300, 10]]))).toEqual(["wall-too-thin"]);
    expect(broken(arena([[100, 100, 0, 300]]))).toEqual(["wall-too-thin"]);
    expect(broken(arena([[100, 100, -50, 300]]))).toEqual(["wall-too-thin"]);
  });

  it("a gap between a wall and the boundary is open but less than 60 wide", () => {
    expect(broken(arena([[60, 400, 100, 100]]))).toEqual([]);
    expect(broken(arena([[59, 400, 100, 100]]))).toEqual(["gap-too-narrow"]);
    expect(broken(arena([[400, 850, 100, 100]]))).toEqual(["gap-too-narrow"]);
    // Closed completely is fine.
    expect(broken(arena([[0, 400, 100, 100]]))).toEqual([]);
    expect(broken(arena([[400, 900, 100, 100]]))).toEqual([]);
  });

  it("a gap between two walls is open but less than 60 wide", () => {
    expect(
      broken(
        arena([
          [200, 400, 100, 100],
          [360, 400, 100, 100],
        ]),
      ),
    ).toEqual([]);
    expect(
      broken(
        arena([
          [200, 400, 100, 100],
          [359, 400, 100, 100],
        ]),
      ),
    ).toEqual(["gap-too-narrow"]);
    expect(
      broken(
        arena([
          [400, 200, 100, 100],
          [400, 340, 100, 100],
        ]),
      ),
    ).toEqual(["gap-too-narrow"]);
    // Corner to corner: 40 across and 40 up is a gap of about 57.
    expect(
      broken(
        arena([
          [200, 200, 100, 100],
          [340, 340, 100, 100],
        ]),
      ),
    ).toEqual(["gap-too-narrow"]);
    expect(
      broken(
        arena([
          [200, 200, 100, 100],
          [345, 345, 100, 100],
        ]),
      ),
    ).toEqual([]);
    // Walls that touch or overlap leave no gap at all.
    expect(
      broken(
        arena([
          [200, 400, 100, 100],
          [300, 400, 100, 100],
        ]),
      ),
    ).toEqual([]);
    expect(
      broken(
        arena([
          [200, 400, 100, 100],
          [250, 450, 100, 100],
        ]),
      ),
    ).toEqual([]);
  });

  it("a wall cuts the floor in two", () => {
    expect(broken(arena([[0, 490, 1000, 20]]))).toEqual(["floor-divided"]);
    expect(broken(arena([[490, 0, 20, 1000]]))).toEqual(["floor-divided"]);
    // The same wall with a doorway in it is fine.
    expect(
      broken(
        arena([
          [0, 490, 400, 20],
          [500, 490, 500, 20],
        ]),
      ),
    ).toEqual([]);
  });

  it("walls seal off a room", () => {
    const box: [number, number, number, number][] = [
      [300, 300, 400, 20],
      [300, 680, 400, 20],
      [300, 320, 20, 360],
    ];
    expect(broken(arena([...box, [680, 320, 20, 360]]))).toEqual(["floor-divided"]);
    // Leave a doorway in the last side and the room is part of the floor again.
    expect(broken(arena([...box, [680, 320, 20, 130], [680, 550, 20, 130]]))).toEqual([]);
  });

  it("two parts of the floor meet only at a point", () => {
    // Two blocks touching corner to corner leave no way through between the other two quarters.
    expect(
      broken(
        arena([
          [0, 0, 500, 500],
          [500, 500, 500, 500],
        ]),
      ),
    ).toEqual(["floor-divided"]);
  });

  it("there is not room for eight starting positions", () => {
    // A block leaving a corridor 60 wide all round: nowhere is 50 clear of both the wall and the boundary.
    expect(broken(arena([[60, 60, 680, 680]], 800, 800))).toEqual(["no-room-to-start"]);
    // A block leaving one strip along the top: room for four robots 200 apart, not eight.
    expect(broken(arena([[60, 60, 680, 620]], 800, 800))).toEqual(["no-room-to-start"]);
    // A corridor 100 wide all round has room: the corners and the middle of each side.
    expect(broken(arena([[100, 100, 600, 600]], 800, 800))).toEqual([]);
  });

  it("names every rule broken, each with a message in plain words", () => {
    const problems = validateArena(
      arena(
        [
          [-10, 100, 10, 300],
          [500, 500, 100, 100],
        ],
        700,
        1000,
      ),
    );
    expect(problems.map((p) => p.rule)).toEqual(["size", "wall-outside", "wall-too-thin"]);
    for (const problem of problems) expect(problem.message.length).toBeGreaterThan(10);
  });
});
