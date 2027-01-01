import type { LogEntry } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { entriesReached, entryText, firstShown, logBesideCode, MOST_SHOWN } from "./logView.ts";

const wrote = (tick: number, ...values: Extract<LogEntry, { values: unknown }>["values"]): LogEntry => ({
  tick,
  line: 1,
  values,
});

describe("how far playback has got through a log", () => {
  // Entries in ticks 0 (setup), 3, 3, 3, 7 and 12.
  const log = [wrote(0, "setup"), wrote(3, "a"), wrote(3, "b"), wrote(3, "c"), wrote(7, "d"), wrote(12, "e")];

  it("counts the entries written up to the tick being shown", () => {
    expect(entriesReached(log, 0)).toBe(1);
    expect(entriesReached(log, 2.99)).toBe(1);
    expect(entriesReached(log, 3)).toBe(4);
    expect(entriesReached(log, 6.5)).toBe(4);
    expect(entriesReached(log, 7)).toBe(5);
    expect(entriesReached(log, 11.99)).toBe(5);
    expect(entriesReached(log, 12)).toBe(6);
    expect(entriesReached(log, 5400)).toBe(6);
  });

  it("is nothing for an empty log", () => {
    expect(entriesReached([], 10)).toBe(0);
  });

  it("copes with a log of 20,000 entries", () => {
    const long = Array.from({ length: 20000 }, (_, i) => wrote(Math.floor(i / 20) + 1, i));
    expect(entriesReached(long, 0.5)).toBe(0);
    expect(entriesReached(long, 1)).toBe(20);
    expect(entriesReached(long, 500.9)).toBe(10000);
    expect(entriesReached(long, 1000)).toBe(20000);
  });
});

describe("the part of a long list that is shown", () => {
  /** Whether the latest entry reached is one of those shown. */
  const showsLatest = (from: number, reached: number) => from <= reached - 1 && reached - 1 < from + MOST_SHOWN;

  it("is the whole of a short list, wherever playback is", () => {
    for (const reached of [0, 1, 33]) expect(firstShown(0, reached, 33)).toBe(0);
  });

  it("stays as it is until the latest entry passes the middle of it", () => {
    expect(firstShown(1000, 1001, 20000)).toBe(1000);
    expect(firstShown(1000, 1000 + MOST_SHOWN / 2, 20000)).toBe(1000);
  });

  it("then moves on by no more than playback does, so that few entries are new at once", () => {
    let from = 1000;
    for (let reached = 1001; reached < 3000; reached += 20) {
      const next = firstShown(from, reached, 20000);
      expect(next - from, `reached ${reached}`).toBeLessThanOrEqual(20);
      expect(showsLatest(next, reached), `reached ${reached}`).toBe(true);
      from = next;
    }
  });

  it("moves to where playback is, with room for more entries to come, when the latest has left it", () => {
    for (const reached of [1001 + MOST_SHOWN, 15000, 700]) {
      const from = firstShown(1000, reached, 20000);
      expect(showsLatest(from, reached), `reached ${reached}`).toBe(true);
      expect(from + MOST_SHOWN - reached, "still to come").toBeGreaterThan(MOST_SHOWN / 2);
    }
  });

  it("never goes past either end of the list", () => {
    expect(firstShown(1000, 20000, 20000)).toBe(20000 - MOST_SHOWN);
    expect(firstShown(1000, 3, 20000)).toBe(0);
    expect(firstShown(1000, 0, 20000)).toBe(0);
  });
});

describe("a log entry as a line of text", () => {
  it("shows text as it is and other values written out, separated by spaces", () => {
    expect(entryText(wrote(1, "speed", 4.5, true, null))).toBe("speed 4.5 true null");
    expect(entryText(wrote(1, "seen", [1, 2], { name: "Hunter", distance: 120 }))).toBe(
      'seen [1,2] {"name":"Hunter","distance":120}',
    );
    expect(entryText(wrote(1))).toBe("");
    expect(entryText(wrote(1, "", "two  spaces"))).toBe(" two  spaces");
  });

  it("shows a game note's message", () => {
    expect(entryText({ tick: 4, line: 9, note: "error", message: "TypeError: no" })).toBe("TypeError: no");
  });
});

describe("the log shown beside the code", () => {
  const mine = { robot: "a", version: "a-1" };

  it("is the robot being watched, if that is one of the player's", () => {
    expect(logBesideCode([mine, null, mine], 0)).toBe(0);
    expect(logBesideCode([mine, null, mine], 2)).toBe(2);
  });

  it("is the first of the player's robots while a sample robot is watched, or none", () => {
    expect(logBesideCode([null, mine, mine], 0)).toBe(1);
    expect(logBesideCode([null, mine, mine], null)).toBe(1);
  });

  it("is the robot being watched, or the first, in a battle with none that is known to be the player's", () => {
    expect(logBesideCode([null, null], 1)).toBe(1);
    // A recording from a file does not say whose its robots are.
    expect(logBesideCode([], 2)).toBe(2);
    expect(logBesideCode([], null)).toBe(0);
  });
});
