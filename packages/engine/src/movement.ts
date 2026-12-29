import { cosDegrees, distance, headingOf, sinDegrees } from "./maths.ts";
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

/**
 * The least a robot must travel in a tick, before it is stopped, to count as running into
 * something. One already pressed against an obstacle and still pushing does not run into it again.
 */
const RUN_UP = 1e-6;

/** A robot running into something. */
export interface Collision {
  /** The robot it happened to, by its place in the list of bodies. */
  robot: number;
  with: "wall" | "boundary" | "robot";
  /** The other robot, by its place in the list, when it ran into one. */
  other?: number;
  /** The compass heading from the robot to what it ran into. */
  bearing: number;
}

/** A robot's planned movement for one tick: from `x, y`, along `dx, dy`, as far as `travel` (0 to 1) of the way. */
interface Plan {
  body: Body;
  x: number;
  y: number;
  dx: number;
  dy: number;
  travel: number;
  collided: boolean;
  /** The wall or boundary side that cut the step short, and how far along the step it did. */
  obstacle?: { at: number; with: "wall" | "boundary"; wall?: Wall; bearing?: number };
  /** The robots it ran into, or that ran into it. */
  met: Plan[];
}

/**
 * Moves every robot one tick at its current speed. A robot that runs into the boundary,
 * a wall or another robot stops dead where they touch; in a robot-to-robot collision both
 * stop. All robots move at once, so the outcome does not depend on their order.
 */
