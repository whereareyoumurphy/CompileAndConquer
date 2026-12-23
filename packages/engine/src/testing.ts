import { openField, type Arena } from "./arena.ts";
import { runBattle, type Recording } from "./battle.ts";
import { loadSandbox } from "./sandbox.ts";

/** Test support: one sandbox shared by every test in a file. */
export const sandbox = await loadSandbox();

/** Runs a battle between the given programs, in Open field unless another arena is given. */
export function battle(programs: string[], ticks: number, seed = 1, arena: Arena = openField): Recording {
  return runBattle(
    {
      arena,
      robots: programs.map((program, i) => ({ name: `Robot ${i + 1}`, program })),
      seed,
      timeLimit: ticks,
    },
    sandbox,
  );
}

/** Runs one robot's program for `ticks` ticks and returns its state at the end of each tick (index 0 is the start). */
export function drive(ticks: number, program: string, seed = 1, arena: Arena = openField) {
  return battle([program], ticks, seed, arena).frames.map((f) => f.robots[0]!);
}
