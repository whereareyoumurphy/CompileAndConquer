import { describe, expect, it } from "vitest";
import { openField, runBattle, type RobotEntry, type TickHandler } from "./index.ts";

/** Wanders: picks a new course whenever it is stopped, and mixes turn-to, turn-by and reversing. */
const wanderer = (quirk: number): TickHandler => (c) => {
  if (c.robot.speed === 0 && c.battle.tick % 7 === quirk % 7) c.turnBy(100 + quirk * 17);
  if (c.battle.tick % 150 === quirk * 10) c.turnTo(c.robot.x + c.robot.y);
  c.setSpeed(c.battle.tick % 400 < 330 ? 6 : -3);
};

const robots = (): RobotEntry[] =>
  Array.from({ length: 8 }, (_, i) => ({ name: `Wanderer ${i + 1}`, onTick: wanderer(i) }));

describe("determinism", () => {
  it("gives identical recordings for the same battle run twice from the same seed", () => {
    const run = () => runBattle({ arena: openField, robots: robots(), seed: 20261223, timeLimit: 5400 });
    const first = run();
    const second = run();
    expect(first.frames).toHaveLength(5401);
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));

    // The battle is not a still life: robots travelled, and some met the boundary.
    const start = first.frames[0]!.robots;
    const end = first.frames[5400]!.robots;
    expect(end.every((r, i) => r.x !== start[i]!.x && r.y !== start[i]!.y)).toBe(true);
    const touched = first.frames.some((f) => f.robots.some((r) => r.x === 20 || r.x === 980 || r.y === 20 || r.y === 980));
    expect(touched).toBe(true);
  });

  it("gives a different battle for a different seed", () => {
    const run = (seed: number) => runBattle({ arena: openField, robots: robots(), seed, timeLimit: 100 });
    expect(JSON.stringify(run(1).frames)).not.toBe(JSON.stringify(run(2).frames));
  });

  it("makes a recording that survives a trip through JSON unchanged", () => {
    const recording = runBattle({ arena: openField, robots: robots(), seed: 9, timeLimit: 50 });
    expect(JSON.parse(JSON.stringify(recording))).toEqual(recording);
  });
});
