import { divide, pillars } from "@compile-and-conquer/engine";
import { it } from "vitest";
import { report } from "../../../scripts/report.ts";
import { sampleRobots } from "../src/sampleRobots.ts";
import { seedsFor, seedsUsed } from "../src/trialSeeds.ts";
import { fightInEach } from "./battles.ts";
import { wonAndDrained, wonAndDrainedColumns } from "./tally.ts";

const ARENAS = [pillars, divide];
/** One-on-ones on each rung in each arena. */
const BATTLES = 100;

// oxlint-disable-next-line vitest/expect-expect -- It only reports.
it("reports whether each sample robot beats the one below it in the arenas with walls", async () => {
  const rungs = sampleRobots.slice(1).map((upper, i) => [upper, sampleRobots[i]!] as const);
  const tallies = await fightInEach(ARENAS, seedsFor(BATTLES), rungs);
  report(
    "Ladder in Pillars and Divide",
    ["Rung", ...wonAndDrainedColumns(ARENAS), "Out of order in"],
    rungs.map(([upper, lower], i) => {
      const inArenas = tallies[i]!;
      const outOfOrder = ARENAS.filter((_, j) => inArenas[j]!.won <= BATTLES / 2).map(({ name }) => name);
      return [`${upper.name} v ${lower.name}`, ...wonAndDrained(inArenas), outOfOrder.join(", ") || "neither"];
    }),
    `${BATTLES} one-on-ones in each arena, on ${seedsUsed(BATTLES)}. A shared win counts as half. The ladder promises its order in Open field only, so this report never fails.`,
  );
});
