import {
  readRecording,
  writeRecording,
  type LogEntry,
  type Recording,
  type RecordingRead,
} from "@compile-and-conquer/engine";
import { isGzip, kindOfText, WRONG_BUTTON } from "./fileKind.ts";
import { entryText } from "./logView.ts";

/** The most a recording may unpack to, in bytes: 200 MB. A small file can unpack to more than a browser can hold. */
const UNPACKED_LIMIT = 200 * 1024 * 1024;
const TOO_LARGE = "This recording is too large to open.";
/** Why a file that cannot be unpacked is refused. Whichever build made it, it was not saved like that. */
const DAMAGED = "This recording is damaged or incomplete, and cannot be played.";

/** A recording as the file it is saved in: always gzipped. */
export function packRecording(recording: Recording): Promise<Blob> {
  const packed = new Blob([writeRecording(recording)]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Response(packed).blob();
}

/** Unpacks gzipped bytes to text, or gives null as soon as they come to more than the limit. Throws if they are damaged. */
async function unpack(bytes: Uint8Array<ArrayBuffer>): Promise<string | null> {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  const decoder = new TextDecoder();
  const parts: string[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return parts.join("") + decoder.decode();
    size += value.length;
    if (size > UNPACKED_LIMIT) {
      void reader.cancel().catch(() => {});
      return null;
    }
    parts.push(decoder.decode(value, { stream: true }));
  }
}

const readUnlessRobots = (text: string): RecordingRead =>
  kindOfText(text) === "robots" ? { ok: false, problem: WRONG_BUTTON.loadRecording } : readRecording(text);

/**
 * Opens a recording file, gzipped or not: what it holds decides, never its name. Throws only
 * if the file itself cannot be read.
 */
export async function openRecording(file: Blob): Promise<RecordingRead> {
  // A file over the limit as it stands is refused before any of it is read.
  if (file.size > UNPACKED_LIMIT) return { ok: false, problem: TOO_LARGE };
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isGzip(bytes)) return readUnlessRobots(new TextDecoder().decode(bytes));
  let text: string | null;
  try {
    text = await unpack(bytes);
  } catch {
    return { ok: false, problem: DAMAGED };
  }
  return text === null ? { ok: false, problem: TOO_LARGE } : readUnlessRobots(text);
}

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
export const recordingFileName = (recording: Recording) => `${battleName(recording)}.json.gz`;

/** The name one robot's log is downloaded under. */
export const logFileName = (recording: Recording, robot: number) =>
  `${battleName(recording)}-${slug(recording.header.robots[robot]?.name ?? "")}-log.txt`;
