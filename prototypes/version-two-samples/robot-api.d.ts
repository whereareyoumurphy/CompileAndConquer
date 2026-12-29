// PROTOTYPE, never merged: version one's robot API plus a draft of version two's additions, each marked NEW.
// Everything a program can use, as the editor knows it: this text is given to the editor's
// TypeScript, never compiled into the app. The engine's sandbox is what makes it true.

// ---------- Plain values ----------

type Weapon = "gun" | "missile";

/** NEW. What can hurt a robot. */
type Harm = Weapon | "mine" | "ramming";

/** Why an action was refused. Empty text when it was accepted. */
type Refusal = "" | "bad-value" | "in-setup" | "reloading" | "no-ammo" | "already-scanned"
  // NEW
  | "no-energy" // too little energy to charge, or to raise the shield
  | "shield-up" // a weapon asked for while the shield is up
  | "shield-waiting" // the shield was lowered too recently
  | "charging" // a shield or another charge asked for during a charge
  | "firing"; // the shield asked for in a tick that has already fired

/** What every action answers. */
interface Reply {
  /** True if the action was accepted. */
  readonly ok: boolean;
  /**
   * Why not, when `ok` is false: `"bad-value"` for a value that means nothing, `"in-setup"` for
   * an action or scan made outside the handlers, `"reloading"`, `"no-ammo"` or `"already-scanned"`.
   */
  readonly reason: Refusal;
  /** True if a number beyond a limit was cut down to the limit and accepted. */
  readonly clamped: boolean;
}

/** One of the robot's weapons, as it stands this tick. */
interface WeaponReading {
  /** Shots left. */
  readonly ammo: number;
  /** Ticks until it can fire again; 0 when it is loaded. */
  readonly reloadTicks: number;
  /** Loaded, with ammo left. */
  readonly ready: boolean;
}

/** Something the radar found. */
interface Contact {
  /** The compass heading from this robot to it. */
  readonly bearing: number;
  readonly distance: number;
}

/** A robot the radar found. */
interface RobotContact extends Contact {
  readonly name: string;
  /** NEW. Whether its shield is up. Not which way it points. */
  readonly shieldUp: boolean;
}

/** NEW. A replenishment the radar found. */
interface ReplenishmentContact extends Contact {
  readonly kind: "repair" | "ammunition";
}

/** NEW. This robot's shield. */
interface ShieldReading {
  readonly up: boolean;
  /** The compass heading it points along while it is up. */
  readonly heading: number;
  /** Ticks until it can be raised again after being lowered. */
  readonly waitTicks: number;
}

/** What a scan answers: a reply plus what it found. */
interface ScanResult extends Reply {
  /** The heading the radar really looked along, which is short of the one asked for if it had too far to turn. */
  readonly heading: number;
  /** Whether a wall or the boundary is within range on the scan's centre line. */
  readonly wallSeen: boolean;
  /** The distance to it; the radar's range when none is seen. */
  readonly wallDistance: number;
  /** The robots in the arc, nearest first. */
  readonly robots: readonly RobotContact[];
  /** The missiles in the arc, nearest first. */
  readonly missiles: readonly Contact[];
  /** NEW. The mines in the arc within `rules.mineRadarRange`, nearest first. */
  readonly mines: readonly Contact[];
  /** NEW. The replenishments in the arc, nearest first. */
  readonly replenishments: readonly ReplenishmentContact[];
}

// ---------- Readings (fixed for the whole tick) ----------

/** This robot's readings. */
interface RobotReadings {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  /** The compass heading the body faces: 0 is up, increasing clockwise. */
  readonly heading: number;
  /** Units per tick; negative when reversing. */
  readonly speed: number;
  /** The compass heading the turret points along, whichever way the body faces. */
  readonly turretHeading: number;
  readonly health: number;
  readonly gun: WeaponReading;
  readonly missile: WeaponReading;
  /** NEW. */
  readonly mine: WeaponReading;
  /** NEW. */
  readonly energy: number;
  /** NEW. */
  readonly shield: ShieldReading;
  /** NEW. Ticks left of the charge under way; 0 when not charging. */
  readonly chargeTicks: number;
}

