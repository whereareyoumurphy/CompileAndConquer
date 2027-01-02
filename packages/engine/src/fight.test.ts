import { describe, expect, it } from "vitest";
import { normaliseHeading } from "./angles.ts";
import { openField, type Arena } from "./arena.ts";
import type { Frame, Happening, Recording } from "./battle.ts";
import { battle } from "./testing.ts";

/** Where the robots of a battle start, and the compass heading and distance from one to another. */
const field = (count: number, seed: number, arena: Arena = openField) => {
  const starts = battle(
    Array.from({ length: count }, () => ""),
    0,
    seed,
    arena,
  ).header.robots;
  return {
    starts,
    bearing: (from: number, to: number) =>
      normaliseHeading((Math.atan2(starts[to]!.x - starts[from]!.x, starts[to]!.y - starts[from]!.y) * 180) / Math.PI),
    distance: (from: number, to: number) =>
      Math.hypot(starts[to]!.x - starts[from]!.x, starts[to]!.y - starts[from]!.y),
  };
};
/** Program text: bring the turret onto a heading and fire a weapon along it whenever it is loaded. */
const shootAlong = (heading: number, weapon: "gun" | "missile") =>
  `aimTo(${heading}); if (aimedAt(${heading}, 0.001)) fire("${weapon}");`;
const shooter = (heading: number, weapon: "gun" | "missile") => `onTick(() => { ${shootAlong(heading, weapon)} });`;

const of = <T extends Happening["type"]>(frame: Frame, type: T) =>
  frame.happened.filter((h): h is Extract<Happening, { type: T }> => h.type === type);
/** The ticks in which something of a kind happened. */
const ticksOf = (recording: Recording, type: Happening["type"]) =>
  recording.frames.filter((f) => of(f, type).length > 0).map((f) => f.tick);
const healths = (recording: Recording, robot: number, ticks: number[]) =>
  ticks.map((tick) => recording.frames[tick]!.robots[robot]!.health);

// With seed 3 two robots start 240 apart, and with seed 6, 218 apart: the second is an easy target for the first.
const DUEL = 3;

describe("a gun shot that reaches a robot", () => {
  const { bearing, distance } = field(2, DUEL);
  const recording = battle([shooter(bearing(0, 1), "gun"), ""], 60, DUEL);
  const [fired] = ticksOf(recording, "shot");
  const [hit] = ticksOf(recording, "hit");

  it("arrives when its flight has covered the distance to the robot's edge, at 20 units a tick", () => {
    // 240 apart: the edge is 220 away, reached in the eleventh tick of flight, the first being the tick it was fired.
    expect(Math.ceil((distance(0, 1) - 20) / 20)).toBe(11);
    expect(hit! - fired!).toBe(10);
  });

  it("costs the robot 5 health and is gone", () => {
    expect(healths(recording, 1, [hit! - 1, hit!, hit! + 1])).toEqual([100, 95, 95]);
    const shot = of(recording.frames[fired!]!, "shot")[0]!;
    expect(recording.frames[hit! - 1]!.projectiles.map((p) => p.id)).toContain(shot.projectile);
    expect(recording.frames[hit!]!.projectiles.map((p) => p.id)).not.toContain(shot.projectile);
  });

  it("is listed in what happened: who was hit, by whom, with what, for how much, from where", () => {
    const shot = of(recording.frames[fired!]!, "shot")[0]!;
    const [happening] = of(recording.frames[hit!]!, "hit");
    expect(happening).toMatchObject({
      type: "hit",
      robot: 1,
      by: 0,
      weapon: "gun",
      projectile: shot.projectile,
      damage: 5,
    });
    // It came from the shooter's side, and struck the near edge of the robot.
    expect(happening!.bearing).toBeCloseTo(normaliseHeading(bearing(0, 1) + 180), 2);
    const target = recording.frames[hit!]!.robots[1]!;
    expect(Math.hypot(happening!.x - target.x, happening!.y - target.y)).toBeCloseTo(20, 6);
  });

  it("does not hurt the robot that fired it", () => {
    expect(recording.frames.at(-1)!.robots[0]!.health).toBe(100);
  });
});

