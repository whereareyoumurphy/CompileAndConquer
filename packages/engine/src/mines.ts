import { normaliseHeading } from "./angles.ts";
import { distance, headingOf } from "./maths.ts";
import type { Ruleset } from "./ruleset.ts";
import type { Blast, Hit } from "./weapons.ts";

/** A mine lying in the arena. */
export interface Mine {
  id: number;
  /** The robot that laid it, by its place in the battle's list of robots. */
  owner: number;
  x: number;
  y: number;
  /** The first tick in which something can set it off. */
  liveAt: number;
}

/** A mine's blast reaching a robot. */
export interface MineHit extends Omit<Hit, "projectile" | "weapon"> {
  weapon: "mine";
  mine: number;
}

/** What became of the mines in one tick. */
export interface Explosions {
  /** The mines still lying in the arena. */
  lying: Mine[];
  /** The mines that went off, in the order they were laid, each with the robots its blast caught. */
  exploded: { mine: Mine; hits: MineHit[] }[];
  /** The mines, by their ids, that those blasts reached: they go off in the next tick. */
  reached: Set<number>;
}

/**
 * Sets off every live mine that a robot has come to, that a missile's blast reaches in this tick, or that another
 * mine's blast reached in the last one. A blast does nothing to a mine that is not live yet. A robot with no health
 * left is not there.
 */
export function explodeMines(
  mines: Mine[],
  reachedBefore: ReadonlySet<number>,
  missileBlasts: Blast[],
  robots: { x: number; y: number; health: number }[],
  tick: number,
  rules: Ruleset,
): Explosions {
  const gapTo = (mine: Mine, robot: { x: number; y: number }) =>
    Math.max(0, distance(robot.x - mine.x, robot.y - mine.y) - rules.robotRadius);
  const isReached = (mine: Mine, from: { x: number; y: number }, reach: number) =>
    tick >= mine.liveAt && distance(from.x - mine.x, from.y - mine.y) <= reach;
  const goesOff = (mine: Mine) =>
    reachedBefore.has(mine.id) ||
    missileBlasts.some((blast) => isReached(mine, blast, rules.blastRadius)) ||
    (tick >= mine.liveAt && robots.some((robot) => robot.health > 0 && gapTo(mine, robot) <= rules.mineTrigger));

  const lying: Mine[] = [];
  const exploding: Mine[] = [];
  for (const mine of mines) (goesOff(mine) ? exploding : lying).push(mine);

  const exploded = exploding.map((mine) => {
    const { id, owner, x, y } = mine;
    const hits: MineHit[] = [];
    robots.forEach((robot, i) => {
      if (robot.health <= 0) return;
      const damage = Math.round(rules.mineDamage * (1 - gapTo(mine, robot) / rules.mineBlastRadius));
      if (damage <= 0) return;
      const bearing = normaliseHeading(headingOf(x - robot.x, y - robot.y));
      hits.push({ weapon: "mine", mine: id, owner, robot: i, damage, bearing, x, y });
    });
    return { mine, hits };
  });
  const reached = lying.filter((mine) => exploding.some((other) => isReached(mine, other, rules.mineBlastRadius)));
  return { lying, exploded, reached: new Set(reached.map(({ id }) => id)) };
}
