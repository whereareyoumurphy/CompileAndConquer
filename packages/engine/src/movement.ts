import { normaliseHeading } from "./angles.ts";
import { cosDegrees, distance, headingOf, sinDegrees } from "./maths.ts";
import type { Arena, Wall } from "./arena.ts";
import type { Ruleset } from "./ruleset.ts";

/** The part of a robot that movement reads and changes. */
export interface Body {
  x: number;
  y: number;
  /** Compass heading in degrees. */
  heading: number;
  /** Units per tick along the heading. A collision lowers it to how fast the robot is really moving that way. */
  speed: number;
  /** Ticks left of the charge under way; 0 when there is none. Running into something ends it. */
  chargeTicks: number;
}

/** A robot as movement knows it. */
export interface Movable {
  state: Body;
  /**
   * The speed it is working at. This is its speed, except while it leans on another robot: it then slides with
   * this, and its speed is only what is left of it in the direction it faces. Once clear it has only its speed.
   */
  effort: number;
}

/**
 * How far something must push into an obstacle before it counts as running into it.
 * Sines and cosines of right angles come out a hair off zero, and without this slack a
 * robot resting against an obstacle could not drive along it. Contact is still made
 * at the true surface, so nothing ever overlaps by more than about this.
 */
const SLACK = 1e-9;

/** How near an obstacle a robot must stay for its contact with it to go on. */
const TOUCHING = 1e-6;

/** Speeds into a surface below this are rounding, not movement. */
const NO_SPEED = 1e-12;

/** Two robots meet exactly head-on when no more than this part of a robot's movement is left to slide with. */
const HEAD_ON = 1e-6;

/**
 * Meetings worked out one by one in a tick. A robot in a narrowing gap can touch its two sides in turn
 * ever faster without end; after this many, robots that touch another stay where they are until the next tick.
 */
const MOST_MEETINGS = 200;

/** A robot running into something: the start of a contact, which is not reported again until it has ended. */
export interface Collision {
  /** The robot it happened to, by its place in the list of bodies. */
  robot: number;
  with: "wall" | "boundary" | "robot";
  /** The other robot, by its place in the list, when it ran into one. */
  other?: number;
  /** The compass heading from the robot to what it ran into, at the end of the tick. */
  bearing: number;
}

/** A robot running into another during a charge, which ends it. Two charging robots that run into each other share one. */
export interface Ramming {
  /** The robot that charged, by its place in the list of bodies. */
  robot: number;
  /** The robot it ran into. */
  other: number;
  /** Whether that robot was charging into it as well. */
  mutual: boolean;
  /** How fast the two were closing when they touched, in units per tick. */
  closing: number;
  /** The compass heading from the robot to the other as they touched. */
  bearing: number;
  /** The compass heading from the other to the robot as they touched. */
  bearingBack: number;
  /** Where they touched. */
  x: number;
  y: number;
}

/** What came of moving every robot for a tick. */
export interface Movement {
  collisions: Collision[];
  /** In the order they happened. */
  rammings: Ramming[];
}

/** A side of the boundary, by the compass heading towards it. */
type Side = 0 | 90 | 180 | 270;
/** Something a robot can be in contact with. */
type Obstacle = Side | Wall | Movable;

/** A straight movement from `x, y` along `dx, dy`. */
interface Step {
  x: number;
  y: number;
  dx: number;
  dy: number;
}

/**
 * A robot during one tick. It moves steadily along its step until it touches something, and
 * from there along another. Times run from 0 to 1, and `dx, dy` is what a whole tick would cover.
 */
interface Mover extends Step {
  robot: Movable;
  /** When the present step began, at `x, y`. */
  since: number;
  /** The way it faces, as a direction of length one. */
  facing: { x: number; y: number };
  /** The speed it is trying for along its heading: its effort while it leans on another robot, or else its speed. */
  trying: number;
  /** Whether other robots keep it from moving as it is trying to. */
  heldBack: boolean;
  /** Whether it has rammed another this tick, and so stays where it touched it. */
  rammed: boolean;
  /** What it was in contact with as the tick began. */
  before: ReadonlySet<Obstacle>;
  /** The wall or side its present step ends at, and when. */
  ahead: { at: number; obstacle: Side | Wall } | undefined;
  /** What it has run into this tick, and when. */
  met: Map<Side | Wall | Mover, number>;
}

