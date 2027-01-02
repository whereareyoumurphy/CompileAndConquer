import { angleBetween, normaliseHeading } from "./angles.ts";
import type { Arena } from "./arena.ts";
import { validateArena } from "./arenaRules.ts";
import { startDrain } from "./drain.ts";
import { scan } from "./radar.ts";
import { seededRandom, type Random } from "./random.ts";
import type { LogEntry } from "./log.ts";
import { startMovement } from "./movement.ts";
import { rankRobots } from "./ranking.ts";
import { RECORDING_FORMAT_VERSION } from "./recordingFile.ts";
import { defaultRuleset, type Ruleset } from "./ruleset.ts";
import {
  refusedScan,
  startProgram,
  type ProgramEvent,
  type ProgramInstance,
  type Reply,
  type Sandbox,
} from "./sandbox.ts";
import { settleHits, type Killer, type Settlement } from "./settling.ts";
import { startPositions } from "./start.ts";
import { headingOf, tidy } from "./maths.ts";
import { explodeMines, type Mine, type MineHit } from "./mines.ts";
import {
  nextReplenishment,
  takersOf,
  type Replenishment,
  type ReplenishmentKind,
  type Stocks,
} from "./replenishments.ts";
import { flyProjectiles, type Hit, type Projectile, type Weapon } from "./weapons.ts";

export interface RobotEntry {
  name: string;
  /** The robot's program as its player wrote it. It is run as it stands, as JavaScript, unless `converted` is given. */
  program: string;
  /** What to run in the program's place, for a program written in a language that had to be converted. */
  converted?: ConvertedProgram;
}

/** A program converted to the JavaScript the engine runs. */
export interface ConvertedProgram {
  javascript: string;
  /**
   * For each line of the JavaScript, first line first, the line of the program as written
   * that it came from, or null for a line the conversion added. Logs give lines of the program as written.
   */
  lines: (number | null)[];
}

export interface BattleSetup {
  arena: Arena;
  robots: RobotEntry[];
  seed: number;
  /** Length of the battle in ticks. */
  timeLimit: number;
}

export interface RobotState {
  x: number;
  y: number;
  /** Compass heading in degrees: 0 is up, increasing clockwise. */
  heading: number;
  /** The compass heading the turret points along, whichever way the body faces. */
  turretHeading: number;
  /** The compass heading the radar points along, whichever way the body and turret face. Only a scan turns it. */
  radarHeading: number;
  /** Units per tick in the direction it faces, as it is really moving; negative in reverse. */
  speed: number;
  /** Nothing left means the robot has been destroyed: it stays in the list where it fell. */
  health: number;
  gunAmmo: number;
  missileAmmo: number;
  /** Ticks until the gun can fire again; 0 when it is loaded. It does not count down while the shield is up. */
  gunReload: number;
  missileReload: number;
  /** Mines it has left to lay. */
  mineAmmo: number;
  /** Ticks until it can lay another; as with a weapon's reload, it does not count down while the shield is up. */
  mineReload: number;
  energy: number;
  /** The compass heading the shield points along, the middle of the half it covers; null while it is down. */
  shieldHeading: number | null;
  /** Ticks until the shield can be raised again, if there is the energy for it and no charge under way. */
  shieldWait: number;
  /** Ticks left of the charge under way; 0 when there is none. */
  chargeTicks: number;
}

/** A scan a robot made: where its radar had turned to and looked, and how wide. It is made from where the robot stood as the tick began. */
export interface ScanHappening {
  type: "scan";
  /** Which robot, by its place in the recording's list of robots. */
  robot: number;
  heading: number;
  /** The arc in degrees, centred on the heading. */
  width: number;
}

/** A robot running into a wall, the boundary or another robot, as contact begins. Each robot in a robot-to-robot collision has its own. */
export interface CollisionHappening {
  type: "collision";
  robot: number;
  with: "wall" | "boundary" | "robot";
  /** The other robot, when it ran into one. */
  other?: number;
  /** The compass heading from the robot to what it ran into. */
  bearing: number;
}

/** A robot beginning a charge. */
export interface ChargeHappening {
  type: "charge";
  robot: number;
}

/** A robot firing a weapon. */
export interface ShotHappening {
  type: "shot";
  robot: number;
  weapon: Weapon;
  /** The projectile that left the turret, as the frames' lists of projectiles name it. */
  projectile: number;
}

/** A robot laying a mine. */
export interface MineLaidHappening {
  type: "mineLaid";
  robot: number;
  /** The mine, as the frames' lists of mines name it. */
  mine: number;
}

/** A missile exploding. */
export interface BlastHappening {
  type: "blast";
  /** The robot that fired the missile. */
  robot: number;
  projectile: number;
  x: number;
  y: number;
}

/** A mine exploding. */
export interface MineBlastHappening {
  type: "mineBlast";
  /** The robot that laid the mine, which may have been destroyed since. */
  robot: number;
  mine: number;
  x: number;
  y: number;
}

