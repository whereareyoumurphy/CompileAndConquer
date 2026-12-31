import { cosDegrees, distance, headingOf, sinDegrees } from "./maths.ts";
import { normaliseHeading } from "./angles.ts";
import type { Arena } from "./arena.ts";
import { distanceToObstacle } from "./radar.ts";
import type { Ruleset } from "./ruleset.ts";

export type Weapon = "gun" | "missile";
/** What can do a robot damage. */
export type Harm = Weapon | "mine" | "ramming";

/** A shot in flight. */
export interface Projectile {
  id: number;
  weapon: Weapon;
  /** The robot that fired it, by its place in the battle's list of robots. */
  owner: number;
  x: number;
  y: number;
  /** The compass heading it flies along. */
  heading: number;
}

/** A shot or blast reaching a robot. */
export interface Hit {
  projectile: number;
  weapon: Weapon;
  owner: number;
  /** The robot that was hit. */
  robot: number;
  damage: number;
  /** The compass heading, from the robot, that it came from. */
  bearing: number;
  /** Where the shot struck the robot, or the centre of the blast that caught it. */
  x: number;
  y: number;
}

/** A missile exploding. */
export interface Blast {
  projectile: number;
  owner: number;
  x: number;
  y: number;
}

/** What one tick of flight came to. */
export interface Flight {
  /** The projectiles still in flight, where they now are. */
  flying: Projectile[];
  hits: Hit[];
  blasts: Blast[];
}

/** Moves every projectile one tick. Robots stand still meanwhile; one with no health left is not there. */
export function flyProjectiles(
  projectiles: Projectile[],
  robots: { x: number; y: number; health: number }[],
  arena: Arena,
  rules: Ruleset,
): Flight {
  const flying: Projectile[] = [];
  const hits: Hit[] = [];
  const blasts: Blast[] = [];
  for (const projectile of projectiles) {
    const speed = projectile.weapon === "gun" ? rules.gunSpeed : rules.missileSpeed;
    const dx = sinDegrees(projectile.heading);
    const dy = cosDegrees(projectile.heading);

    // What it meets first within this tick's flight: a robot's body, or a wall or the boundary.
    const obstacle = distanceToObstacle(arena, projectile, projectile.heading);
    let reach = Math.min(speed, obstacle);
    let struck: number | undefined;
    robots.forEach((robot, i) => {
      // It left from its owner's centre, so it never meets its owner on the way out.
      if (i === projectile.owner || robot.health <= 0) return;
      const at = distanceToCircle(projectile.x - robot.x, projectile.y - robot.y, dx, dy, rules.robotRadius);
      if (at <= reach && (struck === undefined || at < reach)) {
        reach = at;
        struck = i;
      }
    });

    if (struck === undefined && obstacle > speed) {
      flying.push({ ...projectile, x: projectile.x + dx * speed, y: projectile.y + dy * speed });
    } else if (projectile.weapon === "gun") {
      // A gun shot stopped by a wall or the boundary does nothing more.
      if (struck !== undefined) {
        const bearing = normaliseHeading(projectile.heading + 180);
        hits.push({
          ...spent(projectile),
          robot: struck,
          damage: rules.gunDamage,
          bearing,
          x: projectile.x + dx * reach,
          y: projectile.y + dy * reach,
        });
      }
    } else {
      // A missile explodes on whatever it meets, and its blast catches every robot in reach: walls do not shield them.
      const x = projectile.x + dx * reach;
      const y = projectile.y + dy * reach;
      blasts.push({ projectile: projectile.id, owner: projectile.owner, x, y });
      const caught = caughtInBlast({ x, y }, rules.missileDamage, rules.blastRadius, robots, rules);
      hits.push(...caught.map((hit) => ({ ...spent(projectile), ...hit })));
    }
  }
  return { flying, hits, blasts };
}

/** How far it is from a point to a robot's edge: nothing if the point is inside it. */
export const gapToEdge = (point: { x: number; y: number }, robot: { x: number; y: number }, rules: Ruleset) =>
  Math.max(0, distance(robot.x - point.x, robot.y - point.y) - rules.robotRadius);

/**
 * What a blast does to every robot it reaches: `most` to one whose edge is at its centre, falling to nothing at
 * `radius`. A robot with no health left is not there.
 */
export function caughtInBlast(
  { x, y }: { x: number; y: number },
  most: number,
  radius: number,
  robots: { x: number; y: number; health: number }[],
  rules: Ruleset,
): Pick<Hit, "robot" | "damage" | "bearing" | "x" | "y">[] {
  return robots.flatMap((robot, i) => {
    if (robot.health <= 0) return [];
    const damage = Math.round(most * (1 - gapToEdge({ x, y }, robot, rules) / radius));
    if (damage <= 0) return [];
    return [{ robot: i, damage, bearing: normaliseHeading(headingOf(x - robot.x, y - robot.y)), x, y }];
  });
}

const spent = ({ id, weapon, owner }: Projectile) => ({ projectile: id, weapon, owner });

/**
 * How far a point at (x, y) from a circle's centre travels along a direction of length one
 * before it enters the circle: zero if it starts inside, infinity if it never does.
 */
function distanceToCircle(x: number, y: number, dx: number, dy: number, radius: number): number {
  const along = -(x * dx + y * dy);
  const off = x * x + y * y - along * along;
  if (off >= radius * radius) return Infinity;
  const half = Math.sqrt(radius * radius - off);
  if (along + half < 0) return Infinity;
  return Math.max(0, along - half);
}
