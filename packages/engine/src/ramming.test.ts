import { describe, expect, it } from "vitest";
import { normaliseHeading } from "./angles.ts";
import type { HitHappening, Recording } from "./battle.ts";
import { headingOf } from "./maths.ts";
import { battle } from "./testing.ts";

const RADIUS = 20;
/** Any turn is finished by then, so programs line up for as long before they set off. */
const LINED_UP = 31;

interface Point {
  x: number;
  y: number;
}
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const headingFrom = (a: Point, b: Point) => normaliseHeading(headingOf(b.x - a.x, b.y - a.y));

// With seed 3 two robots start 240 apart, so there are 200 between their edges. A charge from a standstill covers
// 66 while it speeds up over 11 ticks, and then 12 a tick.
const SEED = 3;
const [first, second] = battle(["", ""], 0, SEED).header.robots;
const ahead = headingFrom(first!, second!);
const back = normaliseHeading(ahead + 180);

/** Lines up along a heading, and then does something every tick. */
const lineUp = (heading: number, then: string) =>
  `onTick(() => { turnTo(${heading}); if (battle.tick >= ${LINED_UP}) { ${then} } });`;
const charger = (heading = ahead) => lineUp(heading, `if (battle.tick === ${LINED_UP}) charge();`);

const hits = (recording: Recording) =>
  recording.frames.flatMap(({ tick, happened }) =>
    happened
      .filter((happening): happening is HitHappening => happening.type === "hit")
      .map((hit) => ({ tick, ...hit })),
  );
const logged = (recording: Recording, robot: number) =>
  recording.private[robot]!.log.map((entry) => [entry.tick, ...("values" in entry ? entry.values : [entry.message])]);

