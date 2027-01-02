import { describe, expect, it } from "vitest";
import { rankRobots } from "./ranking.ts";

const survivor = (health: number, damageDealt = 0) => ({ destroyedAt: null, health, damageDealt });
const destroyed = (tick: number, damageDealt = 0) => ({ destroyedAt: tick, health: 0, damageDealt });

describe("the ranking of a battle", () => {
  it("puts the last robot standing first", () => {
    expect(rankRobots([destroyed(40), survivor(3), destroyed(90)])).toEqual([3, 1, 2]);
  });

  it("ranks destroyed robots below survivors, later deaths above earlier ones", () => {
    expect(rankRobots([destroyed(10), destroyed(300), survivor(1), destroyed(299), survivor(100)])).toEqual([
      5, 3, 2, 4, 1,
    ]);
    // However much damage a destroyed robot dealt, and however early another fell.
    expect(rankRobots([destroyed(10, 500), survivor(1, 0), destroyed(11, 0)])).toEqual([3, 1, 2]);
  });

  it("gives robots destroyed in the same tick a shared place, and skips the places they take up", () => {
    expect(rankRobots([destroyed(50), destroyed(80), destroyed(80), survivor(60)])).toEqual([4, 2, 2, 1]);
    // The last robots falling together share first place.
    expect(rankRobots([destroyed(120), destroyed(120), destroyed(7)])).toEqual([1, 1, 3]);
  });

  it("ranks survivors at the time limit by the damage they dealt to others", () => {
    expect(rankRobots([survivor(100, 40), survivor(100, 95), survivor(100, 41)])).toEqual([3, 1, 2]);
    // Damage dealt comes before health.
    expect(rankRobots([survivor(100, 0), survivor(5, 10)])).toEqual([2, 1]);
  });

  it("separates survivors who dealt the same damage by their health", () => {
    expect(rankRobots([survivor(30, 70), survivor(55, 70), survivor(1, 70)])).toEqual([2, 1, 3]);
  });

  it("gives survivors equal on both a shared place", () => {
    expect(rankRobots([survivor(100), survivor(100), survivor(100)])).toEqual([1, 1, 1]);
    expect(rankRobots([survivor(70, 5), survivor(70, 30), survivor(70, 5), destroyed(4)])).toEqual([2, 1, 2, 4]);
  });

  it("counts as level damage that differs only by what rounding leaves when shares are added up", () => {
    expect(0.1 + 0.2).not.toBe(0.3);
    expect(rankRobots([survivor(50, 0.3), survivor(60, 0.1 + 0.2)])).toEqual([2, 1]);
    expect(rankRobots([survivor(50, 0.1 + 0.2), survivor(50, 0.3)])).toEqual([1, 1]);
  });
});
