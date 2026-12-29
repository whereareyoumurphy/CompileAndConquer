import { angleBetween, normaliseHeading } from "./angles.ts";
import type { Arena } from "./arena.ts";
import { validateArena } from "./arenaRules.ts";
import { scan } from "./radar.ts";
import { seededRandom, type Random } from "./random.ts";
import type { LogEntry } from "./log.ts";
import { moveRobots } from "./movement.ts";
import { rankRobots } from "./ranking.ts";
import { RECORDING_FORMAT_VERSION } from "./recordingFile.ts";
import { defaultRuleset, type Ruleset } from "./ruleset.ts";
import { refusedScan, startProgram, type ProgramEvent, type ProgramInstance, type Reply, type Sandbox } from "./sandbox.ts";
import { startPositions } from "./start.ts";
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
  /** Units per tick; negative in reverse. */
  speed: number;
  /** Nothing left means the robot has been destroyed: it stays in the list where it fell. */
  health: number;
  gunAmmo: number;
  missileAmmo: number;
}

/** A scan a robot made: where its radar looked, and how wide. It is made from where the robot stood as the tick began. */
export interface ScanHappening {
  type: "scan";
  /** Which robot, by its place in the recording's list of robots. */
  robot: number;
  heading: number;
  /** The arc in degrees, centred on the heading. */
  width: number;
}

/** A robot running into a wall, the boundary or another robot. Each robot in a robot-to-robot collision has its own. */
export interface CollisionHappening {
  type: "collision";
  robot: number;
  with: "wall" | "boundary" | "robot";
  /** The other robot, when it ran into one. */
  other?: number;
  /** The compass heading from the robot to what it ran into. */
  bearing: number;
}

