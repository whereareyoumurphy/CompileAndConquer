import { openField, pillars } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { sampleNamed, type Trialist } from "../src/sampleTrials.ts";
import { fightAll } from "./battles.ts";

const robot = (name: string, javascript: string): Trialist => ({
  name,
  program: javascript,
  converted: { javascript, lines: [1] },
});

const idle = robot("Idle", "onTick(() => {});");

describe("fighting many battles", () => {
  it("gives the part of its battles in each arena that the first robot won", async () => {
    const [inOpenField, inPillars] = await fightAll([
      { robots: [sampleNamed("Hunter"), idle], arena: openField, seeds: [1, 2, 3, 4] },
      { robots: [idle, sampleNamed("Hunter")], arena: pillars, seeds: [1, 2, 3] },
    ]);
    expect(inOpenField).toEqual({ won: 4, battles: 4, drained: 0 });
    expect(inPillars).toEqual({ won: 0, battles: 3, drained: 0 });
  }, 60_000);

  it("splits a win among the robots that share it, and counts the battles the drain ended", async () => {
    const two = [idle, { ...idle, name: "Idle too" }];
    expect(await fightAll([{ robots: two, arena: openField, seeds: [1, 2] }])).toEqual([
      { won: 1, battles: 2, drained: 2 },
    ]);
    const four = [...two, { ...idle, name: "Third" }, { ...idle, name: "Fourth" }];
    expect(await fightAll([{ robots: four, arena: openField, seeds: [1, 2] }])).toEqual([
      { won: 0.5, battles: 2, drained: 2 },
    ]);
  }, 60_000);

  it("stops at a robot that goes wrong, and says which and on what seed", async () => {
    const faulty = robot("Faulty", "onTick(() => { nothing.here(); });");
    await expect(fightAll([{ robots: [idle, faulty], arena: openField, seeds: [7] }])).rejects.toThrow(
      /Faulty went wrong in Open field on seed 7/,
    );
  }, 60_000);
});
