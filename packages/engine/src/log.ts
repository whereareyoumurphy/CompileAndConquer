import type { Ruleset } from "./ruleset.ts";

/** A value a program logged, kept as data: numbers, text, true and false, nothing, lists and simple records. */
export type LogValue = number | string | boolean | null | LogValue[] | { [key: string]: LogValue };

/** What a program wrote with `log`. */
export interface ProgramLogEntry {
  tick: number;
  /** The line of the program that wrote it; null if that could not be told. */
  line: number | null;
  values: LogValue[];
}

/** Why the game wrote a note. */
export type GameNoteKind = "error" | "overrun" | "setup-failed" | "memory-cap" | "log-limit";

/** A note the game wrote in a robot's log. */
export interface GameNote {
  tick: number;
  /**
   * The line the program had reached, where that is known. For an overrun it is only a line
   * in the function that was running: where that function last made a call, or where it begins.
   */
  line: number | null;
  note: GameNoteKind;
  message: string;
}

/** One entry in a robot's log. A game note is told apart by its `note`. */
export type LogEntry = ProgramLogEntry | GameNote;

/** One robot's log as it is written during a battle. */
export interface LogWriter {
  readonly entries: LogEntry[];
  /**
   * Records what a program logged, unless a limit drops it. `values` is the JSON text of the
   * list of values, and its length is what the limit on an entry's size measures.
   */
  write(tick: number, line: number | null, values: string): void;
  /** Records a note from the game. */
  note(tick: number, kind: GameNoteKind, message: string, line?: number | null): void;
}

/**
 * `lines` is given for a program that was converted before it ran: for each line of what
 * ran, first line first, the line of the program as written. Every line recorded is then
 * a line of the program as written.
 */
export function createLog(rules: Ruleset, lines?: readonly (number | null)[]): LogWriter {
  const entries: LogEntry[] = [];
  const asWritten = (line: number | null) => (lines === undefined || line === null ? line : (lines[line - 1] ?? null));
  const thousands = (n: number) => n.toLocaleString("en-GB");
  /** How many entries the program has had kept: in the whole battle, and in the tick being written. */
  let kept = 0;
  let keptThisTick = 0;
  let writingTick = -1;
  // Each limit is noted once: the battle's for good, the others once a tick.
  let fullNoted = false;
  let tickLimitNoted = false;
  let lengthNoted = false;
  const note: LogWriter["note"] = (tick, kind, message, line = null) => {
    entries.push({ tick, line: asWritten(line), note: kind, message });
  };

  return {
    entries,
    write(tick, line, values) {
      if (tick !== writingTick) {
        writingTick = tick;
        keptThisTick = 0;
        tickLimitNoted = lengthNoted = false;
      }
      if (kept >= rules.logEntriesPerBattle) {
        if (!fullNoted)
          note(
            tick,
            "log-limit",
            `The log is full at ${thousands(kept)} entries. Nothing more the program logs in this battle is kept.`,
          );
        fullNoted = true;
        return;
      }
      if (values.length > rules.logEntryCharacters) {
        if (!lengthNoted)
          note(
            tick,
            "log-limit",
            `An entry longer than ${thousands(rules.logEntryCharacters)} characters was dropped, as any other this tick will be.`,
            line,
          );
        lengthNoted = true;
        return;
      }
      if (keptThisTick >= rules.logEntriesPerTick) {
        if (!tickLimitNoted)
          note(
            tick,
            "log-limit",
            `More than ${rules.logEntriesPerTick} entries were logged this tick. The rest were dropped.`,
          );
        tickLimitNoted = true;
        return;
      }
      let data: unknown;
      try {
        data = JSON.parse(values);
      } catch {
        // Only a program that has tampered with how its values are written out can get here.
        return;
      }
      if (!Array.isArray(data)) return;
      entries.push({ tick, line: asWritten(line), values: data as LogValue[] });
      kept++;
      keptThisTick++;
    },
    note,
  };
}
