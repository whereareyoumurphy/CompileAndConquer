// Everything a program can use, as the editor knows it: this text is given to the editor's
// TypeScript, never compiled into the app. The engine's sandbox is what makes it true.

// ---------- Plain values ----------

/** The weapons on the turret, as `fire` takes them. */
type Weapon = "gun" | "missile";

/** What can do a robot damage: a weapon, a mine, or a robot charging into another. */
type Harm = Weapon | "mine" | "ramming";

/** Why an action was refused. Empty text when it was accepted. */
type Refusal = "" | "bad-value" | "in-setup" | "reloading" | "no-ammo" | "already-scanned" | "no-energy" | "shield-up" | "shield-waiting" | "charging" | "firing";

/** What every action answers. */
interface Reply {
  /** True if the action was accepted. */
  readonly ok: boolean;
  /**
   * Why not, when `ok` is false: `"bad-value"` for a value that means nothing, `"in-setup"` for
   * an action or scan made outside the handlers, `"reloading"`, `"no-ammo"` when no shots or no mines are
   * left, `"already-scanned"`, `"no-energy"` for too little energy to charge or to raise the shield,
   * `"shield-up"` for a weapon or a mine asked for while the shield is up, `"shield-waiting"` when the shield
   * was up too recently to be raised, `"charging"` for the shield or another charge asked for during a charge,
   * or `"firing"` for the shield asked for in a tick that has already fired or laid a mine.
   */
  readonly reason: Refusal;
  /** True if a number beyond a limit was cut down to the limit and accepted. */
  readonly clamped: boolean;
}

/** One of the robot's weapons, or its mines, as it stands this tick. */
interface WeaponReading {
  /** Shots left, or mines. */
  readonly ammo: number;
  /** Ticks until it can fire again, or another mine can be laid; 0 when it is loaded. */
  readonly reloadTicks: number;
  /** Loaded, with ammo left. */
  readonly ready: boolean;
}

/** The robot's shield, as it stands this tick. */
interface ShieldReading {
  /** Whether it is raised. */
  readonly up: boolean;
  /** The compass heading it points along, the middle of the half it covers; 0 while it is down. */
  readonly heading: number;
  /** Ticks until it can be raised again after it was up; 0 when it need not wait. */
  readonly waitTicks: number;
}

/** Something the radar found. */
interface Contact {
  /** The compass heading from this robot to it. */
  readonly bearing: number;
  /** How far it is from this robot, centre to centre. */
  readonly distance: number;
}

/** A robot the radar found. */
interface RobotContact extends Contact {
  /** The name it fights under in this battle. */
  readonly name: string;
  /** Whether its shield is up. Not which way it points. */
  readonly shieldUp: boolean;
}

/** What a replenishment restores: `"repair"` some health, or `"ammunition"` some gun rounds, missiles and mines. */
type ReplenishmentKind = "repair" | "ammunition";

/** A replenishment the radar found. */
interface ReplenishmentContact extends Contact {
  /** What it restores. */
  readonly kind: ReplenishmentKind;
}

/** What a scan answers: a reply plus where it looked and what it found. */
interface ScanResult extends Reply {
  /** The compass heading the radar really looked along: short of the one asked for if that was too far to turn. Step a search on from here. For a refused scan, where the radar points. */
  readonly heading: number;
  /** Whether a wall or the boundary is within range on the scan's centre line. */
  readonly wallSeen: boolean;
  /** The distance to it; the radar's range when none is seen. */
  readonly wallDistance: number;
  /** The robots in the arc, nearest first. */
  readonly robots: readonly RobotContact[];
  /** The missiles in the arc, nearest first, but none of this robot's own. */
  readonly missiles: readonly Contact[];
  /** The mines in the arc within `rules.mineRadarRange`, nearest first, this robot's own included. Not whose they are, nor whether they are live. */
  readonly mines: readonly Contact[];
  /** The replenishments in the arc, nearest first. No more than one is ever lying out. */
  readonly replenishments: readonly ReplenishmentContact[];
}

// ---------- Readings (fixed for the whole tick) ----------

