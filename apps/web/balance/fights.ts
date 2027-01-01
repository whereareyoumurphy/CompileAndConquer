import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";
import type { Arena, BattleSetup } from "@compile-and-conquer/engine";
import { TIME_LIMIT, type Trialist } from "../src/sampleTrials.ts";
import type { Fought } from "./fightThread.ts";
import type { Tally } from "./margin.ts";

/** Battles between the same robots in one arena, told from the side of the first of them. */
export interface Fight {
  robots: readonly Trialist[];
  arena: Arena;
  seeds: readonly number[];
}

/**
 * Fights every battle, as many at once as the machine has processors, and gives a tally for each fight. The robots take
 * turns at being entered first. A program that goes wrong stops everything, since a robot that lost for that reason
 * would say nothing about how it fights.
 */
export async function fightAll(fights: readonly Fight[]): Promise<Tally[]> {
  const tallies = fights.map(({ seeds }) => ({ won: 0, battles: seeds.length, drained: 0 }));
  const battles = fights.flatMap(({ robots, arena, seeds }, fight) =>
    seeds.map((seed) => {
      const first = seed % robots.length;
      const order = [...robots.slice(first), ...robots.slice(0, first)];
      const setup: BattleSetup = { arena, robots: order, seed, timeLimit: TIME_LIMIT };
      return { setup, tally: tallies[fight]!, hero: order.indexOf(robots[0]!) };
    }),
  );

  let next = 0;
  /** Has one thread fight one battle after another until none are left. */
  const fightOn = (thread: Worker) =>
    new Promise<void>((resolve, reject) => {
      let current: (typeof battles)[number] | undefined;
      const begin = () => {
        current = battles[next++];
        if (current) thread.postMessage(current.setup);
        else resolve();
      };
      thread.on("error", reject);
      thread.on("message", ({ winners, drained, wrong }: Fought) => {
        const { setup, tally, hero } = current!;
        if (wrong) {
          reject(new Error(`${wrong.name} went wrong in ${setup.arena.name} on seed ${setup.seed}: ${wrong.entry}`));
          return;
        }
        if (winners.includes(hero)) tally.won += 1 / winners.length;
        if (drained) tally.drained++;
        begin();
      });
      begin();
    });

  const threads = Array.from(
    { length: Math.min(availableParallelism(), battles.length) },
    () => new Worker(new URL("./fightThread.ts", import.meta.url)),
  );
  try {
    await Promise.all(threads.map(fightOn));
  } finally {
    await Promise.all(threads.map((thread) => thread.terminate()));
  }
  return tallies;
}
