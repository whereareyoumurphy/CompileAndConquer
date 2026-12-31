import { loadSandbox } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import type { ImportDone } from "./armoury.ts";
import { importMessages } from "./importMessages.ts";
import { checkProgram } from "./programCheck.ts";
import type { Robot } from "./robotStorage.ts";
import { createVersionChecks } from "./versionChecks.ts";

const sound = "onTick(() => {});";
const broken = "onTick(() => {\n  setSpeed(3;\n});";

/** A robot with these programs as its versions, whose ids are like "Hunter 1". */
const robot = (name: string, ...programs: string[]): Robot => {
  const at = "2026-12-23T10:00:00.000Z";
  const versions = programs.map((program, i) => ({
    id: `${name} ${i + 1}`,
    number: i + 1,
    program,
    created: at,
    edited: at,
  }));
  return { id: name, name, created: at, edited: at, versions };
};

const sandbox = await loadSandbox();
const checks = () => {
  const checked: string[] = [];
  const check = createVersionChecks(async () => (program) => {
    checked.push(program);
    return checkProgram(sandbox, program).refusal;
  });
  return { check, checked };
};

describe("checking robots' versions", () => {
  it("finds every version that cannot fight, with the line", async () => {
    const refusals = await checks().check([
      robot("Hunter", broken, sound, "\nnamespace A {}"),
      robot("Dodger", 'let speed: number = "fast";'),
    ]);
    expect([...refusals].map(([id, { line }]) => [id, line])).toEqual([
      ["Hunter 1", 2],
      ["Hunter 3", 2],
    ]);
  });

  it("checks a version again only once its program has changed", async () => {
    const { check, checked } = checks();
    await check([robot("Hunter", broken, sound)]);
    expect((await check([robot("Hunter", broken, sound)])).size).toBe(1);
    expect(checked).toEqual([broken, sound]);
    expect((await check([robot("Hunter", sound, sound)])).size).toBe(0);
    expect(checked).toEqual([broken, sound, sound]);
  });
});

describe("what the player is told of an import", () => {
  const told = async (done: Partial<ImportDone>) => {
    const outcome = { is: "done" as const, robots: [], skipped: [], renamed: [], ...done };
    return importMessages(outcome, await checks().check(outcome.robots));
  };

  it("is nothing when there is nothing to know", async () => {
    expect(await told({ robots: [robot("Hunter", sound)] })).toEqual([]);
  });

  it("is which robot was given another name, and why", async () => {
    expect(await told({ renamed: [{ from: "Bull", to: "Bull 2", sample: "Bull" }] })).toEqual([
      "Your robot Bull is now called Bull 2, because Bull is a sample robot.",
    ]);
  });

  it("is which robots were skipped", async () => {
    expect(await told({ skipped: [robot("Hunter", sound)] })).toEqual([
      "Skipped Hunter: it is already here, the same as in the file.",
    ]);
    expect(await told({ skipped: [robot("Dodger", sound), robot("Hunter", sound)] })).toEqual([
      "Skipped Dodger, Hunter: they are already here, the same as in the file.",
    ]);
  });

  it("is which versions cannot fight and on which line, and which robots have none that can", async () => {
    expect(await told({ robots: [robot("Hunter", broken, sound), robot("Dodger", `\n${broken}`)] })).toEqual([
      "These versions cannot fight: Hunter v1 (error on line 2), Dodger v1 (error on line 3). No version of Dodger can fight.",
    ]);
    expect(await told({ robots: [robot("Hunter", broken, sound)] })).toEqual([
      "This version cannot fight: Hunter v1 (error on line 2).",
    ]);
  });
});
