import { angleBetween } from "./angles.ts";
import { openField, type Arena } from "./arena.ts";
import { validateArena } from "./arenaRules.ts";
import { runBattle, type Recording } from "./battle.ts";
import { defaultRuleset } from "./ruleset.ts";
import { loadSandbox } from "./sandbox.ts";

/** Test support: one sandbox shared by every test in a file. */
export const sandbox = await loadSandbox();

/** An arena with replenishment spots put wherever its walls leave room, for a test that is about something else. */
export function anySpots(floor: Omit<Arena, "replenishmentSpots">): Arena {
  let arena: Arena = { ...floor, replenishmentSpots: [] };
  for (let y = 100; y < floor.height; y += 50) {
    for (let x = 100; x < floor.width; x += 50) {
      if (arena.replenishmentSpots.length === 3) return arena;
      const more = { ...arena, replenishmentSpots: [...arena.replenishmentSpots, { x, y }] };
      if (validateArena(more).every(({ rule }) => rule === "too-few-spots")) arena = more;
    }
  }
  return arena;
}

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

/** How far the robot turned in its first tick, in degrees clockwise. */
export const firstTurn = (program: string) => {
  const [start, next] = drive(1, program);
  return Math.round(angleBetween(start!.heading, next!.heading) * 1e6) / 1e6;
};

/** The most scans it takes to turn the radar to any heading: half a circle, the shorter way round. */
const SCANS_ROUND = Math.ceil(180 / defaultRuleset.radarTurnRate);
/** The first tick by which the radar has had time to turn to any heading. */
export const RADAR_ROUND = SCANS_ROUND + 1;
/** What a tick handler does to have its radar pointing along a heading when tick `ready` comes: a scan each tick, from as long before it as that can take. */
export const pointRadar = (heading: number, ready = RADAR_ROUND) =>
  `if (battle.tick >= ${ready - SCANS_ROUND} && battle.tick < ${ready}) scan(${heading}, 1);`;

/**
 * Asks a question from inside a program. The program can only answer through its robot,
 * so it answers by turning: 5° clockwise for yes, not at all for no.
 */
export const inTick = (expression: string) => firstTurn(`onTick(() => { if (${expression}) turnBy(5); });`) === 5;
/** The same, with the question asked during setup. */
export const inSetup = (expression: string) =>
  firstTurn(`const answer = (${expression}); onTick(() => { if (answer) turnBy(5); });`) === 5;
