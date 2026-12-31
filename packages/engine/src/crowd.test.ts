import { describe, expect, it } from "vitest";
import { divide, openField, pillars, type Arena } from "./arena.ts";
import { headingOf } from "./maths.ts";
import { startMovement, type Movable } from "./movement.ts";
import { seededRandom } from "./random.ts";
import { defaultRuleset } from "./ruleset.ts";

// A battle hands out starting positions by a robot's place in the list, so the same fight cannot be
// listed in another order there. Here the same crowd is moved in one order and in another.

const ROBOTS = 8;
const RADIUS = 20;
const HAIR = 1e-6;

/** Eight robots pressing towards one moving point, so that they pile up, each turning aside now and then. */
function crowd(arena: Arena, seed: number, ticks: number, order: number[]) {
  const robots: Movable[] = Array.from({ length: ROBOTS }, (_, i) => ({
    state: { x: 60 + (i % 4) * 100, y: 60 + Math.floor(i / 4) * 100, heading: 0, speed: 0 },
    effort: 0,
  }));
  const bodies = robots.map(({ state }) => state);
  const randoms = bodies.map((_, i) => seededRandom(seed * 100 + i));
  const astray = bodies.map(() => 0);
  const goal = seededRandom(seed);
  let [goalX, goalY] = [500, 400];
  const move = startMovement(arena, defaultRuleset);
  const history: { bodies: Movable["state"][]; collisions: string[] }[] = [];
  for (let tick = 0; tick < ticks; tick++) {
    if (tick % 100 === 99) [goalX, goalY] = [goal() * arena.width, goal() * arena.height];
    bodies.forEach((body, i) => {
      const random = randoms[i]!;
      if (random() < 0.02) astray[i] = random() * 180 - 90;
      body.heading = (((headingOf(goalX - body.x, goalY - body.y) + astray[i]!) % 360) + 360) % 360;
      body.speed = Math.min(6, body.speed + 0.5);
      robots[i]!.effort = Math.min(6, robots[i]!.effort + 0.5);
    });
    const collisions = move(order.map((i) => robots[i]!)).map(
      ({ robot, with: kind, other, bearing }) =>
        `${order[robot]} ${kind} ${other === undefined ? "" : order[other]} ${bearing}`,
    );
    history.push({ bodies: bodies.map((body) => ({ ...body })), collisions: collisions.sort() });
  }
  return history;
}

const LISTED = Array.from({ length: ROBOTS }, (_, i) => i);

describe("a crowd of robots", () => {
  for (const arena of [openField, pillars, divide]) {
    it(`moves exactly the same whatever order it is listed in, in ${arena.name}`, () => {
      for (const seed of [1, 2, 3]) {
        const first = crowd(arena, seed, 1000, LISTED);
        expect(first.flatMap((tick) => tick.collisions).length).toBeGreaterThan(50);
        for (const order of [
          [7, 6, 5, 4, 3, 2, 1, 0],
          [3, 0, 7, 5, 1, 6, 2, 4],
        ])
          expect(crowd(arena, seed, 1000, order)).toEqual(first);
      }
    });

    it(`never overlaps itself, a wall or the boundary, in ${arena.name}`, () => {
      let least = Infinity;
      for (const seed of [4, 5, 6]) {
        for (const { bodies } of crowd(arena, seed, 2000, LISTED)) {
          bodies.forEach((a, i) => {
            for (const b of bodies.slice(i + 1)) least = Math.min(least, Math.hypot(a.x - b.x, a.y - b.y) - 2 * RADIUS);
            least = Math.min(
              least,
              a.x - RADIUS,
              a.y - RADIUS,
              arena.width - RADIUS - a.x,
              arena.height - RADIUS - a.y,
            );
            for (const { x, y, width, height } of arena.walls) {
              const dx = a.x - Math.min(Math.max(a.x, x), x + width);
              const dy = a.y - Math.min(Math.max(a.y, y), y + height);
              least = Math.min(least, Math.hypot(dx, dy) - RADIUS);
            }
          });
        }
      }
      expect(least).toBeGreaterThan(-HAIR);
      // And they did touch.
      expect(least).toBeLessThan(HAIR);
    });
  }
});

describe("a robot that was leaning on another", () => {
  const robot = (x: number, y: number, heading: number, speed: number): Movable => ({
    state: { x, y, heading, speed },
    effort: speed,
  });

  it("is not sped up by a third that runs into it from behind once the first has gone", () => {
    const move = startMovement(openField, defaultRuleset);
    const leaning = robot(500, 500, 0, 6);
    const inTheWay = robot(500, 541, 0, 0);
    const behind = robot(500, 457, 0, 6);
    move([leaning, inTheWay]);
    expect(leaning).toMatchObject({ state: { speed: 0 }, effort: 6 });
    // The one in the way is destroyed. The leaning robot has only its real speed to set off from.
    leaning.state.speed = 0.5;
    const collisions = move([leaning, behind]);
    expect(collisions).toHaveLength(2);
    expect(leaning.state.speed).toBe(0.5);
    expect(leaning.effort).toBe(0.5);
  });

  it("does not take its effort over to another robot it then runs into", () => {
    const move = startMovement(openField, defaultRuleset);
    const leaning = robot(500, 500, 0, 6);
    move([leaning, robot(500, 541, 0, 0)]);
    leaning.state.speed = 0.5;
    // This one stands 30° off its path, just out of touch: half of its real 0.5 is left along the surface.
    const angle = Math.PI / 6;
    const { x, y } = leaning.state;
    const next = robot(x + 40.1 * Math.sin(angle), y + 40.1 * Math.cos(angle), 0, 0);
    move([leaning, next]);
    expect(leaning.state.speed).toBeCloseTo(0.125, 2);
    expect(leaning.effort).toBe(0.5);
  });
});
