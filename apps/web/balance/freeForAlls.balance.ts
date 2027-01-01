import { loadSandbox, systemArenas } from "@compile-and-conquer/engine";
import { it } from "vitest";
import { report } from "../../../scripts/report.ts";
import { sampleRobots } from "../src/sampleRobots.ts";
import { sampleNamed } from "../src/sampleTrials.ts";
import { seedsFor, seedsUsed } from "../src/trialSeeds.ts";
import { fightInEach } from "./battles.ts";
import { tacticRobots } from "./tacticRobots.ts";
import { wonAndDrained, wonAndDrainedColumns } from "./tally.ts";

/** Eight-robot battles in each arena. */
const BATTLES = 50;

// oxlint-disable-next-line vitest/expect-expect -- It only reports.
it("reports how one-tactic robots do in eight-robot battles, in Hunter's place among the sample robots", async () => {
  const hunter = sampleNamed("Hunter");
  const others = sampleRobots.filter((sample) => sample !== hunter);
  const robots = [hunter, ...tacticRobots(await loadSandbox())];
  const lineUps = robots.map((robot) => [robot, ...others]);
  const tallies = await fightInEach(systemArenas, seedsFor(BATTLES), lineUps);
  report(
    "One-tactic robots in eight-robot battles",
    ["In Hunter's place", ...wonAndDrainedColumns(systemArenas)],
    robots.map(({ name }, i) => [name === hunter.name ? "Hunter itself" : name, ...wonAndDrained(tallies[i]!)]),
    `${BATTLES} battles in each arena against the other seven sample robots, on ${seedsUsed(BATTLES)}. One robot in eight wins 13% by chance. This report never fails.`,
  );
});
