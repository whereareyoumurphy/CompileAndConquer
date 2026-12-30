import type { Recording } from "@compile-and-conquer/engine";
import { TICKS_PER_SECOND } from "./playback.ts";

/** One robot's line in the result of a battle, in words and figures ready to show. */
export interface ResultRow {
  /** The robot, by its place in the recording's list of robots. */
  robot: number;
  /** Its place as it is said: "1st". Robots that could not be separated share one. */
  place: string;
  name: string;
  /** The health it ended with. */
  health: string;
  damageDealt: string;
  damageTaken: string;
  kills: number;
  /** Shots that hit another robot, out of shots fired. */
  gun: string;
  missile: string;
  /** How long it lasted, as minutes and seconds of battle time. */
  survived: string;
}

/** A length of battle time in ticks, as minutes and seconds. */
function battleTime(ticks: number): string {
  const seconds = Math.floor(ticks / TICKS_PER_SECOND);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** A place as it is said: 1st, 2nd, 3rd, 4th… No battle holds enough robots to reach an 11th. */
const placeText = (place: number) => `${place}${["st", "nd", "rd"][place - 1] ?? "th"}`;

/** An amount of health or damage as it is shown: to one decimal place at most. */
const points = (amount: number) => String(Math.round(amount * 10) / 10);

/** The ranking of a battle, best first, each robot with its statistics. */
export function resultRows(recording: Recording): ResultRow[] {
  const last = recording.frames[recording.frames.length - 1]!;
  return recording.result.ranking.map(({ robot, place }) => {
    const { damageDealt, damageTaken, kills, gun, missile, ticksSurvived } = recording.result.statistics[robot]!;
    return {
      robot,
      place: placeText(place),
      name: recording.header.robots[robot]!.name,
      health: points(last.robots[robot]!.health),
      damageDealt: points(damageDealt),
      damageTaken: points(damageTaken),
      kills,
      gun: `${gun.hit} / ${gun.fired}`,
      missile: `${missile.hit} / ${missile.fired}`,
      survived: battleTime(ticksSurvived),
    };
  });
}

/** How and when a battle ended, in a line. */
export function resultHeadline(recording: Recording): string {
  const { ended, ticks, ranking } = recording.result;
  const first = ranking.filter(({ place }) => place === 1).map(({ robot }) => recording.header.robots[robot]!.name);
  const after = `after ${battleTime(ticks)}`;
  if (ended === "last-robot-standing")
    return first.length === 1
      ? `${first[0]} is the last robot standing ${after}`
      : `No robot was left standing ${after}`;
  const shared = `${first.slice(0, -1).join(", ")} and ${first.at(-1)} share first place`;
  return `Time ran out ${after}: ${first.length === 1 ? `${first[0]} wins` : shared}`;
}