describe("ramming", () => {
  it("does 24 damage to a still robot at full speed and 15 to the one that charged, which stops where they touch", () => {
    const recording = battle([charger(), ""], 70, SEED);
    const [target, self] = hits(recording);
    expect(hits(recording)).toHaveLength(2);
    expect(target).toMatchObject({ robot: 1, by: 0, weapon: "ramming", damage: 24 });
    expect(self).toMatchObject({ tick: target!.tick, robot: 0, by: 0, weapon: "ramming", damage: 15 });
    // Each is told of from the direction of the other, at the place they touched.
    expect(target!.bearing).toBeCloseTo(back, 6);
    expect(self!.bearing).toBeCloseTo(ahead, 6);
    for (const { x, y } of [target!, self!]) expect(apart({ x, y }, second!)).toBeCloseTo(RADIUS, 6);

    const { robots, happened } = recording.frames[target!.tick]!;
    expect(robots[0]).toMatchObject({ speed: 0, chargeTicks: 0, health: 85 });
    expect(apart(robots[0]!, robots[1]!)).toBeCloseTo(2 * RADIUS, 6);
    // No knockback: neither moves from there.
    expect(robots[1]).toMatchObject({ x: second!.x, y: second!.y, health: 76 });
    expect(recording.frames.at(-1)!.robots.map(({ x, y }) => ({ x, y }))).toEqual(robots.map(({ x, y }) => ({ x, y })));
    // It is a collision as well, and that comes first.
    expect(happened.map(({ type }) => type)).toEqual(["collision", "collision", "hit", "hit"]);
  });

  it("does damage by how fast the two were closing, rounded to whole points", () => {
    // The other backs away at 3, setting off only just in time to get up to that, or comes on at 6: 9 and 18 closing.
    const against = (speed: number, from: number) =>
      hits(battle([charger(), lineUp(back, `if (battle.tick >= ${from}) setSpeed(${speed});`)], 90, SEED));
    expect(against(-3, 47).map(({ damage }) => damage)).toEqual([18, 11]);
    expect(against(6, LINED_UP).map(({ damage }) => damage)).toEqual([36, 23]);
  });

  it("counts only the speed at which they closed when it is a glancing one, and still ends the charge there", () => {
    // Aimed to pass 20 from the other's centre, it touches with that centre 30° off its heading: 12 × cos 30° = 10.39.
    const heading = ahead + (Math.asin(20 / 240) * 180) / Math.PI;
    const recording = battle([charger(heading), ""], 80, SEED);
    const [target, self] = hits(recording);
    expect([target!.damage, self!.damage]).toEqual([21, 13]);
    const touched = recording.frames[target!.tick]!.robots;
    expect(touched[0]).toMatchObject({ speed: 0, chargeTicks: 0 });
    expect(recording.frames.at(-1)!.robots[0]).toMatchObject({ x: touched[0]!.x, y: touched[0]!.y });
  });

  it("does the target's damage once to each of two that charge into each other, credited to the other: 48 at full speed", () => {
    // They close the 200 between them within 14 ticks, each at full speed by then.
    const recording = battle([charger(), charger(back)], 70, SEED);
    const [one, other] = hits(recording);
    expect(hits(recording)).toHaveLength(2);
    expect([one, other]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ tick: one!.tick, robot: 0, by: 1, damage: 48 }),
        expect.objectContaining({ tick: one!.tick, robot: 1, by: 0, damage: 48 }),
      ]),
    );
    const { robots } = recording.frames[one!.tick]!;
    for (const robot of robots) expect(robot).toMatchObject({ speed: 0, chargeTicks: 0, health: 52 });
    expect(apart(robots[0]!, robots[1]!)).toBeCloseTo(2 * RADIUS, 6);
    for (const { damageDealt, damageTaken, damageToSelf, charge } of recording.result.statistics)
      expect({ damageDealt, damageTaken, damageToSelf, charge }).toEqual({
        damageDealt: 48,
        damageTaken: 48,
        damageToSelf: 0,
        charge: { fired: 1, hit: 1, damage: 48 },
      });
  });

  it("is damage dealt by the robot that charged, and what that robot suffers is dealt by nobody", () => {
    const [charged, target] = battle([charger(), ""], 70, SEED).result.statistics;
    expect(charged).toMatchObject({
      damageDealt: 24,
      damageTaken: 15,
      damageToSelf: 15,
      charge: { fired: 1, hit: 1, damage: 24 },
    });
    expect(target).toMatchObject({ damageDealt: 0, damageTaken: 24, damageToSelf: 0, charge: { fired: 0, hit: 0 } });
  });

  it("is only ever done by a charge: any other contact is harmless, however fast", () => {
    expect(hits(battle([lineUp(ahead, "setSpeed(6);"), lineUp(back, "setSpeed(6);")], 90, SEED))).toEqual([]);
    // The other moves off a little way first, so that the charge ends just short of it with the robot still at speed.
    const further = lineUp(ahead, "setSpeed(battle.tick < 41 ? 6 : 0);");
    const { frames } = battle([charger(), further], 70, SEED);
    const met = frames.findIndex(({ happened }) => happened.some(({ type }) => type === "collision"));
    expect(frames[met - 1]!.robots[0]).toMatchObject({ chargeTicks: 0 });
    expect(frames[met - 1]!.robots[0]!.speed).toBeGreaterThan(6);
    expect(frames[met]!.robots.map(({ health }) => health)).toEqual([100, 100]);
  });

  it("is not done to a charging robot by one that runs into it from behind, and does not end its charge", () => {
    // The one in front sets off with the other right behind it, at 6 to its 1.
    const recording = battle(
      [lineUp(ahead, "setSpeed(6);"), lineUp(ahead, "if (battle.tick === 69) charge();")],
      80,
      SEED,
    );
    const met = recording.frames.findIndex(({ happened }) => happened.some(({ type }) => type === "collision"));
    expect(recording.frames[met]!.robots[1]!.chargeTicks).toBeGreaterThan(18);
    const front = recording.frames.slice(69).map(({ robots }) => robots[1]!);
    expect(front.map(({ speed }) => speed)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(hits(recording)).toEqual([]);
  });

  it("happens at once, for next to nothing, when a robot charges into one it is already touching", () => {
    const pressing = `let bumped = false;
      onCollide(() => { if (!bumped) log(charge().ok); bumped = true; });
      ${lineUp(ahead, "setSpeed(bumped ? 0 : 6);")}`;
    const recording = battle([pressing, ""], 110, SEED);
    // It has 1 speed in its first tick: 2 damage, and 1.25 rounded to 1.
    expect(hits(recording).map(({ robot, damage }) => [robot, damage])).toEqual([
      [1, 2],
      [0, 1],
    ]);
  });

  it("goes past a shield, which neither stops it nor pays for it", () => {
    const recording = battle([charger(), `onTick(() => { raiseShield(${back}); });`], 70, SEED);
    const target = hits(recording)[0]!;
    expect(target).toMatchObject({ robot: 1, damage: 24 });
    const [before, after] = [target.tick - 1, target.tick].map((tick) => recording.frames[tick]!.robots[1]!.energy);
    expect(before! - after!).toBeCloseTo(0.5, 6);
    expect(recording.result.statistics[1]!.shield).toEqual({ hits: 0, damage: 0 });
  });

  it("is told to both programs by the hit event, and to the one that charged by the shot-landed event", () => {
    const listening = `onHit((hit) => log("hit", hit)); onShotLanded((shot) => log("landed", shot));`;
    const recording = battle([listening + charger(), listening], 70, SEED);
    const { tick } = hits(recording)[0]!;
    expect(logged(recording, 0)).toEqual([
      [tick + 1, "landed", { weapon: "ramming", target: "Robot 2", damage: 24 }],
      [tick + 1, "hit", { weapon: "ramming", damage: 15, bearing: expect.closeTo(ahead, 6) }],
    ]);
    expect(logged(recording, 1)).toEqual([
      [tick + 1, "hit", { weapon: "ramming", damage: 24, bearing: expect.closeTo(back, 6) }],
    ]);
  });

  it("is told to two that charge into each other in the same order, whichever is listed first", () => {
    const listening = `onHit(() => log("hit")); onShotLanded(() => log("landed")); onCollide(() => log("collide"));`;
    const recording = battle([listening + charger(), listening + charger(back)], 70, SEED);
    for (const robot of [0, 1])
      expect(logged(recording, robot).map(([, what]) => what)).toEqual(["collide", "landed", "hit"]);
  });

  describe("that takes the last of a robot's health", () => {
    const middle = { x: (first!.x + second!.x) / 2, y: (first!.y + second!.y) / 2 };
    /** Charges a place whenever it has the energy and is far enough off, and backs away in between. */
    const again = (heading: number, at: Point, from = LINED_UP) =>
      lineUp(
        heading,
        `const far = distanceTo(${at.x}, ${at.y}); setSpeed(far < 170 ? -3 : 0); if (battle.tick >= ${from} && far > 160) charge();`,
      );
    const ending = (programs: string[]) => {
      const { frames, result } = battle(programs, 4000, SEED);
      return { result, destroyed: frames.at(-1)!.happened.filter(({ type }) => type === "destroyed") };
    };

    it("destroys the robot rammed", () => {
      const { destroyed, result } = ending([again(ahead, second!), ""]);
      expect(destroyed).toEqual([{ type: "destroyed", robot: 1, by: [{ robot: 0, weapon: "ramming" }] }]);
      // Five times over, the last for the 4 that were left.
      expect(result.statistics[0]).toMatchObject({ kills: 1, damageDealt: 100, health: 25, charge: { hit: 5 } });
    });

    it("destroys the one that charged, by its own doing", () => {
      // 14 gun rounds leave it 30 health, before it first charges.
      const shooter = `let left = 14; onTick(() => { aimTo(${back}); if (battle.tick > 20 && left > 0 && fire("gun").ok) left--; });`;
      const { destroyed, result } = ending([again(ahead, second!, 330), shooter]);
      expect(destroyed).toEqual([{ type: "destroyed", robot: 0, by: [{ robot: 0, weapon: "ramming" }] }]);
      expect(result.statistics[1]).toMatchObject({ kills: 0, damageDealt: 70, health: 52 });
      expect(result.statistics[0]).toMatchObject({ kills: 0, damageToSelf: 30 });
    });

    it("destroys both at once when they charge into each other", () => {
      const { destroyed, result } = ending([again(ahead, middle), again(back, middle)]);
      expect(destroyed).toEqual([
        { type: "destroyed", robot: 0, by: [{ robot: 1, weapon: "ramming" }] },
        { type: "destroyed", robot: 1, by: [{ robot: 0, weapon: "ramming" }] },
      ]);
      expect(result.ranking.map(({ place }) => place)).toEqual([1, 1]);
      expect(result.statistics.map(({ kills, damageDealt }) => [kills, damageDealt])).toEqual([
        [1, 100],
        [1, 100],
      ]);
    });
  });
});
