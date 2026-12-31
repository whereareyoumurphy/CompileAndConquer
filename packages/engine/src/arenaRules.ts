import { distance } from "./maths.ts";
import type { Arena, Wall } from "./arena.ts";
import { defaultRuleset, type Ruleset } from "./ruleset.ts";
import { distanceToWall, findStartRoom } from "./start.ts";

/** One way an arena breaks the validity rules. */
export interface ArenaProblem {
  rule:
    | "size"
    | "whole-units"
    | "wall-outside"
    | "wall-too-thin"
    | "gap-too-narrow"
    | "floor-divided"
    | "no-room-to-start"
    | "too-few-spots"
    | "spot-hemmed-in"
    | "spots-too-close";
  /** The problem in plain words, for showing to whoever built the arena. */
  message: string;
}

const MIN_SIDE = 800;
const MAX_SIDE = 1200;
const MIN_WALL_THICKNESS = 20;
/** An open gap narrower than this could wedge a robot into a slit. */
const MIN_GAP = 60;
/** The most robots a battle can hold: an arena must have room for them all to start. */
const MOST_ROBOTS = 8;
const MIN_SPOTS = 3;
/** Least distance from a replenishment spot to the boundary and to any wall: a robot can be trapped in a corner. */
const SPOT_CLEARANCE = 100;
/** Least distance between two replenishment spots, so that one robot or one mine cannot cover both. */
const SPOT_SEPARATION = 250;

/** Checks an arena against the validity rules. An empty list means the engine will accept it. */
export function validateArena(arena: Arena, rules: Ruleset = defaultRuleset): ArenaProblem[] {
  const { width, height, walls, replenishmentSpots: spots } = arena;
  const measurements = [
    width,
    height,
    ...walls.flatMap((w) => [w.x, w.y, w.width, w.height]),
    ...spots.flatMap((spot) => [spot.x, spot.y]),
  ];
  if (!measurements.every(Number.isInteger)) {
    // Nothing else can be judged until the arena is made of whole numbers.
    return [{ rule: "whole-units", message: "Every measurement must be a whole number of units." }];
  }

  const problems: ArenaProblem[] = [];
  const wallName = (i: number) => `Wall ${i + 1}`;

  if ([width, height].some((side) => side < MIN_SIDE || side > MAX_SIDE)) {
    problems.push({ rule: "size", message: `Each side of the arena must be ${MIN_SIDE} to ${MAX_SIDE} units long.` });
  }

  const inside = (w: Wall) => w.x >= 0 && w.y >= 0 && w.x + w.width <= width && w.y + w.height <= height;
  const thickEnough = (w: Wall) => Math.min(w.width, w.height) >= MIN_WALL_THICKNESS;
  walls.forEach((wall, i) => {
    // A wall with no size has no inside or outside to speak of.
    if (wall.width > 0 && wall.height > 0 && !inside(wall)) {
      problems.push({ rule: "wall-outside", message: `${wallName(i)} does not lie inside the arena.` });
    }
  });
  walls.forEach((wall, i) => {
    if (!thickEnough(wall)) {
      problems.push({
        rule: "wall-too-thin",
        message: `${wallName(i)} must be at least ${MIN_WALL_THICKNESS} units thick.`,
      });
    }
  });

  // Gaps are only meaningful between walls that are sound in themselves.
  const sound = walls.map((wall) => inside(wall) && thickEnough(wall));
  const tooNarrow = (gap: number) => gap > 0 && gap < MIN_GAP;
  walls.forEach((wall, i) => {
    if (!sound[i]) return;
    const toBoundary = [wall.x, wall.y, width - (wall.x + wall.width), height - (wall.y + wall.height)];
    if (toBoundary.some(tooNarrow)) {
      problems.push({
        rule: "gap-too-narrow",
        message: `The gap between ${wallName(i).toLowerCase()} and the boundary must be closed or at least ${MIN_GAP} units wide.`,
      });
    }
    walls.forEach((other, j) => {
      if (j > i && sound[j] && tooNarrow(gapBetween(wall, other))) {
        problems.push({
          rule: "gap-too-narrow",
          message: `The gap between walls ${i + 1} and ${j + 1} must be closed or at least ${MIN_GAP} units wide.`,
        });
      }
    });
  });

  // The floor as a whole, and the spots on it, can only be judged once every wall is sound.
  if (problems.length > 0) return problems;

  if (floorIsDivided(arena)) {
    problems.push({ rule: "floor-divided", message: "All open floor must be connected: no sealed rooms." });
  }
  if (findStartRoom(MOST_ROBOTS, arena, rules).length < MOST_ROBOTS) {
    problems.push({
      rule: "no-room-to-start",
      message: `There must be room for ${MOST_ROBOTS} starting positions, each ${rules.startSeparation} units from the others and ${rules.startClearance} from any wall or the boundary.`,
    });
  }

  if (spots.length < MIN_SPOTS) {
    problems.push({
      rule: "too-few-spots",
      message: `The arena must have at least ${MIN_SPOTS} replenishment spots.`,
    });
  }
  spots.forEach((spot, i) => {
    const toBoundary = Math.min(spot.x, spot.y, width - spot.x, height - spot.y);
    if (Math.min(toBoundary, ...walls.map((wall) => distanceToWall(spot, wall))) < SPOT_CLEARANCE) {
      problems.push({
        rule: "spot-hemmed-in",
        message: `Replenishment spot ${i + 1} must be at least ${SPOT_CLEARANCE} units from the boundary and from any wall.`,
      });
    }
  });
  spots.forEach((spot, i) => {
    spots.slice(i + 1).forEach((other, later) => {
      if (distance(spot.x - other.x, spot.y - other.y) >= SPOT_SEPARATION) return;
      problems.push({
        rule: "spots-too-close",
        message: `Replenishment spots ${i + 1} and ${i + later + 2} must be at least ${SPOT_SEPARATION} units apart.`,
      });
    });
  });
  return problems;
}

