import { describe, expect, it } from "vitest";
import { openField } from "./arena.ts";
import { runBattle, type Happening, type HitHappening, type Recording } from "./battle.ts";
import { battle, sandbox } from "./testing.ts";

interface Point {
  x: number;
  y: number;
}
/** A place, as a program writes it. */
const place = ({ x, y }: Point) => `{ x: ${x}, y: ${y} }`;
/** Lets a program drive to a place and stop there. */
const GO = `const go = ({ x, y }) => {
  const [far, way] = [distanceTo(x, y), headingTo(x, y)];
  if (far > 2) turnTo(way);
  setSpeed(Math.abs(angleBetween(robot.heading, way)) < 5 ? Math.min(6, far / 4) : 0);
};`;
/** Does something on each of the given ticks, and something else on every tick before it. */
const onTicks = (doing: Record<number, string>, always = "") =>
  `onTick(() => { ${always} ${Object.entries(doing)
    .map(([tick, what]) => `if (battle.tick === ${tick}) { ${what} }`)
    .join(" ")} });`;

/**
 * The same battle with West listed first and with East listed first. Starting positions are dealt by place in the
 * list, so both drive to places of their own before anything happens. Target is always last, and so starts in the
 * same place. Everything is told by name.
 */
const bothWays = (programs: { West: string; East: string; Target: string }, ticks: number, seed: number) =>
  [["West", "East", "Target"] as const, ["East", "West", "Target"] as const].map((names) => {
    const robots = names.map((name) => ({ name, program: programs[name] }));
    return outcome(runBattle({ arena: openField, robots, seed, timeLimit: ticks }, sandbox));
  });

const isHit = (happening: Happening): happening is HitHappening => happening.type === "hit";

/** What came of a battle in which Target is destroyed, told by name and never by place in the list. */
const outcome = (recording: Recording) => {
  const { header, frames, result } = recording;
  const name = (robot: number) => header.robots[robot]!.name;
  const target = header.robots.findIndex((robot) => robot.name === "Target");
  const end = frames.find(({ happened }) =>
    happened.some(({ type, robot }) => type === "destroyed" && robot === target),
  );
  if (!end) throw new Error("Target was not destroyed");
  const destroyed = end.happened.find(({ type }) => type === "destroyed")!;
  return {
    /** The health Target had as its last tick began. */
    left: frames[end.tick - 1]!.robots[target]!.health,
    /** What it lost in its last tick: to whom, to what, and how much. */
    lost: end.happened
      .filter(isHit)
      .filter(({ robot }) => robot === target)
      .map(({ by, weapon, damage }) => ({ by: name(by), weapon, damage }))
      .sort((a, b) => a.by.localeCompare(b.by) || a.weapon.localeCompare(b.weapon)),
    by:
      destroyed.type === "destroyed" &&
      destroyed.by.map(({ robot, weapon }) => [name(robot), weapon]).sort(([a], [b]) => a!.localeCompare(b!)),
    robots: Object.fromEntries(
      result.ranking.map(({ robot, place }) => {
        const { damageDealt, damageTaken, damageToSelf, lostToDrain, kills } = result.statistics[robot]!;
        return [name(robot), { place, damageDealt, damageTaken, damageToSelf, lostToDrain, kills }];
      }),
    ),
  };
};

const SEED = 6;
/** Where Target goes, with room all round it. */
const MIDDLE = { x: 500, y: 500 };
const waiting = `${GO} onTick(() => { go(${place(MIDDLE)}); });`;
/** Goes to a place beside Target, and from there does something on each of the given ticks, aiming at it. */
const beside = (x: number, doing: Record<number, string>) =>
  `${GO} ${onTicks(doing, `go(${place({ x: MIDDLE.x + x, y: MIDDLE.y })}); aimTo(headingTo(${MIDDLE.x}, ${MIDDLE.y}));`)}`;

describe("shots that together take more than a robot's last health", () => {
  it("are each credited with a share of it by the damage they would have done, whichever robot is listed first", () => {
    // Three missiles and a gun round leave Target 20. A missile and a gun round then land together.
    const ways = bothWays(
      {
        West: beside(-210, { 250: `fire("gun");`, 624: `fire("gun");` }),
        East: beside(210, {
          230: `fire("missile");`,
          350: `fire("missile");`,
          470: `fire("missile");`,
          610: `fire("missile");`,
        }),
        Target: waiting,
      },
      660,
      SEED,
    );
    for (const way of ways) {
      expect(way).toMatchObject({
        left: 20,
        lost: [
          { by: "East", weapon: "missile", damage: expect.closeTo(50 / 3, 9) },
          { by: "West", weapon: "gun", damage: expect.closeTo(10 / 3, 9) },
        ],
        by: [["East", "missile"]],
      });
      expect(way.robots).toMatchObject({ East: { place: 1, kills: 1 }, West: { place: 2, kills: 0 } });
    }
    expect(ways[1]).toEqual(ways[0]);
  });
});

