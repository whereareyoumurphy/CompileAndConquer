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

## The turning radar

On branch `prototype/turning-radar`, for the ticket "Whether the radar has to turn". `scan` turns the radar towards the heading asked for, by at most `rules.radarTurnRate`, and looks from there; the result's `heading` says where that was. Dodger, Bull, Guard, Scavenger and Hunter search and glance to suit. The `robot.radarHeading` reading and the drawing of the arcs are not built. The rough engine's own default is 180, as good as instant, so set the speed:

    RULES='{"radarTurnRate":30}' SEED0=4000 node bench.mjs ladder KPWDBGSH 50
    RULES='{"radarTurnRate":30}' SEED0=4000 node bench.mjs worth 50
    node swings.mjs

## Proving the balance

On branch `prototype/balance`, for the ticket "Proving the balance". `trial.mjs` holds robots that each lean on one tactic, all variants of Hunter: 1 hits then hides, 2 camps in a corner, 3 shields whenever it can, 4 also charges, 5 also lays mines, 6 fires only its gun, 7 fires only missiles, 8 never shields, 9 only hides, 0 hides for 30 seconds. This branch's engine turns the radar at 30 and does ramming damage of 2 by default. `ARENAS` also takes numbers: 0 Open field, 1 Pillars, 2 Divide.

    ARENAS=all node bench.mjs 1H 2H 3H 4H 5H 6H 7H 8H 34
    ARENAS=1 node bench.mjs KPWDBGSH KPWDBGS2 100
    node bench.mjs ladder 50

## The starter program

On branch `prototype/starter-program`, for the ticket "Teaching the new rules". `starter.ts` is the proposed starter program. `trial.mjs` gains the starters it was compared with: A today's, C today's but stepping on from the scan's `heading`, M drives and turns when it bumps, N closes in, T `starter.ts` itself, and U is Spinner stepping on from the scan's `heading`. `first-battle.mjs` fights a starter against one Sitting Duck and one Spinner in Open field:

    K=T N=200 SEED0=30000 node first-battle.mjs
    SEED0=30000 node bench.mjs PK UK WP WU TW TD 50

This branch also fixes a fault in the rough engine: `onCollide` never fired for a robot that drove into a wall or the boundary.
