import { describe, expect, it } from "vitest";
import { openField, pillars, type Arena } from "./arena.ts";
import type { Recording, ReplenishedHappening } from "./battle.ts";
import type { ReplenishmentKind } from "./replenishments.ts";
import { battle, inSetup, pointRadar } from "./testing.ts";

interface Point {
  x: number;
  y: number;
}
const RADIUS = 20;
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
/** A place, as a program writes it. */
const place = ({ x, y }: Point) => `{ x: ${x}, y: ${y} }`;
/** Lets a program drive to a place and stop exactly there: across first, then up or down. */
const GO = `const go = ({ x, y }) => {
  const [across, up] = [x - robot.x, y - robot.y];
  const [way, far] = across !== 0 ? [across > 0 ? 90 : 270, Math.abs(across)] : [up >= 0 ? 0 : 180, Math.abs(up)];
  if (far === 0) return setSpeed(0);
  turnTo(way);
  // The most it can still brake from, a unit a tick.
  setSpeed(robot.heading !== way ? 0 : far < 1 ? far : Math.min(6, Math.floor((Math.sqrt(8 * far + 1) - 1) / 2)));
};`;
/** Does something on each of the given ticks, and something else on every tick. */
const onTicks = (doing: Record<number, string>, always = "") =>
  `onTick(() => { ${always} ${Object.entries(doing)
    .map(([tick, what]) => `if (battle.tick === ${tick}) { ${what} }`)
    .join(" ")} });`;
const logged = (recording: Recording, robot = 0) =>
  recording.private[robot]!.log.map((entry) => [entry.tick, ...("values" in entry ? entry.values : [entry.message])]);

/** Every replenishment taken, with when. */
const taken = ({ frames }: Recording) =>
  frames.flatMap(({ tick, happened }) =>
    happened
      .filter((happening): happening is ReplenishedHappening => happening.type === "replenished")
      .map(({ type: _, ...rest }) => ({ tick, ...rest })),
  );
/** The ticks at whose end a replenishment lies out that did not at the end of the tick before. */
const appeared = ({ frames }: Recording) =>
  frames.flatMap(({ tick, replenishment }) =>
    replenishment && !frames[tick - 1]?.replenishment ? [{ tick, ...replenishment }] : [],
  );

/** The first replenishment to come in a battle between so many robots, whatever they do. */
const firstIn = (robots: number, seed: number, arena: Arena) =>
  battle(Array<string>(robots).fill(""), 240, seed, arena).frames[240]!.replenishment!;
/** A seed whose first replenishment is of a kind and at a place. */
const seedFor = (robots: number, kind: ReplenishmentKind, { x, y }: Point, arena = openField) => {
  for (let seed = 1; seed < 200; seed++) {
    const first = firstIn(robots, seed, arena);
    if (first.kind === kind && first.x === x && first.y === y) return seed;
  }
  throw new Error("No such seed");
};
const MIDDLE = { x: 500, y: 500 };
/**
 * Two robots that hit each other just often enough to keep the drain away, for a robot listed before them to have
 * replenishments to take.
 */
const sparring = (seed: number) => {
  const [, ...pair] = battle(["", "", ""], 0, seed).header.robots;
  const at = [pair[1]!, pair[0]!];
  return at.map(
    ({ x, y }) => `onTick(() => { aimTo(headingTo(${x}, ${y})); if (battle.tick % 340 === 60) fire("gun"); });`,
  );
};

