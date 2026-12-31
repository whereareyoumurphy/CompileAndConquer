// The seeds the sample robots are tried on. Every pull request is checked on those from 1 on.
// The nightly checks set FIRST_SEED, for battles not seen before.

const FIRST_SEED = Number(import.meta.env.FIRST_SEED || 1);
if (!Number.isSafeInteger(FIRST_SEED)) throw new Error("FIRST_SEED has to be a whole number.");

export const seedsFor = (battles: number) => Array.from({ length: battles }, (_, i) => FIRST_SEED + i);

/** What a failed check says, so that it can be run again on the same seeds. */
export const seedsUsed = (battles: number) =>
  `seeds ${FIRST_SEED} to ${FIRST_SEED + battles - 1} (to run them again, set FIRST_SEED to ${FIRST_SEED})`;
