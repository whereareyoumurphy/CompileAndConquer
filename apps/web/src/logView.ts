import type { LogEntry } from "@compile-and-conquer/engine";

/**
 * How many of a log's entries (or of the commentary's lines) had been written by the moment playback is showing:
 * those of every tick up to and including the one in progress. The entries before
 * that count are reached, the last of them is the latest, and the rest are still to come.
 */
export function entriesReached(log: readonly { tick: number }[], time: number): number {
  const tick = Math.floor(time);
  // Entries are in the order they were written, so their ticks never go down.
  let low = 0;
  let high = log.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (log[middle]!.tick <= tick) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** How many entries of a list a phone has on the page at once. A log can have 20,000, too many for it to keep up with. */
export const MOST_SHOWN = 60;

/**
 * The first of the entries shown, once `reached` of a list's `count` have been. They were shown starting with `from`,
 * and stay as they are until the latest passes the middle of them. Then they move on with it, a few at a time: many
 * new ones at once would hold playback up. If the latest is not among them they go to it, with most still to come.
 */
export function firstShown(from: number, reached: number, count: number): number {
  const latest = Math.max(0, reached - 1);
  const last = Math.max(0, count - MOST_SHOWN);
  if (latest < from || latest >= from + MOST_SHOWN) return Math.max(0, Math.min(last, latest - MOST_SHOWN / 4));
  return Math.max(from, Math.min(last, latest - MOST_SHOWN / 2));
}

/**
 * Which robot's log is shown beside the code: the one being watched if it is the player's, or else the first
 * of the player's. `sources` says which robots in the battle are, and is empty for a recording from a file,
 * which does not say: then it is the one being watched, or the first.
 */
export function logBesideCode(sources: readonly (object | null)[], watched: number | null): number {
  if (watched !== null && sources[watched]) return watched;
  const first = sources.findIndex((source) => source !== null);
  return first >= 0 ? first : (watched ?? 0);
}

/** An entry as one line: a game note's message, or a program's values with text as written and the rest as data. */
export function entryText(entry: LogEntry): string {
  if ("note" in entry) return entry.message;
  return entry.values.map((value) => (typeof value === "string" ? value : JSON.stringify(value))).join(" ");
}
