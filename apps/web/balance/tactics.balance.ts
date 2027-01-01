import { loadSandbox, systemArenas } from "@compile-and-conquer/engine";
import { expect, it } from "vitest";
import { report } from "../../../scripts/report.ts";
import { sampleNamed } from "../src/sampleTrials.ts";
import { seedsFor, seedsUsed } from "../src/trialSeeds.ts";
import { fightInEach } from "./battles.ts";
import { leastToOpenAnIssue, tooStrong } from "./margin.ts";
import { percent, pooled } from "./tally.ts";
import { tacticRobots } from "./tacticRobots.ts";

/** One-on-ones in each arena. */
const BATTLES = 200;

it("no robot built on one tactic wins clearly more than half of its one-on-ones against Hunter", async () => {
  const robots = tacticRobots(await loadSandbox());
  const hunter = sampleNamed("Hunter");
  const lineUps = robots.map((robot) => [robot, hunter]);
  const tallies = await fightInEach(systemArenas, seedsFor(BATTLES), lineUps);

  const results = tallies.map((inArenas, i) => ({ name: robots[i]!.name, inArenas, all: pooled(inArenas) }));
  const battles = BATTLES * systemArenas.length;
  const least = leastToOpenAnIssue(battles);
  report(
    "One-tactic robots against Hunter",
    ["Hunter, but it", "Won", ...systemArenas.map(({ name }) => name), "Ended by the drain"],
    results.map(({ name, inArenas, all }) => [
      name,
      `${all.won} of ${all.battles} (${percent(all.won, all.battles)})`,
      ...inArenas.map(({ won, battles: fought }) => percent(won, fought)),
      percent(all.drained, all.battles),
    ]),
    `One-on-ones on ${seedsUsed(BATTLES)}. A shared win counts as half. One that wins ${least} of ${battles} (${percent(least, battles)}) or more in all the arenas together is too strong, and opens an issue: balance/margin.ts says why so many.`,
  );

  const strong = results.filter(({ all }) => tooStrong(all)).map(({ name, all }) => `${name}: won ${all.won}`);
  expect(strong, `won ${least} or more of ${battles} against Hunter, on ${seedsUsed(BATTLES)}`).toEqual([]);
});
