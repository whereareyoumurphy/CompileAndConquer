import { angleBetween, normaliseHeading } from "./angles.ts";
import type { Arena } from "./arena.ts";
import { seededRandom } from "./random.ts";
import { defaultRuleset, type Ruleset } from "./ruleset.ts";
import { startProgram, type ProgramInstance, type Reply, type Sandbox } from "./sandbox.ts";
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
  /** Units per tick; negative in reverse. */
  speed: number;
}

export interface Frame {
  tick: number;
  robots: RobotState[];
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
  targetSpeed: number;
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
  const random = seededRandom(setup.seed);
  const starts = startPositions(setup.robots.length, arena, rules, random);
  const robots: Robot[] = starts.map((start, i) => ({
    name: setup.robots[i]!.name,
    state: { ...start, speed: 0 },
    readings: { ...start, speed: 0 },
    targetHeading: start.heading,
    targetSpeed: 0,
  }));
  const programs: ProgramInstance[] = [];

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
            // A turn-by becomes a fixed target heading when it is requested.
            robot.targetHeading = normaliseHeading(action === "turnTo" ? value : robot.readings.heading + value);
            return ACCEPTED;
          },
        }),
      );
    });
    const snapshot = (tick: number): Frame => ({ tick, robots: robots.map((r) => ({ ...r.state })) });

    const frames = [snapshot(0)];
    for (let tick = 1; tick <= setup.timeLimit; tick++) {
      // 1. Every program runs against the same snapshot: the state at the end of the previous tick.
      for (const robot of robots) robot.readings = { ...robot.state };
      robots.forEach((robot, i) => {
        const running = programs[i]!.runTick({ tick, ...robot.readings });
        // An idle robot has no orders: it brakes to a halt and stops turning.
        if (!running) {
          robot.targetSpeed = 0;
          robot.targetHeading = robot.state.heading;
        }
      });

      // 2. Bodies turn.
      for (const robot of robots) turnBody(robot, rules);

      // 3. Speeds change, robots move, collisions are resolved.
      for (const robot of robots) {
        robot.state.speed = nextSpeed(robot.state.speed, robot.targetSpeed, rules);
        move(robot, arena, rules);
      }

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

function turnBody(robot: Robot, rules: Ruleset): void {
  const turn = angleBetween(robot.state.heading, robot.targetHeading);
  robot.state.heading =
    Math.abs(turn) <= rules.bodyTurnRate
      ? robot.targetHeading
      : normaliseHeading(robot.state.heading + Math.sign(turn) * rules.bodyTurnRate);
}

/** One tick's change of speed: braking towards a standstill, accelerating away from one. */
function nextSpeed(speed: number, target: number, rules: Ruleset): number {
  if (speed > 0 && target < speed) return Math.max(speed - rules.braking, target, 0);
  if (speed < 0 && target > speed) return Math.min(speed + rules.braking, target, 0);
  if (target > speed) return Math.min(speed + rules.acceleration, target);
  return Math.max(speed - rules.acceleration, target);
}

/** Moves a robot one tick's distance, stopping it dead where it meets the boundary. */
function move(robot: Robot, arena: Arena, rules: Ruleset): void {
  const { state } = robot;
  const radians = (state.heading * Math.PI) / 180;
  const dx = Math.sin(radians) * state.speed;
  const dy = Math.cos(radians) * state.speed;
  const min = rules.robotRadius;
  const maxX = arena.width - rules.robotRadius;
  const maxY = arena.height - rules.robotRadius;

  // How much of the step fits before the robot's edge meets the boundary.
  const fits = Math.min(1, room(state.x, dx, min, maxX), room(state.y, dy, min, maxY));
  if (fits < 1) state.speed = 0;
  state.x = Math.min(maxX, Math.max(min, state.x + dx * fits));
  state.y = Math.min(maxY, Math.max(min, state.y + dy * fits));
}

/**
 * A step that would cross the boundary by less than this is not a collision. Sines and
 * cosines of right angles come out a hair off zero, and without this a robot resting
 * against the boundary could not drive along it.
 */
const CONTACT_TOLERANCE = 1e-9;

/** The fraction of a step along one axis that stays within [min, max]. */
function room(position: number, step: number, min: number, max: number): number {
  const end = position + step;
  if (end > max + CONTACT_TOLERANCE) return Math.max(0, (max - position) / step);
  if (end < min - CONTACT_TOLERANCE) return Math.max(0, (min - position) / step);
  return 1;
}
