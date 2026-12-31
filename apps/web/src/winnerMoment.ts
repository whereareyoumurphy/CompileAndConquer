import type { Recording } from "@compile-and-conquer/engine";
import { firstPlaces, resultRows, wonOn } from "./battleResult.ts";
import { around, type Focus } from "./follow.ts";

// The winner moment: what is said and looked at for a while after the last tick, before the result opens.
// Moments of it are counted in ticks past the end of the recording.

/** What the winner moment says. */
export interface WinnerWords {
  /** How the battle ended and what the win is on, where it was not by leaving one robot standing. */
  ending: string | null;
  /** What leads up to the names. */
  lead: string;
  /** Everyone who won: several if they share it, and none if no robot was left standing. */
  winners: { robot: number; name: string }[];
  /** The winner's damage dealt and health left. Robots that share a win are level on both, so this is said once for them all. */
  figures: string | null;
}

/** How much of the words is said so far: nothing, what leads up to the names, or the names too. */
export type Said = "nothing" | "lead" | "names";
/** When the names follow what leads up to them. */
const NAMES_AT = 44;
/** How long the camera takes to move in. */
const MOVE_TICKS = 42;

/** The least floor in view round the winner. */
const WINNER_SIZE = 230;
/** How far below the winner the camera looks, as a part of the floor in view, which leaves room for the names under it. */
const BELOW = 0.15;
/** How much more floor is in view where several share a win, so that the nearest of them is clear of the names too. */
const SHARED_ROOM = 1.2;

export function winnerWords(recording: Recording): WinnerWords {
  const { result } = recording;
  const first = firstPlaces(result);
  const shared = first.length > 1;
  if (result.ended === "last-robot-standing" && shared)
    return { ending: null, lead: "No robot is left standing", winners: [], figures: null };

  const how = result.ended === "drain" ? "The drain ends the battle" : "Time is up";
  const on = shared ? "the best are level on damage dealt and health" : `the win is on ${wonOn(result)}`;
  const winners = resultRows(recording).filter(({ robot }) => first.includes(robot));
  const { damageDealt, health } = winners[0]!;
  return {
    ending: result.ended === "last-robot-standing" ? null : `${how}: ${on}`,
    lead: shared ? "And the win is shared by…" : "And the winner is…",
    winners: winners.map(({ robot, name }) => ({ robot, name })),
    figures: `${damageDealt} damage dealt, ${health} health left${shared ? " each" : ""}`,
  };
}

/** How much is said by a moment past the end, or when there is none. */
export function saidBy(pastEnd: number | null): Said {
  if (pastEnd === null) return "nothing";
  return pastEnd < NAMES_AT ? "lead" : "names";
}

/** The floor the camera moves in on: round the winner, or everyone in first place. */
export function winnerFocus({ frames, result }: Recording): Focus {
  const { robots } = frames.at(-1)!;
  const first = firstPlaces(result).map((robot) => robots[robot]!);
  const focus = around(first, WINNER_SIZE);
  const size = focus.size * (first.length > 1 ? SHARED_ROOM : 1);
  return { x: focus.x, y: focus.y - BELOW * size, size };
}

/** How far the camera has moved in, from 0 to 1, starting and stopping gently. */
export function winnerCloseness(pastEnd: number): number {
  const part = Math.min(1, Math.max(0, pastEnd / MOVE_TICKS));
  return part * part * (3 - 2 * part);
}