/** What any hit on a robot says. */
interface AnyHit {
  type: "hit";
  /** The robot that was hit. */
  robot: number;
  /** The robot that did it: the same robot, when it is caught in its own blast, set off its own mine or is hurt by its own ramming. */
  by: number;
  /**
   * The health it cost: a share of what the robot had left, if all that hit it together would have taken more, and
   * nothing if ramming was too slow to do any.
   */
  damage: number;
  /** The compass heading, from the robot hit, that it came from. */
  bearing: number;
  /** Where the shot struck, the centre of the blast, or where the two robots touched. */
  x: number;
  y: number;
}

/** A gun shot striking a robot, or a blast catching one. */
export interface ShotHitHappening extends AnyHit {
  weapon: Weapon;
  projectile: number;
}

/** A mine's blast catching a robot. */
export interface MineHitHappening extends AnyHit {
  weapon: "mine";
  mine: number;
}

/** What ramming did to one of the two robots. Each has its own. */
export interface RammingHitHappening extends AnyHit {
  weapon: "ramming";
}

export type HitHappening = ShotHitHappening | MineHitHappening | RammingHitHappening;

/** A robot's shield stopping a gun shot, or the part of a missile's blast that would have caught the robot. */
export interface ShieldHitHappening extends Omit<ShotHitHappening, "type" | "damage"> {
  type: "shieldHit";
  /** The damage it stopped: all that the shot would have done. */
  damage: number;
}

/** A robot's shield running out of energy, and so dropping. */
export interface ShieldOutHappening {
  type: "shieldOut";
  robot: number;
  /** The compass heading it pointed along. */
  heading: number;
}

/** A robot being destroyed, at the end of the tick its health ran out. */
export interface DestroyedHappening {
  type: "destroyed";
  robot: number;
  /**
   * Who did the most of the damage that took the last of its health: several, if they are level. It is the robot itself,
   * alone, when none did more of it than it did.
   */
  by: Killer[];
}

/** A robot taking a replenishment. Each of two that take the same one has its own. */
export interface ReplenishedHappening {
  type: "replenished";
  robot: number;
  kind: ReplenishmentKind;
  /** What it really gained, which is less than the whole where that would be more than it started with. */
  gained: Stocks;
}

/** One thing that happened in a tick. */
export type Happening =
  | ScanHappening
  | CollisionHappening
  | ChargeHappening
  | ShotHappening
  | MineLaidHappening
  | BlastHappening
  | MineBlastHappening
  | HitHappening
  | ShieldHitHappening
  | ShieldOutHappening
  | DestroyedHappening
  | ReplenishedHappening;

export interface Frame {
  tick: number;
  /** The state at the end of the tick. */
  robots: RobotState[];
  /** Every shot in flight at the end of the tick. */
  projectiles: Projectile[];
  /** Every mine lying in the arena at the end of the tick, in the order they were laid. */
  mines: Mine[];
  /** The replenishment lying in the arena at the end of the tick, or null when none is. */
  replenishment: Replenishment | null;
  /** Whether the drain is on at the end of the tick. */
  draining: boolean;
  /** What happened during the tick, in the order it happened. */
  happened: Happening[];
}

export interface RecordingHeader {
  formatVersion: typeof RECORDING_FORMAT_VERSION;
  ruleset: Ruleset;
  /** The QuickJS build the programs ran in. */
  quickjsVersion: string;
  arena: Arena;
  seed: number;
  timeLimit: number;
  /** Each robot's name and starting position. */
  robots: { name: string; x: number; y: number; heading: number }[];
}

export interface WeaponStatistics {
  /** Shots fired, mines laid or charges made. */
  fired: number;
  /** Those that damaged another robot. */
  hit: number;
  /** Damage done to other robots. */
  damage: number;
}

export interface ShieldStatistics {
  /** Hits stopped: gun shots, and missile blasts that would have caught the robot. */
  hits: number;
  /** Damage stopped. It is nobody's damage dealt or taken. */
  damage: number;
}

/** How one robot's battle went. */
export interface RobotStatistics {
  /** The health it ended the battle with. */
  health: number;
  /** Damage done to other robots. Damage a robot does to itself is not counted. */
  damageDealt: number;
  /** Damage taken, from any robot including itself. */
  damageTaken: number;
  /** The part of the damage taken that it did itself, with its own blasts and mines and by ramming. */
  damageToSelf: number;
  /** Other robots it destroyed, alone or level with others. */
  kills: number;
  gun: WeaponStatistics;
  missile: WeaponStatistics;
  mine: WeaponStatistics;
  /** Its charges, and the ramming they did. */
  charge: WeaponStatistics;
  shield: ShieldStatistics;
  /** Health it lost to the drain, which is damage dealt or taken by nobody. */
  lostToDrain: number;
  /** The replenishments it took, of each kind. */
  replenishments: { repairs: number; ammunition: number };
  /** The tick it was destroyed in, or the length of the battle. */
  ticksSurvived: number;
}

