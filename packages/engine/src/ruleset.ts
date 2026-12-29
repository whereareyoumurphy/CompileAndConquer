/** The complete set of numbers and rules a battle is fought under. */
export interface Ruleset {
  robotRadius: number;
  /** Units per tick. */
  topSpeedForward: number;
  topSpeedReverse: number;
  /** Change in speed per tick when speeding up. */
  acceleration: number;
  /** Change in speed per tick when slowing down. */
  braking: number;
  /** Degrees per tick. */
  bodyTurnRate: number;
  /** Degrees per tick, whichever way the body is turning. */
  turretTurnRate: number;
  /** PROTOTYPE. Degrees per tick the radar turns; 180 is as good as instant. */
  radarTurnRate: number;
  /** The narrowest and widest arc a scan may have, in degrees. */
  radarArcMin: number;
  radarArcMax: number;
  /** How far a scan reaches. */
  radarRange: number;
  /** The most a scan misreports distance at maximum range, as a fraction of the distance. */
  radarDistanceError: number;
  /** The most a scan misreports bearing at maximum range, as a fraction of its arc width. */
  radarBearingError: number;
  /** The health every robot starts with. */
  startHealth: number;
  [more: string]: number;
  /** Units per tick. */
  gunSpeed: number;
  gunDamage: number;
  /** Ticks from one shot to the next. */
  gunReload: number;
  gunAmmo: number;
  /** Units per tick. */
  missileSpeed: number;
  /** Damage to a robot whose edge is at the centre of the blast. */
  missileDamage: number;
  /** Ticks from one shot to the next. */
  missileReload: number;
  missileAmmo: number;
  /** How far a missile's blast reaches, measured to a robot's edge; damage falls to nothing there. */
  blastRadius: number;
  /** Least distance between two robots' starting positions. */
  startSeparation: number;
  /** Least distance from a starting position to the boundary and to any wall. */
  startClearance: number;
  /** Work a program may do in one tick, in meter units (one unit is 10,000 QuickJS checkpoints). */
  tickBudget: number;
  /** Work a program may do in setup, before the first tick, in meter units. */
  setupBudget: number;
  /** Entries a program may log in one tick, or in setup. */
  logEntriesPerTick: number;
  /** The longest entry a program may log, measured on its values written out as JSON text. */
  logEntryCharacters: number;
  /** Entries a program may log in a whole battle. */
  logEntriesPerBattle: number;
  /** Memory one robot's program may hold. */
  memoryCapBytes: number;
  /**
   * Stack one robot's program may use. Small on purpose: QuickJS must report a stack
   * overflow to the program before the WebAssembly stack underneath it runs out.
   */
  programStackBytes: number;
}

export const defaultRuleset: Ruleset = {
  robotRadius: 20,
  topSpeedForward: 6,
  topSpeedReverse: 3,
  acceleration: 0.5,
  braking: 1,
  bodyTurnRate: 6,
  turretTurnRate: 12,
  radarTurnRate: 180,
  radarArcMin: 1,
  radarArcMax: 45,
  radarRange: 600,
  radarDistanceError: 0.05,
  radarBearingError: 0.25,
  startHealth: 100,
  startEnergy: 100, energyRefill: 0.2, shieldUpkeep: 0.5, shieldLeastEnergy: 10, shieldTurnRate: 12, shieldWait: 10,
  chargeCost: 40, chargeTicks: 24, chargeSpeed: 12, chargeAcceleration: 1, rammingDamage: 1.5, rammingDamageToSelf: 1.25,
  mineAmmo: 3, mineReload: 120, mineDelay: 24, mineTrigger: 10, mineDamage: 35, mineBlastRadius: 60, mineRadarRange: 300,
  repairAmount: 25, restockGun: 25, restockMissile: 2, restockMine: 1, replenishmentWait: 240,
  drainWindow: 360, drainLeastDamage: 10, drainEvery: 12,
  gunSpeed: 20,
  gunDamage: 5,
  gunReload: 20,
  gunAmmo: 100,
  missileSpeed: 8,
  missileDamage: 25,
  missileReload: 120,
  missileAmmo: 8,
  blastRadius: 40,
  startSeparation: 200,
  startClearance: 50,
  tickBudget: 5,
  setupBudget: 50,
  logEntriesPerTick: 20,
  logEntryCharacters: 2000,
  logEntriesPerBattle: 20000,
  memoryCapBytes: 16 * 1024 * 1024,
  programStackBytes: 32 * 1024,
};
