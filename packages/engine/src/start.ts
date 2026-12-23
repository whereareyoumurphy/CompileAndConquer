import type { Arena } from "./arena.ts";
import type { Random } from "./random.ts";
import type { Ruleset } from "./ruleset.ts";

export interface StartPosition {
  x: number;
  y: number;
  heading: number;
}

const ATTEMPTS_PER_ROBOT = 200;

/** Seeded starting positions, spaced out from each other and the boundary. */
export function startPositions(count: number, arena: Arena, rules: Ruleset, random: Random): StartPosition[] {
  const margin = rules.startBoundaryClearance;
  for (;;) {
    const placed: StartPosition[] = [];
    // A crowded layout can leave no room for the last robots; start over rather than loop on it.
    for (let attempt = 0; placed.length < count && attempt < count * ATTEMPTS_PER_ROBOT; attempt++) {
      const x = margin + random() * (arena.width - 2 * margin);
      const y = margin + random() * (arena.height - 2 * margin);
      if (placed.every((p) => Math.hypot(p.x - x, p.y - y) >= rules.startSeparation)) {
        placed.push({ x, y, heading: random() * 360 });
      }
    }
    if (placed.length === count) return placed;
  }
}
