import { angleBetween, normaliseHeading } from "./angles.ts";
import type { Arena } from "./arena.ts";
import { seededRandom } from "./random.ts";
import { defaultRuleset, type Ruleset } from "./ruleset.ts";
import { startPositions } from "./start.ts";

/** What a tick handler is given: its robot's readings and the actions it may request. */
export interface Controls {
  /** Readings of the robot as it stood at the end of the previous tick. */
  readonly robot: Readonly<RobotState> & { readonly name: string };
  readonly battle: {
    /** The tick now being played; the first is 1. */
    readonly tick: number;
    readonly arenaWidth: number;
    readonly arenaHeight: number;
  };
  /** Set the target speed in units per tick, negative to reverse. Beyond a top speed it is capped. */
  setSpeed(speed: number): void;
  /** Turn the body to a compass heading, the shortest way round. Stays in force until changed. */
  turnTo(heading: number): void;
  /** Turn the body by a number of degrees (clockwise positive) from where it points now. */
  turnBy(degrees: number): void;
}

/** The part of a program the game runs once every tick. */
export type TickHandler = (controls: Controls) => void;

export interface RobotEntry {
  name: string;
  onTick: TickHandler;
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
  onTick: TickHandler;
  state: RobotState;
  targetHeading: number;
  targetSpeed: number;
}

export function runBattle(setup: BattleSetup): Recording {
  const rules = defaultRuleset;
  const { arena } = setup;
  const random = seededRandom(setup.seed);
  const starts = startPositions(setup.robots.length, arena, rules, random);
  const robots: Robot[] = setup.robots.map((entry, i) => ({
    name: entry.name,
    onTick: entry.onTick,
    state: { ...starts[i]!, speed: 0 },
    targetHeading: starts[i]!.heading,
    targetSpeed: 0,
  }));
  const snapshot = (tick: number): Frame => ({ tick, robots: robots.map((r) => ({ ...r.state })) });

  const frames = [snapshot(0)];
  for (let tick = 1; tick <= setup.timeLimit; tick++) {
    // 1. Every program runs against the same snapshot: the state at the end of the previous tick.
    const previous = frames[tick - 1]!;
    robots.forEach((robot, i) => {
      const readings = Object.freeze({ ...previous.robots[i]!, name: robot.name });
      robot.onTick({
        robot: readings,
        battle: { tick, arenaWidth: arena.width, arenaHeight: arena.height },
        setSpeed: (speed) => {
          robot.targetSpeed = Math.min(rules.topSpeedForward, Math.max(-rules.topSpeedReverse, speed));
        },
        turnTo: (heading) => {
          robot.targetHeading = normaliseHeading(heading);
        },
        turnBy: (degrees) => {
          robot.targetHeading = normaliseHeading(readings.heading + degrees);
        },
      });
    });

    // 2. Bodies turn.
    for (const robot of robots) turnBody(robot, rules);

    // 3. Speeds change, robots move, collisions are resolved.
    for (const robot of robots) {
      robot.state.speed = nextSpeed(robot.state.speed, robot.targetSpeed, rules);
      move(robot, arena, rules);
    }

    frames.push(snapshot(tick));
  }

  return {
    header: {
      formatVersion: 1,
      ruleset: rules,
      arena,
      seed: setup.seed,
      timeLimit: setup.timeLimit,
      robots: robots.map((r, i) => ({ name: r.name, ...starts[i]! })),
    },
    frames,
  };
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
