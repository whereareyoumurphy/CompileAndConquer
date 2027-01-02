import { tidy, type Recording, type WeaponStatistics } from "@compile-and-conquer/engine";
import { TICKS_PER_SECOND } from "./playback.ts";

/** How one of a robot's weapons did, or its mines or charges, as the details behind its line in the result show it. */
export interface WeaponDetails {
  name: string;
  used: number;
  /** How many of those hit another robot. */
  hit: number;
  /** Damage done to other robots. */
  damage: string;
}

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
  /** How long it lasted, as minutes and seconds of battle time. */
  survived: string;
  /** For its details: each weapon in turn, its mines and its charges, what its shield stopped, the replenishments it took, and the health it lost to itself and to the drain. */
  weapons: WeaponDetails[];
  shield: { hits: number; damage: string };
  replenishments: { repairs: number; ammunition: number };
  damageToSelf: string;
  lostToDrain: string;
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

const weaponDetails = (name: string, { fired, hit, damage }: WeaponStatistics): WeaponDetails => ({
  name,
  used: fired,
  hit,
  damage: points(damage),
});

/** The ranking of a battle, best first, each robot with its statistics as the engine counted them. */
export function resultRows(recording: Recording): ResultRow[] {
  return recording.result.ranking.map(({ robot, place }) => {
    const statistics = recording.result.statistics[robot]!;
    return {
      robot,
      place: placeText(place),
      name: recording.header.robots[robot]!.name,
      health: points(statistics.health),
      damageDealt: points(statistics.damageDealt),
      damageTaken: points(statistics.damageTaken),
      kills: statistics.kills,
      survived: battleTime(statistics.ticksSurvived),
      weapons: [
        weaponDetails("Gun", statistics.gun),
        weaponDetails("Missiles", statistics.missile),
        weaponDetails("Mines", statistics.mine),
        weaponDetails("Charges", statistics.charge),
      ],
      shield: { hits: statistics.shield.hits, damage: points(statistics.shield.damage) },
      replenishments: statistics.replenishments,
      damageToSelf: points(statistics.damageToSelf),
      lostToDrain: points(statistics.lostToDrain),
    };
  });
}

/** The robots in first place: more than one if they could not be separated. */
export const firstPlaces = ({ ranking }: Recording["result"]) =>
  ranking.filter(({ place }) => place === 1).map(({ robot }) => robot);

/**
 * What a battle that left several robots standing was won on: damage dealt, or health when the best of the
 * others still standing had dealt as much.
 */
export function wonOn({ ranking, statistics }: Recording["result"]): string {
  const [winner, second] = ranking.map(({ robot }) => statistics[robot]!);
  // Tidied, as the engine compares it to rank them.
  const level = second !== undefined && second.health > 0 && tidy(second.damageDealt) === tidy(winner!.damageDealt);
  return level ? "health" : "damage dealt";
}

/** Two names or more as they are said: "Hunter, Dodger and Spinner". */
export const listed = (names: string[]) => `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/** Who won a battle that time or the drain ended, and on what, or who share first place. */
export function survivorsOutcome({ header, result }: Recording): string {
  const first = firstPlaces(result).map((robot) => header.robots[robot]!.name);
  if (first.length === 1) return `${first[0]} wins on ${wonOn(result)}`;
  return `${listed(first)} share first place`;
}

/** How and when a battle ended, in a line. */
export function resultHeadline(recording: Recording): string {
  const { ended, ticks } = recording.result;
  const first = firstPlaces(recording.result).map((robot) => recording.header.robots[robot]!.name);
  const after = `after ${battleTime(ticks)}`;
  if (ended === "last-robot-standing")
    return first.length === 1
      ? `${first[0]} is the last robot standing ${after}`
      : `No robot was left standing ${after}`;
  return `${ended === "drain" ? "The drain ends the battle" : "Time ran out"} ${after}: ${survivorsOutcome(recording)}`;
}