/** This robot's readings. */
interface RobotReadings {
  /** The name it fights under in this battle. */
  readonly name: string;
  /** How far across the arena its centre is, from the left edge. */
  readonly x: number;
  /** How far up the arena its centre is, from the bottom edge. */
  readonly y: number;
  /** The compass heading the body faces: 0 is up, increasing clockwise. */
  readonly heading: number;
  /** How fast it is really moving in the direction it faces, in units per tick; negative when reversing. */
  readonly speed: number;
  /** The compass heading the turret points along, whichever way the body faces. */
  readonly turretHeading: number;
  /** The compass heading the radar points along, whichever way the body and turret face. Only a scan turns it. */
  readonly radarHeading: number;
  /** The health it has left. At 0 it is destroyed. */
  readonly health: number;
  /** Its gun: the shots left, and whether it is loaded. */
  readonly gun: WeaponReading;
  /** Its missiles: how many are left, and whether one is loaded. */
  readonly missile: WeaponReading;
  /** The mines it has left to lay. */
  readonly mine: WeaponReading;
  /** What a raised shield and a charge use. It refills by itself while the shield is down. */
  readonly energy: number;
  /** Its shield: whether it is up, which way it points, and how long until it can be raised again. */
  readonly shield: ShieldReading;
  /** Ticks left of the charge under way; 0 when not charging. */
  readonly chargeTicks: number;
}

/** This robot, as it stood at the end of the previous tick. */
declare const robot: RobotReadings;

/** The battle's readings. */
interface BattleReadings {
  /** The tick being played; 0 during setup. */
  readonly tick: number;
  /** How far the arena reaches across: the largest `x` there is. */
  readonly arenaWidth: number;
  /** How far the arena reaches up: the largest `y` there is. */
  readonly arenaHeight: number;
  /** Whether the drain is on: every robot is losing health, and no replenishment comes, until robots do each other enough damage again. */
  readonly draining: boolean;
}

/** The battle this robot is in. */
declare const battle: BattleReadings;

