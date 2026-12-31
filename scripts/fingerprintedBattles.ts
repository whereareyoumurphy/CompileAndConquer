import { systemArenas, type BattleSetup } from "@compile-and-conquer/engine";
import { walkers } from "../apps/web/src/walkers.ts";

/** A battle whose fingerprint is kept, and whose time to compute is watched. */
export interface FingerprintedBattle {
  name: string;
  setup: BattleSetup;
}

/**
 * Chosen because every battle below then has hits with both weapons, a collision and a robot destroyed, and between
 * them they have the rest that the tests ask for, such as both kinds of replenishment taken and an ending by the drain.
 */
const SEED = 448;
/** Three minutes, as a battle has unless the player changes it. */
const TIME_LIMIT = 4320;

// Not the sample robots: tuning one of those is no change of rule, and should not look like one.
// Lookout first: the order robots are entered in is part of a battle.
const oneOnOne = ["Lookout", "Drifter"].flatMap((name) => walkers.filter((walker) => walker.name === name));

export const fingerprintedBattles: FingerprintedBattle[] = systemArenas.flatMap((arena) => [
  { name: `One-on-one in ${arena.name}`, setup: { arena, robots: oneOnOne, seed: SEED, timeLimit: TIME_LIMIT } },
  { name: `Eight robots in ${arena.name}`, setup: { arena, robots: walkers, seed: SEED, timeLimit: TIME_LIMIT } },
]);
