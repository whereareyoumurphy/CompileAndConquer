import { describe, expect, it } from "vitest";
import { divide, openField, type Arena } from "./arena.ts";
import { scan, type Look } from "./radar.ts";
import { seededRandom } from "./random.ts";
import { defaultRuleset } from "./ruleset.ts";

/** A scan made from the middle of Open field unless the test says otherwise. */
const look = (heading: number, width: number, from = { x: 500, y: 500 }): Look => ({ ...from, heading, width });
const other = (x: number, y: number, name = "Target") => ({ name, x, y, shieldUp: false });
const scanFor = (l: Look, others: ReturnType<typeof other>[], arena: Arena = openField, seed = 1) =>
  scan(l, others, [], [], null, arena, defaultRuleset, seededRandom(seed));

describe("a scan", () => {
  it("reports a robot in its arc by name, bearing and distance", () => {
    // 300 due east of the scanner: half of maximum range, so half of the maximum error.
    const { robots } = scanFor(look(90, 20), [other(800, 500)]);
    expect(robots).toHaveLength(1);
    expect(robots[0]!.name).toBe("Target");
    expect(Math.abs(robots[0]!.distance - 300)).toBeLessThanOrEqual(300 * 0.025);
    expect(Math.abs(robots[0]!.bearing - 90)).toBeLessThanOrEqual(2.5);
  });

  it("sees a robot whose centre is inside the arc, and not one outside it", () => {
    // A 20° arc looking north reaches 10° either side. At 200 away, 9° off is 31.3 across and 11° off is 38.2.
    const names = (others: ReturnType<typeof other>[]) => scanFor(look(0, 20), others).robots.map((r) => r.name);
    const at = (degrees: number, name: string) =>
      other(500 + 200 * Math.sin((degrees * Math.PI) / 180), 500 + 200 * Math.cos((degrees * Math.PI) / 180), name);
    expect(
      names([
        at(9, "inside right"),
        at(11, "outside right"),
        at(-9, "inside left"),
        at(-11, "outside left"),
        at(180, "behind"),
      ]).sort(),
    ).toEqual(["inside left", "inside right"]);
  });

  it("measures the arc across north without a seam", () => {
    const names = scanFor(look(355, 20), [
      other(500 + 30, 500 + 400, "east of north"),
      other(500 - 100, 500 + 400, "west of north"),
    ]).robots.map((r) => r.name);
    // 30 across at 400 up is 4.3° east of north: 9.3° from the centre line. 100 across is 14° west: 9° from it.
    expect(names.sort()).toEqual(["east of north", "west of north"]);
  });

  it("reaches 600 units and no further", () => {
    const names = scanFor(look(90, 10, { x: 100, y: 500 }), [
      other(695, 500, "in range"),
      other(705, 500, "out of range"),
    ]).robots.map((r) => r.name);
    expect(names).toEqual(["in range"]);
  });

  it("is blocked by a wall between the two robots", () => {
    // Divide's lower wall stands at x 590 to 610, from the bottom up to y 300; the gap runs from 300 to 500.
    const across = (y: number) => scanFor(look(90, 10, { x: 400, y }), [other(800, y)], divide).robots;
    expect(across(200)).toHaveLength(0);
    expect(across(400)).toHaveLength(1);
    // A wall beyond the robot hides nothing.
    expect(scanFor(look(90, 10, { x: 300, y: 200 }), [other(500, 200)], divide).robots).toHaveLength(1);
    // Nor does one that is inside the arc but off the line between the two.
    expect(scanFor(look(90, 45, { x: 400, y: 320 }), [other(800, 320)], divide).robots).toHaveLength(1);
  });

  it("reports the distance to the nearest wall or boundary on its centre line", () => {
    // Looking east across Divide from x 400: the lower wall's face is at 590, and through the gap the boundary is at 1200.
    expect(scanFor(look(90, 10, { x: 400, y: 200 }), [], divide)).toMatchObject({ wallSeen: true, wallDistance: 190 });
    expect(scanFor(look(90, 10, { x: 700, y: 400 }), [], divide)).toMatchObject({ wallSeen: true, wallDistance: 500 });
    // The boundary in each direction from (300, 200) in Open field.
    expect(scanFor(look(0, 10, { x: 300, y: 200 }), [])).toMatchObject({ wallSeen: false });
    expect(scanFor(look(180, 10, { x: 300, y: 200 }), [])).toMatchObject({ wallSeen: true, wallDistance: 200 });
    expect(scanFor(look(270, 10, { x: 300, y: 200 }), [])).toMatchObject({ wallSeen: true, wallDistance: 300 });
    // On a slant: north-east from (800, 800), the boundary is 200 away on each axis.
    expect(scanFor(look(45, 10, { x: 800, y: 800 }), []).wallDistance).toBeCloseTo(200 * Math.SQRT2, 9);
    // Only the centre line counts: a wall elsewhere in the arc is not reported.
    expect(scanFor(look(90, 45, { x: 400, y: 320 }), [], divide).wallSeen).toBe(false);
  });

  it("sees no wall beyond its range, and then gives the range as the distance", () => {
    expect(scanFor(look(90, 10, { x: 100, y: 500 }), [])).toMatchObject({ wallSeen: false, wallDistance: 600 });
    expect(scanFor(look(90, 10, { x: 400, y: 500 }), [])).toMatchObject({ wallSeen: true, wallDistance: 600 });
  });

  it("lists robots nearest first", () => {
    const names = scanFor(look(90, 30, { x: 100, y: 500 }), [
      other(600, 520, "far"),
      other(250, 490, "near"),
      other(400, 500, "middle"),
    ]).robots.map((r) => r.name);
    expect(names).toEqual(["near", "middle", "far"]);
  });
});

