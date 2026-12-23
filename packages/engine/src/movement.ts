import type { Arena, Wall } from "./arena.ts";
import type { Ruleset } from "./ruleset.ts";

/** The part of a robot that movement reads and changes. */
export interface Body {
  x: number;
  y: number;
  /** Compass heading in degrees. */
  heading: number;
  /** Units per tick; set to zero by a collision. */
  speed: number;
}

/**
 * How far something must push into an obstacle before it counts as running into it.
 * Sines and cosines of right angles come out a hair off zero, and without this slack a
 * robot resting against an obstacle could not drive along it. Contact is still made
 * at the true surface, so nothing ever overlaps by more than this.
 */
const SLACK = 1e-9;

/** A robot's planned movement for one tick: from `x, y`, along `dx, dy`, as far as `travel` (0 to 1) of the way. */
interface Plan {
  body: Body;
  x: number;
  y: number;
  dx: number;
  dy: number;
  travel: number;
  collided: boolean;
}

/**
 * Moves every robot one tick at its current speed. A robot that runs into the boundary,
 * a wall or another robot stops dead where they touch; in a robot-to-robot collision both
 * stop. All robots move at once, so the outcome does not depend on their order.
 */
export function moveRobots(bodies: Body[], arena: Arena, rules: Ruleset): void {
  const radius = rules.robotRadius;
  const plans = bodies.map((body): Plan => {
    const radians = (body.heading * Math.PI) / 180;
    const plan = { body, x: body.x, y: body.y, dx: Math.sin(radians) * body.speed, dy: Math.cos(radians) * body.speed, travel: 1, collided: false };
    if (body.speed !== 0) {
      plan.travel = Math.min(1, travelToBoundary(plan, arena, radius), ...arena.walls.map((wall) => travelToWall(plan, wall, radius)));
      plan.collided = plan.travel < 1;
    }
    return plan;
  });

  // Robot against robot: take the earliest meeting of any pair, stop both there, and look
  // again, since stopping them changes what happens later in the tick.
  for (let guard = plans.length * plans.length * 4; guard > 0; guard--) {
    let earliest: { a: Plan; b: Plan; at: number } | undefined;
    for (let i = 0; i < plans.length; i++) {
      for (let j = i + 1; j < plans.length; j++) {
        const at = meeting(plans[i]!, plans[j]!, 2 * radius);
        if (at !== undefined && (earliest === undefined || at < earliest.at)) earliest = { a: plans[i]!, b: plans[j]!, at };
      }
    }
    if (!earliest) break;
    for (const plan of [earliest.a, earliest.b]) {
      plan.travel = Math.min(plan.travel, earliest.at);
      plan.collided = true;
    }
  }

  const maxX = arena.width - radius;
  const maxY = arena.height - radius;
  for (const plan of plans) {
    plan.body.x = Math.min(maxX, Math.max(radius, plan.x + plan.dx * plan.travel));
    plan.body.y = Math.min(maxY, Math.max(radius, plan.y + plan.dy * plan.travel));
    if (plan.collided) plan.body.speed = 0;
  }
}

/** How much of its step a robot can make before its edge meets the boundary. */
function travelToBoundary(plan: Plan, arena: Arena, radius: number): number {
  const along = (position: number, step: number, min: number, max: number) => {
    const end = position + step;
    if (end > max + SLACK) return Math.max(0, (max - position) / step);
    if (end < min - SLACK) return Math.max(0, (min - position) / step);
    return 1;
  };
  return Math.min(
    along(plan.x, plan.dx, radius, arena.width - radius),
    along(plan.y, plan.dy, radius, arena.height - radius),
  );
}

/** How much of its step a robot can make before its edge meets a wall; 1 if it does not. */
function travelToWall(plan: Plan, wall: Wall, radius: number): number {
  // It runs into the wall only if it would push in past the slack; it then stops at the true surface.
  if (entryInto(plan, wall, radius - SLACK) === undefined) return 1;
  return entryInto(plan, wall, radius) ?? 0;
}

/**
 * When a point moving along a plan's step first comes within `reach` of a wall, as a
 * fraction of the step (0 if it starts that close); undefined if it never does.
 * "Within reach of a rectangle" is the rectangle grown by `reach` with rounded corners:
 * two overlapping rectangles and a circle on each corner.
 */
function entryInto(plan: Plan, wall: Wall, reach: number): number | undefined {
  const { x, y, width, height } = wall;
  const entries = [
    entryIntoBox(plan, x - reach, y, x + width + reach, y + height),
    entryIntoBox(plan, x, y - reach, x + width, y + height + reach),
    entryIntoCircle(plan, x, y, reach),
    entryIntoCircle(plan, x + width, y, reach),
    entryIntoCircle(plan, x, y + height, reach),
    entryIntoCircle(plan, x + width, y + height, reach),
  ].filter((entry) => entry !== undefined);
  return entries.length > 0 ? Math.min(...entries) : undefined;
}

/** When the moving point is inside a shape, given the span of the step (as fractions) it spends there. */
function entryFromSpan(enters: number, leaves: number): number | undefined {
  return enters < leaves && leaves > 0 && enters <= 1 ? Math.max(0, enters) : undefined;
}

function entryIntoBox(plan: Plan, minX: number, minY: number, maxX: number, maxY: number): number | undefined {
  let enters = -Infinity;
  let leaves = Infinity;
  for (const [position, step, min, max] of [[plan.x, plan.dx, minX, maxX], [plan.y, plan.dy, minY, maxY]] as const) {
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

function entryIntoCircle(plan: Plan, centreX: number, centreY: number, radius: number): number | undefined {
  const span = spanWithin(plan.x - centreX, plan.y - centreY, plan.dx, plan.dy, radius);
  return span && entryFromSpan(span.enters, span.leaves);
}

/** The span of s over which the point (x + dx·s, y + dy·s) lies within `distance` of the origin, if any. */
function spanWithin(x: number, y: number, dx: number, dy: number, distance: number): { enters: number; leaves: number } | undefined {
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
 * When two robots, each following its plan, first touch: as a fraction of the tick.
 * Undefined if they do not run into each other this tick.
 */
function meeting(a: Plan, b: Plan, touching: number): number | undefined {
  // Each robot moves steadily until its own stopping point, so the tick splits into stretches
  // of steady relative motion: both moving, then at most one.
  const first = Math.min(a.travel, b.travel);
  const last = Math.max(a.travel, b.travel);
  for (const [from, to] of [[0, first], [first, last]] as const) {
    if (to <= from) continue;
    const moving = (plan: Plan) => (plan.travel > from ? 1 : 0);
    const at = (plan: Plan, t: number) => Math.min(t, plan.travel);
    const x = b.x + b.dx * at(b, from) - (a.x + a.dx * at(a, from));
    const y = b.y + b.dy * at(b, from) - (a.y + a.dy * at(a, from));
    const dx = b.dx * moving(b) - a.dx * moving(a);
    const dy = b.dy * moving(b) - a.dy * moving(a);
    // They run into each other only if closing and pushing in past the slack; they then stop at true contact.
    const closing = x * dx + y * dy < 0;
    const pushes = closing ? spanWithin(x, y, dx, dy, touching - SLACK) : undefined;
    if (!pushes || !(pushes.enters < to - from && pushes.leaves > 0)) continue;
    const contact = spanWithin(x, y, dx, dy, touching);
    return from + Math.max(0, Math.min(contact ? contact.enters : 0, to - from));
  }
  return undefined;
}