/**
 * Movement for one battle. Call what it returns once a tick, with the robots in play, to move them
 * all at their present speeds; it remembers from tick to tick which of them are in contact with what.
 *
 * A wall or the boundary stops a robot dead, and ends its charge. A robot that touches another keeps only the part of
 * its movement that does not point into it, and so slides round; it never moves the other. One that
 * charges into another rams it instead: its charge ends, and it stops where they touch.
 * All robots move at once, so the outcome does not depend on the order they are listed in.
 */
export function startMovement(arena: Arena, rules: Ruleset): (robots: Movable[]) => Movement {
  const radius = rules.robotRadius;
  let contacts = new Map<Movable, Set<Obstacle>>();

  return (robots) => {
    const movers = robots.map((robot): Mover => {
      const { x, y, heading, speed } = robot.state;
      const facing = { x: sinDegrees(heading), y: cosDegrees(heading) };
      const [dx, dy] = [facing.x * speed, facing.y * speed];
      const before = contacts.get(robot) ?? new Set<Obstacle>();
      const tick = { since: 0, facing, trying: speed, before, ahead: undefined, met: new Map() };
      const mover: Mover = { robot, x, y, dx, dy, heldBack: false, rammed: false, ...tick };
      setOff(mover, 0, dx, dy, arena, radius);
      return mover;
    });

    const rammings = moveTogether(movers, arena, radius).map(({ by, into, ...ramming }) => ({
      ...ramming,
      robot: movers.indexOf(by),
      other: movers.indexOf(into),
    }));

    const maxX = arena.width - radius;
    const maxY = arena.height - radius;
    for (const mover of movers) {
      const { robot, dx, dy, facing, trying } = mover;
      const body = robot.state;
      const end = positionAt(mover, 1);
      body.x = Math.min(maxX, Math.max(radius, end.x));
      body.y = Math.min(maxY, Math.max(radius, end.y));
      if (dx === 0 && dy === 0) body.speed = 0;
      else body.speed = mover.heldBack ? dx * facing.x + dy * facing.y : trying;
      robot.effort = mover.heldBack ? trying : body.speed;
    }

    const collisions: Collision[] = [];
    const nextContacts = new Map<Movable, Set<Obstacle>>();
    movers.forEach((mover, robot) => {
      const body = mover.robot.state;
      const begun = [...mover.met]
        .map(([obstacle, at]) => ({ obstacle, at, bearing: bearingTo(body, obstacle) }))
        .filter(({ obstacle }) => !mover.before.has(contactOf(obstacle)))
        // In the order they happened, and never in the order robots are listed in.
        .sort((a, b) => a.at - b.at || a.bearing - b.bearing);
      for (const { obstacle, bearing } of begun) {
        if (isMover(obstacle)) collisions.push({ robot, with: "robot", other: movers.indexOf(obstacle), bearing });
        else collisions.push({ robot, with: typeof obstacle === "number" ? "boundary" : "wall", bearing });
      }

      // A robot sliding round another leaves a sliver of space every tick, and closes it in the next:
      // they are in contact for as long as they meet every tick, or stay touching.
      const now = new Set<Obstacle>();
      for (const obstacle of mover.met.keys()) now.add(contactOf(obstacle));
      for (const obstacle of mover.before) {
        const there = !isRobot(obstacle) || robots.includes(obstacle);
        if (there && gapTo(body, obstacle, arena, radius) <= TOUCHING) now.add(obstacle);
      }
      nextContacts.set(mover.robot, now);
    });
    contacts = nextContacts;
    return { collisions, rammings };
  };
}

const isMover = (obstacle: Side | Wall | Mover): obstacle is Mover => typeof obstacle === "object" && "met" in obstacle;
/** What a robot has run into, as it is remembered from tick to tick. */
const contactOf = (obstacle: Side | Wall | Mover): Obstacle => (isMover(obstacle) ? obstacle.robot : obstacle);
const isRobot = (obstacle: Obstacle): obstacle is Movable => typeof obstacle === "object" && "effort" in obstacle;

/** A ramming, with the robots in it as they are during the tick. */
interface MoverRamming extends Omit<Ramming, "robot" | "other"> {
  by: Mover;
  into: Mover;
}

