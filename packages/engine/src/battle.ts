import { angleBetween, normaliseHeading } from "./angles.ts";
import type { Arena } from "./arena.ts";
import { validateArena } from "./arenaRules.ts";
import { scan } from "./radar.ts";
import { seededRandom, type Random } from "./random.ts";
import { moveRobots } from "./movement.ts";
import { defaultRuleset, type Ruleset } from "./ruleset.ts";
import { refusedScan, startProgram, type ProgramInstance, type Reply, type Sandbox } from "./sandbox.ts";
import { startPositions } from "./start.ts";

export interface RobotEntry {
  name: string;
  /** The robot's program, as JavaScript text. */
  program: string;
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

/** One thing that happened in a tick. */
export type Happening = ScanHappening;

export interface Frame {
  tick: number;
  /** The state at the end of the tick. */
  robots: RobotState[];
  /** What happened during the tick, in the order it happened. */
  happened: Happening[];
}

export interface RecordingHeader {
  formatVersion: 1;
  ruleset: Ruleset;
  /** The QuickJS build the programs ran in. */
  quickjsVersion: string;
  arena: Arena;
  seed: number;
  timeLimit: number;
  /** Each robot's name and starting position. */
  robots: { name: string; x: number; y: number; heading: number }[];
}

/** The complete record of a battle from which it can be watched again. */
export interface Recording {
  header: RecordingHeader;
  /** The start (tick 0), then the full state at the end of every tick. */
  frames: Frame[];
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
}

const ACCEPTED: Reply = { ok: true, reason: "", clamped: false };
const CLAMPED: Reply = { ok: true, reason: "", clamped: true };
const BAD_VALUE: Reply = { ok: false, reason: "bad-value", clamped: false };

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
  const robots: Robot[] = starts.map((start, i) => ({
    name: setup.robots[i]!.name,
    // The turret starts aligned with the body.
    state: { ...start, turretHeading: start.heading, speed: 0 },
    readings: { ...start, turretHeading: start.heading, speed: 0 },
    targetHeading: start.heading,
    targetTurretHeading: start.heading,
    targetSpeed: 0,
    scanned: false,
    radarRandom: seededRandom(Math.floor(random() * 2 ** 32)),
  }));
  const programs: ProgramInstance[] = [];
  /** What has happened so far in the tick being computed. */
  let happened: Happening[] = [];

  try {
    robots.forEach((robot, i) => {
      programs.push(
        startProgram(sandbox, setup.robots[i]!.program, {
          name: robot.name,
          arenaWidth: arena.width,
          arenaHeight: arena.height,
          rules,
          // Each robot draws from its own stream, so one program's use of random never shifts another's.
          random: seededRandom(Math.floor(random() * 2 ** 32)),
          start: { tick: 0, ...robot.readings },
          act(action, value) {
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
          scan(heading, width) {
            if (heading === undefined || !Number.isFinite(heading) || width === undefined || Number.isNaN(width)) {
              return refusedScan("bad-value");
            }
            if (robot.scanned) return refusedScan("already-scanned");
            robot.scanned = true;
            const arc = Math.min(rules.radarArcMax, Math.max(rules.radarArcMin, width));
            // A scan is answered at once, from the snapshot every program sees this tick.
            const look = { x: robot.readings.x, y: robot.readings.y, heading: normaliseHeading(heading), width: arc };
            const others = robots.filter((other) => other !== robot).map((other) => ({ name: other.name, ...other.readings }));
            happened.push({ type: "scan", robot: i, heading: look.heading, width: arc });
            return { ok: true, reason: "", clamped: arc !== width, ...scan(look, others, arena, rules, robot.radarRandom) };
          },
        }),
      );
    });
    const snapshot = (tick: number): Frame => ({ tick, robots: robots.map((r) => ({ ...r.state })), happened });

    const frames = [snapshot(0)];
    for (let tick = 1; tick <= setup.timeLimit; tick++) {
      happened = [];
      // 1. Every program runs against the same snapshot: the state at the end of the previous tick.
      for (const robot of robots) {
        robot.readings = { ...robot.state };
        robot.scanned = false;
      }
      robots.forEach((robot, i) => {
        const running = programs[i]!.runTick({ tick, ...robot.readings });
        // An idle robot has no orders: it brakes to a halt and stops turning and aiming.
        if (!running) {
          robot.targetSpeed = 0;
          robot.targetHeading = robot.state.heading;
          robot.targetTurretHeading = robot.state.turretHeading;
        }
      });

      // 2. Bodies and turrets turn, each towards its own compass heading.
      for (const { state, targetHeading, targetTurretHeading } of robots) {
        state.heading = turnTowards(state.heading, targetHeading, rules.bodyTurnRate);
        state.turretHeading = turnTowards(state.turretHeading, targetTurretHeading, rules.turretTurnRate);
      }

      // 3. Speeds change, robots move, collisions are resolved.
      for (const robot of robots) robot.state.speed = nextSpeed(robot.state.speed, robot.targetSpeed, rules);
      moveRobots(robots.map((robot) => robot.state), arena, rules);

      frames.push(snapshot(tick));
      options.onProgress?.(tick);
    }

    return {
      header: {
        formatVersion: 1,
        ruleset: rules,
        quickjsVersion: sandbox.quickjsVersion,
        arena,
        seed: setup.seed,
        timeLimit: setup.timeLimit,
        robots: robots.map((r, i) => ({ name: r.name, ...starts[i]! })),
      },
      frames,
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
