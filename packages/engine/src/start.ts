import { distance } from "./maths.ts";
import type { Arena, Wall } from "./arena.ts";
import type { Random } from "./random.ts";
import type { Ruleset } from "./ruleset.ts";

export interface Point {
  x: number;
  y: number;
}

export interface StartPosition extends Point {
  heading: number;
}

/** Random placement is tried this many times over before falling back on a search. */
const RANDOM_ROUNDS = 20;
const ATTEMPTS_PER_ROBOT = 200;
/** The spacing of the points searched when looking for room methodically. */
const SEARCH_STEP = 10;

/** The distance from a point to the nearest part of a wall; zero inside it. */
export function distanceToWall(point: Point, wall: Wall): number {
  const dx = Math.max(wall.x - point.x, 0, point.x - (wall.x + wall.width));
  const dy = Math.max(wall.y - point.y, 0, point.y - (wall.y + wall.height));
  return distance(dx, dy);
}

/** Whether a robot may start here: far enough from the boundary and from every wall. */
function clearToStart(point: Point, arena: Arena, rules: Ruleset): boolean {
  const clearance = rules.startClearance;
  return (
    point.x >= clearance &&
    point.y >= clearance &&
    point.x <= arena.width - clearance &&
    point.y <= arena.height - clearance &&
    arena.walls.every((wall) => distanceToWall(point, wall) >= clearance)
  );
}

/** Takes points in order, keeping each one that is far enough from those already kept. */
function spacedOut<P extends Point>(points: Iterable<P>, count: number, rules: Ruleset): P[] {
  const kept: P[] = [];
  for (const point of points) {
    if (kept.length === count) break;
    if (kept.every((k) => distance(k.x - point.x, k.y - point.y) >= rules.startSeparation)) kept.push(point);
  }
  return kept;
}

/**
 * A methodical search for starting positions: a fixed lattice of points, taken in order.
 * This is what "room for eight starting positions" means when an arena is judged.
 */
export function findStartRoom(count: number, arena: Arena, rules: Ruleset): Point[] {
  const lattice: Point[] = [];
  for (let y = rules.startClearance; y <= arena.height - rules.startClearance; y += SEARCH_STEP) {
    for (let x = rules.startClearance; x <= arena.width - rules.startClearance; x += SEARCH_STEP) {
      if (clearToStart({ x, y }, arena, rules)) lattice.push({ x, y });
    }
  }
  return spacedOut(lattice, count, rules);
}

/** Seeded starting positions, spaced out from each other, the boundary and every wall. */
export function startPositions(count: number, arena: Arena, rules: Ruleset, random: Random): StartPosition[] {
  const margin = rules.startClearance;
  let placed: Point[] = [];
  // A crowded layout can leave no room for the last robots; start over rather than loop on it.
  for (let round = 0; round < RANDOM_ROUNDS && placed.length < count; round++) {
    placed = spacedOut(
      (function* () {
        for (let attempt = 0; attempt < count * ATTEMPTS_PER_ROBOT; attempt++) {
          const point = {
            x: margin + random() * (arena.width - 2 * margin),
            y: margin + random() * (arena.height - 2 * margin),
          };
          if (clearToStart(point, arena, rules)) yield point;
        }
      })(),
      count,
      rules,
    );
  }
  // An arena with barely enough room may never be filled by chance. The methodical search
  // found room when the arena was accepted; deal those positions out in a seeded order.
  if (placed.length < count) {
    placed = findStartRoom(count, arena, rules);
    for (let i = placed.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [placed[i], placed[j]] = [placed[j]!, placed[i]!];
    }
  }
  return placed.map((point) => ({ ...point, heading: random() * 360 }));
}