/** The compass heading and distance from one point to another, worked out the long way. */
const truth = (from: { x: number; y: number }, to: { x: number; y: number }) => ({
  bearing: (Math.atan2(to.x - from.x, to.y - from.y) * 180) / Math.PI,
  distance: Math.hypot(to.x - from.x, to.y - from.y),
});

describe("radar error", () => {
  const from = { x: 100, y: 500 };
  /** The errors of many scans of a robot `distance` away to the east, each from a different seed. */
  const errors = (distance: number, width: number) =>
    Array.from({ length: 400 }, (_, seed) => {
      const [contact] = scanFor(look(90, width, from), [other(from.x + distance, 500)], openField, seed).robots;
      return { distance: contact!.distance - distance, bearing: contact!.bearing - 90 };
    });
  const largest = (values: number[]) => Math.max(...values.map(Math.abs));

  it("is identical for the same seed and differs between seeds", () => {
    const crowd = [other(600, 520, "a"), other(250, 490, "b"), other(400, 500, "c")];
    const once = scanFor(look(90, 30, from), crowd, openField, 7);
    expect(scanFor(look(90, 30, from), crowd, openField, 7)).toEqual(once);
    expect(scanFor(look(90, 30, from), crowd, openField, 8)).not.toEqual(once);
  });

  it("is not the same for every robot in one scan", () => {
    const { robots } = scanFor(look(90, 30, from), [other(400, 500, "a"), other(400, 500.001, "b")]);
    expect(robots[0]!.distance).not.toBeCloseTo(robots[1]!.distance, 2);
  });

  it("is up to 5% on distance at maximum range", () => {
    const worst = largest(errors(600, 20).map((e) => e.distance));
    expect(worst).toBeLessThanOrEqual(30);
    // Across 400 scans the error comes close to its limit, in both directions.
    expect(worst).toBeGreaterThan(27);
    expect(Math.min(...errors(600, 20).map((e) => e.distance))).toBeLessThan(-27);
  });

  it("is up to a quarter of the arc width on bearing at maximum range", () => {
    for (const width of [1, 20, 45]) {
      const worst = largest(errors(600, width).map((e) => e.bearing));
      expect(worst).toBeLessThanOrEqual(width / 4);
      expect(worst).toBeGreaterThan((width / 4) * 0.9);
    }
  });

  it("grows with distance and is nothing at point-blank", () => {
    // At half range, half the error at most: 2.5% of 300, and an eighth of the arc.
    const half = errors(300, 20);
    expect(largest(half.map((e) => e.distance))).toBeLessThanOrEqual(7.5);
    expect(largest(half.map((e) => e.distance))).toBeGreaterThan(6.5);
    expect(largest(half.map((e) => e.bearing))).toBeLessThanOrEqual(2.5);
    expect(largest(half.map((e) => e.bearing))).toBeGreaterThan(2.2);
    // Two robots touching are 40 apart: under a fifteenth of the range.
    const close = errors(40, 20);
    expect(largest(close.map((e) => e.distance))).toBeLessThan(0.14);
    expect(largest(close.map((e) => e.bearing))).toBeLessThan(0.34);
  });

  it("does not decide what is seen: a robot just inside the arc is seen whatever its reported bearing", () => {
    const edge = truth(from, { x: 695, y: 500 + 51 });
    expect(edge.bearing).toBeGreaterThan(85.05);
    for (let seed = 0; seed < 50; seed++) {
      expect(scanFor(look(90, 10, from), [other(695, 551)], openField, seed).robots).toHaveLength(1);
    }
  });
});
