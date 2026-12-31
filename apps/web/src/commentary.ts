import type { Recording } from "@compile-and-conquer/engine";
import { wonOn } from "./battleResult.ts";
import { wearOf, WEARS, type Wear } from "./effects.ts";

/** One line of the commentary on a battle. */
export interface Comment {
  tick: number;
  /** The robot the line is chiefly about, by its place in the recording's list of robots; null if it is about none in particular. */
  robot: number | null;
  text: string;
}

/** An amount of health or damage as it is shown: to one decimal place at most. */
const points = (damage: number) => String(Math.round(damage * 10) / 10);

/** A list of names as it is said: "A", "A and B", "A, B and C". */
const listed = (names: string[]) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/**
 * The commentary on a whole battle, in plain language and in order, built from the
 * recording. It tells only the turning points: missiles that did damage or were stopped by a
 * shield, mines and ramming that did damage, shields running out of energy, robots becoming damaged and then badly damaged, robots
 * destroyed, replenishments taken, and how it ended.
 */
export function commentary(recording: Recording): Comment[] {
  const name = (robot: number) => recording.header.robots[robot]!.name;
  const { startHealth } = recording.header.ruleset;
  /** The worst each robot has been said to be: a mark it has passed is not told of again, even if it recovers. */
  const told = recording.header.robots.map((): Wear => "none");
  const comments: Comment[] = [];
  // Within a tick: what ramming, missiles and mines did and the shields that ran out, then who that left damaged, then who was
  // destroyed and who took a replenishment.
  for (const { tick, robots, happened } of recording.frames) {
    for (const happening of happened) {
      if (happening.type === "shieldOut") {
        const { robot } = happening;
        comments.push({ tick, robot, text: `${name(robot)}'s shield runs out of energy` });
        continue;
      }
      if (happening.type === "shieldHit" && happening.weapon === "missile") {
        const { robot, by } = happening;
        const whose = by === robot ? "its own" : `${name(by)}'s`;
        comments.push({ tick, robot, text: `${name(robot)}'s shield stops ${whose} missile` });
        continue;
      }
      if (happening.type !== "hit" || happening.weapon === "gun" || happening.damage === 0) continue;
      const { robot, by, weapon, damage } = happening;
      const [toItself, toAnother] =
        weapon === "ramming"
          ? [`${name(by)} is hurt by its own ramming`, `${name(by)} rams ${name(robot)}`]
          : [
              `${name(by)} is caught ${weapon === "mine" ? "by its own mine" : "in its own blast"}`,
              `${name(by)}'s ${weapon} hits ${name(robot)}`,
            ];
      comments.push({ tick, robot: by, text: `${by === robot ? toItself : toAnother} (-${points(damage)})` });
    }
    // The marks are the ones at which a robot begins to smoke and then to burn. Being destroyed has a line of its own.
    robots.forEach(({ health: left }, robot) => {
      // How far it fell in this tick, before any repair at the end of it.
      const health = happened.reduce(
        (before, event) =>
          event.type === "replenished" && event.robot === robot ? before - event.gained.health : before,
        left,
      );
      const wear = wearOf(health, startHealth);
      if (health === 0 || WEARS.indexOf(wear) <= WEARS.indexOf(told[robot]!)) return;
      told[robot] = wear;
      comments.push({ tick, robot, text: `${name(robot)} is ${wear === "torn" ? "badly damaged" : "damaged"}` });
    });
    for (const happening of happened) {
      if (happening.type === "replenished") {
        const { robot, kind, gained } = happening;
        const what = kind === "repair" ? `repairs ${points(gained.health)} health` : "picks up ammunition";
        comments.push({ tick, robot, text: `${name(robot)} ${what}` });
        continue;
      }
      if (happening.type !== "destroyed") continue;
      const { robot, by, weapon } = happening;
      const whom = by === robot ? "itself" : name(robot);
      const how = weapon === "ramming" ? "by ramming" : `with its ${by === robot ? "own " : ""}${weapon}`;
      comments.push({ tick, robot: by, text: `${name(by)} destroys ${whom} ${how}` });
    }
  }

  const { ended, ticks, ranking } = recording.result;
  const first = ranking.filter(({ place }) => place === 1).map(({ robot }) => robot);
  const sole = first.length === 1 ? first[0]! : null;
  if (ended === "last-robot-standing") {
    comments.push({
      tick: ticks,
      robot: sole,
      text: sole === null ? "No robot is left standing" : `${name(sole)} is the last robot standing`,
    });
  } else {
    comments.push({
      tick: ticks,
      robot: sole,
      text: `Time is up: ${sole === null ? `${listed(first.map(name))} share first place` : `${name(sole)} wins on ${wonOn(recording.result)}`}`,
    });
  }
  return comments;
}

/** Where in a battle each robot was destroyed, in order. */
export function destructions(recording: Recording): { tick: number; robot: number }[] {
  return recording.frames.flatMap(({ tick, happened }) =>
    happened.filter((happening) => happening.type === "destroyed").map(({ robot }) => ({ tick, robot })),
  );
}
