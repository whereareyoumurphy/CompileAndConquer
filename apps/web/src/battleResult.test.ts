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
      timeLimit: 5400,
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
    ticks: 4830,
    ranking: [
      { robot: 1, place: 1 },
      { robot: 0, place: 2 },
      { robot: 2, place: 3 },
    ],
    statistics: [
      statistics(4830, {
        health: 0,
        damageDealt: 145.25,
        damageTaken: 100,
        damageToSelf: 12.25,
        kills: 1,
        gun: { fired: 60, hit: 21, damage: 105 },
        missile: { fired: 4, hit: 2, damage: 40.25 },
      }),
      statistics(4830, {
        health: 34.5,
        damageDealt: 154.75,
        damageTaken: 65.5,
        kills: 1,
        gun: { fired: 91, hit: 48, damage: 100 },
        missile: { fired: 8, hit: 3, damage: 54.75 },
      }),
      statistics(1170, { health: 0, damageDealt: 20, damageTaken: 100 }),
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
        ],
        damageToSelf: "0",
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
        ],
        damageToSelf: "12.3",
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
        ],
        damageToSelf: "0",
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
      ticks: 5400,
      ranking: [
        { robot: 0, place: 1 },
        { robot: 2, place: 1 },
        { robot: 1, place: 3 },
      ],
      statistics: [statistics(5400), statistics(900), statistics(5400)],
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
        ticks: 1800,
        ranking: [
          { robot: 0, place: 1 },
          { robot: 1, place: 2 },
        ],
        statistics: [statistics(1800), statistics(1800)],
      },
      ["Stalker", "Dodger"],
    );
    expect(resultHeadline(timed)).toBe("Time ran out after 1:00: Stalker wins");
    const none = recordingOf(
      {
        ended: "last-robot-standing",
        ticks: 620,
        ranking: [
          { robot: 0, place: 1 },
          { robot: 1, place: 1 },
        ],
        statistics: [statistics(620), statistics(620)],
      },
      ["Stalker", "Dodger"],
    );
    expect(resultHeadline(none)).toBe("No robot was left standing after 0:20");
  });

  it("counts places past the third as they are said", () => {
    const names = Array.from({ length: 8 }, (_, i) => `Robot ${i + 1}`);
    const eight = recordingOf(
      {
        ended: "time-limit",
        ticks: 30,
        ranking: names.map((_, robot) => ({ robot, place: robot + 1 })),
        statistics: names.map(() => statistics(30)),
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