describe("several hits by one robot", () => {
  it("count together towards the kill, so that they beat another's single hit as large as the largest of them", () => {
    // Three missiles leave Target 25. Then a missile from each lands, and with them a gun round of West's.
    const ways = bothWays(
      {
        West: beside(-210, { 610: `fire("missile");`, 624: `fire("gun");` }),
        East: beside(210, Object.fromEntries([230, 350, 470, 610].map((tick) => [tick, `fire("missile");`]))),
        Target: waiting,
      },
      660,
      SEED,
    );
    for (const way of ways) {
      expect(way).toMatchObject({
        left: 25,
        lost: [
          { by: "East", weapon: "missile", damage: expect.closeTo(125 / 11, 9) },
          { by: "West", weapon: "gun", damage: expect.closeTo(25 / 11, 9) },
          { by: "West", weapon: "missile", damage: expect.closeTo(125 / 11, 9) },
        ],
        by: [["West", "missile"]],
      });
      expect(way.robots).toMatchObject({ East: { place: 1, kills: 0 }, West: { place: 2, kills: 1 } });
    }
  });
});

describe("hits that are level", () => {
  it("each take an equal share, and each robot gets the kill", () => {
    // A missile leaves Target 75. Seven rounds from each robot, landing together, leave it 5, and then one more from each.
    const volleys = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [280 + 20 * i, `fire("gun");`]));
    const ways = bothWays(
      { West: beside(-210, volleys), East: beside(210, { ...volleys, 240: `fire("missile");` }), Target: waiting },
      460,
      SEED,
    );
    for (const way of ways) {
      expect(way).toMatchObject({
        left: 5,
        lost: [
          { by: "East", weapon: "gun", damage: 2.5 },
          { by: "West", weapon: "gun", damage: 2.5 },
        ],
        by: [
          ["East", "gun"],
          ["West", "gun"],
        ],
      });
      expect(way.robots).toMatchObject({
        East: { place: 1, kills: 1, damageDealt: 62.5 },
        West: { place: 2, kills: 1, damageDealt: 37.5 },
        Target: { place: 3, damageTaken: 100 },
      });
    }
    expect(ways[1]).toEqual(ways[0]);
  });
});

describe("mines that together take more than a robot's last health", () => {
  it("are each credited with a share of it, whichever was laid first", () => {
    // Target's own mine leaves it 65. Then it stops between West's mine and East's, a little nearer to West's, before
    // either is live: they go off together, for 35 and 32.
    const laying = (x: number, away: number) =>
      `${GO} onTick(() => {
        if (battle.tick < 260) go(${place({ x: MIDDLE.x + x, y: MIDDLE.y })}); else turnTo(${away});
        if (battle.tick === 300) layMine();
        if (battle.tick >= 300) setSpeed(6);
      });`;
    const ways = bothWays(
      {
        West: laying(-20, 270),
        East: laying(25, 90),
        Target: `${GO} onTick(() => {
          if (battle.tick === 1) layMine();
          if (battle.tick > 30) go({ x: ${MIDDLE.x}, y: battle.tick < 290 ? ${MIDDLE.y + 70} : ${MIDDLE.y} });
        });`,
      },
      340,
      SEED,
    );
    for (const way of ways) {
      expect(way).toMatchObject({
        left: 65,
        lost: [
          { by: "East", weapon: "mine", damage: expect.closeTo((65 * 32) / 67, 9) },
          { by: "West", weapon: "mine", damage: expect.closeTo((65 * 35) / 67, 9) },
        ],
        by: [["West", "mine"]],
      });
      expect(way.robots).toMatchObject({ West: { place: 1, kills: 1 }, East: { place: 2, kills: 0 } });
    }
    expect(ways[1]).toEqual(ways[0]);
  });
});

