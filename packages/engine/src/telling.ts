import { normaliseHeading } from "./angles.ts";
import type { Happening } from "./battle.ts";
import { distance, headingOf } from "./maths.ts";
import type { ProgramEvent } from "./sandbox.ts";
import type { Harm } from "./weapons.ts";

/** What telling needs to know of a robot: its name, and where it is at the end of the tick. */
interface ToldRobot {
  name: string;
  x: number;
  y: number;
}

/** An event with what it is sorted by among the others of its tick: these are compared one by one until two differ. */
interface Sortable {
  event: ProgramEvent;
  sortKey: (number | string)[];
}

/** The groups a tick's events are told in, first to last. Of each kind of harm, what a robot did comes before what it suffered. */
const GROUPS = [
  "collide",
  "ramming landed",
  "ramming suffered",
  "shot landed",
  "shot suffered",
  "mine landed",
  "mine suffered",
  "destroyed",
  "replenished",
] as const;

/**
 * What each robot's program is to be told of a tick, by the robot's place in the list, in the order it is told. Within
 * a group that is the order of the bearings things happened at, clockwise from north, and never that of the list of
 * robots, which `happened` follows wherever several things happen together.
 */
export function eventsOf(happened: Happening[], robots: ToldRobot[]): ProgramEvent[][] {
  const told = robots.map((): Sortable[] => []);
  const tell = (robot: number, event: ProgramEvent, group: (typeof GROUPS)[number], ...within: Sortable["sortKey"]) =>
    told[robot]!.push({ event, sortKey: [GROUPS.indexOf(group), ...within] });
  /** Where one robot is from another. Two others can be at one bearing, but then not at one distance. */
  const whereabouts = (from: number, to: number) => {
    const [dx, dy] = [robots[to]!.x - robots[from]!.x, robots[to]!.y - robots[from]!.y];
    return [normaliseHeading(headingOf(dx, dy)), distance(dx, dy)];
  };

  for (const happening of happened) {
    if (happening.type === "collision") {
      // A robot's collisions are in order already: that in which they happened, and then by bearing.
      tell(
        happening.robot,
        { type: "collide", event: { with: happening.with, bearing: happening.bearing } },
        "collide",
      );
    } else if ((happening.type === "hit" && happening.damage > 0) || happening.type === "shieldHit") {
      const { type, robot, by, weapon, damage, bearing } = happening;
      // Two from one bearing that are alike in the rest as well cannot be told apart.
      const event = { weapon, damage, bearing };
      tell(robot, { type, event }, `${kindOf(weapon)} suffered`, bearing, -damage, weapon, type);
      // A shot, a mine or a ramming lands when it damages another robot: what a robot does to itself is only a hit.
      if (type === "shieldHit" || by === robot) continue;
      const landed = { weapon, target: robots[robot]!.name, damage };
      const where = whereabouts(by, robot);
      tell(by, { type: "shotLanded", event: landed }, `${kindOf(weapon)} landed`, ...where, -damage, weapon);
    } else if (happening.type === "destroyed") {
      const { name } = robots[happening.robot]!;
      robots.forEach((_, i) =>
        tell(i, { type: "robotDestroyed", event: { name } }, "destroyed", ...whereabouts(i, happening.robot)),
      );
    } else if (happening.type === "replenished") {
      tell(happening.robot, { type: "replenished", event: { kind: happening.kind } }, "replenished");
    }
  }
  return told.map((events) => events.sort((a, b) => compare(a.sortKey, b.sortKey)).map(({ event }) => event));
}

const kindOf = (weapon: Harm) => (weapon === "gun" || weapon === "missile" ? "shot" : weapon);

/** Compares two sort keys in one group, whose parts are of the same kinds. Text is compared as every browser compares it. */
function compare(a: Sortable["sortKey"], b: Sortable["sortKey"]): number {
  const i = a.findIndex((part, at) => part !== b[at]);
  if (i === -1) return 0;
  return a[i]! < b[i]! ? -1 : 1;
}
