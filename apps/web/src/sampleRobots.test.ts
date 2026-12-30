import { loadSandbox, openField, runBattle, systemArenas } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { sampleRobots } from "./sampleRobots.ts";

const sandbox = await loadSandbox();

/** The battles of one rung of the ladder, and the time limit a battle has unless the player changes it. */
const BATTLES = 50;
const TIME_LIMIT = 5400;

/** How one-on-one battles in Open field between two samples came out for the first of them, over seeds 1 to 50. */
function tally(upper: (typeof sampleRobots)[number], lower: (typeof sampleRobots)[number]) {
  const outcome = { won: 0, shared: 0, lost: 0 };
  for (let seed = 1; seed <= BATTLES; seed++) {
    // The two take turns at being entered first.
    const robots = seed % 2 === 1 ? [upper, lower] : [lower, upper];
    const { ranking } = runBattle({ arena: openField, robots, seed, timeLimit: TIME_LIMIT }, sandbox).result;
    const first = ranking.filter(({ place }) => place === 1);
    if (first.length > 1) outcome.shared++;
    else if (robots[first[0]!.robot] === upper) outcome.won++;
    else outcome.lost++;
  }
  return outcome;
}

describe("the ladder of sample robots", () => {
  const rungs = sampleRobots
    .slice(1)
    .map((upper, i) => [upper.name, sampleRobots[i]!.name, upper, sampleRobots[i]!] as const);

  it.each(rungs)(
    "has %s beat %s in a majority of 50 seeded one-on-one battles in Open field",
    (_upper, _lower, upper, lower) => {
      const outcome = tally(upper, lower);
      expect(outcome.won, JSON.stringify(outcome)).toBeGreaterThan(BATTLES / 2);
    },
    600_000,
  );
});

describe("the sample robots", () => {
  it("are listed in ladder order, each with its level and what it does", () => {
    expect(sampleRobots.map(({ level, name }) => [level, name])).toEqual([
      [1, "Sitting Duck"],
      [2, "Spinner"],
      [3, "Wall-hugger"],
      [4, "Dodger"],
      [5, "Hunter"],
    ]);
    for (const { name, description } of sampleRobots) expect(description, name).toMatch(/^[A-Z].+\.$/);
  });

  it("enter a battle like any robot: the recording holds the program as written, and the log gives its lines", () => {
    const hunter = sampleRobots[4]!;
    const recording = runBattle(
      { arena: openField, robots: [hunter, sampleRobots[0]!], seed: 1, timeLimit: 600 },
      sandbox,
    );
    const { program, log } = recording.private[0]!;

    // As written it has types, which what the engine ran has not.
    expect(program).toBe(hunter.program);
    expect(program).toContain("let target: RobotContact | null = null;");
    expect(hunter.converted.javascript).toContain("let target = null;");
    expect(log[0]).toMatchObject({ values: ["after", "Sitting Duck"] });
    expect(program.split("\n")[log[0]!.line! - 1]).toContain('log("after", ');
  });
});

describe("the Hunter", () => {
  const sittingDuck = sampleRobots[0]!;
  const hunter = sampleRobots[4]!;

  // Wherever the two start and whatever walls stand between them: it neither parks out of radar range nor stays against a wall.
  it.each(systemArenas.map((arena) => [arena.name, arena] as const))(
    "hunts a Sitting Duck down in %s, from 20 seeded starts",
    (_, arena) => {
      const survived: number[] = [];
      for (let seed = 1; seed <= 20; seed++) {
        const { result } = runBattle({ arena, robots: [hunter, sittingDuck], seed, timeLimit: TIME_LIMIT }, sandbox);
        if (result.ended !== "last-robot-standing" || result.ranking[0]!.robot !== 0) survived.push(seed);
      }
      expect(survived, "seeds the Sitting Duck survived").toEqual([]);
    },
    600_000,
  );
});
