import { cosDegrees, distance as distanceAlong, headingOf, sinDegrees } from "./maths.ts";
import { angleBetween, normaliseHeading } from "./angles.ts";
import type { Arena, Wall } from "./arena.ts";
import type { Random } from "./random.ts";
import type { Replenishment, ReplenishmentKind } from "./replenishments.ts";
import type { Ruleset } from "./ruleset.ts";

/** Where a scan looks from and along: a position, a compass heading and an arc width in degrees. */
export interface Look {
  x: number;
  y: number;
  heading: number;
  width: number;
}

/** Something the radar found. The bearing is a compass heading from the scanning robot. */
export interface Contact {
  bearing: number;
  distance: number;
}

export interface RobotContact extends Contact {
  name: string;
  /** Whether its shield is up. A scan does not tell which way it points. */
  shieldUp: boolean;
}

export interface ReplenishmentContact extends Contact {
  kind: ReplenishmentKind;
}

/** What a scan found. */
export interface Findings {
  /** Whether a wall or the boundary is within range on the scan's centre line. */
  wallSeen: boolean;
  /** The distance to it; the radar's range when none is seen. */
  wallDistance: number;
  /** Nearest first. */
  robots: RobotContact[];
  /** Nearest first. */
  missiles: Contact[];
  /** Nearest first. A scan does not tell whose a mine is, nor whether it is live. */
  mines: Contact[];
  /** Nearest first. */
  replenishments: ReplenishmentContact[];
}

/**
 * One use of the radar: what a look along a heading and arc reports. What is seen is
 * decided by where things truly are; only the reported bearing and distance carry error.
 */
export function scan(
  look: Look,
  others: { name: string; x: number; y: number; shieldUp: boolean }[],
  missiles: { x: number; y: number }[],
  mines: { x: number; y: number }[],
  replenishment: Replenishment | null,
  arena: Arena,
  rules: Ruleset,
  random: Random,
): Findings {
  /** What the radar reports of something at a point: nothing if it is out of the arc, out of range or behind a wall. */
  const contact = (point: { x: number; y: number }): Contact | undefined => {
    const dx = point.x - look.x;
    const dy = point.y - look.y;
    const distance = distanceAlong(dx, dy);
    const bearing = normaliseHeading(headingOf(dx, dy));
    // A robot is in the arc when its centre is.
    if (distance > rules.radarRange || Math.abs(angleBetween(look.heading, bearing)) > look.width / 2) return undefined;
    // Walls block the radar: a thing is hidden if one crosses the straight line to it.
    if (distance > 0 && arena.walls.some((wall) => distanceToWall(look, dx / distance, dy / distance, wall) < distance))
      return undefined;
    // The error is nothing at point-blank and grows steadily to its most at maximum range.
    const growth = distance / rules.radarRange;
    const distanceError = (random() * 2 - 1) * rules.radarDistanceError * growth;
    const bearingError = (random() * 2 - 1) * rules.radarBearingError * growth;
    return { bearing: normaliseHeading(bearing + look.width * bearingError), distance: distance * (1 + distanceError) };
  };
  const nearestFirst = (a: Contact, b: Contact) => a.distance - b.distance;

  const robots: RobotContact[] = [];
  for (const other of others) {
    const found = contact(other);
    if (found) robots.push({ name: other.name, shieldUp: other.shieldUp, ...found });
  }
  const seenMissiles = missiles.map(contact).filter((found) => found !== undefined);
  const seenMines = mines
    .filter((mine) => distanceAlong(mine.x - look.x, mine.y - look.y) <= rules.mineRadarRange)
    .map(contact)
    .filter((found) => found !== undefined);
  const seenReplenishment = replenishment && contact(replenishment);
  const obstacle = distanceToObstacle(arena, look, look.heading);
  return {
    wallSeen: obstacle <= rules.radarRange,
    wallDistance: Math.min(obstacle, rules.radarRange),
    robots: robots.sort(nearestFirst),
    missiles: seenMissiles.sort(nearestFirst),
    mines: seenMines.sort(nearestFirst),
    // Only one is ever out.
    replenishments: replenishment && seenReplenishment ? [{ kind: replenishment.kind, ...seenReplenishment }] : [],
  };
}

/** How far it is from a point inside an arena, along a compass heading, to the nearest wall or the boundary. */
export function distanceToObstacle(arena: Arena, from: { x: number; y: number }, heading: number): number {
  const dx = sinDegrees(heading);
  const dy = cosDegrees(heading);
  const toEdge = (position: number, step: number, max: number) =>
    step > 0 ? (max - position) / step : step < 0 ? -position / step : Infinity;
  const boundary = Math.max(0, Math.min(toEdge(from.x, dx, arena.width), toEdge(from.y, dy, arena.height)));
  return Math.min(boundary, ...arena.walls.map((wall) => distanceToWall(from, dx, dy, wall)));
}

/**
 * How far a ray from a point, along a direction of length one, travels before it enters
 * a wall: zero if it starts inside, infinity if it never meets it.
 */
function distanceToWall(from: { x: number; y: number }, dx: number, dy: number, wall: Wall): number {
  let enters = 0;
  let leaves = Infinity;
  for (const [position, step, min, max] of [
    [from.x, dx, wall.x, wall.x + wall.width],
    [from.y, dy, wall.y, wall.y + wall.height],
  ] as const) {
    if (step === 0) {
      if (position <= min || position >= max) return Infinity;
    } else {
      const one = (min - position) / step;
      const other = (max - position) / step;
      enters = Math.max(enters, Math.min(one, other));
      leaves = Math.min(leaves, Math.max(one, other));
    }
  }
  return enters < leaves ? enters : Infinity;
}
