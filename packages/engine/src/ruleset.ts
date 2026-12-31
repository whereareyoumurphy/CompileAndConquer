/** The complete set of numbers and rules a battle is fought under. */
export interface Ruleset {
  /**
   * The number the ruleset is known by, apart from the versions of the file formats. It goes up when
   * a released change could make the same battle come out differently; tuning before a release does not count.
   */
  number: number;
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
  /** The most degrees a scan turns the radar, whichever way the body and turret are turning. */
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
  /** The mines every robot starts with. */
  mineAmmo: number;
  /** Ticks from laying one mine to laying the next. */
  mineReload: number;
  /** Ticks after it is laid until a mine is live. Nothing sets it off before then. */
  mineDelay: number;
  /** How near a robot's edge comes to a live mine to set it off. */
  mineTrigger: number;
  /** Damage to a robot whose edge is at the centre of a mine's blast. */
  mineDamage: number;
  /** How far a mine's blast reaches, measured to a robot's edge; damage falls to nothing there. */
  mineBlastRadius: number;
  /** How far away a scan finds a mine. */
  mineRadarRange: number;
  /** Ticks until the first replenishment appears, and from one being taken, or the drain stopping, until the next appears. */
  replenishmentDelay: number;
  /** Health a repair restores, up to what a robot starts with. */
  repairHealth: number;
  /** Gun rounds ammunition restores, up to what a robot starts with. */
  ammunitionGun: number;
  /** Missiles it restores as well, up to the same. */
  ammunitionMissile: number;
  /** Mines it restores as well, up to the same. */
  ammunitionMine: number;
  /** The energy every robot starts with, and the most it can hold. */
  startEnergy: number;
  /** Energy that comes back each tick while no shield is up. */
  energyRefill: number;
  /** Energy a raised shield uses each tick. */
  shieldUpkeep: number;
  /** Energy a shield uses for each point of damage it stops. */
  shieldHitCost: number;
  /** The least energy a shield can be raised with. */
  shieldLeastEnergy: number;
  /** Degrees per tick, once it is raised. */
  shieldTurnRate: number;
  /** Ticks a shield stays down for, at least, once it is lowered or runs out of energy. */
  shieldWait: number;
  /** Energy a charge uses, all of it as it begins. */
  chargeCost: number;
  /** Ticks a charge lasts, unless something ends it sooner. */
  chargeTicks: number;
  /** The most speed a charge reaches, in units per tick. */
  chargeSpeed: number;
  /** Speed a charge gains each tick. */
  chargeAcceleration: number;
  /** Damage ramming does to the robot rammed, for each unit per tick the two were closing at. */
  rammingDamage: number;
  /** The same to the robot that charged into it. */
  rammingDamageToSelf: number;
  /** The drain is on when robots have done too little damage to each other over this many ticks, the opening included. */
  drainWindow: number;
  /** The damage in that time, by all robots together to each other, that keeps it off. */
  drainLeastDamage: number;
  /** Ticks from the drain starting until it takes health, and from each time to the next. */
  drainInterval: number;
  /** Health it takes from every robot each time. It never takes the last point. */
  drainHealth: number;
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
  number: 2,
  robotRadius: 20,
  topSpeedForward: 6,
  topSpeedReverse: 3,
  acceleration: 0.5,
  braking: 1,
  bodyTurnRate: 6,
  turretTurnRate: 12,
  radarTurnRate: 30,
  radarArcMin: 1,
  radarArcMax: 45,
  radarRange: 600,
  radarDistanceError: 0.05,
  radarBearingError: 0.25,
  startHealth: 100,
  gunSpeed: 20,
  gunDamage: 5,
  gunReload: 20,
  gunAmmo: 100,
  missileSpeed: 8,
  missileDamage: 25,
  missileReload: 120,
  missileAmmo: 8,
  blastRadius: 40,
  mineAmmo: 3,
  mineReload: 120,
  mineDelay: 24,
  mineTrigger: 10,
  mineDamage: 35,
  mineBlastRadius: 60,
  mineRadarRange: 300,
  replenishmentDelay: 240,
  repairHealth: 25,
  ammunitionGun: 25,
  ammunitionMissile: 2,
  ammunitionMine: 1,
  startEnergy: 100,
  energyRefill: 0.2,
  shieldUpkeep: 0.5,
  shieldHitCost: 1,
  shieldLeastEnergy: 10,
  shieldTurnRate: 12,
  shieldWait: 10,
  chargeCost: 40,
  chargeTicks: 24,
  chargeSpeed: 12,
  chargeAcceleration: 1,
  rammingDamage: 2,
  rammingDamageToSelf: 1.25,
  drainWindow: 360,
  drainLeastDamage: 10,
  drainInterval: 12,
  drainHealth: 1,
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
