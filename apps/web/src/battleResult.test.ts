import { defaultRuleset, openField, type Recording, type RobotStatistics } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { resultHeadline, resultRows } from "./battleResult.ts";

const statistics = (ticksSurvived: number, rest: Partial<RobotStatistics> = {}): RobotStatistics => ({
  health: 100,
  damageDealt: 0,
  damageTaken: 0,
  damageToSelf: 0,
  kills: 0,
  gun: { fired: 0, hit: 0, damage: 0 },
  missile: { fired: 0, hit: 0, damage: 0 },
  mine: { fired: 0, hit: 0, damage: 0 },
  charge: { fired: 0, hit: 0, damage: 0 },
  shield: { hits: 0, damage: 0 },
  lostToDrain: 0,
  replenishments: { repairs: 0, ammunition: 0 },
  ticksSurvived,
  ...rest,
});

/** A recording that ended as given, with its ticks thrown away: the header and the result are enough to tell how a battle went. */
function recordingOf(result: Recording["result"], names = ["Stalker", "Dodger", "Spinner"]): Recording {
  return {
    header: {
      formatVersion: 2,
      ruleset: defaultRuleset,
      quickjsVersion: "none: written by hand",
      arena: openField,
      seed: 1,
      timeLimit: 4320,
      robots: names.map((name) => ({ name, x: 100, y: 100, heading: 0 })),
    },
    frames: [],
    result,
    private: [],
  };
}

