import { describe, expect, it } from "vitest";
import { normaliseHeading } from "./angles.ts";
import type { Recording } from "./battle.ts";
import { startDrain } from "./drain.ts";
import { headingOf } from "./maths.ts";
import { defaultRuleset } from "./ruleset.ts";
import { battle, inSetup } from "./testing.ts";

/** Does something on each of the given ticks, and something else on every tick. */
const onTicks = (doing: Record<number, string>, always = "") =>
  `onTick(() => { ${always} ${Object.entries(doing)
    .map(([tick, what]) => `if (battle.tick === ${tick}) { ${what} }`)
    .join(" ")} });`;
const logged = (recording: Recording, robot = 0) =>
  recording.private[robot]!.log.map((entry) => [entry.tick, ...("values" in entry ? entry.values : [entry.message])]);

// With seed 3 two robots start 240 apart, so a gun round fired on one tick strikes on the tenth after it.
const SEED = 3;
const FLIGHT = 10;
const [first, second] = battle(["", ""], 0, SEED).header.robots;
/** The heading from the first robot to the second. */
const aim = normaliseHeading(headingOf(second!.x - first!.x, second!.y - first!.y));
const back = normaliseHeading(aim + 180);
/** Fires the gun along a heading so as to strike on each of the given ticks. */
const striking = (ticks: number[], heading = aim) =>
  onTicks(Object.fromEntries(ticks.map((tick) => [tick - FLIGHT, `fire("gun");`])), `aimTo(${heading});`);

/** The ticks at whose end the drain had started, and those at whose end it had stopped. */
const turns = ({ frames }: Recording) =>
  frames
    .slice(1)
    .filter(({ tick, draining }) => draining !== frames[tick - 1]!.draining)
    .map(({ tick, draining }) => [tick, draining ? "starts" : "stops"]);
const healths = ({ frames }: Recording, ticks: number[], robot = 0) =>
  ticks.map((tick) => frames[tick]!.robots[robot]!.health);
/** The seed's own battle between two robots that never fight. */
const peace = battle(["", ""], 4320, SEED);

describe("the drain", () => {
  it("starts after 360 ticks in which nobody fought", () => {
    expect(peace.frames[359]!.draining).toBe(false);
    expect(turns(peace)).toEqual([[360, "starts"]]);
  });

  it("takes 1 health from every robot every 12 ticks", () => {
    for (const robot of [0, 1])
      expect(healths(peace, [360, 371, 372, 383, 384, 396, 480], robot)).toEqual([100, 100, 99, 99, 98, 97, 90]);
  });

  it("is held off by shares of damage that come to 10, whatever rounding leaves when they are added up", () => {
    const shares = Array.from({ length: 100 }, () => 0.1);
    expect(shares.reduce((sum, share) => sum + share, 0)).toBeLessThan(10);
    const follow = startDrain(defaultRuleset);
    const ticks = Array.from({ length: 360 }, (_, i) => follow(shares[i] ?? 0));
    expect(ticks.at(-1)!.on).toBe(false);
  });

  it("is held off by 10 damage done to other robots within the last 360 ticks, and by no less", () => {
    // 5 damage a hit, by one robot or by both.
    expect(turns(battle([striking([200, 240]), ""], 700, SEED))).toEqual([[560, "starts"]]);
    expect(turns(battle([striking([200]), striking([240], back)], 700, SEED))).toEqual([[560, "starts"]]);
    expect(turns(battle([striking([200]), ""], 700, SEED))).toEqual([[360, "starts"]]);
    // Damage done in the very tick it would have started in counts.
    expect(turns(battle([striking([330, 360]), ""], 700, SEED))).toEqual([[690, "starts"]]);
    expect(turns(battle([striking([330, 361]), ""], 700, SEED))).toEqual([
      [360, "starts"],
      [361, "stops"],
      [690, "starts"],
    ]);
  });

  it("stops as soon as there has been enough fighting, and counts its 12 ticks afresh when it starts again", () => {
    const recording = battle([striking([380, 400]), ""], 800, SEED);
    expect(turns(recording)).toEqual([
      [360, "starts"],
      [400, "stops"],
      [740, "starts"],
    ]);
    // 3 lost before it stopped, and none until 12 ticks after it starts again.
    expect(healths(recording, [399, 400, 740, 751, 752])).toEqual([97, 97, 97, 97, 96]);
  });

  it("is not held off by damage that a shield stopped", () => {
    const recording = battle(
      [striking([200, 240]), `onTick(() => { if (battle.tick >= 100) raiseShield(${back}); });`],
      400,
      SEED,
    );
    expect(recording.frames[240]!.happened).toMatchObject([{ type: "shieldHit", damage: 5 }]);
    expect(turns(recording)).toEqual([[360, "starts"]]);
  });

  it("is not held off by damage a robot does to itself", () => {
    const recording = battle([onTicks({ 200: "layMine();" }), ""], 400, SEED);
    expect(recording.result.statistics[0]!.damageToSelf).toBe(35);
    expect(turns(recording)).toEqual([[360, "starts"]]);
  });
});

