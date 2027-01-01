/** How a robot did in a run of battles. */
export interface Tally {
  /** Battles won, a shared win counting as its share of one. */
  won: number;
  battles: number;
  /** Battles the drain ended. */
  drained: number;
}

/** How often a robot exactly as good as Hunter may be taken for a stronger one: once in this many nights. */
const ONCE_IN = 1000;

/**
 * The fewest wins against Hunter, of this many battles, that open an issue.
 *
 * Every night has seeds of its own, so even a robot exactly as good as Hunter wins more than half on every other
 * night. Winning "clearly more" is winning so many that such a robot, whose every battle is the toss of a coin,
 * would do so on no more than one night in 1000. There are nine robots, so if all were as good as Hunter an issue
 * would be opened by chance about one night in 110; most are far weaker, so it will be much rarer than that.
 * A shared win, which counts as half, varies less than a coin does, so sharing only makes chance alarms rarer.
 *
 * Of the 600 battles a robot fights each night this is 339, or 56.5%. A robot that really wins 60% is
 * caught on about 24 nights in 25, and one that wins 55% on about one in four. More battles would narrow the margin,
 * but only slowly: four times as many would halve it.
 */
export function leastToOpenAnIssue(battles: number): number {
  // Beyond this, the chance of winning them all is too small a number to start from.
  if (battles > 1000) throw new Error("The margin can be worked out for 1000 battles at most.");
  // The chance of exactly this many wins, from all of them downwards, added up until it is too likely.
  let chance = 0.5 ** battles;
  let orMore = 0;
  for (let wins = battles; wins >= 0; wins--) {
    orMore += chance;
    if (orMore > 1 / ONCE_IN) return wins === battles ? Infinity : wins + 1;
    chance *= wins / (battles - wins + 1);
  }
  return Infinity;
}

/** Whether a one-tactic robot won clearly more than half of its battles against Hunter, in all the arenas together. */
export const tooStrong = ({ won, battles }: Pick<Tally, "won" | "battles">): boolean =>
  won >= leastToOpenAnIssue(battles);
