import { tidy } from "./maths.ts";
import type { Ruleset } from "./ruleset.ts";

/** What the drain comes to in one tick. */
export interface DrainTick {
  /** Whether it is on at the end of the tick. */
  on: boolean;
  /** Whether this is a tick in which it takes health. */
  takes: boolean;
}

/**
 * Follows the fighting in a battle and tells when the drain is on: whenever robots have done too little damage to
 * each other for too long, the opening of the battle included. The function it returns is to be called once for
 * every tick from the first, with all the damage robots did to each other in it.
 */
export function startDrain(rules: Ruleset): (dealt: number) => DrainTick {
  /** The damage done in each tick so far, first tick first. */
  const dealtIn: number[] = [];
  /** The damage done in the last `drainWindow` ticks. */
  let recent = 0;
  /** How many ticks it has been on without a break, not counting the one it started in. */
  let onFor = 0;
  let on = false;
  return (dealt) => {
    dealtIn.push(dealt);
    recent += dealt - (dealtIn[dealtIn.length - 1 - rules.drainWindow] ?? 0);
    const wasOn = on;
    // Tidied, as it can be a sum of shares, which may come to a hair less than the whole.
    on = dealtIn.length >= rules.drainWindow && tidy(recent) < rules.drainLeastDamage;
    onFor = on && wasOn ? onFor + 1 : 0;
    return { on, takes: onFor > 0 && onFor % rules.drainInterval === 0 };
  };
}
