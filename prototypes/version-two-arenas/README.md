# PROTOTYPE: arenas and replenishment spots for version two

Throwaway, never merged. It answers: where do replenishment spots go, and do the arenas need to change?

- `arenas.mjs`: the candidate layouts. `compare.mjs`: fights the sample robots in them on several threads.
- The programs are in `../version-two-samples`. Guard, Scavenger, Bull and Hunter now go looking for a robot they have lost, and Scavenger circles wider.
- The rough engine uses the five-spot layouts wherever an arena names no spots of its own.

From the root of the repo, after `pnpm install`:

    node prototypes/version-two-arenas/compare.mjs "field five,pillars" 30
    node prototypes/version-two-arenas/compare.mjs "divide rooms+gap" 24 KPWDBGSH

The second argument is seeds per line-up. `SEED0=1000` uses other seeds.
