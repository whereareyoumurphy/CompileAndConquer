# PROTOTYPE: sample robots for version two

Throwaway, never merged. It answers: which sample robots ship, in what order, and is each new mechanic worth using?

- `dodger.ts`, `bull.ts`, `guard.ts`, `scavenger.ts`, `hunter.ts`: the changed and new programs. Sitting Duck, Spinner and Wall-hugger are unchanged and are read from `apps/web/src/samples`.
- `robot-api.d.ts`: the draft API plus `pointAt` and `rules.mineAmmo`.
- `bench.mjs`: runs many battles on several threads. The rules come from the rough engine on this branch; its replenishment spots are invented.

From the root of the repo, after `pnpm install`:

    node prototypes/version-two-samples/bench.mjs ladder 50
    node prototypes/version-two-samples/bench.mjs worth 50
    node prototypes/version-two-samples/bench.mjs matrix 40

`SEED0=2000` uses other seeds (the programs were tuned on 1 to 50), and `ARENAS=all` uses all three arenas instead of Open field.
