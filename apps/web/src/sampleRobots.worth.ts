import { loadSandbox } from "@compile-and-conquer/engine";
import { expect, it } from "vitest";
import { sampleRobots } from "./sampleRobots.ts";
import { oneOnOnes, sampleNamed, without, type Mechanic, type Trialist } from "./sampleTrials.ts";
import { seedsFor, seedsUsed } from "./trialSeeds.ts";

/** Battles against each opponent. */
const BATTLES = 50;

/**
 * Checks that a mechanic is worth using: the sample robot that shows it wins more against the other samples than a
 * copy without it. Each mechanic has a test file of its own, so that they run side by side.
 */
export function worthUsing(mechanic: Mechanic, name: string) {
  it(`${mechanic} wins ${name} more one-on-one battles in Open field against the other samples`, async () => {
    const sandbox = await loadSandbox();
    const robot = sampleNamed(name);
    // Every robot above Sitting Duck and Spinner beats them nearly every time, with its mechanic or without.
    const opponents = sampleRobots.filter(({ level }) => level > 2 && level !== robot.level);
    const wins = (trialist: Trialist) =>
      opponents.map((opponent) => oneOnOnes(sandbox, [trialist, opponent], seedsFor(BATTLES)).won);
    const total = (won: number[]) => won.reduce((sum, some) => sum + some, 0);

    const having = wins(robot);
    const lacking = wins(without(mechanic, robot, sandbox));
    const against = opponents.map((opponent, i) => `${opponent.name} ${having[i]} and ${lacking[i]}`).join(", ");
    expect(total(having), `${seedsUsed(BATTLES)}, battles won with it and without: ${against}`).toBeGreaterThan(
      total(lacking),
    );
  }, 600_000);
}
