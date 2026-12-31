import { loadSandbox, openField, pillars, runBattle, systemArenas } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { sampleRobots } from "./sampleRobots.ts";
import { oneOnOnes, sampleNamed, TIME_LIMIT, type Outcome, type Trialist } from "./sampleTrials.ts";
import { seedsFor, seedsUsed } from "./trialSeeds.ts";

const sandbox = await loadSandbox();

/** The battles of one rung of the ladder. */
const BATTLES = 50;

describe("the ladder of sample robots", () => {
  const rungs = sampleRobots
    .slice(1)
    .map((upper, i) => [upper.name, sampleRobots[i]!.name, upper, sampleRobots[i]!] as const);

  /** Each rung's battles, fought once for all the tests that ask about them. */
  const fought = new Map<string, Outcome>();
  const outcomeOf = (upper: Trialist, lower: Trialist): Outcome => {
    const outcome = fought.get(upper.name) ?? oneOnOnes(sandbox, [upper, lower], seedsFor(BATTLES));
    fought.set(upper.name, outcome);
    return outcome;
  };

  it.each(rungs)(
    "has %s beat %s in a majority of 50 seeded one-on-one battles in Open field",
    (_upper, _lower, upper, lower) => {
      const outcome = outcomeOf(upper, lower);
      expect(outcome.won, `${seedsUsed(BATTLES)}: ${JSON.stringify(outcome)}`).toBeGreaterThan(BATTLES / 2);
    },
    600_000,
  );

  // Not Spinner against Sitting Duck: neither moves, so when the radar cannot reach from one to the other nobody fights.
  it.each(rungs.slice(1))(
    "has %s and %s end by fighting: the drain ends no more than a quarter of those battles",
    (_upper, _lower, upper, lower) => {
      const outcome = outcomeOf(upper, lower);
      expect(outcome.drained.length, `${seedsUsed(BATTLES)}: ${JSON.stringify(outcome)}`).toBeLessThanOrEqual(
        BATTLES / 4,
      );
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
      [5, "Bull"],
      [6, "Guard"],
      [7, "Scavenger"],
      [8, "Hunter"],
    ]);
    for (const { name, description } of sampleRobots) expect(description, name).toMatch(/^[A-Z].+\.$/);
  });

  it("enter a battle like any robot: the recording holds the program as written, and the log gives its lines", () => {
    const hunter = sampleNamed("Hunter");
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
  const sittingDuck = sampleNamed("Sitting Duck");
  const hunter = sampleNamed("Hunter");

  // Wherever the two start and whatever walls stand between them: it neither parks out of radar range nor stays against a wall.
  it.each(systemArenas.map((arena) => [arena.name, arena] as const))(
    "hunts a Sitting Duck down in %s, from 20 seeded starts",
    (_, arena) => {
      const survived: number[] = [];
      for (const seed of seedsFor(20)) {
        const { result } = runBattle({ arena, robots: [hunter, sittingDuck], seed, timeLimit: TIME_LIMIT }, sandbox);
        if (result.ended !== "last-robot-standing" || result.ranking[0]!.robot !== 0) survived.push(seed);
      }
      expect(survived, `seeds the Sitting Duck survived, of ${seedsUsed(20)}`).toEqual([]);
    },
    600_000,
  );

  // Seeds from 10001 on that left it against a pillar it had run into while searching.
  it("turns away from a wall it runs into before it has found anyone", () => {
    for (const seed of [10079, 10080, 10089, 10131]) {
      const { result } = runBattle(
        { arena: pillars, robots: [hunter, sittingDuck], seed, timeLimit: TIME_LIMIT },
        sandbox,
      );
      expect(result.ended, `seed ${seed}`).toBe("last-robot-standing");
    }
  }, 600_000);
});

describe("a sample robot that moves", () => {
  // Walls hold a robot that keeps driving at them, and it is told of running into one only once.
  it.each(["Dodger", "Bull", "Guard", "Scavenger", "Hunter"])(
    "does not stay against a wall: %s never spends 5 seconds near one spot in Pillars",
    (name) => {
      const robots = [sampleNamed(name), sampleNamed(name === "Dodger" ? "Guard" : "Dodger")];
      const stuck: string[] = [];
      for (const seed of seedsFor(10)) {
        const { frames } = runBattle({ arena: pillars, robots, seed, timeLimit: TIME_LIMIT }, sandbox);
        let spot = frames[0]!.robots[0]!;
        let since = 0;
        for (const [tick, { robots: states }] of frames.entries()) {
          const at = states[0]!;
          // Near, not still, so that one that only trembles against a wall counts as well.
          if (at.health <= 0 || Math.hypot(at.x - spot.x, at.y - spot.y) > 60) {
            spot = at;
            since = tick;
          }
          if (tick - since === 120) stuck.push(`seed ${seed}, until tick ${tick} at least`);
        }
      }
      expect(stuck, seedsUsed(10)).toEqual([]);
    },
    600_000,
  );
});
