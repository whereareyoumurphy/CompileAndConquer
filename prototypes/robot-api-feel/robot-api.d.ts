// PROTOTYPE - throwaway draft of the robot API, for reacting to. Not production.
// Everything a program can see is declared here. Names are proposals.

// ---------- Plain values ----------

type Weapon = "gun" | "missile";

/** Why an action was refused. Empty text when it was accepted. */
type Refusal = "" | "reloading" | "no-ammo" | "already-scanned" | "bad-value";

/** What every action answers. */
interface Reply {
  ok: boolean;       // true if the action was accepted
  reason: Refusal;   // why not, when ok is false
  clamped: boolean;  // true if a too-large number was cut down to the limit
}

interface WeaponReading {
  ammo: number;        // shots left
  reloadTicks: number; // ticks until it can fire again (0 = ready)
  ready: boolean;      // loaded and has ammo
}

/** Something the radar found. Bearing is a compass heading from this robot. */
interface Contact {
  bearing: number;
  distance: number;
}

interface RobotContact extends Contact {
  name: string;
}

interface ScanResult extends Reply {
  wallSeen: boolean;       // a wall or the boundary is within range on the centre line
  wallDistance: number;    // distance to it (only meaningful when wallSeen)
  robots: RobotContact[];  // nearest first
  missiles: Contact[];     // nearest first
}

// ---------- Readings (fixed for the whole tick) ----------

declare const robot: {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly heading: number;        // compass: 0 is up, clockwise
  readonly speed: number;          // negative when reversing
  readonly turretHeading: number;
  readonly health: number;
  readonly gun: WeaponReading;
  readonly missile: WeaponReading;
};

declare const battle: {
  readonly tick: number;
  readonly arenaWidth: number;
  readonly arenaHeight: number;
};

/** The ruleset's numbers, so programs need not hard-code them. */
declare const rules: {
  readonly topSpeed: number;        // 6
  readonly reverseSpeed: number;    // 3
  readonly turnRate: number;        // 6 degrees per tick
  readonly turretRate: number;      // 12 degrees per tick
  readonly radarRange: number;      // 600
  readonly gunSpeed: number;        // 20
  readonly missileSpeed: number;    // 8
  readonly blastRadius: number;     // 40
  readonly robotRadius: number;     // 20
};

/** Budget left this tick. The one reading that changes while the program runs. */
declare function budgetLeft(): number;

// ---------- Actions ----------

/** Target speed. Negative reverses. Stays in force until changed. */
declare function setSpeed(speed: number): Reply;

/** Turn the body to a compass heading, the shortest way round. */
declare function turnTo(heading: number): Reply;
/** Turn the body by this many degrees from where it faces now. Positive is clockwise. */
declare function turnBy(degrees: number): Reply;

/** Aim the turret at a compass heading, the shortest way round. */
declare function aimTo(heading: number): Reply;
/** Swing the turret by this many degrees from where it points now. */
declare function aimBy(degrees: number): Reply;

/** Fire along the turret's current heading. */
declare function fire(weapon: Weapon): Reply;

/** Look along a heading with an arc 1 to 45 degrees wide. One scan per tick. */
declare function scan(heading: number, width: number): ScanResult;

// ---------- Handlers ----------

declare function onTick(handler: () => void): void;
declare function onHit(handler: (hit: { weapon: Weapon; damage: number; bearing: number }) => void): void;
declare function onCollide(handler: (bump: { with: "wall" | "robot"; bearing: number }) => void): void;
declare function onShotLanded(handler: (shot: { weapon: Weapon; target: string; damage: number }) => void): void;
declare function onRobotDestroyed(handler: (gone: { name: string }) => void): void;

// ---------- Helpers ----------

/** Write to this robot's log. The game adds the tick number. */
declare function log(...values: unknown[]): void;

/** A number from 0 up to (not including) 1, drawn from the battle's seed. */
declare function random(): number;

/** Degrees to turn to get from one heading to another: -180 to 180, positive clockwise. */
declare function angleBetween(from: number, to: number): number;
/** Compass heading from this robot to a point. */
declare function headingTo(x: number, y: number): number;
/** Distance from this robot to a point. */
declare function distanceTo(x: number, y: number): number;