describe("a replenishment when the drain starts", () => {
  /** The ticks at whose end one lies out that did not at the end of the tick before, and the other way round. */
  const lying = ({ frames }: Recording) =>
    frames
      .slice(1)
      .filter(({ tick, replenishment }) => (replenishment === null) !== (frames[tick - 1]!.replenishment === null))
      .map(({ tick, replenishment }) => [tick, replenishment ? "comes" : "goes"]);

  it("vanishes, and none comes while it is on", () => {
    expect(lying(peace)).toEqual([
      [240, "comes"],
      [360, "goes"],
    ]);
    expect(peace.frames[360]!.happened).toEqual([]);
  });

  it("is followed by the next one 240 ticks after it stops", () => {
    const recording = battle([striking([380, 400]), ""], 700, SEED);
    expect(turns(recording).slice(0, 2)).toEqual([
      [360, "starts"],
      [400, "stops"],
    ]);
    expect(lying(recording).slice(2)).toEqual([[640, "comes"]]);
  });
});

describe("a battle that the drain ends", () => {
  it("is over once every survivor is down to 1 health, and none ever loses its last point", () => {
    // 99 points, one every 12 ticks from the 360th.
    expect(peace.result).toMatchObject({ ended: "drain", ticks: 360 + 99 * 12 });
    expect(peace.frames).toHaveLength(peace.result.ticks + 1);
    expect(healths(peace, [1547, 1548])).toEqual([2, 1]);
    expect(peace.frames.flatMap(({ happened }) => happened)).toEqual([]);
  });

  it("goes on while anyone has more than 1, without taking more from those who have not", () => {
    // Robot 2 is hit early, so it is down to 1 health 60 ticks before Robot 1.
    const recording = battle([striking([100]), ""], 4320, SEED);
    expect(healths(recording, [1487, 1488, 1500, 1548], 1)).toEqual([2, 1, 1, 1]);
    expect(healths(recording, [1488, 1548], 0)).toEqual([6, 1]);
    expect(recording.result).toMatchObject({ ended: "drain", ticks: 1548 });
  });

  it("ranks the survivors as at the time limit", () => {
    // Robot 2 dealt the damage. All have the same health by the end.
    const recording = battle(["", striking([100], back)], 4320, SEED);
    expect(recording.result.ranking).toEqual([
      { robot: 1, place: 1 },
      { robot: 0, place: 2 },
    ]);
    expect(peace.result.ranking.map(({ place }) => place)).toEqual([1, 1]);
  });

  it("is told apart from one that time ends, and from one that a destruction ends", () => {
    expect(battle(["", ""], 1547, SEED).result.ended).toBe("time-limit");
    // In the last tick there is, the drain still gets the credit.
    expect(battle(["", ""], 1548, SEED).result.ended).toBe("drain");
    // Robot 1 destroys itself with its own mine, in the very tick that Robot 2 is brought down to 1 health.
    const mined = battle([onTicks({ 1524: "layMine();" }), ""], 4320, SEED);
    expect(healths(mined, [1547, 1548], 0)).toEqual([2, 0]);
    expect(healths(mined, [1547, 1548], 1)).toEqual([2, 1]);
    expect(mined.result).toMatchObject({ ended: "last-robot-standing", ticks: 1548 });
  });
});

describe("the health a robot loses to the drain", () => {
  it("has a figure of its own, and is damage dealt or taken by nobody", () => {
    const { statistics } = battle([striking([100]), ""], 4320, SEED).result;
    expect(statistics[0]).toMatchObject({
      health: 1,
      lostToDrain: 99,
      damageDealt: 5,
      damageTaken: 0,
      damageToSelf: 0,
    });
    expect(statistics[1]).toMatchObject({
      health: 1,
      lostToDrain: 94,
      damageDealt: 0,
      damageTaken: 5,
      damageToSelf: 0,
    });
  });

  it("is not told of as a hit to its program", () => {
    const listening = `onHit((hit) => log(hit)); onShotLanded((shot) => log(shot));`;
    expect(logged(battle([listening, listening], 500, SEED))).toEqual([]);
  });
});

describe("what a program knows of the drain", () => {
  it("is whether it was on at the end of the tick before", () => {
    const watching = `let was = battle.draining; log(was);
      onTick(() => { if (battle.draining !== was) { was = battle.draining; log(was); } });`;
    const recording = battle([striking([380, 400]), watching], 500, SEED);
    expect(logged(recording, 1)).toEqual([
      [0, false],
      [361, true],
      [401, false],
    ]);
  });

  it("is the ruleset's numbers for it", () => {
    expect(
      inSetup(
        `rules.drainWindow === 360 && rules.drainLeastDamage === 10 && rules.drainInterval === 12 && rules.drainHealth === 1`,
      ),
    ).toBe(true);
  });
});
