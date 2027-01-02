import type { Recording } from "./battle.ts";
import { REPLENISHMENT_KINDS } from "./replenishments.ts";

/** The format version this game writes and reads. */
export const RECORDING_FORMAT_VERSION = 2;

/** The ways a battle ends. */
const ENDINGS: Recording["result"]["ended"][] = ["last-robot-standing", "drain", "time-limit"];

/** What came of reading a recording file: the recording, or why the file was refused. */
export type RecordingRead = { ok: true; recording: Recording } | { ok: false; problem: string };

/** A recording as the text of its file: one piece of JSON. */
export function writeRecording(recording: Recording): string {
  return JSON.stringify(recording);
}

const NOT_JSON = "This file is not a recording: it is not JSON.";
const NOT_A_RECORDING = "This file is not a recording: it has no header with a format version.";
const VERSION_ONE = "This recording was made under the first version's rules, and this game can no longer play it.";
/**
 * Why a recording without all it should hold is refused. Until a release the format changes without a new version,
 * so one from an earlier build cannot be told from one that is damaged.
 */
const NOT_WHOLE =
  "This recording cannot be played. It was made with an earlier build of the game, or is damaged or incomplete.";

type Fields = Record<string, unknown>;
const isObject = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isList = Array.isArray as (value: unknown) => value is unknown[];
const areNumbers = (value: Fields, ...names: string[]) => names.every((name) => Number.isFinite(value[name]));

/**
 * Reads the text of a recording file. No program is run: a recording already holds everything
 * there is to watch. A file is refused unless it has all a battle view needs to play it from
 * start to finish and tell of what happened; that it did happen is taken on trust. Private parts may be left out,
 * for all robots or for some.
 */