describe("a robot destroyed by its own blast and another's shot together", () => {
  // With seed 3 two robots start 240 apart.
  const DUEL = 3;
  const [shooter, victim] = battle(["", ""], 0, DUEL).header.robots;

  it("takes its own share, which is credited to nobody, and is nobody's kill when that is the largest", () => {
    // It stands on its own mines: the third goes off in tick 265, when it has 30 left, as a gun round lands.
    const recording = battle(
      [
        onTicks({ 255: `fire("gun");` }, `aimTo(headingTo(${victim!.x}, ${victim!.y}));`),
        onTicks({ 1: "layMine();", 121: "layMine();", 241: "layMine();" }),
      ],
      300,
      DUEL,
    );
    expect(recording.result.ticks).toBe(265);
    const { happened } = recording.frames[265]!;
    expect(happened.filter(isHit)).toMatchObject([
      { robot: 1, by: 0, weapon: "gun", damage: 3.75 },
      { robot: 1, by: 1, weapon: "mine", damage: 26.25 },
    ]);
    expect(happened.at(-1)).toEqual({ type: "destroyed", robot: 1, by: [{ robot: 1, weapon: "mine" }] });
    expect(recording.result.statistics).toMatchObject([
      { kills: 0, damageDealt: 3.75, gun: { hit: 1, damage: 3.75 } },
      { kills: 0, damageDealt: 0, damageTaken: 100, damageToSelf: 96.25, mine: { hit: 0, damage: 0 } },
    ]);
  });

  it("is nobody's kill either when its own share is level with the largest", () => {
    // They drive up to each other and fire missiles point-blank: each is caught in both blasts, for 25 and 25.
    const pointBlank = (other: Point) =>
      onTicks(
        { 200: `fire("missile");`, 320: `fire("missile");` },
        `const way = headingTo(${other.x}, ${other.y}); if (battle.tick === 1) target = way; turnTo(target); aimTo(target); if (battle.tick > 31) setSpeed(6);`,
      );
    const recording = battle([`let target; ${pointBlank(victim!)}`, `let target; ${pointBlank(shooter!)}`], 400, DUEL);
    const end = recording.frames.at(-1)!;
    expect(end.happened.filter(isHit).map(({ robot, by, damage }) => [robot, by, damage])).toEqual([
      [0, 0, 25],
      [1, 0, 25],
      [0, 1, 25],
      [1, 1, 25],
    ]);
    expect(end.happened.slice(-2)).toEqual([
      { type: "destroyed", robot: 0, by: [{ robot: 0, weapon: "missile" }] },
      { type: "destroyed", robot: 1, by: [{ robot: 1, weapon: "missile" }] },
    ]);
    expect(recording.result.statistics).toMatchObject([
      { kills: 0, damageDealt: 50, damageToSelf: 50 },
      { kills: 0, damageDealt: 50, damageToSelf: 50 },
    ]);
  });
});

describe("robots that ram one together", () => {
  it("share its last health, and each gets the kill when they are level", () => {
    // Each charges Target three times from 200 away, for 24 each time, and the third time it has 4 left.
    const ramming = (x: number) =>
      `${GO} onTick(() => {
        const far = distanceTo(${MIDDLE.x}, ${MIDDLE.y});
        if (battle.tick < 220) return go(${place({ x: MIDDLE.x + x, y: MIDDLE.y })});
        turnTo(headingTo(${MIDDLE.x}, ${MIDDLE.y}));
        setSpeed(far < 180 ? -3 : 0);
        if ([260, 360, 460].includes(battle.tick)) charge();
      });`;
    const ways = bothWays({ West: ramming(-200), East: ramming(200), Target: waiting }, 500, SEED);
    for (const way of ways) {
      expect(way).toMatchObject({
        left: 4,
        lost: [
          { by: "East", weapon: "ramming", damage: 2 },
          { by: "West", weapon: "ramming", damage: 2 },
        ],
        by: [
          ["East", "ramming"],
          ["West", "ramming"],
        ],
      });
      for (const name of ["East", "West"])
        expect(way.robots[name]).toMatchObject({ place: 1, kills: 1, damageDealt: 50, damageToSelf: 45 });
    }
    expect(ways[1]).toEqual(ways[0]);
  });
});

describe("the health a destroyed robot lost", () => {
  it("adds up to what others are credited with, what it did to itself and what it lost to the drain", () => {
    // Its own mine takes 35, and the drain a little before the first missile lands. The last missile lands with a round.
    const [way] = bothWays(
      {
        West: beside(-210, { 654: `fire("gun");` }),
        East: beside(210, { 400: `fire("missile");`, 520: `fire("missile");`, 640: `fire("missile");` }),
        Target: `${GO} onTick(() => { if (battle.tick === 1) layMine(); if (battle.tick > 30) go(${place(MIDDLE)}); });`,
      },
      700,
      SEED,
    );
    const { lost, left, robots } = way!;
    const { Target, West, East } = robots;
    expect(lost.map(({ by }) => by)).toEqual(["East", "West"]);
    expect(lost.reduce((sum, { damage }) => sum + damage, 0)).toBeCloseTo(left, 9);
    expect(left).toBeLessThan(30);
    expect(Target!.lostToDrain).toBeGreaterThan(0);
    expect(Target!.damageToSelf).toBe(35);
    expect(Target!.damageTaken + Target!.lostToDrain).toBe(100);
    expect(West!.damageDealt + East!.damageDealt + Target!.damageToSelf + Target!.lostToDrain).toBeCloseTo(100, 9);
  });
});