describe("a replenishment", () => {
  it("appears after 240 ticks at one of the arena's spots, and lies there until it is taken", () => {
    const { frames } = battle([""], 359);
    expect(frames.slice(0, 240).every(({ replenishment }) => replenishment === null)).toBe(true);
    const { kind, ...spot } = frames[240]!.replenishment!;
    expect(["repair", "ammunition"]).toContain(kind);
    expect(openField.replenishmentSpots).toContainEqual(spot);
    for (const frame of frames.slice(240)) expect(frame.replenishment).toEqual({ kind, ...spot });
  });

  it("is of a kind and at a spot that the seed picks, from all there are", () => {
    const firsts = Array.from({ length: 60 }, (_, seed) => firstIn(1, seed, pillars));
    expect(firstIn(1, 7, pillars)).toEqual(firsts[7]);
    expect(new Set(firsts.map(({ kind }) => kind))).toEqual(new Set(["repair", "ammunition"]));
    const spots = firsts.map(({ x, y }) => `${x}, ${y}`);
    expect(new Set(spots)).toEqual(new Set(pillars.replenishmentSpots.map(({ x, y }) => `${x}, ${y}`)));
  });

  it("is taken by the first touch of a robot's edge, and the next one comes 240 ticks later", () => {
    const seed = seedFor(3, "ammunition", MIDDLE);
    const recording = battle(
      [`${GO} ${onTicks({ 1: `fire("gun");` }, `if (battle.tick > 250) go(${place(MIDDLE)});`)}`, ...sparring(seed)],
      900,
      seed,
    );
    const [{ tick, robot }] = taken(recording) as [ReturnType<typeof taken>[number]];
    expect(robot).toBe(0);
    const [before, after] = [tick - 1, tick].map((at) => recording.frames[at]!);
    expect(apart(before!.robots[0]!, MIDDLE)).toBeGreaterThan(RADIUS);
    expect(apart(after!.robots[0]!, MIDDLE)).toBeLessThanOrEqual(RADIUS);
    expect([before!.replenishment, after!.replenishment]).toEqual([{ kind: "ammunition", ...MIDDLE }, null]);
    expect(appeared(recording).map((one) => one.tick)).toEqual([240, tick + 240]);
  });

  it("is left lying by a robot that could use none of it, until it can", () => {
    const seed = seedFor(1, "ammunition", MIDDLE);
    const recording = battle([`${GO} ${onTicks({ 350: `fire("gun");` }, `go(${place(MIDDLE)});`)}`], 350, seed);
    expect(recording.frames[300]!.robots[0]).toMatchObject(MIDDLE);
    // It has a use for it from the moment its shot leaves, which is before replenishments are taken.
    expect(taken(recording)).toMatchObject([{ tick: 350, robot: 0, kind: "ammunition" }]);
    expect(recording.frames[350]!.robots[0]!.gunAmmo).toBe(100);
  });
});

describe("ammunition", () => {
  const seed = seedFor(3, "ammunition", MIDDLE);

  it("restores 25 gun rounds, 2 missiles and 1 mine", () => {
    // Uses 26 rounds, 3 missiles and 2 mines, leaving each mine well behind it, and only then drives to the middle.
    const program = `${GO} let shots = 0; ${onTicks(
      { 1: "layMine();", 200: "layMine();" },
      `if (shots < 26 && fire("gun").ok) shots++;
       if (robot.missile.ammo > 5) fire("missile");
       aimTo(headingTo(500, 500));
       if (battle.tick > 1) go(battle.tick <= 200 ? { x: 60, y: 60 } : battle.tick < 600 ? { x: 200, y: 60 } : ${place(MIDDLE)});`,
    )}`;
    const recording = battle([program, ...sparring(seed)], 800, seed);
    const [first] = taken(recording);
    expect(first).toMatchObject({
      robot: 0,
      kind: "ammunition",
      gained: { health: 0, gunAmmo: 25, missileAmmo: 2, mineAmmo: 1 },
    });
    const [before, after] = [first!.tick - 1, first!.tick].map((at) => recording.frames[at]!.robots[0]!);
    expect(before).toMatchObject({ gunAmmo: 74, missileAmmo: 5, mineAmmo: 1 });
    expect(after).toMatchObject({ gunAmmo: 99, missileAmmo: 7, mineAmmo: 2 });
    expect(recording.result.statistics[0]!.replenishments).toEqual({ repairs: 0, ammunition: 1 });
  });

  it("never takes a robot above what it started with, and says only what was really gained", () => {
    const program = `${GO} ${onTicks({ 1: `fire("gun");`, 21: `fire("gun");` }, `go(${place(MIDDLE)});`)}`;
    const recording = battle([program, ...sparring(seed)], 300, seed);
    expect(taken(recording)).toEqual([
      // The tick after it appeared, with the robot waiting for it.
      {
        tick: 241,
        robot: 0,
        kind: "ammunition",
        gained: { health: 0, gunAmmo: 2, missileAmmo: 0, mineAmmo: 0 },
      },
    ]);
    expect(recording.frames[241]!.robots[0]).toMatchObject({ gunAmmo: 100, missileAmmo: 8, mineAmmo: 3 });
  });

  it("can be fired from the next tick, by a weapon that had none left", () => {
    // One missile every 120 ticks: the eighth leaves in tick 841.
    const program = `${GO} ${onTicks(
      {},
      `aimTo(headingTo(500, 500)); const { ok } = fire("missile"); if (ok) log(robot.missile.ammo);
       if (battle.tick > 900) go(${place(MIDDLE)});`,
    )}`;
    const recording = battle([program, ...sparring(seed)], 1300, seed);
    const { tick } = taken(recording)[0]!;
    expect(recording.frames[tick - 1]!.robots[0]!.missileAmmo).toBe(0);
    expect(logged(recording)).toContainEqual([tick + 1, 2]);
  });
});