export function readRecording(text: string): RecordingRead {
  const refuse = (problem: string): RecordingRead => ({ ok: false, problem });

  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return refuse(NOT_JSON);
  }
  if (!isObject(file) || !isObject(file.header) || !("formatVersion" in file.header)) return refuse(NOT_A_RECORDING);
  const { header, frames, result } = file;
  if (header.formatVersion === 1) return refuse(VERSION_ONE);
  if (header.formatVersion !== RECORDING_FORMAT_VERSION) {
    return refuse(
      `This recording is in format version ${String(header.formatVersion)}. This game plays version ${RECORDING_FORMAT_VERSION}.`,
    );
  }

  const { arena, robots } = header;
  if (
    !isObject(arena) ||
    typeof arena.name !== "string" ||
    !areNumbers(arena, "width", "height") ||
    !isList(arena.walls) ||
    !isList(arena.replenishmentSpots)
  )
    return refuse(NOT_WHOLE);
  if (!arena.walls.every((wall) => isObject(wall) && areNumbers(wall, "x", "y", "width", "height")))
    return refuse(NOT_WHOLE);
  if (!arena.replenishmentSpots.every((spot) => isObject(spot) && areNumbers(spot, "x", "y"))) return refuse(NOT_WHOLE);
  if (
    !isObject(header.ruleset) ||
    !areNumbers(
      header.ruleset,
      "startHealth",
      "startEnergy",
      "shieldLeastEnergy",
      "chargeCost",
      "mineAmmo",
      "mineBlastRadius",
    ) ||
    !areNumbers(header, "seed", "timeLimit")
  )
    return refuse(NOT_WHOLE);
  if (!isList(robots) || robots.length === 0) return refuse(NOT_WHOLE);
  if (
    !robots.every(
      (robot) => isObject(robot) && typeof robot.name === "string" && areNumbers(robot, "x", "y", "heading"),
    )
  )
    return refuse(NOT_WHOLE);

  const isRobot = (index: unknown) =>
    Number.isInteger(index) && (index as number) >= 0 && (index as number) < robots.length;
  const isKind = (kind: unknown) => REPLENISHMENT_KINDS.some((known) => known === kind);
  const isFrame = (frame: unknown, tick: number) =>
    isObject(frame) &&
    frame.tick === tick &&
    isList(frame.robots) &&
    frame.robots.length === robots.length &&
    frame.robots.every(
      (robot) =>
        isObject(robot) &&
        areNumbers(robot, "x", "y", "heading", "turretHeading", "radarHeading", "speed", "health") &&
        areNumbers(
          robot,
          "gunAmmo",
          "missileAmmo",
          "gunReload",
          "missileReload",
          "mineAmmo",
          "mineReload",
          "energy",
          "shieldWait",
          "chargeTicks",
        ) &&
        (robot.shieldHeading === null || areNumbers(robot, "shieldHeading")),
    ) &&
    isList(frame.projectiles) &&
    frame.projectiles.every(
      (shot) =>
        isObject(shot) &&
        typeof shot.weapon === "string" &&
        isRobot(shot.owner) &&
        areNumbers(shot, "id", "x", "y", "heading"),
    ) &&
    isList(frame.mines) &&
    frame.mines.every((mine) => isObject(mine) && isRobot(mine.owner) && areNumbers(mine, "id", "x", "y", "liveAt")) &&
    (frame.replenishment === null ||
      (isObject(frame.replenishment) &&
        isKind(frame.replenishment.kind) &&
        areNumbers(frame.replenishment, "x", "y"))) &&
    typeof frame.draining === "boolean" &&
    isList(frame.happened) &&
    frame.happened.every(
      (happening) =>
        isObject(happening) &&
        typeof happening.type === "string" &&
        isRobot(happening.robot) &&
        // A hit, stopped by a shield or not, and a robot destroyed are told of by who did it and with what, which for a
        // robot destroyed can be several; a hit also by how much, a shield that ran out by where it pointed, a mine
        // that exploded by where it lay, and a replenishment taken by its kind and what was gained.
        (!["hit", "shieldHit"].includes(happening.type) ||
          (isRobot(happening.by) && typeof happening.weapon === "string" && areNumbers(happening, "damage"))) &&
        (happening.type !== "destroyed" ||
          (isList(happening.by) &&
            happening.by.length > 0 &&
            happening.by.every(
              (killer) => isObject(killer) && isRobot(killer.robot) && typeof killer.weapon === "string",
            ))) &&
        (happening.type !== "shieldOut" || areNumbers(happening, "heading")) &&
        (happening.type !== "mineBlast" || areNumbers(happening, "x", "y")) &&
        (happening.type !== "replenished" ||
          (isKind(happening.kind) &&
            isObject(happening.gained) &&
            areNumbers(happening.gained, "health", "gunAmmo", "missileAmmo", "mineAmmo"))),
    );
  if (!isList(frames) || frames.length === 0 || !frames.every(isFrame)) return refuse(NOT_WHOLE);

  if (!isObject(result) || !ENDINGS.some((ending) => ending === result.ended) || result.ticks !== frames.length - 1)
    return refuse(NOT_WHOLE);
  if (!isList(result.ranking) || result.ranking.length !== robots.length) return refuse(NOT_WHOLE);
  if (!result.ranking.every((entry) => isObject(entry) && isRobot(entry.robot) && Number.isInteger(entry.place)))
    return refuse(NOT_WHOLE);
  // The result names who came first, so some robot must have.
  if (!result.ranking.some((entry) => isObject(entry) && entry.place === 1)) return refuse(NOT_WHOLE);
  const isWeapon = (weapon: unknown) => isObject(weapon) && areNumbers(weapon, "fired", "hit", "damage");
  const isStatistics = (statistics: unknown) =>
    isObject(statistics) &&
    areNumbers(
      statistics,
      "health",
      "damageDealt",
      "damageTaken",
      "damageToSelf",
      "lostToDrain",
      "kills",
      "ticksSurvived",
    ) &&
    isWeapon(statistics.gun) &&
    isWeapon(statistics.missile) &&
    isWeapon(statistics.mine) &&
    isWeapon(statistics.charge) &&
    isObject(statistics.shield) &&
    areNumbers(statistics.shield, "hits", "damage") &&
    isObject(statistics.replenishments) &&
    areNumbers(statistics.replenishments, "repairs", "ammunition");
  if (
    !isList(result.statistics) ||
    result.statistics.length !== robots.length ||
    !result.statistics.every(isStatistics)
  )
    return refuse(NOT_WHOLE);

  const parts = file.private ?? robots.map(() => null);
  const isPart = (part: unknown) =>
    part === null ||
    (isObject(part) &&
      typeof part.program === "string" &&
      isList(part.log) &&
      part.log.every(
        (entry) =>
          isObject(entry) &&
          Number.isInteger(entry.tick) &&
          (typeof entry.message === "string" || isList(entry.values)),
      ) &&
      isList(part.budgetUsed));
  if (!isList(parts) || parts.length !== robots.length || !parts.every(isPart)) return refuse(NOT_WHOLE);

  return { ok: true, recording: { header, frames, result, private: parts } as unknown as Recording };
}
