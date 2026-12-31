import type { Frame, Recording } from "@compile-and-conquer/engine";
import type { Place } from "./battleCamera.ts";
import { TICKS_PER_SECOND } from "./playback.ts";

/** What the closer view looks at: a square of the floor, by its middle and the length of its sides, in arena units. */
export interface Focus {
  x: number;
  y: number;
  size: number;
}

/** How much floor is in view round a robot that is followed. */
export const ROBOT_SIZE = 430;
/** The least floor in view round a fight, and how much there is beyond the robots furthest apart. */
const FIGHT_SIZE = 340;
const FIGHT_ROOM = 160;
/** How many ticks after the latest hit a wreck is still looked at: a little over a second. */
const WRECK_TICKS = 30;
/** How many ticks either way are averaged, to smooth a robot's path. */
const ROBOT_TICKS = 10;
/** The same for the action, which leaps from one fight to another: averaging twice also makes it start and stop gently. */
const FIGHT_TICKS = [36, 24];
/** How long after a robot is destroyed its wreck is left for the action, where that is wanted, and how long the way there takes. */
const LEAVE_TICKS = 2 * TICKS_PER_SECOND;
const LEAVING_TICKS = 18;

const combine = (a: Focus, b: Focus, sum: (a: number, b: number) => number): Focus => ({
  x: sum(a.x, b.x),
  y: sum(a.y, b.y),
  size: sum(a.size, b.size),
});

/** Every tick's focus averaged with those up to `ticks` before and after it. */
function smoothed(path: readonly Focus[], ticks: number): Focus[] {
  // Past either end the path goes on as its mirror image, turned about that end. With fewer to average there, the camera would hitch.
  const last = path.length - 1;
  const beyond = (end: number, inwards: number) => combine(path[end]!, path[inwards]!, (a, b) => 2 * a - b);
  const at = (tick: number) =>
    tick < 0
      ? beyond(0, Math.min(last, -tick))
      : tick > last
        ? beyond(last, Math.max(0, 2 * last - tick))
        : path[tick]!;

  // Running totals, so that a wide average costs no more than a narrow one.
  const count = 2 * ticks + 1;
  const totals: Focus[] = [{ x: 0, y: 0, size: 0 }];
  for (let tick = -ticks; tick <= last + ticks; tick++)
    totals.push(combine(totals.at(-1)!, at(tick), (total, value) => total + value));
  return path.map((_, tick) =>
    combine(totals[tick + count]!, totals[tick]!, (after, before) => (after - before) / count),
  );
}

const robotPath = ({ frames }: Recording, robot: number) =>
  smoothed(
    frames.map(({ robots }) => ({ x: robots[robot]!.x, y: robots[robot]!.y, size: ROBOT_SIZE })),
    ROBOT_TICKS,
  );

/** The floor to look at to hold some robots, with some room round them, and never less of it than `least`. */
export function around(places: readonly Place[], least: number): Focus {
  const [xs, ys] = [places.map(({ x }) => x), places.map(({ y }) => y)];
  const [left, right, bottom, top] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const apart = Math.max(right - left, top - bottom);
  return { x: (left + right) / 2, y: (bottom + top) / 2, size: Math.max(least, apart + FIGHT_ROOM) };
}

/** The floor to look at to hold the two robots of a fight. */
export const between = (a: Place, b: Place) => around([a, b], FIGHT_SIZE);

/** The action: the two robots of the latest hit. When only one of them is left, the nearest robot still fighting soon takes the other's place. */
function actionPath({ header: { arena }, frames }: Recording): Focus[] {
  const hits = frames.map(({ happened }) =>
    happened
      .filter((happening) => happening.type === "hit")
      .filter((hit) => hit.by !== hit.robot && hit.damage > 0)
      .at(-1),
  );
  // Until anyone is hit, the two who will be first.
  const first = hits.find((hit) => hit !== undefined);
  let pair = first && [first.by, first.robot];
  let lastHit = 0;
  const path = frames.map((frame, tick): Focus => {
    if (!pair) return { x: arena.width / 2, y: arena.height / 2, size: Math.max(arena.width, arena.height) };
    const { robots } = frame;
    const hit = hits[tick];
    if (hit) {
      pair = [hit.by, hit.robot];
      lastHit = tick;
    } else if (tick - lastHit > WRECK_TICKS) {
      const standing = pair.filter((robot) => robots[robot]!.health > 0);
      const rival = standing.length === 1 ? nearestRival(frame, standing[0]!) : undefined;
      if (rival !== undefined) pair = [standing[0]!, rival];
    }
    return between(robots[pair[0]!]!, robots[pair[1]!]!);
  });
  // Where fights change quickly near either end, the smoothing can overshoot.
  return FIGHT_TICKS.reduce(smoothed, path).map((focus) => ({ ...focus, size: Math.max(FIGHT_SIZE, focus.size) }));
}

/** The nearest robot to another that is still fighting, if any is. */
function nearestRival({ robots }: Frame, robot: number): number | undefined {
  const { x, y } = robots[robot]!;
  const away = (other: number) => Math.hypot(robots[other]!.x - x, robots[other]!.y - y);
  return robots.flatMap(({ health }, i) => (i !== robot && health > 0 ? [i] : [])).sort((a, b) => away(a) - away(b))[0];
}

/**
 * What to look at, at any moment of a recording, to follow a robot, or the action when `robot` is null.
 * It is worked out from the whole recording and not from what was last looked at, so jumping to a
 * moment gives the same picture as playing to it. Each path is worked out once, when first asked for.
 * With `leaveWrecks`, a robot is followed until two seconds after it is destroyed, and then the action is.
 */
export function followIn(
  recording: Recording,
  { leaveWrecks = false } = {},
): (time: number, robot: number | null) => Focus {
  /** When each robot is destroyed: Infinity if it never is, or if its wreck is not to be left. */
  const destroyed = recording.header.robots.map((_, robot) => {
    const tick = leaveWrecks ? recording.frames.findIndex(({ robots }) => robots[robot]!.health === 0) : -1;
    return tick === -1 ? Infinity : tick;
  });
  const paths = new Map<number | null, Focus[]>();
  const last = recording.frames.length - 1;
  const along = (time: number, robot: number | null): Focus => {
    let path = paths.get(robot);
    if (!path) {
      path = robot === null ? actionPath(recording) : robotPath(recording, robot);
      paths.set(robot, path);
    }
    const at = Math.min(last, Math.max(0, time));
    const tick = Math.floor(at);
    const part = at - tick;
    const [from, to] = [path[tick]!, path[Math.min(last, tick + 1)]!];
    return combine(from, to, (a, b) => a + (b - a) * part);
  };
  return (time, robot) => {
    const wrecked = robot === null ? Infinity : destroyed[robot]!;
    const gone = Math.min(1, Math.max(0, (time - wrecked - LEAVE_TICKS) / LEAVING_TICKS));
    if (gone === 0) return along(time, robot);
    if (gone === 1) return along(time, null);
    // Starting and stopping gently.
    const part = gone * gone * (3 - 2 * gone);
    return combine(along(time, robot), along(time, null), (a, b) => a + (b - a) * part);
  };
}