/** A robot firing a weapon. */
export interface ShotHappening {
  type: "shot";
  robot: number;
  weapon: Weapon;
  /** The projectile that left the turret, as the frames' lists of projectiles name it. */
  projectile: number;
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

/** A gun shot striking a robot, or a blast catching one. */
export interface HitHappening {
  type: "hit";
  /** The robot that was hit. */
  robot: number;
  /** The robot whose shot it was: the same robot, when it is caught in its own blast. */
  by: number;
  weapon: Weapon;
  projectile: number;
  /** The health it cost: nothing, if the robot had none left to lose. */
  damage: number;
  /** The compass heading, from the robot hit, that it came from. */
  bearing: number;
  /** Where the shot struck, or the centre of the blast. */
  x: number;
  y: number;
}

/** A robot being destroyed, at the end of the tick its health ran out. */
export interface DestroyedHappening {
  type: "destroyed";
  robot: number;
}

/** One thing that happened in a tick. */
export type Happening = ScanHappening | CollisionHappening | ShotHappening | BlastHappening | HitHappening | DestroyedHappening;

export interface Frame {
  tick: number;
  /** The state at the end of the tick. */
  robots: RobotState[];
  /** Every shot in flight at the end of the tick. */
  projectiles: Projectile[];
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
  /** Shots fired. */
  fired: number;
  /** Shots that damaged another robot. */
  hit: number;
}

/** How one robot's battle went. */
export interface RobotStatistics {
  /** Damage done to other robots. Damage a robot does to itself is not counted. */
  damageDealt: number;
  /** Damage taken, from any robot's shots including its own. */
  damageTaken: number;
  /** Other robots whose last health one of its shots took. */
  kills: number;
  gun: WeaponStatistics;
  missile: WeaponStatistics;
  /** The tick it was destroyed in, or the length of the battle. */
  ticksSurvived: number;
}

export interface BattleResult {
  /** How the battle ended: a destruction left at most one robot standing, or time ran out. */
  ended: "last-robot-standing" | "time-limit";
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

/** One of a robot's weapons. */
interface WeaponState {
  ammo: number;
  /** Ticks until it can fire again. */
  reload: number;
  /** Whether the program has asked to fire it this tick. */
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
  /** Whether the one scan allowed this tick has been made. */
  scanned: boolean;
  /** Where this robot's radar error comes from: a stream of its own, so no scan shifts another robot's. */
  radarRandom: Random;
  gun: WeaponState;
  missile: WeaponState;
  /** The tick it was destroyed in; null while it stands. */
  destroyedAt: number | null;
  statistics: RobotStatistics;
  /** What its program is to be told of at the start of its next turn. */
  events: ProgramEvent[];
}

const ACCEPTED: Reply = { ok: true, reason: "", clamped: false };
const CLAMPED: Reply = { ok: true, reason: "", clamped: true };
const refused = (reason: Reply["reason"]): Reply => ({ ok: false, reason, clamped: false });
const BAD_VALUE = refused("bad-value");
const WEAPONS = ["gun", "missile"] as const;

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
    // The turret starts aligned with the body.
    const state = { ...start, turretHeading: start.heading, speed: 0, health: rules.startHealth, gunAmmo: rules.gunAmmo, missileAmmo: rules.missileAmmo, energy: rules.startEnergy!, shieldUp: false, shieldHeading: start.heading, chargeTicks: 0, mineAmmo: rules.mineAmmo! } as any;
    return {
      name: setup.robots[i]!.name,
      state,
      readings: { ...state },
      targetHeading: start.heading,
      targetTurretHeading: start.heading,
      targetSpeed: 0,
      scanned: false,
      radarRandom: seededRandom(Math.floor(random() * 2 ** 32)),
      gun: { ammo: rules.gunAmmo, reload: 0, firing: false },
      missile: { ammo: rules.missileAmmo, reload: 0, firing: false },
      mine: { ammo: rules.mineAmmo, reload: 0, firing: false }, shieldTarget: start.heading, shieldWait: 0, wantShield: null, wantCharge: false,
      destroyedAt: null,
      statistics: { damageDealt: 0, damageTaken: 0, kills: 0, gun: { fired: 0, hit: 0 }, missile: { fired: 0, hit: 0 }, ticksSurvived: 0 },
      events: [],
    } as any;
  });
  const tally = { drained: 0, drainEnded: false, shieldTicks: robots.map(() => 0), charges: 0, rams: 0, mines: 0, mineHits: 0, stopped: 0, repairs: 0, restocks: 0, energyOut: 0 };
  (globalThis as any).TALLY = tally;
  let mines: any[] = [];
  let store: any = null;
  let storeAt = rules.replenishmentWait!;
  const storeRandom = seededRandom(setup.seed * 7919 + 13);
  const spots: number[][] = (arena as any).spots ?? (arena.width === 1200 ? [[600, 400], [200, 200], [200, 600], [1000, 200], [1000, 600]] : arena.walls.length === 0 ? [[500, 500], [250, 250], [750, 250], [250, 750], [750, 750]] : [[500, 500], [500, 200], [500, 800], [200, 500], [800, 500]]);
  const lain: any[] = []; (tally as any).lain = lain; if (spots.length === 0) storeAt = Infinity;
  const dealtLog: number[] = [];
  let dealtSum = 0;
  let draining = false;
  const standing = () => robots.filter((robot) => robot.destroyedAt === null);
  const programs: ProgramInstance[] = [];
  let projectiles: Projectile[] = [];
  let nextProjectile = 1;
  /** What has happened so far in the tick being computed. */
  let happened: Happening[] = [];
  const readingsOf = (robot: Robot, tick: number) => ({ tick, ...robot.readings, gunReload: robot.gun.reload, missileReload: robot.missile.reload,
    extra: [(robot.readings as any).energy, (robot.readings as any).shieldUp ? 1 : 0, (robot.readings as any).shieldHeading, (robot as any).shieldWait, (robot.readings as any).chargeTicks, (robot as any).mine.ammo, (robot as any).mine.reload, draining ? 1 : 0] });

  try {
    robots.forEach((robot, i) => {
      programs.push(
        startProgram(sandbox, setup.robots[i]!.converted?.javascript ?? setup.robots[i]!.program, {
          name: robot.name,
          arenaWidth: arena.width,
          arenaHeight: arena.height,
          rules,
          // Each robot draws from its own stream, so one program's use of random never shifts another's.
          random: seededRandom(Math.floor(random() * 2 ** 32)),
          start: readingsOf(robot, 0),
          act(action, value) {
            const me = robot as any;
            const say = (reason: string) => ({ ok: false, reason, clamped: false }) as any;
            const shieldThisTick = me.wantShield === null ? me.state.shieldUp : me.wantShield;
            if (action === "lowerShield") { me.wantShield = false; return ACCEPTED; }
            if (action === "charge") {
              if (me.state.chargeTicks > 0 || me.wantCharge) return say("charging");
              if (me.state.energy < rules.chargeCost!) return say("no-energy");
              me.wantCharge = true; me.wantShield = false; return ACCEPTED;
            }
            if (action === "layMine") {
              if (shieldThisTick) return say("shield-up");
              if (me.mine.ammo === 0) return say("no-ammo");
              if (me.mine.reload > 0 || me.mine.firing) return say("reloading");
              me.mine.firing = true; return ACCEPTED;
            }
            if (action === "raiseShield") {
              if (value === undefined || !Number.isFinite(value)) return BAD_VALUE;
              if (me.state.chargeTicks > 0 || me.wantCharge) return say("charging");
              if (me.gun.firing || me.missile.firing || me.mine.firing) return say("firing");
              if (!me.state.shieldUp || me.wantShield === false) {
                if (me.shieldWait > 0 || me.wantShield === false) return say("shield-waiting");
                if (me.state.energy < rules.shieldLeastEnergy!) return say("no-energy");
              }
              me.wantShield = true; me.shieldTarget = normaliseHeading(value); return ACCEPTED;
            }
            if (value === undefined || Number.isNaN(value)) return BAD_VALUE;
            if (action === "setSpeed") {
              robot.targetSpeed = Math.min(rules.topSpeedForward, Math.max(-rules.topSpeedReverse, value));
              return robot.targetSpeed === value ? ACCEPTED : CLAMPED;
            }
            if (!Number.isFinite(value)) return BAD_VALUE;
            // A turn-by or aim-by becomes a fixed target heading when it is requested.
            if (action === "turnTo") robot.targetHeading = normaliseHeading(value);
            else if (action === "turnBy") robot.targetHeading = normaliseHeading(robot.readings.heading + value);
            else if (action === "aimTo") robot.targetTurretHeading = normaliseHeading(value);
            else robot.targetTurretHeading = normaliseHeading(robot.readings.turretHeading + value);
            return ACCEPTED;
          },
          fire(name) {
            if (name !== "gun" && name !== "missile") return BAD_VALUE;
            if ((robot as any).wantShield === null ? (robot.state as any).shieldUp : (robot as any).wantShield) return { ok: false, reason: "shield-up", clamped: false } as any;
            const weapon = robot[name];
            if (weapon.ammo === 0) return refused("no-ammo");
            if (weapon.reload > 0 || weapon.firing) return refused("reloading");
            // The shot leaves later in the tick, once the turret has turned and the robot has moved.
            weapon.firing = true;
            return ACCEPTED;
          },
          scan(heading, width) {
            if (heading === undefined || !Number.isFinite(heading) || width === undefined || Number.isNaN(width)) {
              return refusedScan("bad-value");
            }
            if (robot.scanned) return refusedScan("already-scanned");
            robot.scanned = true;
            const arc = Math.min(rules.radarArcMax, Math.max(rules.radarArcMin, width));
            // A scan is answered at once, from the snapshot every program sees this tick.
            // PROTOTYPE: the radar turns towards the heading as far as it can, and looks from there.
            const radar = robot as any;
            radar.radarHeading = turnTowards(radar.radarHeading ?? starts[i]!.heading, normaliseHeading(heading), (rules as any).radarTurnRate);
            const look = { x: robot.readings.x, y: robot.readings.y, heading: radar.radarHeading as number, width: arc };
            const others = standing().filter((other) => other !== robot).map((other) => ({ name: other.name, ...other.readings }));
            // Gun shots are invisible to radar, and a robot's radar ignores its own missiles.
            const missiles = projectiles.filter((projectile) => projectile.weapon === "missile" && projectile.owner !== i);
            happened.push({ type: "scan", robot: i, heading: look.heading, width: arc });
            return { ok: true, reason: "", clamped: arc !== width, heading: look.heading, ...scan(look, others, missiles, arena, rules, robot.radarRandom, mines, store ? [store] : []) };
          },
        }, setup.robots[i]!.converted?.lines),
      );
    });
    const snapshot = (tick: number): Frame => ({
      tick,
      robots: robots.map((r) => ({ ...r.state })),
      projectiles: projectiles.map((p) => ({ ...p })),
      happened,
    });

    const frames = [snapshot(0)];
    const budgetUsed = programs.map((program) => [program.budgetUsed]);
    let ended: BattleResult["ended"] = "time-limit";
    for (let tick = 1; tick <= setup.timeLimit; tick++) {
      happened = [];
      // 1. Every program runs against the same snapshot: the state at the end of the previous tick.
      for (const robot of robots) {
        robot.readings = { ...robot.state };
        robot.scanned = false;
        (robot as any).wantShield = null; (robot as any).wantCharge = false;
      }
      robots.forEach((robot, i) => {
        if (robot.destroyedAt !== null) return;
        const running = programs[i]!.runTick(readingsOf(robot, tick), robot.events);
        budgetUsed[i]![tick] = programs[i]!.budgetUsed;
        robot.events = [];
        // An idle robot has no orders: it brakes to a halt and stops turning and aiming.
        if (!running) {
          robot.targetSpeed = 0;
          robot.targetHeading = robot.state.heading;
          robot.targetTurretHeading = robot.state.turretHeading;
        }
      });
      const inPlay = robots.map((robot, i) => ({ robot, i })).filter(({ robot }) => robot.destroyedAt === null);

      for (const { robot } of inPlay) {
        const me = robot as any, st = me.state;
        if (me.wantShield === false && st.shieldUp) { st.shieldUp = false; me.shieldWait = rules.shieldWait! + 1; }
        if (me.wantShield === true && !st.shieldUp) { st.shieldUp = true; st.shieldHeading = me.shieldTarget; }
        if (me.wantCharge) { st.energy -= rules.chargeCost!; st.chargeTicks = rules.chargeTicks!; tally.charges++; }
        if (me.shieldWait > 0) me.shieldWait--;
        if (st.shieldUp) st.shieldHeading = turnTowards(st.shieldHeading, me.shieldTarget, rules.shieldTurnRate!);
      }
      for (const { robot } of inPlay) {
        const { state } = robot;
        if (!((state as any).chargeTicks > 0)) state.heading = turnTowards(state.heading, robot.targetHeading, rules.bodyTurnRate);
        state.turretHeading = turnTowards(state.turretHeading, robot.targetTurretHeading, rules.turretTurnRate);
      }

      // 3. Speeds change, robots move, collisions are resolved.
      for (const { robot } of inPlay) { (robot.state as any).walled = false; robot.state.speed = (robot.state as any).chargeTicks > 0 ? Math.min(rules.chargeSpeed!, robot.state.speed + rules.chargeAcceleration!) : nextSpeed(robot.state.speed, robot.targetSpeed, rules); }
      for (const collision of moveRobots(inPlay.map(({ robot }) => robot.state), arena, rules)) {
        const { other, bearing } = collision;
        const robot = inPlay[collision.robot]!.i;
        if (other === undefined) happened.push({ type: "collision", robot, with: collision.with, bearing });
        else happened.push({ type: "collision", robot, with: collision.with, other: inPlay[other]!.i, bearing });
      }

      const hurt = (victim: number, by: number, weapon: string, amount: number, bearing: number) => {
        const target = robots[victim]!, owner = robots[by]!;
        const damage = Math.min(amount, target.state.health);
        target.state.health -= damage;
        happened.push({ type: "hit", robot: victim, by, weapon: weapon as any, projectile: 0, damage, bearing, x: target.state.x, y: target.state.y });
        if (damage === 0) return;
        target.statistics.damageTaken += damage;
        if (by === victim) return;
        owner.statistics.damageDealt += damage;
        if (target.state.health === 0) owner.statistics.kills++;
      };
      const toward = (a: any, b: any) => normaliseHeading((Math.atan2(b.x - a.x, b.y - a.y) * 180) / Math.PI);
      const charging = inPlay.map(({ robot }) => (robot.state as any).chargeTicks > 0);
      for (const { i: p, j: o, closing } of (globalThis as any).RAMS ?? []) {
        const A = inPlay[p]!, C = inPlay[o]!; tally.rams++;
        const t = Math.round(closing * rules.rammingDamage!), self = Math.round(closing * rules.rammingDamageToSelf!);
        const ba = toward(A.robot.state, C.robot.state), bc = toward(C.robot.state, A.robot.state);
        if (charging[p] && charging[o]) { hurt(A.i, C.i, "ramming", t, ba); hurt(C.i, A.i, "ramming", t, bc); }
        else if (charging[p]) { hurt(C.i, A.i, "ramming", t, bc); hurt(A.i, A.i, "ramming", self, ba); }
        else { hurt(A.i, C.i, "ramming", t, ba); hurt(C.i, C.i, "ramming", self, bc); }
        for (const [k, R] of [[p, A], [o, C]] as any) if (charging[k]) { R.robot.state.chargeTicks = 0; R.robot.state.speed = 0; }
      }
      for (const { robot } of inPlay) { const st = robot.state as any; if (st.chargeTicks > 0) { st.chargeTicks--; if (st.walled) { st.chargeTicks = 0; st.speed = 0; } } delete st.walled; }
      for (const { robot, i } of inPlay) {
        const me = robot as any;
        if (me.mine.reload > 0 && !me.state.shieldUp) me.mine.reload--;
        if (me.mine.firing) { me.mine.firing = false; me.mine.ammo--; me.mine.reload = rules.mineReload! - 1; tally.mines++; mines.push({ owner: i, x: me.state.x, y: me.state.y, liveAt: tick + rules.mineDelay!, lit: false }); }
        me.state.mineAmmo = me.mine.ammo;
      }
      // 4. Weapons reload, and shots fired this tick leave the turret.
      for (const { robot, i } of inPlay) {
        for (const name of WEAPONS) {
          const weapon = robot[name];
          if (weapon.reload > 0 && !(robot.state as any).shieldUp) weapon.reload--;
          if (!weapon.firing) continue;
          weapon.firing = false;
          weapon.ammo--;
          // The tick it fires in is the first of its reload.
          weapon.reload = (name === "gun" ? rules.gunReload : rules.missileReload) - 1;
          robot.statistics[name].fired++;
          const projectile = { id: nextProjectile++, weapon: name, owner: i, x: robot.state.x, y: robot.state.y, heading: robot.state.turretHeading };
          projectiles.push(projectile);
          happened.push({ type: "shot", robot: i, weapon: name, projectile: projectile.id });
        }
        robot.state.gunAmmo = robot.gun.ammo;
        robot.state.missileAmmo = robot.missile.ammo;
      }

      // 5. Projectiles move; hits and blasts apply damage. A destroyed robot's shots fly on.
      const flight = flyProjectiles(projectiles, robots.map((robot) => robot.state), arena, rules);
      projectiles = flight.flying;
      /** The shots that have damaged another robot this tick: each counts once as a hit, however many it caught. */
      const landed = new Set<number>();
      const applyHit = (hit: Hit) => {
        const target = robots[hit.robot]!;
        const owner = robots[hit.owner]!;
        const ts = target.state as any;
        const from = hit.weapon === "gun" ? toward(ts, hit) : hit.bearing;
        if (ts.shieldUp && Math.abs(angleBetween(ts.shieldHeading, from)) <= 90) {
          ts.energy = Math.max(0, ts.energy - hit.damage); tally.stopped += hit.damage;
          happened.push({ type: "stopped", robot: hit.robot, by: hit.owner, weapon: hit.weapon, damage: hit.damage, bearing: from } as any);
          return;
        }
        const damage = Math.min(hit.damage, target.state.health);
        target.state.health -= damage;
        happened.push({ type: "hit", robot: hit.robot, by: hit.owner, weapon: hit.weapon, projectile: hit.projectile, damage, bearing: hit.bearing, x: hit.x, y: hit.y });
        if (damage === 0) return;
        target.statistics.damageTaken += damage;
        // What a robot does to itself is damage taken, and nothing else.
        if (owner === target) return;
        owner.statistics.damageDealt += damage;
        if (!landed.has(hit.projectile)) owner.statistics[hit.weapon].hit++;
        landed.add(hit.projectile);
        if (target.state.health === 0) owner.statistics.kills++;
      };
      // In the order the shots were fired; a blast comes before the hits it causes.
      const blasts = new Map(flight.blasts.map((blast) => [blast.projectile, blast]));
      let last: number | undefined;
      for (const hit of flight.hits) {
        const blast = blasts.get(hit.projectile);
        if (blast && hit.projectile !== last) happened.push({ type: "blast", robot: blast.owner, projectile: blast.projectile, x: blast.x, y: blast.y });
        blasts.delete(hit.projectile);
        last = hit.projectile;
        applyHit(hit);
      }
      // Blasts that caught nothing.
      for (const blast of blasts.values()) happened.push({ type: "blast", robot: blast.owner, projectile: blast.projectile, x: blast.x, y: blast.y });

      const gapTo = (a: any, r: any) => Math.max(0, Math.hypot(a.x - r.x, a.y - r.y) - rules.robotRadius);
      const off = mines.filter((m) => tick >= m.liveAt && (m.lit || inPlay.some(({ robot }) => gapTo(m, robot.state) <= rules.mineTrigger!)));
      mines = mines.filter((m) => !off.includes(m));
      for (const b of flight.blasts) for (const m of mines) if (Math.hypot(b.x - m.x, b.y - m.y) <= rules.blastRadius) m.lit = true;
      for (const m of off) {
        happened.push({ type: "blast", robot: m.owner, projectile: 0, x: m.x, y: m.y });
        for (const o of mines) if (Math.hypot(o.x - m.x, o.y - m.y) <= rules.mineBlastRadius!) o.lit = true;
        for (const { robot, i } of inPlay) { const amount = Math.round(rules.mineDamage! * (1 - gapTo(m, robot.state) / rules.mineBlastRadius!)); if (amount > 0) { if (i !== m.owner) tally.mineHits++; hurt(i, m.owner, "mine", amount, toward(robot.state, m)); } }
      }
      for (const { robot, i } of inPlay) {
        const me = robot as any, st = me.state;
        if (st.shieldUp) { tally.shieldTicks[i]!++; st.energy = Math.max(0, st.energy - rules.shieldUpkeep!); if (st.energy === 0) { st.shieldUp = false; me.shieldWait = rules.shieldWait!; tally.energyOut++; } }
        else st.energy = Math.min(rules.startEnergy!, st.energy + rules.energyRefill!);
      }

      // 6. Robots at zero health are destroyed, all at once. Their programs stop there.
      const fallen = inPlay.filter(({ robot }) => robot.state.health === 0);
      for (const { robot, i } of fallen) {
        robot.destroyedAt = tick;
        robot.state.speed = 0;
        programs[i]!.dispose();
        happened.push({ type: "destroyed", robot: i });
      }

      // The robots still standing are told next tick what happened to them and because of them, in order.
      const tell = (robot: number, event: ProgramEvent) => {
        if (robots[robot]!.destroyedAt === null) robots[robot]!.events.push(event);
      };
      if (spots.length > 0 && !store && !draining && tick >= storeAt) { const [x, y] = spots[Math.floor(storeRandom() * spots.length)]!; store = { x, y, kind: storeRandom() < 0.5 ? "repair" : "ammunition" }; lain.push({ x, y, kind: store.kind, at: tick, gaps: robots.map((r) => Math.hypot(r.state.x - x, r.state.y - y)), minesNear: 0 }); }
      if (store) {
        const takers = standing().filter((r: any) => gapTo(store, r.state) <= 0 && (store.kind === "repair" ? r.state.health < rules.startHealth : r.gun.ammo < rules.gunAmmo || r.missile.ammo < rules.missileAmmo || r.mine.ammo < rules.mineAmmo!)) as any[];
        const near = Math.min(...takers.map((r) => Math.hypot(r.state.x - store.x, r.state.y - store.y)));
        for (const r of takers) if (Math.hypot(r.state.x - store.x, r.state.y - store.y) === near) {
          if (store.kind === "repair") { r.state.health = Math.min(rules.startHealth, r.state.health + rules.repairAmount!); tally.repairs++; }
          else { r.gun.ammo = Math.min(rules.gunAmmo, r.gun.ammo + rules.restockGun!); r.missile.ammo = Math.min(rules.missileAmmo, r.missile.ammo + rules.restockMissile!); r.mine.ammo = Math.min(rules.mineAmmo!, r.mine.ammo + rules.restockMine!); tally.restocks++; }
          r.events.push({ type: "replenished", event: { kind: store.kind } });
        }
        if (takers.length) { Object.assign(lain.at(-1), { taken: tick, by: robots.indexOf(takers.find((r) => Math.hypot(r.state.x - store.x, r.state.y - store.y) === near)), mined: mines.some((m) => Math.hypot(m.x - store.x, m.y - store.y) < 60) }); store = null; storeAt = tick + rules.replenishmentWait!; }
      }
      let dealt = 0;
      for (const h of happened) if (h.type === "hit" && h.by !== h.robot) dealt += h.damage;
      dealtLog.push(dealt); dealtSum += dealt; if (dealtLog.length > rules.drainWindow!) dealtSum -= dealtLog[dealtLog.length - 1 - rules.drainWindow!]!;
      const was = draining;
      draining = tick >= rules.drainWindow! && dealtSum < rules.drainLeastDamage!;
      if (draining) { store = null; tally.drained++; if (tally.drained % rules.drainEvery! === 0) for (const r of standing()) if (r.state.health > 1) r.state.health = Math.max(1, r.state.health - 1); }
      else if (was) storeAt = tick + rules.replenishmentWait!;
      for (const happening of happened) {
        if ((happening as any).type === "stopped") { const { robot, weapon, damage, bearing } = happening as any; tell(robot, { type: "shieldHit", event: { weapon, damage, bearing } }); }
        if (happening.type === "collision") {
          tell(happening.robot, { type: "collide", event: { with: happening.with, bearing: happening.bearing } });
        } else if (happening.type === "hit" && happening.damage > 0) {
          const { weapon, damage, bearing } = happening;
          tell(happening.robot, { type: "hit", event: { weapon, damage, bearing } });
          // A shot lands when it damages another robot: being caught in its own blast is only a hit.
          if (happening.by !== happening.robot) tell(happening.by, { type: "shotLanded", event: { weapon, target: robots[happening.robot]!.name, damage } });
        } else if (happening.type === "destroyed") {
          robots.forEach((_, i) => tell(i, { type: "robotDestroyed", event: { name: robots[happening.robot]!.name } }));
        }
      }

      for (const used of budgetUsed) used[tick] ??= 0;
      frames.push(snapshot(tick));
      options.onProgress?.(tick);

      if (draining && standing().every((r) => r.state.health <= 1)) { tally.drainEnded = true; break; }
      // 7. The battle ends when a destruction leaves no more than one robot standing.
      if (fallen.length > 0 && standing().length <= 1) {
        ended = "last-robot-standing";
        break;
      }
    }

    const ticks = frames.length - 1;
    for (const robot of robots) robot.statistics.ticksSurvived = robot.destroyedAt ?? ticks;
    const places = rankRobots(robots.map((robot) => ({ destroyedAt: robot.destroyedAt, health: robot.state.health, damageDealt: robot.statistics.damageDealt })));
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
        ranking: places.map((place, robot) => ({ robot, place })).sort((a, b) => a.place - b.place || a.robot - b.robot),
        statistics: robots.map((robot) => robot.statistics),
      },
      private: robots.map((_, i) => ({ program: setup.robots[i]!.program, log: programs[i]!.log, budgetUsed: budgetUsed[i]! })),
    };
  } finally {
    for (const program of programs) program.dispose();
  }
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
