/** How a robot did in a run of battles. */
export interface Tally {
  /** Battles won, a shared win counting as its share of one. */
  won: number;
  battles: number;
  /** Battles the drain ended. */
  drained: number;
}

export const percent = (part: number, whole: number): string => `${Math.round((100 * part) / whole)}%`;

/** Several tallies as one. */
export const pooled = (tallies: readonly Tally[]): Tally =>
  tallies.reduce((sum, { won, battles, drained }) => ({
    won: sum.won + won,
    battles: sum.battles + battles,
    drained: sum.drained + drained,
  }));

/** The columns of a report that `wonAndDrained` fills, for each arena. */
export const wonAndDrainedColumns = (arenas: readonly { name: string }[]): string[] =>
  arenas.flatMap(({ name }) => [`${name}: won`, "ended by the drain"]);

/** For each arena, the part of its battles that a robot won, and the part that the drain ended. */
export const wonAndDrained = (inArenas: readonly Tally[]): string[] =>
  inArenas.flatMap(({ won, battles, drained }) => [percent(won, battles), percent(drained, battles)]);