describe("a missile that reaches a robot", () => {
  const { bearing, distance } = field(2, DUEL);
  const recording = battle([shooter(bearing(0, 1), "missile"), ""], 60, DUEL);
  const [fired] = ticksOf(recording, "shot");
  const [hit] = ticksOf(recording, "hit");

  it("arrives at 8 units a tick, explodes where it touches the robot and costs it 25", () => {
    expect(Math.ceil((distance(0, 1) - 20) / 8)).toBe(28);
    expect(hit! - fired!).toBe(27);
    expect(healths(recording, 1, [hit! - 1, hit!])).toEqual([100, 75]);
    const target = recording.frames[hit!]!.robots[1]!;
    const [blast] = of(recording.frames[hit!]!, "blast");
    expect(blast).toMatchObject({ type: "blast", robot: 0 });
    expect(Math.hypot(blast!.x - target.x, blast!.y - target.y)).toBeCloseTo(20, 6);
    expect(recording.frames[hit!]!.projectiles).toEqual([]);
  });

  it("lists the blast and then the hit it caused", () => {
    expect(recording.frames[hit!]!.happened.map((h) => h.type)).toEqual(["blast", "hit"]);
    expect(of(recording.frames[hit!]!, "hit")[0]).toMatchObject({ robot: 1, by: 0, weapon: "missile", damage: 25 });
  });
});

describe("a robot caught in its own blast", () => {
  // Drives north into the boundary, then fires a missile at it from 20 away: the blast is at its own edge.
  const kamikaze = `onTick(() => { turnTo(0); aimTo(0); setSpeed(6); if (robot.y > battle.arenaHeight - 21) fire("missile"); });`;
  const witness = `let landed = 0, hits = 0; onShotLanded(() => { landed++; }); onHit(() => { hits++; }); onTick(() => {});`;

  it("is hurt like any other, and credited with nothing", () => {
    const recording = battle([kamikaze, witness], 600, 2);
    const [first] = ticksOf(recording, "hit");
    expect(of(recording.frames[first!]!, "hit")).toMatchObject([{ robot: 0, by: 0, weapon: "missile", damage: 25 }]);
    expect(healths(recording, 0, [first! - 1, first!])).toEqual([100, 75]);
    // Four missiles, a reload apart, are the end of it, with the little the drain took by then. The other robot wins
    // without firing.
    expect(recording.result.ended).toBe("last-robot-standing");
    expect(recording.result.ticks).toBe(first! + 360);
    expect(recording.result.ranking).toEqual([
      { robot: 1, place: 1 },
      { robot: 0, place: 2 },
    ]);
    const lost = recording.result.statistics[0]!.lostToDrain;
    expect(lost).toBeLessThan(25);
    expect(recording.result.statistics[0]).toMatchObject({
      damageDealt: 0,
      damageTaken: 100 - lost,
      kills: 0,
      damageToSelf: 100 - lost,
      missile: { fired: 4, hit: 0, damage: 0 },
    });
    expect(recording.result.statistics[1]).toMatchObject({ damageDealt: 0, damageTaken: 0, kills: 0 });
    // It destroyed itself, and the recording says so.
    expect(of(recording.frames.at(-1)!, "destroyed")).toEqual([
      { type: "destroyed", robot: 0, by: [{ robot: 0, weapon: "missile" }] },
    ]);
  });

  it("is told of the hit, and not that its shot landed", () => {
    // Swings its turret 5° for each hit it is told of, and turns its body if it is ever told a shot landed.
    const selfAware = `let told = 0; onHit((hit) => { if (hit.weapon === "missile" && hit.damage === 25) told++; }); onShotLanded(() => { told = 100; });
      onTick(() => { turnTo(0); setSpeed(6); if (robot.y > battle.arenaHeight - 21) fire("missile"); aimTo(told * 5); });`;
    const recording = battle([selfAware, ""], 400, 2);
    const [first, second] = ticksOf(recording, "hit");
    expect(recording.frames[first!]!.robots[0]!.turretHeading).toBe(0);
    expect(recording.frames[first! + 1]!.robots[0]!.turretHeading).toBe(5);
    expect(recording.frames[second! + 1]!.robots[0]!.turretHeading).toBe(10);
  });
});