/** This robot, as it stood at the end of the previous tick. */
declare const robot: RobotReadings;

/** The battle's readings. */
interface BattleReadings {
  /** The tick being played; 0 during setup. */
  readonly tick: number;
  readonly arenaWidth: number;
  readonly arenaHeight: number;
  /** NEW. Whether the drain is on: every robot is losing health until there is fighting again. */
  readonly draining: boolean;
}

/** The battle this robot is in. */
declare const battle: BattleReadings;

/** The numbers of the ruleset a battle is fought under. */
interface RulesetNumbers {
  readonly robotRadius: number;
  /** Units per tick. */
  readonly topSpeedForward: number;
  /** Units per tick. */
  readonly topSpeedReverse: number;
  /** Change in speed per tick when speeding up. */
  readonly acceleration: number;
  /** Change in speed per tick when slowing down. */
  readonly braking: number;
  /** Degrees per tick. */
  readonly bodyTurnRate: number;
  /** Degrees per tick, whichever way the body is turning. */
  readonly turretTurnRate: number;
  /** The narrowest arc a scan may have, in degrees. */
  readonly radarArcMin: number;
  /** Degrees per tick the radar turns. */
  readonly radarTurnRate: number;
  /** The widest arc a scan may have, in degrees. */
  readonly radarArcMax: number;
  /** How far a scan reaches. */
  readonly radarRange: number;
  /** The most a scan misreports distance at maximum range, as a fraction of the distance. */
  readonly radarDistanceError: number;
  /** The most a scan misreports bearing at maximum range, as a fraction of its arc width. */
  readonly radarBearingError: number;
  /** The health every robot starts with. */
  readonly startHealth: number;
  // NEW, down to rammingDamageToSelf
  readonly startEnergy: number;
  readonly energyRefill: number;
  readonly shieldUpkeep: number;
  readonly shieldLeastEnergy: number;
  readonly chargeCost: number;
  readonly chargeTicks: number;
  readonly chargeSpeed: number;
  readonly mineAmmo: number;
  readonly mineTrigger: number;
  readonly mineBlastRadius: number;
  readonly mineRadarRange: number;
  readonly rammingDamage: number;
  readonly rammingDamageToSelf: number;
  /** Units per tick. */
  readonly gunSpeed: number;
  readonly gunDamage: number;
  /** Ticks from one shot to the next. */
  readonly gunReload: number;
  readonly gunAmmo: number;
  /** Units per tick. */
  readonly missileSpeed: number;
  /** Damage to a robot whose edge is at the centre of the blast. */
  readonly missileDamage: number;
  /** Ticks from one shot to the next. */
  readonly missileReload: number;
  readonly missileAmmo: number;
  /** How far a missile's blast reaches, measured to a robot's edge; damage falls to nothing there. */
  readonly blastRadius: number;
  /** Least distance between two robots' starting positions. */
  readonly startSeparation: number;
  /** Least distance from a starting position to the boundary and to any wall. */
  readonly startClearance: number;
  /** Work a program may do in one tick, in whole units. */
  readonly tickBudget: number;
  /** Work a program may do in setup, before the first tick. */
  readonly setupBudget: number;
  /** Entries a program may log in one tick, or in setup. */
  readonly logEntriesPerTick: number;
  /** The longest entry a program may log, in characters. */
  readonly logEntryCharacters: number;
  /** Entries a program may log in a whole battle. */
  readonly logEntriesPerBattle: number;
  /** Memory a program may hold. */
  readonly memoryCapBytes: number;
  /** Stack a program may use. */
  readonly programStackBytes: number;
}

/** The ruleset's numbers, so a program need not write them out itself. */
declare const rules: RulesetNumbers;

// ---------- Actions ----------

