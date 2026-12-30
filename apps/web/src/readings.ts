import type { Recording, Weapon } from "@compile-and-conquer/engine";

/** One weapon as it stood at the end of a tick. */
export interface WeaponReadings {
  ammo: number;
  /** Ticks until it can fire again; 0 when it is loaded. */
  reloadTicks: number;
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
  /**
   * The budget its program used, in whole units, out of what it was allowed: in the tick, or
   * before the first tick in setup, which has a budget of its own. Null if the recording does not say.
   */
  budget: { used: number; allowed: number; of: "tick" | "setup" } | null;
}

/**
 * A robot's readings at a tick of a recording. A recording keeps ammo but not reload, so
 * reload is worked out from when the weapon last fired and the ruleset's reload time.
 */
export function readingsAt(recording: Recording, robot: number, tick: number): Readings {
  const { ruleset } = recording.header;
  const { x, y, heading, turretHeading, speed, health, gunAmmo, missileAmmo } = recording.frames[tick]!.robots[robot]!;
  const reloadTicks = (weapon: Weapon, reload: number) => {
    // The tick a weapon fires in is the first of its reload.
    for (let since = 0; since < reload - 1 && since <= tick; since++) {
      const fired = recording.frames[tick - since]!.happened.some(
        (h) => h.type === "shot" && h.robot === robot && h.weapon === weapon,
      );
      if (fired) return reload - 1 - since;
    }
    return 0;
  };
  const used = recording.private[robot]?.budgetUsed[tick];
  return {
    x,
    y,
    heading,
    turretHeading,
    speed,
    health,
    destroyed: health === 0,
    gun: { ammo: gunAmmo, reloadTicks: reloadTicks("gun", ruleset.gunReload) },
    missile: { ammo: missileAmmo, reloadTicks: reloadTicks("missile", ruleset.missileReload) },
    // A recording's first figure is what setup used; every one after it is a tick's.
    budget:
      used === undefined
        ? null
        : tick === 0
          ? { used, allowed: ruleset.setupBudget, of: "setup" }
          : { used, allowed: ruleset.tickBudget, of: "tick" },
  };
}