/** Moves every robot to the end of the tick, from one meeting to the next. Answers with every ramming on the way. */
function moveTogether(movers: Mover[], arena: Arena, radius: number): MoverRamming[] {
  const rammings: MoverRamming[] = [];
  let now = 0;
  for (let meetings = 0; ; meetings++) {
    // The earliest thing to happen to anyone; everything that happens at that same moment is dealt with together.
    let earliest = 1;
    let blocked: Mover[] = [];
    let pairs: [Mover, Mover][] = [];
    const happens = (at: number) => {
      if (at > earliest || at >= 1) return false;
      if (at < earliest) [earliest, blocked, pairs] = [at, [], []];
      return true;
    };
    for (const mover of movers) if (mover.ahead && happens(mover.ahead.at)) blocked.push(mover);
    movers.forEach((a, i) => {
      for (const b of movers.slice(i + 1)) {
        const at = meeting(a, b, now, 2 * radius);
        if (at !== undefined && happens(at)) pairs.push([a, b]);
      }
    });
    if (blocked.length === 0 && pairs.length === 0) return rammings;

    now = earliest;
    const changed = new Set<Mover>();
    for (const mover of blocked) {
      if (!mover.met.has(mover.ahead!.obstacle)) mover.met.set(mover.ahead!.obstacle, now);
      changed.add(mover);
    }
    for (const [a, b] of pairs) {
      if (!a.met.has(b)) a.met.set(b, now);
      if (!b.met.has(a)) b.met.set(a, now);
      changed.add(a).add(b);
    }
    // Before anything else about them changes: a robot that meets a wall at this very moment rams all the same.
    rammings.push(...ram(pairs, now));
    for (const mover of blocked) mover.robot.state.chargeTicks = 0;

    const steps = [...changed].map((mover) => {
      // A robot that a wall or the boundary has stopped, or that has rammed another, stays where it is.
      if (mover.rammed || [...mover.met.keys()].some((obstacle) => !isMover(obstacle)))
        return { mover, x: 0, y: 0, trying: 0, heldBack: false };
      const at = positionAt(mover, now);
      const others = [...mover.met.keys()].filter(isMover).filter((other) => {
        // One it met earlier in the tick and has since slid clear of is no longer in the way.
        const there = positionAt(other, now);
        const met = pairs.some(([a, b]) => (a === mover && b === other) || (a === other && b === mover));
        return met || distance(there.x - at.x, there.y - at.y) <= 2 * radius + SLACK;
      });
      const { state, effort } = mover.robot;
      if (others.length > 0 && meetings >= MOST_MEETINGS)
        return { mover, x: 0, y: 0, trying: state.speed, heldBack: true };
      const directions = others.map((other) => {
        const there = positionAt(other, now);
        const apart = distance(there.x - at.x, there.y - at.y);
        return { x: (there.x - at.x) / apart, y: (there.y - at.y) / apart, contact: mover.before.has(other.robot) };
      });
      const { facing } = mover;
      // It has its effort only against a robot it was in contact with already, and still presses on: not
      // against one it has just run into, nor one that has run into it.
      const leans = directions.some((n) => n.contact && (facing.x * n.x + facing.y * n.y) * effort > NO_SPEED);
      const trying = leans ? effort : state.speed;
      const wanted = { x: facing.x * trying, y: facing.y * trying };
      const left = slide(wanted.x, wanted.y, directions);
      return { mover, ...left, trying, heldBack: left.x !== wanted.x || left.y !== wanted.y };
    });
    for (const { mover, x, y, trying, heldBack } of steps) {
      setOff(mover, now, x, y, arena, radius);
      Object.assign(mover, { trying, heldBack });
    }
  }
}

/**
 * The rammings among pairs of robots that meet at the same moment. A charge ends with the first robot it runs into, so
 * if it meets two at once it rams the one it closes on faster, or else the one further east, or north: never the one
 * listed first. A robot that is run into while it charges, but does not itself run into the other, charges on.
 */
