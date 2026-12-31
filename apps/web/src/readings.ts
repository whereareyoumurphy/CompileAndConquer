import type { Recording } from "@compile-and-conquer/engine";

/** One weapon, or the robot's mines, as it stood at the end of a tick. */
export interface WeaponReadings {
  ammo: number;
  /** Ticks until it can fire again, or another mine be laid; 0 when it is loaded. */
  reloadTicks: number;
}

/** The shield as it stood at the end of a tick. */
export interface ShieldReadings {
  up: boolean;
  /** The compass heading it points along while it is up; 0 while it is down. */
  heading: number;
  /** Ticks until it can be raised again, if there is the energy for it. */
  waitTicks: number;
}

/** What the battle view shows of one robot at one tick: what its program reads of itself in the tick after. */
export interface Readings {
  x: number;
  y: number;
  heading: number;
  turretHeading: number;
  speed: number;
  health: number;
  destroyed: boolean;
  gun: WeaponReadings;
  missile: WeaponReadings;
  mine: WeaponReadings;
  energy: number;
  shield: ShieldReadings;
  /** Ticks left of the charge under way; 0 when there is none. */
  chargeTicks: number;
  /**
   * The budget its program used, in whole units, out of what it was allowed: in the tick, or
   * before the first tick in setup, which has a budget of its own. Null if the recording does not say.
   */
  budget: { used: number; allowed: number; of: "tick" | "setup" } | null;
}

/** A robot's readings at a tick of a recording. */
export function readingsAt(recording: Recording, robot: number, tick: number): Readings {
  const { ruleset } = recording.header;
  const { x, y, heading, turretHeading, speed, health, energy, ...state } = recording.frames[tick]!.robots[robot]!;
  const used = recording.private[robot]?.budgetUsed[tick];
  return {
    x,
    y,
    heading,
    turretHeading,
    speed,
    health,
    destroyed: health === 0,
    gun: { ammo: state.gunAmmo, reloadTicks: state.gunReload },
    missile: { ammo: state.missileAmmo, reloadTicks: state.missileReload },
    mine: { ammo: state.mineAmmo, reloadTicks: state.mineReload },
    energy,
    shield: { up: state.shieldHeading !== null, heading: state.shieldHeading ?? 0, waitTicks: state.shieldWait },
    chargeTicks: state.chargeTicks,
    // A recording's first figure is what setup used; every one after it is a tick's.
    budget:
      used === undefined
        ? null
        : tick === 0
          ? { used, allowed: ruleset.setupBudget, of: "setup" }
          : { used, allowed: ruleset.tickBudget, of: "tick" },
  };
}

/** The shield in words: whether it is up, or could be, and what it is waiting for if not. A charge, which keeps it down too, has a reading of its own. `leastEnergy` is what raising it takes. */
export function shieldText({ energy, shield }: Pick<Readings, "energy" | "shield">, leastEnergy: number): string {
  if (shield.up) return `up, ${Math.round(shield.heading) % 360}°`;
  if (shield.waitTicks > 0) return `waiting ${shield.waitTicks}`;
  return energy < leastEnergy ? `needs ${leastEnergy} energy` : "ready";
}

/** The charge in words: how much is left of one, or whether one could begin. `cost` is the energy it takes. */
export function chargeText({ energy, chargeTicks }: Pick<Readings, "energy" | "chargeTicks">, cost: number): string {
  if (chargeTicks > 0) return `charging ${chargeTicks}`;
  return energy < cost ? `needs ${cost} energy` : "ready";
}
