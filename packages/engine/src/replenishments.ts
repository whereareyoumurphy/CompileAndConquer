import { distance, tidy } from "./maths.ts";
import type { Random } from "./random.ts";
import type { Ruleset } from "./ruleset.ts";

/** What a replenishment restores: health, or some of each weapon's ammo and of the mines. */
export const REPLENISHMENT_KINDS = ["repair", "ammunition"] as const;
export type ReplenishmentKind = (typeof REPLENISHMENT_KINDS)[number];

/** A replenishment lying in the arena, at one of its spots. */
export interface Replenishment {
  kind: ReplenishmentKind;
  x: number;
  y: number;
}

/** What there is of a robot to replenish. */
export interface Stocks {
  health: number;
  gunAmmo: number;
  missileAmmo: number;
  mineAmmo: number;
}

/** The next replenishment to appear: chance picks the spot and the kind. */
export function nextReplenishment(spots: { x: number; y: number }[], random: Random): Replenishment {
  const { x, y } = spots[Math.floor(random() * spots.length)]!;
  return { kind: random() < 0.5 ? "repair" : "ammunition", x, y };
}

/**
 * Who takes a replenishment, by their places in the list of robots, and what each really gains by it. It goes to the
 * nearest robot that touches it and has a use for it, or to several exactly as near: two on opposite sides, touching
 * each other. A robot with no health left is not there.
 */
export function takersOf(
  lying: Replenishment,
  robots: (Stocks & { x: number; y: number })[],
  rules: Ruleset,
): { robot: number; gained: Stocks }[] {
  const reaching = robots.flatMap((state, robot) => {
    // Tidied, so that what sines and cosines leave behind neither parts two that are as near nor holds one off.
    const away = tidy(distance(state.x - lying.x, state.y - lying.y));
    const gained = gainFrom(lying.kind, state, rules);
    const useful = Object.values(gained).some((amount) => amount > 0);
    return state.health > 0 && away <= rules.robotRadius && useful ? [{ robot, gained, away }] : [];
  });
  const nearest = Math.min(...reaching.map(({ away }) => away));
  return reaching.filter(({ away }) => away === nearest).map(({ robot, gained }) => ({ robot, gained }));
}

/** What a robot would gain from a replenishment: never more than brings it back to what it started with. */
function gainFrom(kind: ReplenishmentKind, has: Stocks, rules: Ruleset): Stocks {
  const gain = (of: ReplenishmentKind, amount: number, now: number, start: number) =>
    kind === of ? Math.min(amount, start - now) : 0;
  return {
    health: gain("repair", rules.repairHealth, has.health, rules.startHealth),
    gunAmmo: gain("ammunition", rules.ammunitionGun, has.gunAmmo, rules.gunAmmo),
    missileAmmo: gain("ammunition", rules.ammunitionMissile, has.missileAmmo, rules.missileAmmo),
    mineAmmo: gain("ammunition", rules.ammunitionMine, has.mineAmmo, rules.mineAmmo),
  };
}
