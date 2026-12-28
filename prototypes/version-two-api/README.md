# PROTOTYPE: how programs use version two's mechanics

Throwaway, never merged. It answers: what does the robot API gain, and does it feel right to write?

- `robot-api.d.ts`: the draft API. Everything new is marked NEW.
- `1-guard.ts` shields, `2-scavenger.ts` uses mines and replenishments, `3-bull.ts` charges.
- `packages/engine/src` on this branch has the new rules roughly added, so the programs really fight. It is not the implementation: the code is untidy, the engine's own tests were not run or updated, and the replenishment spots are invented.

To run, after `pnpm install`, from the root of the repo:

    node prototypes/version-two-api/fight.mjs GH 14

The letters are the line-up (G Guard, S Scavenger, B Bull, H Hunter, D Dodger, W Wall-hugger, P Spinner, K Sitting Duck). The number is how many seeds to fight in each of the three arenas.
