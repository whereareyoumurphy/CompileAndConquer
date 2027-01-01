import type { RobotEntry, Sandbox } from "@compile-and-conquer/engine";
import { openField, runBattle } from "@compile-and-conquer/engine";
import { checkProgram } from "./programCheck.ts";
import { sampleRobots, type SampleRobot } from "./sampleRobots.ts";

// How the tests try the sample robots against each other. Nothing here ships with the game.

/** The time limit a battle has unless the player changes it. */
export const TIME_LIMIT = 4320;

/** A robot as a trial enters it, with the program as written. */
export type Trialist = Pick<RobotEntry, "name" | "program" | "converted">;

/** A robot made up for a trial, its program converted as a player's is. */
export function trialist(sandbox: Sandbox, name: string, program: string): Trialist {
  const { converted, refusal } = checkProgram(sandbox, program);
  if (refusal) throw new Error(`${name}: line ${refusal.line}: ${refusal.message}`);
  return { name, program, converted };
}

/** The sample robot of this name. */
export function sampleNamed(name: string): SampleRobot {
  const sample = sampleRobots.find((candidate) => candidate.name === name);
  if (!sample) throw new Error(`There is no sample robot called "${name}".`);
  return sample;
}

/** How a run of one-on-one battles came out for the first of the two robots. */
export interface Outcome {
  won: number;
  /** The seeds of the battles it shared, and of those it lost. */
  shared: number[];
  lost: number[];
  /** The seeds of the battles the drain ended. */
  drained: number[];
}

/**
 * Fights a one-on-one in Open field on each seed. The two take turns at being entered first. A program that goes wrong stops the
 * trial, since a robot that lost for that reason would say nothing about how it fights.
 */
export function oneOnOnes(
  sandbox: Sandbox,
  [robot, opponent]: readonly [Trialist, Trialist],
  seeds: readonly number[],
): Outcome {
  const outcome: Outcome = { won: 0, shared: [], lost: [], drained: [] };
  for (const seed of seeds) {
    const robots = seed % 2 === 1 ? [robot, opponent] : [opponent, robot];
    const { result, private: owned } = runBattle({ arena: openField, robots, seed, timeLimit: TIME_LIMIT }, sandbox);
    for (const [i, { name }] of robots.entries()) {
      const wrong = owned[i]!.log.find((entry) => "note" in entry);
      if (wrong) throw new Error(`${name} went wrong on seed ${seed}: ${JSON.stringify(wrong)}`);
    }
    const { ranking, ended } = result;
    const first = ranking.filter(({ place }) => place === 1);
    if (first.length > 1) outcome.shared.push(seed);
    else if (robots[first[0]!.robot] === robot) outcome.won++;
    else outcome.lost.push(seed);
    if (ended === "drain") outcome.drained.push(seed);
  }
  return outcome;
}

const REFUSED = `() => ({ ok: false, reason: "no-energy", clamped: false })`;

/**
 * What stands in for part of the robot API in a copy of a sample robot, so that the copy plays on without its mechanic:
 * never enough energy to charge, a shield and mines that are refused, no replenishment ever seen, and no missile ever ready.
 */
const WITHOUT = {
  charging: { rules: "{ ...rules, chargeCost: Infinity }" },
  shielding: { raiseShield: REFUSED },
  scavenging: {
    layMine: REFUSED,
    scan: "(heading, width) => ({ ...scan(heading, width), replenishments: [] })",
  },
  missiles: {
    // The game makes `robot` anew every tick, so the rest of it is read as it is asked for.
    robot: `new Proxy({}, { get: (_, reading) => reading === "missile" ? { ammo: 0, reloadTicks: 0, ready: false } : robot[reading] })`,
  },
} satisfies Record<string, Record<string, string>>;

export type Mechanic = keyof typeof WITHOUT;

/** A copy of a robot that lacks a mechanic and is otherwise the same: its program runs with stand-ins for part of the API. */
export function without(mechanic: Mechanic, robot: Trialist, sandbox: Sandbox): Trialist {
  const standIns: Record<string, string> = WITHOUT[mechanic];
  const program = `((${Object.keys(standIns).join(", ")}) => {\n${robot.program}\n})(${Object.values(standIns).join(", ")});`;
  return trialist(sandbox, `${robot.name} without ${mechanic}`, program);
}
