import type { LogEntry, Recording } from "@compile-and-conquer/engine";
import { entryText } from "./logView.ts";

/**
 * A robot's log as plain text: one line per entry, starting with its tick. What the game
 * noted is marked [game]. Line breaks in what a program logged are written as \n, so an
 * entry never runs over its line.
 */
export function logText(log: readonly LogEntry[]): string {
  return log
    .map((entry) => {
      const text = entryText(entry).replace(/\r/g, "\\r").replace(/\n/g, "\\n");
      return `${entry.tick} ${"note" in entry ? "[game] " : ""}${text}\n`;
    })
    .join("");
}

/** A name made safe for a file name: lower case, with anything but letters and digits turned to hyphens. */
export const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "unnamed";

const battleName = (recording: Recording) =>
  `battle-${slug(recording.header.arena.name)}-seed-${recording.header.seed}`;

/** The name a recording is downloaded under. */
export const recordingFileName = (recording: Recording) => `${battleName(recording)}.json`;

/** The name one robot's log is downloaded under. */
export const logFileName = (recording: Recording, robot: number) =>
  `${battleName(recording)}-${slug(recording.header.robots[robot]?.name ?? "")}-log.txt`;
