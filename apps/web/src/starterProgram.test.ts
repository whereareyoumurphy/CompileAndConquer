import { loadSandbox, runBattle, systemArenas } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { firstSetup, lineUp } from "./battleSetup.ts";
import { TICKS_PER_SECOND } from "./playback.ts";
import { checkProgram } from "./programCheck.ts";
import type { Robot } from "./robotStorage.ts";
import { sampleRobots } from "./sampleRobots.ts";
import { sampleNamed } from "./sampleTrials.ts";
import { starterProgram } from "./starterProgram.ts";
import { seedsFor, seedsUsed } from "./trialSeeds.ts";

const sandbox = await loadSandbox();

describe("the starter program", () => {
  it("wins more than half of 50 seeded first battles, without ever going wrong", () => {
    const { converted, refusal } = checkProgram(sandbox, starterProgram);
    if (refusal) throw new Error(`Line ${refusal.line}: ${refusal.message}`);
    // The battle a new player's first press of Run gives.
    const at = "2026-12-31T10:00:00.000Z";
    const version = { id: "v1", number: 1, program: starterProgram, created: at, edited: at };
    const robot: Robot = { id: "a", name: "Robot 1", created: at, edited: at, versions: [version] };
    const robots = lineUp(firstSetup, { robot: "a", version: null }, [robot], sampleRobots).map((entrant) => ({
      ...entrant,
      converted: entrant.converted ?? converted,
    }));
    const arena = systemArenas.find(({ name }) => name === firstSetup.arena)!;
    const timeLimit = firstSetup.minutes * 60 * TICKS_PER_SECOND;

    const notWon: number[] = [];
    for (const seed of seedsFor(50)) {
      const { result, private: owned } = runBattle({ arena, robots, seed, timeLimit }, sandbox);
      expect(
        owned[0]!.log.filter((entry) => "note" in entry),
        `seed ${seed}`,
      ).toEqual([]);
      const first = result.ranking.filter(({ place }) => place === 1);
      // A shared first place is not a win.
      if (first.length > 1 || first[0]!.robot !== 0) notWon.push(seed);
    }
    expect(notWon.length, `not won: ${notWon.join(", ")}, of ${seedsUsed(50)}`).toBeLessThan(25);
  }, 600_000);

  it.each([
    ["raiseShield", "Guard"],
    ["charge", "Bull"],
    ["layMine", "Scavenger"],
  ])("closes by naming %s to try, and %s, which shows it", (action, sample) => {
    const code = starterProgram.trimEnd().split("\n");
    const closing = code.slice(code.lastIndexOf("") + 1);
    expect(closing.find((line) => line.includes(`${action}(`))).toContain(sample);
    // It is only named: a new player's robot does not use it yet.
    expect(code.slice(0, -closing.length).join("\n")).not.toContain(action);
    expect(sampleNamed(sample).program).toContain(`${action}(`);
  });
});
