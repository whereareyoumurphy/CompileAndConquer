import type { Recording } from "@compile-and-conquer/engine";

/** One line of the commentary on a battle. */
export interface Comment {
  tick: number;
  /** The robot the line is chiefly about, by its place in the recording's list of robots; null if it is about none in particular. */
  robot: number | null;
  text: string;
}

/** Damage as it is shown: to one decimal place at most. */
const points = (damage: number) => String(Math.round(damage * 10) / 10);

/** A list of names as it is said: "A", "A and B", "A, B and C". */
const listed = (names: string[]) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/**
 * The commentary on a whole battle, in plain language and in order, built from the
 * recording's list of what happened. It tells of what changes a battle's course: missiles
 * launched, shots that hurt, robots destroyed, and how it ended.
 */
export function commentary(recording: Recording): Comment[] {
  const name = (robot: number) => recording.header.robots[robot]!.name;
  const comments: Comment[] = [];
  for (const { tick, happened } of recording.frames) {
    for (const happening of happened) {
      if (happening.type === "shot" && happening.weapon === "missile") {
        comments.push({ tick, robot: happening.robot, text: `${name(happening.robot)} launches a missile` });
      } else if (happening.type === "hit" && happening.damage > 0) {
        const { robot, by, weapon, damage } = happening;
        const text =
          by === robot
            ? `${name(robot)} is caught in its own blast (-${points(damage)})`
            : `${name(by)}'s ${weapon} hits ${name(robot)} (-${points(damage)})`;
        comments.push({ tick, robot: by, text });
      } else if (happening.type === "destroyed") {
        comments.push({ tick, robot: happening.robot, text: `${name(happening.robot)} is destroyed` });
      }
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
      text: `Time is up. ${sole === null ? `${listed(first.map(name))} share first place` : `${name(sole)} wins`}`,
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
