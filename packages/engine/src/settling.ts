import type { Harm } from "./weapons.ts";

/** A robot that destroyed another, or itself, and what it did that with. */
export interface Killer {
  robot: number;
  /** The weapon that did the most of what it did in that step of the tick. */
  weapon: Harm;
}

/** What settling needs to know of a hit. Its damage is in whole points. */
interface Settleable {
  weapon: Harm;
  /** The robot that did it. */
  owner: number;
  /** The robot it was done to. */
  robot: number;
  damage: number;
}

/** What hits that were settled together came to. */
export interface Settlement<H extends Settleable> {
  /** The health each hit really takes. */
  taken: Map<H, number>;
  /** Who destroyed each robot they leave with no health, by that robot. */
  killers: Map<number, Killer[]>;
}

/** Two weapons that did as much as each other are told apart by this, and not by which was listed first. */
const TIE_ORDER: Harm[] = ["missile", "mine", "ramming", "gun"];

/**
 * Settles together all the hits that reach robots in one step of a tick, so that their order makes no difference.
 * Hits that come to more than a robot's health each take a share of it, in proportion to the damage they would have
 * done. Every robot hit must have some health left.
 */
export function settleHits<H extends Settleable>(hits: H[], healthOf: (robot: number) => number): Settlement<H> {
  const taken = new Map<H, number>();
  const killers = new Map<number, Killer[]>();
  for (const robot of new Set(hits.map((hit) => hit.robot))) {
    const together = hits.filter((hit) => hit.robot === robot);
    const health = healthOf(robot);
    const total = damageOf(together);
    const destroys = total >= health;
    for (const hit of together) taken.set(hit, destroys ? (health * hit.damage) / total : hit.damage);
    if (destroys) killers.set(robot, killersAmong(together, robot));
  }
  return { taken, killers };
}

/**
 * Who destroyed a robot: whoever did the most of the damage, or all who are level on that. It is the robot itself,
 * alone, if none did more than it did.
 */
function killersAmong(hits: Settleable[], target: number): Killer[] {
  // The damage they would have done is compared, not the shares: it is in whole points, so level is exactly level.
  const owners = [...new Set(hits.map(({ owner }) => owner))]
    .sort((a, b) => a - b)
    .map((robot) => ({ robot, hits: hits.filter(({ owner }) => owner === robot) }));
  const most = Math.max(...owners.map((owner) => damageOf(owner.hits)));
  const best = owners.filter((owner) => damageOf(owner.hits) === most);
  const itself = best.filter(({ robot }) => robot === target);
  return (itself.length > 0 ? itself : best).map(({ robot, hits: own }) => {
    const byWeapon = TIE_ORDER.map((weapon) => ({ weapon, damage: damageOf(own.filter((h) => h.weapon === weapon)) }));
    const { weapon } = byWeapon.reduce((a, b) => (b.damage > a.damage ? b : a));
    return { robot, weapon };
  });
}

const damageOf = (hits: Settleable[]) => hits.reduce((total, { damage }) => total + damage, 0);
