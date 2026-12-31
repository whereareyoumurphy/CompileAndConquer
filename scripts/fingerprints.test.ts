import { loadSandbox, runBattle, systemArenas } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { fingerprintedBattles } from "./fingerprintedBattles.ts";
import { fingerprint, fingerprintProblem } from "./fingerprints.ts";
import stored from "./fingerprints.json" with { type: "json" };

const sandbox = await loadSandbox();
const fingerprints: Record<string, string | undefined> = stored;

describe("the fingerprinted battles", () => {
  it("are one-on-one and between eight robots, in every arena that ships with the game", () => {
    const covered = fingerprintedBattles.map(({ setup }) => `${setup.robots.length} in ${setup.arena.name}`);
    for (const { name } of systemArenas)
      expect(covered).toEqual(expect.arrayContaining([`2 in ${name}`, `8 in ${name}`]));
  });

  const recordings = fingerprintedBattles.map(({ name, setup }) => [name, runBattle(setup, sandbox)] as const);

  it.each(recordings)("come out as they did: %s", (name, recording) => {
    const problem = fingerprintProblem(name, fingerprints[name], fingerprint(recording));
    expect(problem, problem ?? undefined).toBeNull();
  });

  // A battle in which nobody meets would keep its fingerprint whatever became of the rules of fighting.
  it.each(recordings)("have hits with both weapons, a collision and a robot destroyed: %s", (_, recording) => {
    const happened = recording.frames.flatMap((frame) => frame.happened);
    const hitWith = happened.flatMap((happening) => (happening.type === "hit" ? [happening.weapon] : []));
    expect(hitWith).toEqual(expect.arrayContaining(["gun", "missile"]));
    expect(happened.map(({ type }) => type)).toEqual(expect.arrayContaining(["collision", "destroyed"]));
  });

  it("have, between them, a shield that stops hits, one that is lowered and one that runs out of energy", () => {
    const frames = recordings.flatMap(([, recording]) => recording.frames);
    const types = new Set(frames.flatMap(({ happened }) => happened.map(({ type }) => type)));
    expect([...types]).toEqual(expect.arrayContaining(["shieldHit", "shieldOut"]));
    // With energy left while it waits, it was not running out that brought it down.
    expect(frames.some(({ robots }) => robots.some((robot) => robot.shieldWait > 0 && robot.energy > 20))).toBe(true);
  });

  it("are the only ones with a fingerprint kept", () => {
    expect(Object.keys(fingerprints).toSorted()).toEqual(fingerprintedBattles.map(({ name }) => name).toSorted());
  });
});

describe("a fingerprint", () => {
  const { setup } = fingerprintedBattles[0]!;

  it("differs when the battle does", () => {
    const short = { ...setup, timeLimit: 30 };
    const other = { ...short, seed: short.seed + 1 };
    expect(fingerprint(runBattle(other, sandbox))).not.toBe(fingerprint(runBattle(short, sandbox)));
  });

  it("that changed is a problem that names the battle and says how to update it", () => {
    const problem = fingerprintProblem("Eight robots in Pillars", "aaaa", "bbbb");
    expect(problem).toContain('"Eight robots in Pillars"');
    expect(problem).toContain("pnpm update:fingerprints");
  });

  it("that was never kept is a problem too", () => {
    expect(fingerprintProblem("Eight robots in Pillars", undefined, "bbbb")).toContain("pnpm update:fingerprints");
  });

  it("that is as it was is no problem", () => {
    expect(fingerprintProblem("Eight robots in Pillars", "aaaa", "aaaa")).toBeNull();
  });
});