describe("a repair", () => {
  it("restores 25 health, and no more than the robot started with", () => {
    // Its own mine costs it 35. It then goes round all the spots until the battle ends.
    const program = `${GO} const spots = [${openField.replenishmentSpots.map(place).join(", ")}]; let next = 0;
      ${onTicks(
        { 1: "layMine();" },
        `if (battle.tick >= 30) {
         go(spots[next]);
         if (distanceTo(spots[next].x, spots[next].y) < 1) next = (next + 1) % 5; }`,
      )}`;
    const recording = battle([program, ...sparring(3)], 6000, 3);
    const repairs = taken(recording).filter(({ kind }) => kind === "repair");
    expect(repairs.map(({ gained }) => gained)).toEqual([
      { health: 25, gunAmmo: 0, missileAmmo: 0, mineAmmo: 0 },
      { health: 10, gunAmmo: 0, missileAmmo: 0, mineAmmo: 0 },
    ]);
    expect(repairs.map(({ tick }) => recording.frames[tick]!.robots[0]!.health)).toEqual([90, 100]);
    expect(recording.result.statistics[0]).toMatchObject({
      health: 100,
      damageTaken: 35,
      replenishments: { repairs: 2 },
    });
    // The first after 240 ticks, and each of the rest 240 after the one before it was taken.
    const ticks = appeared(recording).map(({ tick }) => tick);
    expect(ticks).toEqual([240, ...taken(recording).map(({ tick }) => tick + 240)].slice(0, ticks.length));
  });
});

describe("a replenishment that two robots reach together", () => {
  const seed = seedFor(2, "ammunition", MIDDLE);
  /** Two robots that wait either side of the middle, so far from it, having fired or not. */
  const waiting = (west: number, east: number, shots = [true, true], swapped = false) => {
    const programs = [
      `${GO} onTick(() => { ${shots[0] ? `if (battle.tick === 1) fire("gun");` : ""} go(${place({ x: 500 - west, y: 500 })}); });`,
      `${GO} onTick(() => { ${shots[1] ? `if (battle.tick === 1) fire("gun");` : ""} go(${place({ x: 500 + east, y: 500 })}); });`,
    ];
    const recording = battle(swapped ? [...programs].reverse() : programs, 260, seed);
    const xs = recording.frames[240]!.robots.map(({ x }) => x);
    expect(swapped ? [...xs].reverse() : xs).toEqual([500 - west, 500 + east]);
    return taken(recording).map(({ tick, robot }) => [tick, robot]);
  };

  // Robots never overlap, so two can only both be touching a spot when it lies exactly where they touch.
  it("goes to both when they are exactly as near", () => {
    expect(waiting(20, 20)).toEqual([
      [241, 0],
      [241, 1],
    ]);
  });

  it("goes to the nearer otherwise, in whichever order they are listed", () => {
    expect(waiting(19, 21)).toEqual([[241, 0]]);
    expect(waiting(21, 19)).toEqual([[241, 1]]);
    expect(waiting(19, 21, [true, true], true)).toEqual([[241, 1]]);
  });

  it("goes to the only one with a use for it", () => {
    expect(waiting(20, 20, [false, true])).toEqual([[241, 1]]);
  });
});