export interface BattleResult {
  /**
   * How the battle ended: a destruction left at most one robot standing, the drain brought every robot
   * still standing down to its last point of health, or time ran out.
   */
  ended: "last-robot-standing" | "drain" | "time-limit";
  /** The battle's length in ticks. */
  ticks: number;
  /** Every robot with its place, best first. Robots that could not be separated share a place. */
  ranking: { robot: number; place: number }[];
  /** Each robot's statistics, by its place in the recording's list of robots. */
  statistics: RobotStatistics[];
}

/** The complete record of a battle from which it can be watched again. */
export interface Recording {
  header: RecordingHeader;
  /** The start (tick 0), then the full state at the end of every tick. */
  frames: Frame[];
  result: BattleResult;
  /**
   * What only a robot's owner may see, by the robot's place in the list of robots: null where
   * a robot's private part has been left out. Everything else in a recording is public.
   */
  private: (RobotPrivate | null)[];
}

/** The private part of a recording for one robot. */
export interface RobotPrivate {
  /** The robot's program, as it entered the battle. */
  program: string;
  log: LogEntry[];
  /** The budget its program used in setup (first) and then in each tick, in whole units. */
  budgetUsed: number[];
}

/** One of a robot's weapons, or its mines. */
interface WeaponState {
  ammo: number;
  /** Ticks until it can fire again. */
  reload: number;
  /** Whether the program has asked to fire it, or to lay a mine, this tick. */
  firing: boolean;
}

/** A robot in play: its state plus the standing orders its program has given. */
interface Robot {
  name: string;
  state: RobotState;
  /** What the program reads this tick: the state at the end of the previous tick. */
  readings: RobotState;
  targetHeading: number;
  targetTurretHeading: number;
  targetSpeed: number;
  /** The heading its shield is to be up along, or null for it to be down. */
  targetShieldHeading: number | null;
  /** Whether the program has asked to charge this tick. */
  startingCharge: boolean;
  /** The speed it is working at: more than its speed only while it leans on another robot. */
  effort: number;
  /** Whether the one scan allowed this tick has been made. */
  scanned: boolean;
  /** Where this robot's radar error comes from: a stream of its own, so no scan shifts another robot's. */
  radarRandom: Random;
  gun: WeaponState;
  missile: WeaponState;
  mine: WeaponState;
  /** The tick it was destroyed in; null while it stands. */
  destroyedAt: number | null;
  /** Who took the last of its health; empty while it has any. */
  killers: Killer[];
  statistics: RobotStatistics;
  /** What its program is to be told of at the start of its next turn. */
  events: ProgramEvent[];
}

/** What a ramming does to one of the two robots, told as a shot's hit is. */
interface RammingHit extends Omit<Hit, "projectile" | "weapon"> {
  weapon: "ramming";
}
/** Anything that takes health from a robot. */
type Blow = Hit | MineHit | RammingHit;

const ACCEPTED: Reply = { ok: true, reason: "", clamped: false };
const CLAMPED: Reply = { ok: true, reason: "", clamped: true };
const refused = (reason: Reply["reason"]): Reply => ({ ok: false, reason, clamped: false });
const BAD_VALUE = refused("bad-value");
const WEAPONS = ["gun", "missile"] as const;
/** Everything that a raised shield keeps from being used and from reloading. */
const ARMS = [...WEAPONS, "mine"] as const;

export interface BattleOptions {
  /** Called after each tick is computed, with the number of ticks done so far. */
  onProgress?: (tick: number) => void;
}

/**
 * Computes a whole battle. The same programs, arena, seed and ruleset always give the
 * same recording; wall-clock time never changes the result.
 */
