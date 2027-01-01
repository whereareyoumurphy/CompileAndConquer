import { loadSandbox, systemArenas } from "@compile-and-conquer/engine";
import { it } from "vitest";
import { report } from "../../../scripts/report.ts";
import { sampleRobots } from "../src/sampleRobots.ts";
import { sampleNamed } from "../src/sampleTrials.ts";
import { seedsFor, seedsUsed } from "../src/trialSeeds.ts";
import { percent } from "./figures.ts";
import { fightAll } from "./fights.ts";
import { tacticRobots } from "./tacticRobots.ts";

/** Eight-robot battles in each arena. */
const BATTLES = 50;

// oxlint-disable-next-line vitest/expect-expect -- It only reports.
it("reports how one-tactic robots do in eight-robot battles, in Hunter's place among the sample robots", async () => {
  const hunter = sampleNamed("Hunter");
  const others = sampleRobots.filter((sample) => sample !== hunter);
  const robots = [hunter, ...tacticRobots(await loadSandbox())];
  const tallies = await fightAll(
    robots.flatMap((robot) =>
      systemArenas.map((arena) => ({ robots: [robot, ...others], arena, seeds: seedsFor(BATTLES) })),
    ),
  );
  report(
    "One-tactic robots in eight-robot battles",
    ["In Hunter's place", ...systemArenas.flatMap(({ name }) => [`${name}: won`, "ended by the drain"])],
    robots.map(({ name }, i) => [
      name === hunter.name ? "Hunter itself" : name,
      ...tallies
        .slice(i * systemArenas.length, (i + 1) * systemArenas.length)
        .flatMap(({ won, battles, drained }) => [percent(won, battles), percent(drained, battles)]),
    ]),
    `${BATTLES} battles in each arena against the other seven sample robots, on ${seedsUsed(BATTLES)}. One robot in eight wins 13% by chance. This report never fails.`,
  );
});