describe("a robot destroyed as it would have taken a replenishment", () => {
  it("leaves it lying", () => {
    const seed = seedFor(2, "ammunition", MIDDLE);
    // The first robot waits in the middle with nothing used, and is shot down there.
    const shotDown = (firingIn: number) =>
      battle(
        [
          `${GO} ${onTicks({ [firingIn]: `fire("gun");` }, `go(${place(MIDDLE)});`)}`,
          `onTick(() => { aimTo(headingTo(500, 500)); if (battle.tick > 300) fire("gun"); });`,
        ],
        900,
        seed,
      );
    const fell = shotDown(0).frames.at(-1)!;
    expect(fell.happened.at(-1)).toMatchObject({ type: "destroyed", robot: 0 });
    // It fires in the very tick it falls in, and so for the first time has a use for ammunition.
    const recording = shotDown(fell.tick);
    expect(recording.frames).toHaveLength(fell.tick + 1);
    expect(recording.frames.at(-1)!.robots[0]!.gunAmmo).toBe(99);
    expect(taken(recording)).toEqual([]);
    expect(recording.frames.at(-1)!.replenishment).toEqual({ kind: "ammunition", ...MIDDLE });
  });
});

describe("what a program knows of replenishments", () => {
  it("is told of the one it took, by its kind, at the start of the next tick", () => {
    const seed = seedFor(2, "ammunition", MIDDLE);
    const listening = `onReplenished((taken) => log(taken, robot.gun.ammo));`;
    const recording = battle(
      [`${GO} ${listening} ${onTicks({ 1: `fire("gun");` }, `go(${place(MIDDLE)});`)}`, listening],
      300,
      seed,
    );
    expect(logged(recording)).toEqual([[242, { kind: "ammunition" }, 100]]);
    expect(logged(recording, 1)).toEqual([]);
  });

  it("has the ruleset's numbers for them, but not the spots", () => {
    const program = `log(rules.replenishmentDelay, rules.repairHealth, rules.ammunitionGun, rules.ammunitionMissile, rules.ammunitionMine);
      log(Object.keys(battle));`;
    expect(logged(battle([program], 1))).toEqual([
      [0, 240, 25, 25, 2, 1],
      [0, ["tick", "arenaWidth", "arenaHeight", "draining"]],
    ]);
  });

  /** What a robot finds with a narrow scan from one place towards another, once the first replenishment lies there. */
  const looking = (from: Point, to: Point, arena = openField, kind: ReplenishmentKind = "repair") => {
    const heading = (Math.atan2(to.x - from.x, to.y - from.y) * 180) / Math.PI;
    const program = `${GO} ${onTicks({ 300: `log(scan(${heading}, 10).replenishments);` }, `${pointRadar(heading, 300)} go(${place(from)});`)}`;
    const recording = battle([program], 300, seedFor(1, kind, to, arena), arena);
    expect(recording.frames[300]!.robots[0]).toMatchObject(from);
    return logged(recording)[0]![1] as unknown as { bearing: number; distance: number }[];
  };

  it("finds one by radar within its full 600 units, by its bearing, distance and kind", () => {
    // 594 away: further than a mine is found.
    const from = { x: 80, y: 80 };
    for (const kind of ["repair", "ammunition"] as const) {
      const found = looking(from, MIDDLE, openField, kind);
      expect(found).toEqual([{ kind, bearing: expect.any(Number), distance: expect.any(Number) }]);
      expect(Math.abs(found[0]!.distance - apart(from, MIDDLE))).toBeLessThan(30);
      expect(Math.abs(found[0]!.bearing - 45)).toBeLessThan(2.5);
    }
    // 608 away.
    expect(looking({ x: 70, y: 70 }, MIDDLE)).toEqual([]);
  });

  it("does not find one behind a wall, nor before any has come", () => {
    expect(looking({ x: 200, y: 200 }, MIDDLE, pillars)).toEqual([]);
    expect(looking({ x: 200, y: 200 }, MIDDLE)).toHaveLength(1);
    expect(inSetup(`scan(0, 45).replenishments.length === 0`)).toBe(true);
    expect(logged(battle([onTicks({ 5: "log(scan(0, 45).replenishments);" })], 5))).toEqual([[5, []]]);
  });
});