function ram(pairs: [Mover, Mover][], now: number): MoverRamming[] {
  const charging = ({ robot }: Mover) => robot.state.chargeTicks > 0;
  const rammings: MoverRamming[] = [];
  const meetings = pairs.map(([a, b]) => {
    const from = positionAt(a, now);
    const to = positionAt(b, now);
    const apart = distance(to.x - from.x, to.y - from.y);
    const [nx, ny] = [(to.x - from.x) / apart, (to.y - from.y) / apart];
    // How fast each is moving into the other.
    const [aInto, bInto] = [a.dx * nx + a.dy * ny, 0 - (b.dx * nx + b.dy * ny)];
    return { a, b, nx, ny, aInto, bInto, closing: aInto + bInto, x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  });
  meetings.sort((one, other) => other.closing - one.closing || other.x - one.x || other.y - one.y);
  for (const { a, b, nx, ny, aInto, bInto, closing, x, y } of meetings) {
    const aRams = charging(a) && aInto > NO_SPEED;
    const bRams = charging(b) && bInto > NO_SPEED;
    if (!aRams && !bRams) continue;
    // Each measured from its own side: half a turn added to the other's rounds differently, and would tell which is listed first.
    const [fromA, fromB] = [normaliseHeading(headingOf(nx, ny)), normaliseHeading(headingOf(0 - nx, 0 - ny))];
    const [by, into, bearing, bearingBack] = aRams ? [a, b, fromA, fromB] : [b, a, fromB, fromA];
    rammings.push({ by, into, mutual: aRams && bRams, closing, bearing, bearingBack, x, y });
    for (const mover of aRams && bRams ? [a, b] : [by]) {
      mover.rammed = true;
      mover.robot.state.chargeTicks = 0;
    }
  }
  return rammings;
}

/**
 * What is left of a movement when the parts of it that point in some directions, each of length
 * one, are taken away: the nearest movement to it that points in none of them.
 */
function slide(x: number, y: number, into: { x: number; y: number }[]): { x: number; y: number } {
  const clear = (a: number, b: number) => into.every((n) => a * n.x + b * n.y <= NO_SPEED);
  if (clear(x, y)) return { x, y };
  let best = { x: 0, y: 0 };
  let most = HEAD_ON * distance(x, y);
  for (const n of into) {
    const along = x * n.x + y * n.y;
    if (along <= NO_SPEED) continue;
    const left = { x: x - along * n.x, y: y - along * n.y };
    const length = distance(left.x, left.y);
    if (!clear(left.x, left.y) || length < most) continue;
    // Two as good as each other are told apart by where they lead, not by which was looked at first.
    if (length > most || left.x > best.x || (left.x === best.x && left.y > best.y)) best = left;
    most = length;
  }
  return best;
}

/** Where a robot on its present step is at a time in the tick. */
function positionAt({ x, y, dx, dy, since }: Mover, time: number): { x: number; y: number } {
  return { x: x + dx * (time - since), y: y + dy * (time - since) };
}

/** Starts a robot on a new step from where it is at a time in the tick, and finds the wall or side it ends at. */
function setOff(mover: Mover, now: number, dx: number, dy: number, arena: Arena, radius: number) {
  Object.assign(mover, positionAt(mover, now), { dx, dy, since: now, ahead: undefined });
  if (dx === 0 && dy === 0) return;
  const left = 1 - now;
  const step: Step = { x: mover.x, y: mover.y, dx: dx * left, dy: dy * left };
  const boundary = travelToBoundary(step, arena, radius);
  let travel = boundary.at;
  let obstacle: Side | Wall = boundary.side;
  for (const wall of arena.walls) {
    const at = travelToWall(step, wall, radius);
    if (at < travel) [travel, obstacle] = [at, wall];
  }
  if (travel < 1) mover.ahead = { at: now + travel * left, obstacle };
}

/** The compass heading from a robot to what it ran into. */
function bearingTo(body: Body, obstacle: Side | Wall | Mover): number {
  if (typeof obstacle === "number") return obstacle;
  const to = isMover(obstacle) ? obstacle.robot.state : nearestOn(obstacle, body);
  return normaliseHeading(headingOf(to.x - body.x, to.y - body.y));
}

/** The point of a wall nearest to another point. */
function nearestOn({ x, y, width, height }: Wall, to: { x: number; y: number }): { x: number; y: number } {
  return { x: Math.min(Math.max(to.x, x), x + width), y: Math.min(Math.max(to.y, y), y + height) };
}

/** How much space there is between a robot's edge and an obstacle. */
function gapTo(body: Body, obstacle: Obstacle, arena: Arena, radius: number): number {
  if (obstacle === 0) return arena.height - radius - body.y;
  if (obstacle === 90) return arena.width - radius - body.x;
  if (obstacle === 180) return body.y - radius;
  if (obstacle === 270) return body.x - radius;
  if (isRobot(obstacle)) return distance(obstacle.state.x - body.x, obstacle.state.y - body.y) - 2 * radius;
  const nearest = nearestOn(obstacle, body);
  return distance(nearest.x - body.x, nearest.y - body.y) - radius;
}

/** How much of its step a robot can make before its edge meets the boundary, and the side it meets. */
function travelToBoundary(step: Step, arena: Arena, radius: number): { at: number; side: Side } {
  const along = (position: number, change: number, min: number, max: number) => {
    const end = position + change;
    if (end > max + SLACK) return Math.max(0, (max - position) / change);
    if (end < min - SLACK) return Math.max(0, (min - position) / change);
    return 1;
  };
  const acrossAt = along(step.x, step.dx, radius, arena.width - radius);
  const upAt = along(step.y, step.dy, radius, arena.height - radius);
  return acrossAt <= upAt ? { at: acrossAt, side: step.dx > 0 ? 90 : 270 } : { at: upAt, side: step.dy > 0 ? 0 : 180 };
}

/** How much of its step a robot can make before its edge meets a wall; 1 if it does not. */
function travelToWall(step: Step, wall: Wall, radius: number): number {
  // It runs into the wall only if it would push in past the slack; it then stops at the true surface.
  if (entryInto(step, wall, radius - SLACK) === undefined) return 1;
  return entryInto(step, wall, radius) ?? 0;
}

/**
 * When a point moving along a step first comes within `reach` of a wall, as a
 * fraction of the step (0 if it starts that close); undefined if it never does.
 * "Within reach of a rectangle" is the rectangle grown by `reach` with rounded corners:
 * two overlapping rectangles and a circle on each corner.
 */
function entryInto(step: Step, wall: Wall, reach: number): number | undefined {
  const { x, y, width, height } = wall;
  const entries = [
    entryIntoBox(step, x - reach, y, x + width + reach, y + height),
    entryIntoBox(step, x, y - reach, x + width, y + height + reach),
    entryIntoCircle(step, x, y, reach),
    entryIntoCircle(step, x + width, y, reach),
    entryIntoCircle(step, x, y + height, reach),
    entryIntoCircle(step, x + width, y + height, reach),
  ].filter((entry) => entry !== undefined);
  return entries.length > 0 ? Math.min(...entries) : undefined;
}

/** When the moving point is inside a shape, given the span of the step (as fractions) it spends there. */
function entryFromSpan(enters: number, leaves: number): number | undefined {
  return enters < leaves && leaves > 0 && enters <= 1 ? Math.max(0, enters) : undefined;
}

function entryIntoBox(from: Step, minX: number, minY: number, maxX: number, maxY: number): number | undefined {
  let enters = -Infinity;
  let leaves = Infinity;
  for (const [position, step, min, max] of [
    [from.x, from.dx, minX, maxX],
    [from.y, from.dy, minY, maxY],
  ] as const) {
    if (step === 0) {
      if (position <= min || position >= max) return undefined;
    } else {
      const one = (min - position) / step;
      const other = (max - position) / step;
      enters = Math.max(enters, Math.min(one, other));
      leaves = Math.min(leaves, Math.max(one, other));
    }
  }
  return entryFromSpan(enters, leaves);
}

function entryIntoCircle(step: Step, centreX: number, centreY: number, radius: number): number | undefined {
  const span = spanWithin(step.x - centreX, step.y - centreY, step.dx, step.dy, radius);
  return span && entryFromSpan(span.enters, span.leaves);
}

/** The span of s over which the point (x + dx·s, y + dy·s) lies within `distance` of the origin, if any. */
function spanWithin(
  x: number,
  y: number,
  dx: number,
  dy: number,
  distance: number,
): { enters: number; leaves: number } | undefined {
  const a = dx * dx + dy * dy;
  if (a === 0) return undefined;
  const b = 2 * (x * dx + y * dy);
  const c = x * x + y * y - distance * distance;
  const discriminant = b * b - 4 * a * c;
  if (discriminant <= 0) return undefined;
  const root = Math.sqrt(discriminant);
  return { enters: (-b - root) / (2 * a), leaves: (-b + root) / (2 * a) };
}

/**
 * When two robots, each on its present step, next run into each other: a time in the tick, no
 * earlier than `now`. Undefined if they do not before it ends.
 */
function meeting(a: Mover, b: Mover, now: number, touching: number): number | undefined {
  const from = positionAt(a, now);
  const to = positionAt(b, now);
  const x = to.x - from.x;
  const y = to.y - from.y;
  const dx = b.dx - a.dx;
  const dy = b.dy - a.dy;
  // They run into each other only if closing and pushing in past the slack; they then meet at true contact.
  if (x * dx + y * dy >= -4 * NO_SPEED * touching) return undefined;
  const left = 1 - now;
  const pushes = spanWithin(x, y, dx, dy, touching - SLACK);
  if (!pushes || pushes.enters >= left || pushes.leaves <= 0) return undefined;
  const contact = spanWithin(x, y, dx, dy, touching);
  return now + Math.max(0, contact ? contact.enters : 0);
}