/** Sets the target speed. Negative reverses. Stays in force until changed. */
declare function setSpeed(speed: number): Reply;

/** Turns the body to a compass heading, the shortest way round. Stays in force until changed. */
declare function turnTo(heading: number): Reply;
/** Turns the body by this many degrees from where it faces now. Positive is clockwise. */
declare function turnBy(degrees: number): Reply;

/** Aims the turret at a compass heading, the shortest way round. Stays in force until changed. */
declare function aimTo(heading: number): Reply;
/** Swings the turret by this many degrees from where it points now. Positive is clockwise. */
declare function aimBy(degrees: number): Reply;

/** Fires a weapon along the turret's heading, if it is loaded. */
declare function fire(weapon: Weapon): Reply;

/** NEW. Raises the shield towards a compass heading, or turns it there if it is already up. It stays up until lowered. */
declare function raiseShield(heading: number): Reply;
/** NEW. Lowers the shield. */
declare function lowerShield(): Reply;
/** NEW. Bursts forward the way the body faces. It cannot be steered or stopped, and lowers the shield. */
declare function charge(): Reply;
/** NEW. Lays a mine where the robot stands. */
declare function layMine(): Reply;

/** Looks along a compass heading with an arc `width` degrees wide. One scan a tick. */
declare function scan(heading: number, width: number): ScanResult;

// ---------- Handlers ----------

/** Sets the tick handler: what the game runs once every tick. */
declare function onTick(handler: () => void): void;
/** Sets what runs when this robot was hit in the previous tick. `bearing` is where the shot came from. */
declare function onHit(handler: (hit: { readonly weapon: Harm; readonly damage: number; readonly bearing: number }) => void): void;
/** Sets what runs when this robot ran into a wall, the boundary or another robot in the previous tick. */
declare function onCollide(handler: (bump: { readonly with: "wall" | "boundary" | "robot"; readonly bearing: number }) => void): void;
/** Sets what runs when one of this robot's shots damaged a robot in the previous tick. */
declare function onShotLanded(handler: (shot: { readonly weapon: Harm; readonly target: string; readonly damage: number }) => void): void;
/** Sets what runs when a robot was destroyed in the previous tick. */
declare function onRobotDestroyed(handler: (gone: { readonly name: string }) => void): void;

/** NEW. Sets what runs when this robot's shield stopped something in the previous tick. */
declare function onShieldHit(handler: (hit: { readonly weapon: Weapon; readonly damage: number; readonly bearing: number }) => void): void;
/** NEW. Sets what runs when this robot took a replenishment in the previous tick. */
declare function onReplenished(handler: (taken: { readonly kind: "repair" | "ammunition" }) => void): void;

// ---------- Helpers ----------

/** Writes to this robot's log. The game adds the tick and the line. */
declare function log(...values: unknown[]): void;

/** A number from 0 up to (not including) 1, drawn from the battle's seed. */
declare function random(): number;

/** Degrees to turn to get from one heading to another: -180 to 180, positive clockwise. */
declare function angleBetween(from: number, to: number): number;
/** The compass heading from this robot to a point. */
declare function headingTo(x: number, y: number): number;
/** The distance from this robot to a point. */
declare function distanceTo(x: number, y: number): number;
/** NEW. The point a contact stands at, from its bearing and distance. */
declare function pointAt(bearing: number, distance: number): { readonly x: number; readonly y: number };
/** Whether the turret is within `tolerance` degrees of a heading. */
declare function aimedAt(heading: number, tolerance: number): boolean;

/** The budget left this tick, in whole units. The one value that changes while the program runs. */
declare function budgetLeft(): number;

// ---------- What the language has and a program does not ----------

// The sandbox takes these away. They are named here so that the editor can find where a
// program uses them and warn of it: see programLanguage.ts for how each is found.

interface Math {
  /** @deprecated A program has no Math.random. Use random() instead, which draws from the battle's seed. */
  random(): number;
}

/** A program has no Date. Use battle.tick to tell the time. */
declare var Date: DateConstructor;
