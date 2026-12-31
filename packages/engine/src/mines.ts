import { distance } from "./maths.ts";
import type { Ruleset } from "./ruleset.ts";
import { caughtInBlast, gapToEdge, type Blast, type Hit } from "./weapons.ts";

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
  const isReached = (mine: Mine, from: { x: number; y: number }, reach: number) =>
    tick >= mine.liveAt && distance(from.x - mine.x, from.y - mine.y) <= reach;
  const goesOff = (mine: Mine) =>
    reachedBefore.has(mine.id) ||
    missileBlasts.some((blast) => isReached(mine, blast, rules.blastRadius)) ||
    (tick >= mine.liveAt &&
      robots.some((robot) => robot.health > 0 && gapToEdge(mine, robot, rules) <= rules.mineTrigger));

  const lying: Mine[] = [];
  const exploding: Mine[] = [];
  for (const mine of mines) (goesOff(mine) ? exploding : lying).push(mine);

  const exploded = exploding.map((mine) => {
    const caught = caughtInBlast(mine, rules.mineDamage, rules.mineBlastRadius, robots, rules);
    return { mine, hits: caught.map((hit): MineHit => ({ weapon: "mine", mine: mine.id, owner: mine.owner, ...hit })) };
  });
  const reached = lying.filter((mine) => exploding.some((other) => isReached(mine, other, rules.mineBlastRadius)));
  return { lying, exploded, reached: new Set(reached.map(({ id }) => id)) };
}
