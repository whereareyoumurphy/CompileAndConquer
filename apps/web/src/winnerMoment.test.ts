import { defaultRuleset, openField, type Recording, type RobotStatistics } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { battleCamera, cameraBetween, closeCamera } from "./battleCamera.ts";
import { ROBOT_HEIGHT } from "./look/theme.ts";
import { winnerCloseness, winnerFocus, winnerWords } from "./winnerMoment.ts";

type Fate = { place: number; damageDealt: number; health: number; x?: number; y?: number };

/** A battle that ended as given, with only its last frame: Hunter, Dodger and Spinner, as many as there are fates. */
function battle(ended: Recording["result"]["ended"], ...fates: Fate[]): Recording {
  const places = fates.map(({ x = 500, y = 500 }) => ({ x, y }));
  return {
    header: {
      formatVersion: 2,
      ruleset: defaultRuleset,
      quickjsVersion: "none: written by hand",
      arena: openField,
      seed: 1,
      timeLimit: 4320,
      robots: fates.map((_, i) => ({ name: ["Hunter", "Dodger", "Spinner"][i]!, ...places[i]!, heading: 0 })),
    },
    frames: [
      {
        tick: 0,
        projectiles: [],
        mines: [],
        replenishment: null,
        draining: false,
        happened: [],
        robots: fates.map(({ health }, i) => ({
          ...places[i]!,
          heading: 0,
          turretHeading: 0,
          radarHeading: 0,
          speed: 0,
          health,
          gunAmmo: 100,
          missileAmmo: 8,
          gunReload: 0,
          missileReload: 0,
          mineAmmo: 3,
          mineReload: 0,
          energy: 100,
          shieldHeading: null,
          shieldWait: 0,
          chargeTicks: 0,
        })),
      },
    ],
    result: {
      ended,
      ticks: 0,
      ranking: fates.map(({ place }, robot) => ({ robot, place })).sort((a, b) => a.place - b.place),
      statistics: fates.map(({ damageDealt, health }): RobotStatistics => ({
        health,
        damageDealt,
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
        ticksSurvived: 0,
      })),
    },
    private: [],
  };
}

describe("the words of the winner moment", () => {
  it("lead up to the last robot standing, then name it with its damage dealt and health left", () => {
    const words = winnerWords(
      battle(
        "last-robot-standing",
        { place: 2, damageDealt: 80, health: 0 },
        { place: 1, damageDealt: 100.25, health: 34.5 },
      ),
    );
    expect(words).toEqual({
      ending: null,
      lead: "And the winner is…",
      winners: [{ robot: 1, name: "Dodger" }],
      figures: "100.3 damage dealt, 34.5 health left",
    });
  });

  it("say when time ran out or the drain ended it, and that the win is on damage dealt", () => {
    const fates = [
      { place: 1, damageDealt: 40, health: 1 },
      { place: 2, damageDealt: 30, health: 1 },
    ];
    const timed = winnerWords(battle("time-limit", ...fates));
    expect(timed.ending).toBe("Time is up: the win is on damage dealt");
    expect(timed.lead).toBe("And the winner is…");
    expect(timed.winners.map(({ name }) => name)).toEqual(["Hunter"]);
    expect(winnerWords(battle("drain", ...fates)).ending).toBe("The drain ends the battle: the win is on damage dealt");
  });

  it("say the win is on health where the two best dealt as much, as the result does", () => {
    const { ending } = winnerWords(
      battle("time-limit", { place: 1, damageDealt: 40, health: 9 }, { place: 2, damageDealt: 40, health: 5 }),
    );
    expect(ending).toBe("Time is up: the win is on health");
  });

  it("name everyone who shares a win, and nobody else", () => {
    const words = winnerWords(
      battle(
        "drain",
        { place: 1, damageDealt: 0, health: 1 },
        { place: 3, damageDealt: 0, health: 0 },
        { place: 1, damageDealt: 0, health: 1 },
      ),
    );
    expect(words.ending).toBe("The drain ends the battle: the best are level on damage dealt and health");
    expect(words.lead).toBe("And the win is shared by…");
    expect(words.winners.map(({ robot, name }) => [robot, name])).toEqual([
      [0, "Hunter"],
      [2, "Spinner"],
    ]);
    expect(words.figures).toBe("0 damage dealt, 1 health left each");
  });

  it("claim no winner when no robot is left standing", () => {
    const words = winnerWords(
      battle("last-robot-standing", { place: 1, damageDealt: 90, health: 0 }, { place: 1, damageDealt: 90, health: 0 }),
    );
    expect(words).toEqual({ ending: null, lead: "No robot is left standing", winners: [], figures: null });
  });
});

describe("the camera in the winner moment", () => {
  const VIEWS = [
    { width: 1000, height: 700 },
    { width: 363, height: 600 },
    { width: 1800, height: 500 },
  ];
  const corner = battle(
    "last-robot-standing",
    { place: 1, damageDealt: 1, health: 1, x: 20, y: 980 },
    { place: 2, damageDealt: 0, health: 0, x: 800, y: 100 },
  );
  const apart = battle(
    "time-limit",
    { place: 1, damageDealt: 1, health: 1, x: 20, y: 20 },
    { place: 1, damageDealt: 1, health: 1, x: 980, y: 980 },
  );

  it("moves in on the winner from wherever it was, without losing sight of it on the way", () => {
    expect(winnerCloseness(0)).toBe(0);
    expect(winnerCloseness(60)).toBe(1);
    for (const view of VIEWS) {
      const from = battleCamera(openField, view);
      const to = closeCamera(winnerFocus(corner), view);
      const winner = { x: 20, y: 980 };
      const across = (closeness: number) => {
        const { project, sees } = cameraBetween(from, to, closeness, view);
        expect(sees(winner), `${view.width}x${view.height} at ${closeness}`).toBe(true);
        expect(sees(winner, ROBOT_HEIGHT), `${view.width}x${view.height} at ${closeness}`).toBe(true);
        return project({ x: 40, y: 980 }).x - project({ x: 0, y: 980 }).x;
      };
      const sizes = [0, 0.2, 0.4, 0.6, 0.8, 1].map(across);
      expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
      expect(sizes.at(-1)!).toBeGreaterThan(2 * sizes[0]!);
    }
  });

  it("begins and ends just where the two cameras it moves between are", () => {
    const view = VIEWS[0]!;
    const from = battleCamera(openField, view);
    const to = closeCamera(winnerFocus(corner), view);
    for (const [closeness, camera] of [
      [0, from],
      [1, to],
    ] as const) {
      const at = cameraBetween(from, to, closeness, view).project({ x: 300, y: 700 }, 20);
      expect(at.x).toBeCloseTo(camera.project({ x: 300, y: 700 }, 20).x, 4);
      expect(at.y).toBeCloseTo(camera.project({ x: 300, y: 700 }, 20).y, 4);
    }
  });

  it("ends with the winner above the middle, clear of its name, and with all who share a win in sight", () => {
    for (const view of VIEWS) {
      const alone = closeCamera(winnerFocus(corner), view);
      expect(alone.project({ x: 20, y: 980 }).y).toBeLessThan(view.height / 2);
      const shared = closeCamera(winnerFocus(apart), view);
      for (const at of [20, 980])
        for (const height of [0, ROBOT_HEIGHT])
          expect(shared.sees({ x: at, y: at }, height), `${view.width}x${view.height}: ${at}`).toBe(true);
    }
  });
});