export function moveRobots(bodies: Body[], arena: Arena, rules: Ruleset): Collision[] {
  const V = (globalThis as any).VARIANT ?? "today";
  if (V !== "today" && V !== "release") return moveNew(bodies, arena, rules, V);
  const radius = rules.robotRadius;
  const plans = bodies.map((body): Plan => {
    const plan: Plan = { body, x: body.x, y: body.y, dx: sinDegrees(body.heading) * body.speed, dy: cosDegrees(body.heading) * body.speed, travel: 1, collided: false, met: [] };
    if (body.speed !== 0) {
      const boundary = travelToBoundary(plan, arena, radius);
      if (boundary.at < 1) plan.obstacle = { at: boundary.at, with: "boundary", bearing: boundary.bearing };
      for (const wall of arena.walls) {
        const at = travelToWall(plan, wall, radius);
        if (at < (plan.obstacle?.at ?? 1)) plan.obstacle = { at, with: "wall", wall };
      }
      plan.travel = plan.obstacle?.at ?? 1;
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
      const o = plan === earliest.a ? earliest.b : earliest.a;
      const closing = (o.body.x - plan.body.x) * plan.dx + (o.body.y - plan.body.y) * plan.dy > 0;
      if ((globalThis as any).VARIANT === "release" && !closing) continue;
      plan.travel = Math.min(plan.travel, earliest.at);
      plan.collided = true;
    }
    // It is a collision for both if either was moving until they touched.
    const { a, b, at } = earliest;
    if (Math.max(distance(a.dx, a.dy) * Math.min(a.travel, at), distance(b.dx, b.dy) * Math.min(b.travel, at)) > RUN_UP) {
      a.met.push(b);
      b.met.push(a);
    }
  }

  const maxX = arena.width - radius;
  const maxY = arena.height - radius;
  for (const plan of plans) {
    plan.body.x = Math.min(maxX, Math.max(radius, plan.x + plan.dx * plan.travel));
    plan.body.y = Math.min(maxY, Math.max(radius, plan.y + plan.dy * plan.travel));
    if (plan.collided) plan.body.speed = 0;
  }

  // What each robot ran into, now that everything is where it stopped.
  const compass = (dx: number, dy: number) => {
    const degrees = headingOf(dx, dy);
    return degrees < 0 ? degrees + 360 : degrees;
  };
  const collisions: Collision[] = [];
  plans.forEach((plan, robot) => {
    const { body, obstacle } = plan;
    // A wall or boundary ahead was not reached if a robot stopped this one first.
    if (obstacle && plan.travel === obstacle.at && distance(plan.dx, plan.dy) * plan.travel > RUN_UP) {
      if (obstacle.wall) {
        const { x, y, width, height } = obstacle.wall;
        const nearestX = Math.min(Math.max(body.x, x), x + width);
        const nearestY = Math.min(Math.max(body.y, y), y + height);
        collisions.push({ robot, with: "wall", bearing: compass(nearestX - body.x, nearestY - body.y) });
      } else {
        collisions.push({ robot, with: "boundary", bearing: obstacle.bearing! });
      }
    }
    for (const other of new Set(plan.met)) {
      collisions.push({ robot, with: "robot", other: plans.indexOf(other), bearing: compass(other.body.x - body.x, other.body.y - body.y) });
    }
  });
  return collisions;
}

/** How much of its step a robot can make before its edge meets the boundary, and the compass heading to the side it meets. */
function travelToBoundary(plan: Plan, arena: Arena, radius: number): { at: number; bearing: number } {
  const along = (position: number, step: number, min: number, max: number) => {
    const end = position + step;
    if (end > max + SLACK) return Math.max(0, (max - position) / step);
    if (end < min - SLACK) return Math.max(0, (min - position) / step);
    return 1;
  };
  const acrossAt = along(plan.x, plan.dx, radius, arena.width - radius);
  const upAt = along(plan.y, plan.dy, radius, arena.height - radius);
  return acrossAt <= upAt ? { at: acrossAt, bearing: plan.dx > 0 ? 90 : 270 } : { at: upAt, bearing: plan.dy > 0 ? 0 : 180 };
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

const touched = new WeakMap<Body, Set<unknown>>();
export const stats = { overlap: 0 };
/** THROWAWAY. slide: past robots only. slideAll: robots, walls and boundary. pushAll: slideAll plus shoving. */
function moveNew(bodies: Body[], arena: Arena, rules: Ruleset, V: string): Collision[] {
  const r = rules.robotRadius;
  const n = bodies.length;
  const want = bodies.map((b) => ({ x: sinDegrees(b.heading) * b.speed, y: cosDegrees(b.heading) * b.speed }));
  const asked = want.map((w) => ({ ...w }));
  if (V === "slide") bodies.forEach((b, i) => {
    // walls and boundary still stop a robot dead
    const plan: Plan = { body: b, x: b.x, y: b.y, dx: want[i]!.x, dy: want[i]!.y, travel: 1, collided: false, met: [] };
    if (b.speed === 0) return;
    let t = travelToBoundary(plan, arena, r).at;
    for (const w of arena.walls) t = Math.min(t, travelToWall(plan, w, r));
    if (t < 1) { want[i]!.x *= t; want[i]!.y *= t; (b as any).walled = true; }
  });
  const v = want.map((w) => ({ ...w }));
  const statics = (i: number) => {
    const b = bodies[i]!;
    const out = [
      { nx: 1, ny: 0, gap: arena.width - r - b.x, bearing: 90, with: "boundary" as const, key: "E" as unknown },
      { nx: -1, ny: 0, gap: b.x - r, bearing: 270, with: "boundary" as const, key: "W" as unknown },
      { nx: 0, ny: 1, gap: arena.height - r - b.y, bearing: 0, with: "boundary" as const, key: "N" as unknown },
      { nx: 0, ny: -1, gap: b.y - r, bearing: 180, with: "boundary" as const, key: "S" as unknown },
    ] as { nx: number; ny: number; gap: number; bearing: number; with: "boundary" | "wall"; key: unknown }[];
    for (const w of arena.walls) {
      const qx = Math.min(Math.max(b.x, w.x), w.x + w.width) - b.x, qy = Math.min(Math.max(b.y, w.y), w.y + w.height) - b.y;
      const d = Math.sqrt(qx * qx + qy * qy);
      if (d > 0) out.push({ nx: qx / d, ny: qy / d, gap: d - r, bearing: (headingOf(qx, qy) + 360) % 360, with: "wall", key: w });
    }
    return out;
  };
  const st = bodies.map((_, i) => statics(i));
  for (let k = 0; k < 60; k++) {
    const add = v.map(() => ({ x: 0, y: 0, c: 0 }));
    let worst = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const dx = bodies[j]!.x - bodies[i]!.x, dy = bodies[j]!.y - bodies[i]!.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d > 2 * r + 20) continue;
      const nx = dx / d, ny = dy / d;
      const ci = v[i]!.x * nx + v[i]!.y * ny, cj = -(v[j]!.x * nx + v[j]!.y * ny);
      const e = ci + cj - Math.max(0, d - 2 * r);
      if (e <= 1e-12) continue;
      worst = Math.max(worst, e);
      let si = 0.5;
      if (V !== "pushAll") { const a = Math.max(0, ci), b = Math.max(0, cj); si = a / (a + b); }
      if (si > 0) { add[i]!.x -= nx * e * si; add[i]!.y -= ny * e * si; add[i]!.c++; }
      if (si < 1) { add[j]!.x += nx * e * (1 - si); add[j]!.y += ny * e * (1 - si); add[j]!.c++; }
    }
    for (let i = 0; i < n; i++) if (add[i]!.c) { v[i]!.x += add[i]!.x / add[i]!.c; v[i]!.y += add[i]!.y / add[i]!.c; }
    for (let i = 0; i < n; i++) for (const s of st[i]!) {
      const e = v[i]!.x * s.nx + v[i]!.y * s.ny - Math.max(0, s.gap);
      if (e > 1e-12) { v[i]!.x -= s.nx * e; v[i]!.y -= s.ny * e; worst = Math.max(worst, e); }
    }
    if (worst < 1e-9) break;
  }
  const hits: Collision[] = [];
  (globalThis as any).RAMS = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const p = bodies[i] as any, o = bodies[j] as any; if (!(p.chargeTicks > 0 || o.chargeTicks > 0)) continue;
    const dx = o.x - p.x, dy = o.y - p.y, d = Math.sqrt(dx * dx + dy * dy), nx = dx / d, ny = dy / d;
    const closing = (want[i]!.x - want[j]!.x) * nx + (want[i]!.y - want[j]!.y) * ny;
    const ax = o.x + v[j]!.x - p.x - v[i]!.x, ay = o.y + v[j]!.y - p.y - v[i]!.y;
    if (closing > 0.01 && Math.sqrt(ax * ax + ay * ay) < 2 * r + 0.05) (globalThis as any).RAMS.push({ i, j, closing });
  }
  bodies.forEach((b, i) => { b.x += v[i]!.x; b.y += v[i]!.y; });
  bodies.forEach((b, i) => {
    const now = new Set<unknown>();
    const was = touched.get(b) ?? new Set();
    for (const s of st[i]!) if (asked[i]!.x * s.nx + asked[i]!.y * s.ny > s.gap + 1e-6 || (V === "slide" && s.gap < 1e-6 && was.has(s.key))) { now.add(s.key); if (!was.has(s.key)) hits.push({ robot: i, with: s.with, bearing: s.bearing }); }
    bodies.forEach((o, j) => {
      if (i === j) return;
      const dx = o.x - b.x, dy = o.y - b.y, d = Math.sqrt(dx * dx + dy * dy);
      stats.overlap = Math.max(stats.overlap, 2 * r - d);
      if (d < 2 * r + 0.05) { now.add(o); if (!was.has(o)) hits.push({ robot: i, with: "robot", other: j, bearing: (headingOf(dx, dy) + 360) % 360 }); }
    });
    touched.set(b, now);
    b.speed = v[i]!.x * sinDegrees(b.heading) + v[i]!.y * cosDegrees(b.heading);
  });
  return hits;
}