describe("a robot whose health runs out", () => {
  const { bearing } = field(3, DUEL);
  // Robot 1 turns on the spot for as long as its program runs. Robot 2 notes who it hears has been destroyed.
  const spinning = `onTick(() => { turnBy(5); });`;
  const listener = `let heard = ""; onRobotDestroyed((gone) => { heard = gone.name; }); onTick(() => { if (heard === "Robot 2") aimBy(5); });`;
  const recording = battle([shooter(bearing(0, 1), "gun"), spinning, listener], 600, DUEL);
  const [end] = ticksOf(recording, "destroyed");
  const turned = (robot: number, tick: number) =>
    recording.frames[tick]!.robots[robot]!.heading !== recording.frames[tick - 1]!.robots[robot]!.heading;

  it("is destroyed at the end of that tick: 20 gun shots take 100 health", () => {
    const hits = ticksOf(recording, "hit").filter((tick) => tick <= end!);
    expect(hits).toHaveLength(20);
    expect(hits.at(-1)).toBe(end);
    expect(healths(recording, 1, [end! - 1, end!])).toEqual([5, 0]);
    expect(recording.frames[end!]!.happened.map((h) => h.type).slice(-2)).toEqual(["hit", "destroyed"]);
    expect(of(recording.frames[end!]!, "destroyed")).toEqual([
      { type: "destroyed", robot: 1, by: [{ robot: 0, weapon: "gun" }] },
    ]);
  });

  it("has its program stopped at once, and stays where it fell", () => {
    expect(turned(1, end!)).toBe(true);
    expect(turned(1, end! + 1)).toBe(false);
    expect(recording.frames.at(-1)!.robots[1]).toEqual(recording.frames[end!]!.robots[1]);
  });

  it("leaves the battle running while two robots still stand", () => {
    expect(recording.frames).toHaveLength(601);
    expect(recording.result.ended).toBe("time-limit");
  });

  it("is no longer there to be hit or scanned", () => {
    // The shooter keeps firing along the same line: its shots now fly through.
    expect(ticksOf(recording, "shot").some((tick) => tick > end!)).toBe(true);
    expect(ticksOf(recording, "hit").some((tick) => tick > end!)).toBe(false);
    const looker = `let found = -1; onTick(() => { found = scan(${bearing(0, 1)}, 20).robots.length; ${shootAlong(bearing(0, 1), "gun")} turnTo(found === 1 ? 90 : 270); });`;
    const watched = battle([looker, spinning, ""], end! + 40, DUEL);
    // It turns east while it sees the robot and west once it does not.
    expect(watched.frames[end!]!.robots[0]!.heading).toBe(90);
    expect(watched.frames.at(-1)!.robots[0]!.heading).toBe(270);
  });

  it("is announced to every robot still standing, on the next tick", () => {
    const swung = (tick: number) =>
      recording.frames[tick]!.robots[2]!.turretHeading !== recording.frames[tick - 1]!.robots[2]!.turretHeading;
    expect(swung(end!)).toBe(false);
    expect(swung(end! + 1)).toBe(true);
  });
});