/** The numbers of the ruleset a battle is fought under. */
interface RulesetNumbers {
  /** The number the ruleset itself is known by. It goes up when the rules change. */
  readonly number: number;
  /** From a robot's centre to its edge. */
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
  /** The most degrees a scan turns the radar. */
  readonly radarTurnRate: number;
  /** The narrowest arc a scan may have, in degrees. */
  readonly radarArcMin: number;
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
  /** Units per tick. */
  readonly gunSpeed: number;
  /** Damage a gun shot does to the robot it hits. */
  readonly gunDamage: number;
  /** Ticks from one shot to the next. */
  readonly gunReload: number;
  /** The gun shots every robot starts with, and the most it can hold. */
  readonly gunAmmo: number;
  /** Units per tick. */
  readonly missileSpeed: number;
  /** Damage to a robot whose edge is at the centre of the blast. */
  readonly missileDamage: number;
  /** Ticks from one shot to the next. */
  readonly missileReload: number;
  /** The missiles every robot starts with, and the most it can hold. */
  readonly missileAmmo: number;
  /** How far a missile's blast reaches, measured to a robot's edge; damage falls to nothing there. */
  readonly blastRadius: number;
  /** The mines every robot starts with. */
  readonly mineAmmo: number;
  /** Ticks from laying one mine to laying the next. */
  readonly mineReload: number;
  /** Ticks after it is laid until a mine is live. Nothing sets it off before then. */
  readonly mineDelay: number;
  /** How near a robot's edge comes to a live mine to set it off. */
  readonly mineTrigger: number;
  /** Damage to a robot whose edge is at the centre of a mine's blast. */
  readonly mineDamage: number;
  /** How far a mine's blast reaches, measured to a robot's edge; damage falls to nothing there. */
  readonly mineBlastRadius: number;
  /** How far away a scan finds a mine. */
  readonly mineRadarRange: number;
  /** Ticks until the first replenishment appears, and from one being taken, or the drain stopping, until the next appears. */
  readonly replenishmentDelay: number;
  /** Health a repair restores, up to what a robot starts with. */
  readonly repairHealth: number;
  /** Gun rounds that ammunition restores, up to what a robot starts with. */
  readonly ammunitionGun: number;
  /** Missiles that ammunition restores as well, up to what a robot starts with. */
  readonly ammunitionMissile: number;
  /** Mines that ammunition restores as well, up to what a robot starts with. */
  readonly ammunitionMine: number;
  /** The energy every robot starts with, and the most it can hold. */
  readonly startEnergy: number;
  /** Energy that comes back each tick while no shield is up. */
  readonly energyRefill: number;
  /** Energy a raised shield uses each tick. */
  readonly shieldUpkeep: number;
  /** Energy a shield uses for each point of damage it stops. */
  readonly shieldHitCost: number;
  /** The least energy a shield can be raised with. */
  readonly shieldLeastEnergy: number;
  /** Degrees per tick a shield turns, once it is raised. */
  readonly shieldTurnRate: number;
  /** Ticks a shield stays down for, at least, once it is lowered or runs out of energy. */
  readonly shieldWait: number;
  /** Energy a charge uses, all of it as it begins. */
  readonly chargeCost: number;
  /** Ticks a charge lasts, unless it runs into something sooner. */
  readonly chargeTicks: number;
  /** The most speed a charge reaches, in units per tick. */
  readonly chargeSpeed: number;
  /** Speed a charge gains each tick. */
  readonly chargeAcceleration: number;
  /** Damage ramming does to the robot rammed, for each unit per tick at which the two were closing. */
  readonly rammingDamage: number;
  /** Damage ramming does to the robot that charged, for each unit per tick at which the two were closing. */
  readonly rammingDamageToSelf: number;
  /** The drain is on when robots have done too little damage to each other over this many ticks, the opening included. */
  readonly drainWindow: number;
  /** The damage in that time, by all robots together to each other, that keeps the drain off. */
  readonly drainLeastDamage: number;
  /** Ticks from the drain starting until it takes health, and from each time to the next. */
  readonly drainInterval: number;
  /** Health the drain takes from every robot each time. It never takes the last point. */
  readonly drainHealth: number;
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

/** Raises the shield along a compass heading, or turns it there if it is already up. It stays up until it is lowered or energy runs out, and weapons neither fire nor reload behind it. */
declare function raiseShield(heading: number): Reply;
/** Lowers the shield. */
declare function lowerShield(): Reply;

/** Charges the way the body faces: a burst well above top speed that rams the first robot it runs into. It cannot be steered or stopped, and a wall ends it. It lowers the shield. */
declare function charge(): Reply;

/** Lays a mine where the robot stands once it has moved this tick, if one is ready and the shield is down. Once live, any robot that comes to it sets it off, this one included. */
declare function layMine(): Reply;

/** Fires a weapon along the turret's heading, if it is loaded and the shield is down. */
declare function fire(weapon: Weapon): Reply;

/** Turns the radar towards a compass heading, the shortest way round and by no more than `rules.radarTurnRate` degrees, and looks from where it gets to with an arc `width` degrees wide. One scan a tick. */
declare function scan(heading: number, width: number): ScanResult;

// ---------- Handlers ----------

/** Sets the tick handler: what the game runs once every tick. */
declare function onTick(handler: () => void): void;
/** Sets what runs when this robot was hit in the previous tick, by a shot, a missile's blast, a mine or ramming, its own included. `weapon` is what did it, `damage` is the health it took, and `bearing` is the compass heading it came from. */
declare function onHit(handler: (hit: { readonly weapon: Harm; readonly damage: number; readonly bearing: number }) => void): void;
/** Sets what runs when this robot's shield stopped a gun shot or a missile's blast in the previous tick. `weapon` is which of the two, `damage` is what it stopped, and `bearing` is the compass heading it came from. */
declare function onShieldHit(handler: (hit: { readonly weapon: Weapon; readonly damage: number; readonly bearing: number }) => void): void;
/** Sets what runs when this robot ran into a wall, the boundary or another robot in the previous tick: once as contact begins, and again only after separating. `with` is which of the three, and `bearing` is the compass heading to it. */
declare function onCollide(handler: (bump: { readonly with: "wall" | "boundary" | "robot"; readonly bearing: number }) => void): void;
/** Sets what runs when one of this robot's shots or mines, or its ramming, damaged another robot in the previous tick. `weapon` is what did it, `target` is that robot's name, and `damage` is the health it took. */
declare function onShotLanded(handler: (shot: { readonly weapon: Harm; readonly target: string; readonly damage: number }) => void): void;
/** Sets what runs when this robot took a replenishment in the previous tick. `kind` is `"repair"` or `"ammunition"`; what it restored is in the readings already. */
declare function onReplenished(handler: (taken: { readonly kind: ReplenishmentKind }) => void): void;
/** Sets what runs when another robot was destroyed in the previous tick. `name` is that robot's name. */
declare function onRobotDestroyed(handler: (gone: { readonly name: string }) => void): void;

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
/** The point at a compass heading and a distance from this robot, such as where something the radar found is. */
declare function pointAt(bearing: number, distance: number): { x: number; y: number };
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