describe("the result of a battle", () => {
  const recording = recordingOf({
    ended: "last-robot-standing",
    ticks: 3864,
    ranking: [
      { robot: 1, place: 1 },
      { robot: 0, place: 2 },
      { robot: 2, place: 3 },
    ],
    statistics: [
      statistics(3864, {
        health: 0,
        damageDealt: 145.25,
        damageTaken: 100,
        damageToSelf: 12.25,
        lostToDrain: 14,
        kills: 1,
        gun: { fired: 60, hit: 21, damage: 105 },
        missile: { fired: 4, hit: 2, damage: 40.25 },
      }),
      statistics(3864, {
        health: 34.5,
        damageDealt: 154.75,
        damageTaken: 65.5,
        kills: 1,
        gun: { fired: 91, hit: 48, damage: 100 },
        missile: { fired: 8, hit: 3, damage: 54.75 },
        mine: { fired: 3, hit: 1, damage: 29 },
        charge: { fired: 5, hit: 2, damage: 42 },
        shield: { hits: 7, damage: 52.75 },
        replenishments: { repairs: 2, ammunition: 1 },
      }),
      statistics(936, { health: 0, damageDealt: 20, damageTaken: 100 }),
    ],
  });

  it("ranks the robots best first, each with its statistics and the details behind them", () => {
    expect(resultRows(recording)).toEqual([
      {
        robot: 1,
        place: "1st",
        name: "Dodger",
        health: "34.5",
        damageDealt: "154.8",
        damageTaken: "65.5",
        kills: 1,
        weapons: [
          { name: "Gun", used: 91, hit: 48, damage: "100" },
          { name: "Missiles", used: 8, hit: 3, damage: "54.8" },
          { name: "Mines", used: 3, hit: 1, damage: "29" },
          { name: "Charges", used: 5, hit: 2, damage: "42" },
        ],
        shield: { hits: 7, damage: "52.8" },
        replenishments: { repairs: 2, ammunition: 1 },
        damageToSelf: "0",
        lostToDrain: "0",
        survived: "2:41",
      },
      {
        robot: 0,
        place: "2nd",
        name: "Stalker",
        health: "0",
        damageDealt: "145.3",
        damageTaken: "100",
        kills: 1,
        weapons: [
          { name: "Gun", used: 60, hit: 21, damage: "105" },
          { name: "Missiles", used: 4, hit: 2, damage: "40.3" },
          { name: "Mines", used: 0, hit: 0, damage: "0" },
          { name: "Charges", used: 0, hit: 0, damage: "0" },
        ],
        shield: { hits: 0, damage: "0" },
        replenishments: { repairs: 0, ammunition: 0 },
        damageToSelf: "12.3",
        lostToDrain: "14",
        survived: "2:41",
      },
      {
        robot: 2,
        place: "3rd",
        name: "Spinner",
        health: "0",
        damageDealt: "20",
        damageTaken: "100",
        kills: 0,
        weapons: [
          { name: "Gun", used: 0, hit: 0, damage: "0" },
          { name: "Missiles", used: 0, hit: 0, damage: "0" },
          { name: "Mines", used: 0, hit: 0, damage: "0" },
          { name: "Charges", used: 0, hit: 0, damage: "0" },
        ],
        shield: { hits: 0, damage: "0" },
        replenishments: { repairs: 0, ammunition: 0 },
        damageToSelf: "0",
        lostToDrain: "0",
        survived: "0:39",
      },
    ]);
  });

  it("says how and when the battle ended", () => {
    expect(resultHeadline(recording)).toBe("Dodger is the last robot standing after 2:41");
  });

  it("gives robots that could not be separated the same place", () => {
    const drawn = recordingOf({
      ended: "time-limit",
      ticks: 4320,
      ranking: [
        { robot: 0, place: 1 },
        { robot: 2, place: 1 },
        { robot: 1, place: 3 },
      ],
      statistics: [statistics(4320), statistics(720), statistics(4320)],
    });
    expect(resultRows(drawn).map(({ place, name }) => `${place} ${name}`)).toEqual([
      "1st Stalker",
      "1st Spinner",
      "3rd Dodger",
    ]);
    expect(resultHeadline(drawn)).toBe("Time ran out after 3:00: Stalker and Spinner share first place");
  });

  it("names the winner when time runs out, and says so when nothing is left standing", () => {
    const timed = recordingOf(
      {
        ended: "time-limit",
        ticks: 1440,
        ranking: [
          { robot: 0, place: 1 },
          { robot: 1, place: 2 },
        ],
        statistics: [statistics(1440, { health: 20, damageDealt: 35 }), statistics(1440, { damageDealt: 30 })],
      },
      ["Stalker", "Dodger"],
    );
    expect(resultHeadline(timed)).toBe("Time ran out after 1:00: Stalker wins on damage dealt");
    const none = recordingOf(
      {
        ended: "last-robot-standing",
        ticks: 496,
        ranking: [
          { robot: 0, place: 1 },
          { robot: 1, place: 1 },
        ],
        statistics: [statistics(496), statistics(496)],
      },
      ["Stalker", "Dodger"],
    );
    expect(resultHeadline(none)).toBe("No robot was left standing after 0:20");
  });

  it("says when it was the drain that ended the battle, and who won on damage dealt or shared it", () => {
    const drained = (damageDealt: number[], places: number[]) =>
      resultHeadline(
        recordingOf(
          {
            ended: "drain",
            ticks: 1548,
            ranking: places.map((place, robot) => ({ robot, place })),
            statistics: damageDealt.map((dealt) => statistics(1548, { health: 1, damageDealt: dealt })),
          },
          ["Stalker", "Dodger"],
        ),
      );
    expect(drained([5, 0], [1, 2])).toBe("The drain ends the battle after 1:04: Stalker wins on damage dealt");
    expect(drained([0, 0], [1, 1])).toBe("The drain ends the battle after 1:04: Stalker and Dodger share first place");
  });

  it("says a win was on health when the runner-up had dealt as much damage", () => {
    const won = (second: Partial<RobotStatistics>) =>
      resultHeadline(
        recordingOf(
          {
            ended: "time-limit",
            ticks: 1440,
            ranking: [
              { robot: 1, place: 1 },
              { robot: 0, place: 2 },
            ],
            statistics: [statistics(1440, second), statistics(1440, { health: 80, damageDealt: 40 })],
          },
          ["Stalker", "Dodger"],
        ),
      );
    expect(won({ health: 60, damageDealt: 40 })).toBe("Time ran out after 1:00: Dodger wins on health");
    // Level but for what rounding leaves when shares of damage are added up.
    expect(won({ health: 60, damageDealt: 40 - 1e-14 })).toBe("Time ran out after 1:00: Dodger wins on health");
    // A robot that was destroyed is not one it had to be separated from.
    expect(won({ health: 0, damageDealt: 40 })).toBe("Time ran out after 1:00: Dodger wins on damage dealt");
  });

  it("counts places past the third as they are said", () => {
    const names = Array.from({ length: 8 }, (_, i) => `Robot ${i + 1}`);
    const eight = recordingOf(
      {
        ended: "time-limit",
        ticks: 24,
        ranking: names.map((_, robot) => ({ robot, place: robot + 1 })),
        statistics: names.map(() => statistics(24)),
      },
      names,
    );
    expect(resultRows(eight).map(({ place }) => place)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "5th",
      "6th",
      "7th",
      "8th",
    ]);
  });
});
