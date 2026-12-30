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

/** An entry as one line: a game note's message, or a program's values with text as written and the rest as data. */
export function entryText(entry: LogEntry): string {
  if ("note" in entry) return entry.message;
  return entry.values.map((value) => (typeof value === "string" ? value : JSON.stringify(value))).join(" ");
}