/** Whether some open floor cannot be reached from the rest. */
function floorIsDivided({ width, height, walls }: Arena): boolean {
  // Walls are whole-unit rectangles, so the lines along their edges cut the arena into
  // cells that are each wholly wall or wholly floor. Flood the floor from one cell.
  const cuts = (ends: number[]) => [...new Set(ends)].sort((a, b) => a - b);
  const xs = cuts([0, width, ...walls.flatMap((w) => [w.x, w.x + w.width])]);
  const ys = cuts([0, height, ...walls.flatMap((w) => [w.y, w.y + w.height])]);
  const columns = xs.length - 1;
  const rows = ys.length - 1;
  const isFloor = (column: number, row: number) =>
    !walls.some(
      (w) =>
        xs[column]! >= w.x && xs[column + 1]! <= w.x + w.width && ys[row]! >= w.y && ys[row + 1]! <= w.y + w.height,
    );

  const floor: boolean[] = [];
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) floor.push(isFloor(column, row));
  const first = floor.indexOf(true);
  if (first < 0) return false;

  const reached = new Set([first]);
  const queue = [first];
  while (queue.length > 0) {
    const cell = queue.pop()!;
    const column = cell % columns;
    const neighbours = [
      column > 0 ? cell - 1 : -1,
      column < columns - 1 ? cell + 1 : -1,
      cell - columns,
      cell + columns,
    ];
    for (const next of neighbours) {
      if (next >= 0 && next < floor.length && floor[next] && !reached.has(next)) {
        reached.add(next);
        queue.push(next);
      }
    }
  }
  return reached.size < floor.filter(Boolean).length;
}

/** The shortest distance between two walls; zero if they touch or overlap. */
function gapBetween(a: Wall, b: Wall): number {
  const dx = Math.max(0, a.x - (b.x + b.width), b.x - (a.x + a.width));
  const dy = Math.max(0, a.y - (b.y + b.height), b.y - (a.y + a.height));
  return distance(dx, dy);
}
