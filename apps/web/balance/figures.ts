import type { Tally } from "./margin.ts";

export const percent = (part: number, whole: number): string => `${Math.round((100 * part) / whole)}%`;

/** Several tallies as one. */
export const pooled = (tallies: readonly Tally[]): Tally =>
  tallies.reduce((sum, { won, battles, drained }) => ({
    won: sum.won + won,
    battles: sum.battles + battles,
    drained: sum.drained + drained,
  }));
