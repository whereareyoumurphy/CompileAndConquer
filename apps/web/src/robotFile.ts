import { kindOfFile, kindOfText, WRONG_BUTTON } from "./fileKind.ts";
import { slug } from "./recordingFile.ts";
import type { Robot } from "./robotStorage.ts";

/** The format version this game writes and reads. */
export const ROBOTS_FORMAT_VERSION = 2;

/** What came of reading a robot file: its robots, or why the file was refused. */
export type RobotsRead = { ok: true; robots: Robot[] } | { ok: false; problem: string };

/** Robots as the text of a file: one robot with all its versions, or a backup of everything. */
export function writeRobots(robots: readonly Robot[], exported: Date): string {
  return JSON.stringify(
    { robotsFormatVersion: ROBOTS_FORMAT_VERSION, exported: exported.toISOString(), robots },
    null,
    2,
  );
}

const VERSION_ONE = "This robot file was made under the first version's rules, and this game can no longer import it.";
const DAMAGED = "This robot file is damaged or incomplete, and cannot be imported.";

type Fields = Record<string, unknown>;
const isObject = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isTime = (value: unknown): value is string => typeof value === "string" && !Number.isNaN(Date.parse(value));

/**
 * Reads the text of a robot file. A file is refused unless every robot in it is whole. The
 * ids in the file are passed on as they are (empty where it has none): the armoury knows a
 * robot it already has by them.
 */
export function readRobots(text: string): RobotsRead {
  const refuse = (problem: string): RobotsRead => ({ ok: false, problem });

  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return refuse("This file is not a robot file: it is not JSON.");
  }
  if (kindOfText(text) === "recording") return refuse(WRONG_BUTTON.import());
  if (!isObject(file) || !("robotsFormatVersion" in file)) return refuse("This file is not a robot file.");
  if (file.robotsFormatVersion === 1) return refuse(VERSION_ONE);
  if (file.robotsFormatVersion !== ROBOTS_FORMAT_VERSION) {
    return refuse(
      `This robot file is in format version ${String(file.robotsFormatVersion)}. This game reads version ${ROBOTS_FORMAT_VERSION}.`,
    );
  }
  if (!Array.isArray(file.robots)) return refuse(DAMAGED);
  if (file.robots.length === 0) return refuse("This robot file has no robots in it.");

  const robots: Robot[] = [];
  for (const robot of file.robots as unknown[]) {
    if (
      !isObject(robot) ||
      typeof robot.name !== "string" ||
      robot.name.trim() === "" ||
      !isTime(robot.created) ||
      !isTime(robot.edited)
    )
      return refuse(DAMAGED);
    if (!Array.isArray(robot.versions) || robot.versions.length === 0) return refuse(DAMAGED);
    const versions = [];
    for (const version of robot.versions as unknown[]) {
      if (
        !isObject(version) ||
        typeof version.program !== "string" ||
        !isTime(version.created) ||
        !isTime(version.edited)
      )
        return refuse(DAMAGED);
      versions.push({
        id: typeof version.id === "string" ? version.id : "",
        number: versions.length + 1,
        program: version.program,
        created: version.created,
        edited: version.edited,
      });
    }
    robots.push({
      id: typeof robot.id === "string" ? robot.id : "",
      name: robot.name.trim(),
      created: robot.created,
      edited: robot.edited,
      versions,
    });
  }
  return { ok: true, robots };
}

/** The most a robot file may be, in bytes: 10 MB. */
const FILE_LIMIT = 10 * 1024 * 1024;

/**
 * The text of a file chosen to be imported, or why it is refused before all of it is read.
 * Throws only if the file itself cannot be read. `recordingButton` is what the button for recordings is called there.
 */
export async function openRobotFile(
  file: Blob,
  recordingButton?: string,
): Promise<{ ok: true; text: string } | { ok: false; problem: string }> {
  // Asked first, since a recording may be gzipped, or over the limit.
  if ((await kindOfFile(file)) === "recording") return { ok: false, problem: WRONG_BUTTON.import(recordingButton) };
  if (file.size > FILE_LIMIT)
    return { ok: false, problem: "This file is too large to import. A robot file can be up to 10 MB." };
  return { ok: true, text: await file.text() };
}

/** The name one robot's file is downloaded under. */
export const robotFileName = (robot: Robot) => `robot-${slug(robot.name)}.json`;

/** The name a backup of every robot is downloaded under: it carries the day it was made. */
export const backupFileName = (made: Date) => `compile-and-conquer-robots-${made.toISOString().slice(0, 10)}.json`;