export function runBattle(setup: BattleSetup, sandbox: Sandbox, options: BattleOptions = {}): Recording {
  const rules = defaultRuleset;
  const { arena } = setup;
  const problems = validateArena(arena, rules);
  if (problems.length > 0) {
    throw new Error(`The arena "${arena.name}" cannot be used. ${problems.map((p) => p.message).join(" ")}`);
  }
  const random = seededRandom(setup.seed);
  const starts = startPositions(setup.robots.length, arena, rules, random);
  const robots: Robot[] = starts.map((start, i) => {
    // The turret and the radar start aligned with the body.
    const state = {
      ...start,
      turretHeading: start.heading,
      radarHeading: start.heading,
      speed: 0,
      health: rules.startHealth,
      gunAmmo: rules.gunAmmo,
      missileAmmo: rules.missileAmmo,
      gunReload: 0,
      missileReload: 0,
      mineAmmo: rules.mineAmmo,
      mineReload: 0,
      energy: rules.startEnergy,
      shieldHeading: null,
      shieldWait: 0,
      chargeTicks: 0,
    };
    return {
      name: setup.robots[i]!.name,
      state,
      readings: { ...state },
      targetHeading: start.heading,
      targetTurretHeading: start.heading,
      targetSpeed: 0,
      targetShieldHeading: null,
      startingCharge: false,
      effort: 0,
      scanned: false,
      radarRandom: seededRandom(Math.floor(random() * 2 ** 32)),
      gun: { ammo: rules.gunAmmo, reload: 0, firing: false },
      missile: { ammo: rules.missileAmmo, reload: 0, firing: false },
      mine: { ammo: rules.mineAmmo, reload: 0, firing: false },
      destroyedAt: null,
      killers: [],
      statistics: {
        health: rules.startHealth,
        damageDealt: 0,
        damageTaken: 0,
        damageToSelf: 0,
        kills: 0,
        gun: { fired: 0, hit: 0, damage: 0 },
        missile: { fired: 0, hit: 0, damage: 0 },
        mine: { fired: 0, hit: 0, damage: 0 },
        charge: { fired: 0, hit: 0, damage: 0 },
        shield: { hits: 0, damage: 0 },
        lostToDrain: 0,
        replenishments: { repairs: 0, ammunition: 0 },
        ticksSurvived: 0,
      },
      events: [],
    };
  });
  /** Takes a robot's shield down, and starts the wait before it can be raised again. */
  const dropShield = (robot: Robot) => {
    robot.state.shieldHeading = null;
    robot.targetShieldHeading = null;
    robot.state.shieldWait = rules.shieldWait;
  };
  const standing = () => robots.filter((robot) => robot.destroyedAt === null);
  const moveRobots = startMovement(arena, rules);
  const programs: ProgramInstance[] = [];
  let projectiles: Projectile[] = [];
  let nextProjectile = 1;
  let mines: Mine[] = [];
  let nextMine = 1;
  /** The mines that a mine's blast reached in the tick before, by their ids: they go off in this one. */
  let reachedMines: ReadonlySet<number> = new Set();
  let replenishment: Replenishment | null = null;
  /** The tick at whose end the next replenishment appears, once none is lying out. */
  let nextReplenishmentAt = rules.replenishmentDelay;
  const followDrain = startDrain(rules);
  let draining = false;
  /** The damage robots have done to each other so far in the tick being computed. */
  let dealt = 0;
  /** What has happened so far in the tick being computed. */
  let happened: Happening[] = [];
  const readingsOf = (robot: Robot, tick: number) => ({ tick, draining, ...robot.readings });
  /** Asks for a robot's weapon to be fired, or a mine laid, later in the tick. */
  const askFor = (robot: Robot, name: (typeof ARMS)[number]): Reply => {
    // A shield raised earlier in this same tick counts, and one lowered in it does not.
    if (robot.targetShieldHeading !== null) return refused("shield-up");
    const weapon = robot[name];
    if (weapon.ammo === 0) return refused("no-ammo");
    if (weapon.reload > 0 || weapon.firing) return refused("reloading");
    // It happens once the turret has turned and the robot has moved.
    weapon.firing = true;
    return ACCEPTED;
  };
  /** The shots and mines that have damaged another robot this tick: each counts once as a hit, however many it caught. */
  let landed = new Set<string>();
  /** Takes the health that hits in one step of the tick, which nothing now stops, come to together. Answers with what each took. */
  const settle = (hits: Blow[]): Settlement<Blow>["taken"] => {
    const { taken, killers } = settleHits(hits, (robot) => robots[robot]!.state.health);
    for (const [hit, damage] of taken) robots[hit.robot]!.state.health -= damage;
    for (const [robot, by] of killers) {
      // Shares can come to a hair more or less than the whole.
      robots[robot]!.state.health = 0;
      robots[robot]!.killers = by;
    }
    return taken;
  };
  /** Tells of a hit and the health it took, and counts it. */
  const countHit = (hit: Blow, damage: number) => {
    const target = robots[hit.robot]!;
    const owner = robots[hit.owner]!;
    const { bearing, x, y } = hit;
    const by =
      hit.weapon === "ramming"
        ? { weapon: hit.weapon }
        : hit.weapon === "mine"
          ? { weapon: hit.weapon, mine: hit.mine }
          : { weapon: hit.weapon, projectile: hit.projectile };
    happened.push({ type: "hit", robot: hit.robot, by: hit.owner, ...by, damage, bearing, x, y });
    if (damage === 0) return;
    target.statistics.damageTaken += damage;
    // What a robot does to itself is damage taken, and is credited to nobody.
    if (owner === target) {
      target.statistics.damageToSelf += damage;
      return;
    }
    owner.statistics.damageDealt += damage;
    dealt += damage;
    if (hit.weapon === "ramming") {
      owner.statistics.charge.damage += damage;
      owner.statistics.charge.hit++;
      return;
    }
    owner.statistics[hit.weapon].damage += damage;
    const what = hit.weapon === "mine" ? `mine ${hit.mine}` : `shot ${hit.projectile}`;
    if (!landed.has(what)) owner.statistics[hit.weapon].hit++;
    landed.add(what);
  };

  try {
    robots.forEach((robot, i) => {
      programs.push(
        startProgram(
          sandbox,
          setup.robots[i]!.converted?.javascript ?? setup.robots[i]!.program,
          {
            name: robot.name,
            arenaWidth: arena.width,
            arenaHeight: arena.height,
            rules,
            // Each robot draws from its own stream, so one program's use of random never shifts another's.
            random: seededRandom(Math.floor(random() * 2 ** 32)),
            start: readingsOf(robot, 0),
            act(action, value) {
              if (action === "lowerShield") {
                robot.targetShieldHeading = null;
                return ACCEPTED;
              }
              if (action === "layMine") return askFor(robot, "mine");
              const charging = robot.startingCharge || robot.state.chargeTicks > 0;
              if (action === "charge") {
                if (charging) return refused("charging");
                if (robot.state.energy < rules.chargeCost) return refused("no-energy");
                robot.startingCharge = true;
                robot.targetShieldHeading = null;
                return ACCEPTED;
              }
              if (value === undefined || Number.isNaN(value)) return BAD_VALUE;
              if (action === "setSpeed") {
                robot.targetSpeed = Math.min(rules.topSpeedForward, Math.max(-rules.topSpeedReverse, value));
                return robot.targetSpeed === value ? ACCEPTED : CLAMPED;
              }
              if (!Number.isFinite(value)) return BAD_VALUE;
              if (action === "raiseShield") {
                if (charging) return refused("charging");
                if (ARMS.some((name) => robot[name].firing)) return refused("firing");
                // One that is up is only turned, whatever energy is left.
                if (robot.state.shieldHeading === null) {
                  if (robot.state.shieldWait > 0) return refused("shield-waiting");
                  if (robot.state.energy < rules.shieldLeastEnergy) return refused("no-energy");
                }
                robot.targetShieldHeading = normaliseHeading(value);
                return ACCEPTED;
              }
              // A turn-by or aim-by becomes a fixed target heading when it is requested.
              if (action === "turnTo") robot.targetHeading = normaliseHeading(value);
              else if (action === "turnBy") robot.targetHeading = normaliseHeading(robot.readings.heading + value);
              else if (action === "aimTo") robot.targetTurretHeading = normaliseHeading(value);
              else robot.targetTurretHeading = normaliseHeading(robot.readings.turretHeading + value);
              return ACCEPTED;
            },
            fire(name) {
              return name === "gun" || name === "missile" ? askFor(robot, name) : BAD_VALUE;
            },
            scan(heading, width) {
              if (heading === undefined || !Number.isFinite(heading) || width === undefined || Number.isNaN(width)) {
                return refusedScan("bad-value", robot.state.radarHeading);
              }
              if (robot.scanned) return refusedScan("already-scanned", robot.state.radarHeading);
              robot.scanned = true;
              const arc = Math.min(rules.radarArcMax, Math.max(rules.radarArcMin, width));
              // The radar turns as the scan is made, as far as it can towards the heading asked for, and looks from there.
              const radarHeading = turnTowards(
                robot.state.radarHeading,
                normaliseHeading(heading),
                rules.radarTurnRate,
              );
              robot.state.radarHeading = radarHeading;
              // A scan is answered at once, from the snapshot every program sees this tick.
              const look = { x: robot.readings.x, y: robot.readings.y, heading: radarHeading, width: arc };
              const others = standing()
                .filter((other) => other !== robot)
                .map((other) => ({
                  name: other.name,
                  shieldUp: other.readings.shieldHeading !== null,
                  ...other.readings,
                }));
              // Gun shots are invisible to radar, and a robot's radar ignores its own missiles.
              const missiles = projectiles.filter(
                (projectile) => projectile.weapon === "missile" && projectile.owner !== i,
              );
              happened.push({ type: "scan", robot: i, heading: radarHeading, width: arc });
              return {
                ok: true,
                reason: "",
                clamped: arc !== width,
                heading: radarHeading,
                ...scan(look, others, missiles, mines, replenishment, arena, rules, robot.radarRandom),
              };
            },
          },
          setup.robots[i]!.converted?.lines,
        ),
      );
    });
    // Where the replenishments come from: a stream of its own, so nothing a robot does changes what comes.
    const replenishmentRandom = seededRandom(Math.floor(random() * 2 ** 32));
    const snapshot = (tick: number): Frame => ({
      tick,
      robots: robots.map((r) => ({ ...r.state })),
      projectiles: projectiles.map((p) => ({ ...p })),
      mines: mines.map((mine) => ({ ...mine })),
      replenishment: replenishment && { ...replenishment },
      draining,
      happened,
    });

    const frames = [snapshot(0)];
    const budgetUsed = programs.map((program) => [program.budgetUsed]);
    let ended: BattleResult["ended"] = "time-limit";
    for (let tick = 1; tick <= setup.timeLimit; tick++) {
      happened = [];
      landed = new Set();
      dealt = 0;
      // 1. Every program runs against the same snapshot: the state at the end of the previous tick.
      for (const robot of robots) {
        robot.readings = { ...robot.state };
        robot.scanned = false;
      }
      robots.forEach((robot, i) => {
        if (robot.destroyedAt !== null) return;
        const running = programs[i]!.runTick(readingsOf(robot, tick), robot.events);
        budgetUsed[i]![tick] = programs[i]!.budgetUsed;
        robot.events = [];
        // An idle robot has no orders: it brakes to a halt, stops turning and aiming, and lowers its shield. Nothing
        // cancels a charge already under way.
        if (!running) {
          robot.targetSpeed = 0;
          robot.targetHeading = robot.state.heading;
          robot.targetTurretHeading = robot.state.turretHeading;
          robot.targetShieldHeading = null;
          robot.startingCharge = false;
        }
      });
      const inPlay = robots.map((robot, i) => ({ robot, i })).filter(({ robot }) => robot.destroyedAt === null);

      // 2. Shields go up or down, and charges begin and are paid for. A shield raised this tick protects this tick.
      for (const { robot, i } of inPlay) {
        const { state, targetShieldHeading } = robot;
        if (state.shieldHeading === null) state.shieldHeading = targetShieldHeading;
        else if (targetShieldHeading === null) dropShield(robot);
        // The tick a shield is lowered in is the first of its wait, as the tick a weapon fires in is of its reload.
        if (state.shieldWait > 0) state.shieldWait--;
        if (!robot.startingCharge) continue;
        robot.startingCharge = false;
        state.energy = tidy(state.energy - rules.chargeCost);
        state.chargeTicks = rules.chargeTicks;
        robot.statistics.charge.fired++;
        happened.push({ type: "charge", robot: i });
      }

      // 3. Bodies, turrets and shields turn, each towards its own compass heading. A charging body does not.
      for (const { robot } of inPlay) {
        const { state } = robot;
        if (state.shieldHeading !== null && robot.targetShieldHeading !== null)
          state.shieldHeading = turnTowards(state.shieldHeading, robot.targetShieldHeading, rules.shieldTurnRate);
        if (state.chargeTicks === 0)
          state.heading = turnTowards(state.heading, robot.targetHeading, rules.bodyTurnRate);
        state.turretHeading = turnTowards(state.turretHeading, robot.targetTurretHeading, rules.turretTurnRate);
      }

      // 4. Speeds change, robots move, slide round each other and stop at walls, and ramming does its damage.
      for (const { robot } of inPlay) {
        const { state, targetSpeed, effort } = robot;
        if (state.chargeTicks > 0) {
          state.speed = robot.effort = Math.min(rules.chargeSpeed, state.speed + rules.chargeAcceleration);
          continue;
        }
        state.speed = nextSpeed(state.speed, targetSpeed, rules);
        // Asked to stop, or to go the other way, a robot gives up leaning at once.
        robot.effort = effort * targetSpeed > 0 ? nextSpeed(effort, targetSpeed, rules) : state.speed;
      }
      const { collisions, rammings } = moveRobots(inPlay.map(({ robot }) => robot));
      for (const collision of collisions) {
        const { other, bearing } = collision;
        const robot = inPlay[collision.robot]!.i;
        if (other === undefined) happened.push({ type: "collision", robot, with: collision.with, bearing });
        else happened.push({ type: "collision", robot, with: collision.with, other: inPlay[other]!.i, bearing });
      }

      const ramHits = rammings.flatMap(({ mutual, closing, bearing, x, y, ...ramming }): RammingHit[] => {
        const [robot, other] = [inPlay[ramming.robot]!.i, inPlay[ramming.other]!.i];
        // Tidied first, so that rounding never turns on what sines and cosines leave behind.
        const damageAt = (rate: number) => Math.round(tidy(closing * rate));
        const toOther = damageAt(rules.rammingDamage);
        const back = normaliseHeading(bearing + 180);
        // One that was charging too takes and does a target's damage. Otherwise what the first suffers is its own doing.
        const [owner, damage] = mutual ? [other, toOther] : [robot, damageAt(rules.rammingDamageToSelf)];
        return [
          { weapon: "ramming", owner: robot, robot: other, damage: toOther, bearing: back, x, y },
          { weapon: "ramming", owner, robot, damage, bearing, x, y },
        ];
      });
      const takenByRamming = settle(ramHits);
      for (const hit of ramHits) countHit(hit, takenByRamming.get(hit)!);
      for (const { robot } of inPlay) if (robot.state.chargeTicks > 0) robot.state.chargeTicks--;

      // 5. Weapons and mines reload, except behind a raised shield. New mines are laid, and shots fired this tick leave
      // the turret.
      for (const { robot, i } of inPlay) {
        for (const name of ARMS) {
          const weapon = robot[name];
          if (weapon.reload > 0 && robot.state.shieldHeading === null) weapon.reload--;
          if (!weapon.firing) continue;
          weapon.firing = false;
          weapon.ammo--;
          // The tick it fires in is the first of its reload.
          weapon.reload = rules[`${name}Reload`] - 1;
          robot.statistics[name].fired++;
          if (name === "mine") {
            const { x, y } = robot.state;
            const mine = { id: nextMine++, owner: i, x, y, liveAt: tick + rules.mineDelay };
            mines.push(mine);
            happened.push({ type: "mineLaid", robot: i, mine: mine.id });
            continue;
          }
          const projectile = {
            id: nextProjectile++,
            weapon: name,
            owner: i,
            x: robot.state.x,
            y: robot.state.y,
            heading: robot.state.turretHeading,
          };
          projectiles.push(projectile);
          happened.push({ type: "shot", robot: i, weapon: name, projectile: projectile.id });
        }
        for (const name of ARMS) {
          robot.state[`${name}Ammo`] = robot[name].ammo;
          robot.state[`${name}Reload`] = robot[name].reload;
        }
      }

      // 6. Projectiles move and mines are set off; shots and missile blasts do their damage unless a shield stops them,
      // and no shield stops a mine. A destroyed robot's shots fly on, and its mines lie on. Who is hit, and how much
      // each hit takes of what a robot has left, is settled before any of it is told of.
      const states = robots.map((robot) => robot.state);
      const flight = flyProjectiles(projectiles, states, arena, rules);
      projectiles = flight.flying;
      const { lying, exploded, reached } = explodeMines(mines, reachedMines, flight.blasts, states, tick, rules);
      mines = lying;
      reachedMines = reached;
      const taken = settle([
        ...flight.hits.filter((hit) => !coveredByShield(robots[hit.robot]!.state, hit)),
        ...exploded.flatMap(({ hits }) => hits),
      ]);
      const applyHit = (hit: Hit) => {
        const target = robots[hit.robot]!;
        if (coveredByShield(target.state, hit)) {
          const { projectile, weapon, bearing, x, y } = hit;
          // However little energy is left, it stops the whole of this hit, and of any other from its side this tick.
          target.state.energy = Math.max(0, tidy(target.state.energy - hit.damage * rules.shieldHitCost));
          target.statistics.shield.hits++;
          target.statistics.shield.damage += hit.damage;
          happened.push({
            type: "shieldHit",
            robot: hit.robot,
            by: hit.owner,
            weapon,
            projectile,
            damage: hit.damage,
            bearing,
            x,
            y,
          });
          return;
        }
        countHit(hit, taken.get(hit)!);
      };
      // In the order the shots were fired; a blast comes before the hits it causes.
      const blasts = new Map(flight.blasts.map((blast) => [blast.projectile, blast]));
      let last: number | undefined;
      for (const hit of flight.hits) {
        const blast = blasts.get(hit.projectile);
        if (blast && hit.projectile !== last)
          happened.push({ type: "blast", robot: blast.owner, projectile: blast.projectile, x: blast.x, y: blast.y });
        blasts.delete(hit.projectile);
        last = hit.projectile;
        applyHit(hit);
      }
      // Blasts that caught nothing.
      for (const blast of blasts.values())
        happened.push({ type: "blast", robot: blast.owner, projectile: blast.projectile, x: blast.x, y: blast.y });
      // Mines after shots, in the order they were laid. No shield stops them.
      for (const { mine, hits } of exploded) {
        happened.push({ type: "mineBlast", robot: mine.owner, mine: mine.id, x: mine.x, y: mine.y });
        for (const hit of hits) countHit(hit, taken.get(hit)!);
      }

      // 7. Energy refills, or pays for a raised shield. A shield with none left drops.
      for (const { robot, i } of inPlay) {
        const { state } = robot;
        if (state.shieldHeading === null) {
          state.energy = Math.min(rules.startEnergy, tidy(state.energy + rules.energyRefill));
          continue;
        }
        state.energy = Math.max(0, tidy(state.energy - rules.shieldUpkeep));
        if (state.energy > 0) continue;
        happened.push({ type: "shieldOut", robot: i, heading: state.shieldHeading });
        dropShield(robot);
      }

      // 8. Robots at zero health are destroyed, all at once. Their programs stop there.
      const fallen = inPlay.filter(({ robot }) => robot.state.health === 0);
      for (const { robot, i } of fallen) {
        robot.destroyedAt = tick;
        robot.state.speed = 0;
        robot.state.shieldHeading = null;
        robot.state.chargeTicks = 0;
        programs[i]!.dispose();
        for (const killer of robot.killers) if (killer.robot !== i) robots[killer.robot]!.statistics.kills++;
        happened.push({ type: "destroyed", robot: i, by: robot.killers });
      }

      // 9. A replenishment is taken by a robot still standing.
      const takers = replenishment ? takersOf(replenishment, states, rules) : [];
      for (const { robot: i, gained } of takers) {
        const { kind } = replenishment!;
        const robot = robots[i]!;
        const { state } = robot;
        state.health += gained.health;
        for (const name of ARMS) {
          robot[name].ammo += gained[`${name}Ammo`];
          state[`${name}Ammo`] = robot[name].ammo;
        }
        robot.statistics.replenishments[kind === "repair" ? "repairs" : "ammunition"]++;
        happened.push({ type: "replenished", robot: i, kind, gained });
      }
      if (takers.length > 0) {
        replenishment = null;
        nextReplenishmentAt = tick + rules.replenishmentDelay;
      }

      // 10. The drain takes its health, if it is on, but never the last point.
      const drain = followDrain(dealt);
      if (draining && !drain.on) nextReplenishmentAt = tick + rules.replenishmentDelay;
      draining = drain.on;
      if (drain.takes) {
        for (const { state, statistics } of standing()) {
          const lost = Math.min(rules.drainHealth, state.health - 1);
          state.health -= lost;
          statistics.lostToDrain += lost;
        }
      }
      // A replenishment lying out vanishes when the drain starts, and none comes while it is on. Otherwise the next
      // appears once its time has come, at the end of the tick, so that each lies out for a tick at least, for all to
      // see, before it can be taken.
      if (draining) replenishment = null;
      else if (!replenishment && tick >= nextReplenishmentAt)
        replenishment = nextReplenishment(arena.replenishmentSpots, replenishmentRandom);

      // The robots still standing are told next tick what happened to them and because of them, in order.
      const tell = (robot: number, event: ProgramEvent) => {
        if (robots[robot]!.destroyedAt === null) robots[robot]!.events.push(event);
      };
      const tellLanded = ({ by, robot, weapon, damage }: HitHappening) => {
        // A shot, a mine or a ramming lands when it damages another robot: what a robot does to itself is only a hit.
        if (damage > 0 && by !== robot)
          tell(by, { type: "shotLanded", event: { weapon, target: robots[robot]!.name, damage } });
      };
      // All that ramming did to others is told before what it cost anyone. Two that ram each other then hear of it in
      // the same order, whichever is listed first.
      const rammed = happened.filter((happening) => happening.type === "hit" && happening.weapon === "ramming");
      for (const happening of happened) {
        if (happening === rammed[0]) rammed.forEach(tellLanded);
        if (happening.type === "collision") {
          tell(happening.robot, { type: "collide", event: { with: happening.with, bearing: happening.bearing } });
        } else if (happening.type === "hit" && happening.damage > 0) {
          const { weapon, damage, bearing } = happening;
          tell(happening.robot, { type: "hit", event: { weapon, damage, bearing } });
          if (weapon !== "ramming") tellLanded(happening);
        } else if (happening.type === "shieldHit") {
          const { weapon, damage, bearing } = happening;
          tell(happening.robot, { type: "shieldHit", event: { weapon, damage, bearing } });
        } else if (happening.type === "replenished") {
          tell(happening.robot, { type: "replenished", event: { kind: happening.kind } });
        } else if (happening.type === "destroyed") {
          robots.forEach((_, i) => tell(i, { type: "robotDestroyed", event: { name: robots[happening.robot]!.name } }));
        }
      }

      for (const used of budgetUsed) used[tick] ??= 0;
      frames.push(snapshot(tick));
      options.onProgress?.(tick);

      // 11. The battle ends when a destruction leaves no more than one robot standing, or when the drain has nothing
      // left to take.
      if (fallen.length > 0 && standing().length <= 1) {
        ended = "last-robot-standing";
        break;
      }
      if (draining && standing().every(({ state }) => state.health <= 1)) {
        ended = "drain";
        break;
      }
    }

    const ticks = frames.length - 1;
    for (const robot of robots) {
      robot.statistics.health = robot.state.health;
      robot.statistics.ticksSurvived = robot.destroyedAt ?? ticks;
    }
    const places = rankRobots(
      robots.map((robot) => ({
        destroyedAt: robot.destroyedAt,
        health: robot.state.health,
        damageDealt: robot.statistics.damageDealt,
      })),
    );
    return {
      header: {
        formatVersion: RECORDING_FORMAT_VERSION,
        ruleset: rules,
        quickjsVersion: sandbox.quickjsVersion,
        arena,
        seed: setup.seed,
        timeLimit: setup.timeLimit,
        robots: robots.map((r, i) => ({ name: r.name, ...starts[i]! })),
      },
      frames,
      result: {
        ended,
        ticks,
        ranking: places
          .map((place, robot) => ({ robot, place }))
          .sort((a, b) => a.place - b.place || a.robot - b.robot),
        statistics: robots.map((robot) => robot.statistics),
      },
      private: robots.map((_, i) => ({
        program: setup.robots[i]!.program,
        log: programs[i]!.log,
        budgetUsed: budgetUsed[i]!,
      })),
    };
  } finally {
    for (const program of programs) program.dispose();
  }
}

/**
 * Whether a robot's shield is up and covers the side a hit came to: where a gun shot struck the body, or the
 * direction of a blast's centre. It covers exactly half the robot, a quarter turn either way from its heading.
 */
function coveredByShield({ x, y, shieldHeading }: RobotState, hit: Hit): boolean {
  return shieldHeading !== null && Math.abs(angleBetween(shieldHeading, headingOf(hit.x - x, hit.y - y))) <= 90;
}

/** One tick's turn towards a target heading, the shortest way round, at no more than `rate` degrees. */
function turnTowards(heading: number, target: number, rate: number): number {
  const turn = angleBetween(heading, target);
  return Math.abs(turn) <= rate ? target : normaliseHeading(heading + Math.sign(turn) * rate);
}

/** One tick's change of speed: braking towards a standstill, accelerating away from one. */
function nextSpeed(speed: number, target: number, rules: Ruleset): number {
  if (speed > 0 && target < speed) return Math.max(speed - rules.braking, target, 0);
  if (speed < 0 && target > speed) return Math.min(speed + rules.braking, target, 0);
  if (target > speed) return Math.min(speed + rules.acceleration, target);
  return Math.max(speed - rules.acceleration, target);
}
