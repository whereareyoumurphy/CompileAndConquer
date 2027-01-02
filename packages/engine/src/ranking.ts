import { tidy } from "./maths.ts";

/** How one robot's battle went, as far as its place in the ranking depends on it. */
export interface Standing {
  /** The tick it was destroyed in; null if it was still standing at the end. */
  destroyedAt: number | null;
  health: number;
  /** Damage done to other robots. */
  damageDealt: number;
}

/**
 * Each robot's place, 1 being the winner. Survivors come first, by damage dealt and then by
 * health; destroyed robots follow, later deaths above earlier ones. Robots that cannot be
 * separated share a place, and the places after them are skipped: 1, 1, 3.
 *
 * Damage is compared tidied: it can be a sum of shares, and what rounding leaves in its last places turns on their order.
 */
export function rankRobots(standings: Standing[]): number[] {
  /** Negative if `a` ranks above `b`, zero if they share a place. */
  const compare = (a: Standing, b: Standing): number => {
    if (a.destroyedAt === null && b.destroyedAt === null)
      return tidy(b.damageDealt) - tidy(a.damageDealt) || b.health - a.health;
    if (a.destroyedAt === null) return -1;
    if (b.destroyedAt === null) return 1;
    return b.destroyedAt - a.destroyedAt;
  };
  return standings.map((robot) => 1 + standings.filter((other) => compare(other, robot) < 0).length);
}