describe("the end of a battle", () => {
  const { bearing } = field(2, DUEL);

  it("comes as soon as one robot is left standing", () => {
    const recording = battle([shooter(bearing(0, 1), "gun"), ""], 4320, DUEL);
    const [end] = ticksOf(recording, "destroyed");
    expect(end).toBeLessThan(500);
    expect(recording.frames.at(-1)!.tick).toBe(end);
    expect(recording.result).toMatchObject({ ended: "last-robot-standing", ticks: end });
    expect(recording.result.ranking).toEqual([
      { robot: 0, place: 1 },
      { robot: 1, place: 2 },
    ]);
  });

  it("comes at the time limit otherwise, the survivors ranked by damage dealt and then by health", () => {
    // Robots 0 and 1 shoot each other, with a gun and a missile; robot 2 does nothing and is unharmed.
    const three = field(3, DUEL);
    const recording = battle(
      [shooter(three.bearing(0, 1), "gun"), shooter(three.bearing(1, 0), "missile"), ""],
      60,
      DUEL,
    );
    expect(recording.result).toMatchObject({ ended: "time-limit", ticks: 60 });
    expect(recording.frames).toHaveLength(61);
    // Robot 1 dealt the most, a missile's 25. Robot 2 kept all its health and dealt nothing.
    expect(recording.result.statistics.map((robot) => robot.damageDealt)).toEqual([10, 25, 0]);
    expect(recording.result.statistics.map((robot) => robot.health)).toEqual([75, 90, 100]);
    expect(recording.result.ranking).toEqual([
      { robot: 1, place: 1 },
      { robot: 0, place: 2 },
      { robot: 2, place: 3 },
    ]);
  });

  it("gives robots that cannot be separated a shared place", () => {
    expect(battle(["", "", ""], 10).result.ranking).toEqual([
      { robot: 0, place: 1 },
      { robot: 1, place: 1 },
      { robot: 2, place: 1 },
    ]);
  });

  it("does not come at once for a robot on its own", () => {
    expect(battle([""], 50).result).toMatchObject({
      ended: "time-limit",
      ticks: 50,
      ranking: [{ robot: 0, place: 1 }],
    });
  });

  it("reports each robot's statistics", () => {
    const recording = battle([shooter(bearing(0, 1), "gun"), ""], 4320, DUEL);
    const { ticks, statistics } = recording.result;
    const fired = ticksOf(recording, "shot").length;
    expect(fired).toBeGreaterThanOrEqual(20);
    expect(statistics).toEqual([
      {
        health: 100,
        damageDealt: 100,
        damageTaken: 0,
        damageToSelf: 0,
        kills: 1,
        gun: { fired, hit: 20, damage: 100 },
        missile: { fired: 0, hit: 0, damage: 0 },
        mine: { fired: 0, hit: 0, damage: 0 },
        charge: { fired: 0, hit: 0, damage: 0 },
        shield: { hits: 0, damage: 0 },
        lostToDrain: 0,
        replenishments: { repairs: 0, ammunition: 0 },
        ticksSurvived: ticks,
      },
      {
        health: 0,
        damageDealt: 0,
        damageTaken: 100,
        damageToSelf: 0,
        kills: 0,
        gun: { fired: 0, hit: 0, damage: 0 },
        missile: { fired: 0, hit: 0, damage: 0 },
        mine: { fired: 0, hit: 0, damage: 0 },
        charge: { fired: 0, hit: 0, damage: 0 },
        shield: { hits: 0, damage: 0 },
        lostToDrain: 0,
        replenishments: { repairs: 0, ammunition: 0 },
        ticksSurvived: ticks,
      },
    ]);
    // Shots still in the air when the battle ended were fired but did not hit.
    expect(fired).toBe(20 + recording.frames.at(-1)!.projectiles.length);
  });

  it("credits a robot destroyed to both of two that are level, when their last shots at it land together", () => {
    // A missile of Robot 1's leaves Robot 2 75. Then each gun is fired to land in the same ticks as the other, 8 times.
    const three = field(3, DUEL);
    const flight = (from: number) => Math.ceil((three.distance(from, 1) - 20) / 20);
    const firing = (from: number, more = "") =>
      `onShotLanded(({ damage }) => log(damage)); onTick(() => { aimTo(${three.bearing(from, 1)}); ${more}
        if (battle.tick + ${flight(from)} >= 160 && (battle.tick + ${flight(from)}) % 20 === 0) fire("gun"); });`;
    const recording = battle([firing(0, `if (battle.tick === 30) fire("missile");`), "", firing(2)], 4320, DUEL);
    const frame = recording.frames[ticksOf(recording, "destroyed")[0]!]!;
    expect(of(frame, "hit").map(({ by, damage }) => [by, damage])).toEqual(
      expect.arrayContaining([
        [0, 2.5],
        [2, 2.5],
      ]),
    );
    expect(of(frame, "destroyed")).toEqual([
      {
        type: "destroyed",
        robot: 1,
        by: [
          { robot: 0, weapon: "gun" },
          { robot: 2, weapon: "gun" },
        ],
      },
    ]);
    // Between them they took all it had, and each is credited with its own share, and with the kill.
    const [first, , third] = recording.result.statistics;
    expect([first!.damageDealt, third!.damageDealt]).toEqual([62.5, 37.5]);
    expect([first!.kills, third!.kills]).toEqual([1, 1]);
    // Their programs are told the same.
    for (const robot of [0, 2])
      expect(recording.private[robot]!.log.at(-1)).toMatchObject({ tick: frame.tick + 1, values: [2.5] });
  });

  it("counts a missile that damages a robot as one hit, and the damage it did", () => {
    const recording = battle([shooter(bearing(0, 1), "missile"), ""], 4320, DUEL);
    expect(recording.result.statistics[0]).toMatchObject({
      damageDealt: 100,
      kills: 1,
      missile: { fired: 4, hit: 4, damage: 100 },
      gun: { fired: 0, hit: 0, damage: 0 },
    });
    expect(recording.result.statistics[1]!.ticksSurvived).toBe(recording.result.ticks);
  });
});
