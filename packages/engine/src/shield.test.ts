import { describe, expect, it } from "vitest";
import { angleBetween, normaliseHeading } from "./angles.ts";
import type { Recording } from "./battle.ts";
import { headingOf } from "./maths.ts";
import { battle, drive, inSetup, pointRadar } from "./testing.ts";

/** Does something on each of the given ticks. */
const onTicks = (doing: Record<number, string>) =>
  `onTick(() => { ${Object.entries(doing)
    .map(([tick, what]) => `if (battle.tick === ${tick}) { ${what} }`)
    .join(" ")} });`;
const upOn = (states: { shieldHeading: number | null }[]) =>
  states.flatMap(({ shieldHeading }, tick) => (shieldHeading === null ? [] : [tick]));

describe("a robot's energy", () => {
  it("starts full at 100 and goes no higher", () => {
    expect(drive(3, "").map(({ energy }) => energy)).toEqual([100, 100, 100, 100]);
  });

  it("pays 0.5 a tick for a raised shield, and refills by 0.2 a tick once it is down", () => {
    const states = drive(8, onTicks({ 2: "raiseShield(90);", 5: "lowerShield();" }));
    expect(states.map(({ energy }) => energy)).toEqual([100, 100, 99.5, 99, 98.5, 98.7, 98.9, 99.1, 99.3]);
  });
});

describe("a robot's shield", () => {
  it("goes up at once along any heading, and stays up until it is lowered", () => {
    const states = drive(8, onTicks({ 2: "raiseShield(-90);", 6: "lowerShield();" }));
    expect(states.map(({ shieldHeading }) => shieldHeading)).toEqual([
      null,
      null,
      270,
      270,
      270,
      270,
      null,
      null,
      null,
    ]);
  });

  it("turns by 12° a tick, the shorter way round, when it is raised along another heading, whatever the body and turret do", () => {
    const states = drive(6, onTicks({ 1: "raiseShield(10); turnBy(90); aimBy(-90);", 2: "raiseShield(340);" }));
    expect(states.map(({ shieldHeading }) => shieldHeading)).toEqual([null, 10, 358, 346, 340, 340, 340]);
  });

  it("cannot be raised for 10 ticks once lowered, the tick it is lowered in being the first", () => {
    const states = drive(20, `onTick(() => { if (battle.tick === 5) lowerShield(); else raiseShield(0); });`);
    expect(upOn(states)).toEqual([1, 2, 3, 4, 15, 16, 17, 18, 19, 20]);
    expect(states.slice(4, 15).map(({ shieldWait }) => shieldWait)).toEqual([0, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  });

  it("drops when its energy runs out, and then cannot be raised for 10 ticks nor with less than 10 energy", () => {
    // 100 energy lasts 200 ticks. It then takes 50 ticks to refill as far as 10.
    const { frames } = battle(["onTick(() => { raiseShield(45); });"], 260);
    const states = frames.map((frame) => frame.robots[0]!);
    expect(states[199]).toMatchObject({ energy: 0.5, shieldHeading: 45 });
    expect(states[200]).toMatchObject({ energy: 0, shieldHeading: null, shieldWait: 10 });
    expect(states[210]).toMatchObject({ energy: 2, shieldWait: 0 });
    expect(states[250]).toMatchObject({ energy: 10, shieldHeading: null });
    expect(states[251]).toMatchObject({ energy: 9.5, shieldHeading: 45 });
    const ran = frames.flatMap(({ tick, happened }) => happened.map((happening) => ({ tick, ...happening })));
    expect(ran).toEqual([{ tick: 200, type: "shieldOut", robot: 0, heading: 45 }]);
  });

  it("comes down when its robot's program is shut down", () => {
    const states = drive(4, `onTick(() => { raiseShield(0); if (battle.tick === 3) new Float64Array(4000000); });`);
    expect(upOn(states)).toEqual([1, 2]);
  });
});

// With seed 3 two robots start 240 apart. A gun round fired on one tick strikes on the tenth after it, a missile on the 27th.
const SEED = 3;
const [shooterAt, targetAt] = battle(["", ""], 0, SEED).header.robots;
/** The heading from the shooter to its target. */
const aim = normaliseHeading(headingOf(targetAt!.x - shooterAt!.x, targetAt!.y - shooterAt!.y));
/** The heading from the target back to the shooter. */
const back = normaliseHeading(aim + 180);
/** Aims from the start, and fires on the given ticks. */
const shooter = (shots: Record<number, "gun" | "missile">, heading = aim) =>
  `const shots = ${JSON.stringify(shots)};
  onTick(() => { aimTo(${heading}); if (shots[battle.tick]) fire(shots[battle.tick]); });`;
const holding = (heading: number) => `onTick(() => { raiseShield(${heading}); });`;
const landings = (recording: Recording) =>
  recording.frames.flatMap(({ tick, happened }) =>
    happened.flatMap((happening) =>
      happening.type === "hit" || happening.type === "shieldHit" ? [{ tick, ...happening }] : [],
    ),
  );
const logged = (recording: Recording, robot: number) =>
  recording.private[robot]!.log.map((entry) => [entry.tick, ...("values" in entry ? entry.values : [entry.message])]);

describe("what a shield stops", () => {
  it("is a shot from its side, which costs 1 energy for each point of damage and does none", () => {
    const recording = battle([shooter({ 20: "gun", 25: "missile" }), holding(back)], 60, SEED);
    const target = recording.frames.map((frame) => frame.robots[1]!);
    expect(landings(recording)).toMatchObject([
      { tick: 30, type: "shieldHit", robot: 1, by: 0, weapon: "gun", damage: 5 },
      { tick: 52, type: "shieldHit", robot: 1, by: 0, weapon: "missile", damage: 25 },
    ]);
    expect(target.at(-1)!.health).toBe(100);
    expect(target[30]!.energy).toBe(target[29]!.energy - 5.5);
    expect(target[52]!.energy).toBe(target[51]!.energy - 25.5);
  });

  it("is not a shot from the other side", () => {
    const recording = battle([shooter({ 20: "gun", 25: "missile" }), holding(aim)], 60, SEED);
    expect(landings(recording).map(({ type, damage }) => [type, damage])).toEqual([
      ["hit", 5],
      ["hit", 25],
    ]);
  });

  it.each(["gun", "missile"] as const)(
    "is judged by where a shot strikes the body, not by where it was fired from: %s",
    (weapon) => {
      // Aimed 4° wide, it strikes well round to one side of the target, further from `back` than a shot's own path is.
      const wide = shooter({ 20: weapon }, aim + 4);
      const [struck] = landings(battle([wide, ""], 60, SEED));
      const side = normaliseHeading(headingOf(struck!.x - targetAt!.x, struck!.y - targetAt!.y));
      expect(Math.abs(angleBetween(back, side))).toBeGreaterThan(45);
      const landsAs = (heading: number) => landings(battle([wide, holding(heading)], 60, SEED))[0]!.type;
      // Exactly half the robot is covered: a quarter turn either way from the shield's heading, and no more.
      for (const edge of [-1, 1]) {
        expect(landsAs(side + edge * 89.9)).toBe("shieldHit");
        expect(landsAs(side + edge * 90.1)).toBe("hit");
      }
    },
  );

  it("starts with the tick it is raised in, and ends with the one before it is lowered", () => {
    const landsAs = (program: string) => landings(battle([shooter({ 20: "gun" }), program], 40, SEED))[0]!;
    expect(landsAs(onTicks({ 30: `raiseShield(${back});` }))).toMatchObject({ tick: 30, type: "shieldHit" });
    expect(landsAs(onTicks({ 5: `raiseShield(${back});`, 30: "lowerShield();" }))).toMatchObject({
      tick: 30,
      type: "hit",
    });
  });

  it("is every hit from its side in the tick that empties it, in full, and nothing after", () => {
    // Raised from tick 1, it has 5 energy left after tick 190. Both a missile and a gun round land in tick 191.
    const recording = battle(
      [
        shooter({ 164: "missile", 181: "gun", 201: "gun" }),
        `onTick(() => { if (battle.tick < 192) raiseShield(${back}); });`,
      ],
      215,
      SEED,
    );
    expect(landings(recording).map(({ tick, type, weapon, damage }) => [tick, type, weapon, damage])).toEqual([
      [191, "shieldHit", "missile", 25],
      [191, "shieldHit", "gun", 5],
      [211, "hit", "gun", 5],
    ]);
    const { robots, happened } = recording.frames[191]!;
    expect(robots[1]).toMatchObject({ health: 100, energy: 0, shieldHeading: null, shieldWait: 10 });
    expect(happened.at(-1)).toMatchObject({ type: "shieldOut", robot: 1 });
  });

  it("is not damage dealt or taken, nor a shot that hit: the shield's own statistics count it", () => {
    const recording = battle([shooter({ 20: "gun", 25: "missile" }), holding(back)], 60, SEED);
    const [shot, stopped] = recording.result.statistics;
    expect(shot).toMatchObject({
      damageDealt: 0,
      gun: { fired: 1, hit: 0, damage: 0 },
      missile: { fired: 1, hit: 0, damage: 0 },
      shield: { hits: 0, damage: 0 },
    });
    expect(stopped).toMatchObject({ damageTaken: 0, shield: { hits: 2, damage: 30 } });
  });

  it("is told to its program by the shield-hit event, and to nobody by the hit and shot-landed events", () => {
    const listening = `onHit(() => log("hit")); onShotLanded(() => log("landed")); onShieldHit((hit) => log(hit));`;
    const recording = battle([listening + shooter({ 20: "gun", 25: "missile" }), listening + holding(back)], 60, SEED);
    expect(logged(recording, 0)).toEqual([]);
    expect(logged(recording, 1)).toEqual([
      [31, { weapon: "gun", damage: 5, bearing: expect.closeTo(back, 6) }],
      [53, { weapon: "missile", damage: 25, bearing: expect.closeTo(back, 6) }],
    ]);
  });
});

describe("a robot whose shield is up", () => {
  it("cannot fire, and its weapons do not reload", () => {
    const recording = battle(
      [
        onTicks({
          1: 'fire("gun"); fire("missile");',
          5: "raiseShield(0);",
          7: 'log(fire("gun").reason, fire("missile").reason);',
          9: "lowerShield();",
        }),
      ],
      10,
    );
    expect(logged(recording, 0)).toEqual([[7, "shield-up", "shield-up"]]);
    const states = recording.frames.map((frame) => frame.robots[0]!);
    expect(states.map(({ gunReload }) => gunReload)).toEqual([0, 19, 18, 17, 16, 16, 16, 16, 16, 15, 14]);
    expect(states.map(({ missileReload }) => missileReload)).toEqual([
      0, 119, 118, 117, 116, 116, 116, 116, 116, 115, 114,
    ]);
  });

  it("can fire in the tick it lowers it", () => {
    const { frames } = battle([onTicks({ 2: "raiseShield(0);", 4: 'lowerShield(); fire("gun");' })], 4);
    expect(frames[4]!.happened).toMatchObject([{ type: "shot", weapon: "gun" }]);
    expect(frames[4]!.robots[0]!.shieldHeading).toBeNull();
  });

  it("is seen by a scan to have it up, as things stood when the tick began, but not which way it points", () => {
    const looking = `onTick(() => { ${pointRadar(aim)} if (battle.tick < 7) return; const { robots } = scan(${aim}, 20); log(robots[0].shieldUp, Object.keys(robots[0]).sort()); });`;
    const recording = battle([looking, onTicks({ 8: "raiseShield(0);", 10: "lowerShield();" })], 11, SEED);
    const parts = ["bearing", "distance", "name", "shieldUp"];
    expect(logged(recording, 0)).toEqual([7, 8, 9, 10, 11].map((tick) => [tick, tick === 9 || tick === 10, parts]));
  });
});

describe("asking for a shield", () => {
  const reasons = (program: string, ticks: number) => logged(battle([program], ticks), 0);

  it("answers ok, and why not when it cannot be raised", () => {
    expect(reasons(`onTick(() => { log(raiseShield(400)); });`, 1)).toEqual([
      [1, { ok: true, reason: "", clamped: false }],
    ]);
    expect(reasons(`onTick(() => { log(lowerShield()); });`, 1)).toEqual([
      [1, { ok: true, reason: "", clamped: false }],
    ]);
    expect(
      reasons(
        `onTick(() => { log(raiseShield().reason, raiseShield("up").reason, raiseShield(NaN).reason, raiseShield(Infinity).reason); });`,
        1,
      ),
    ).toEqual([[1, "bad-value", "bad-value", "bad-value", "bad-value"]]);
    expect(inSetup(`raiseShield(0).reason === "in-setup" && lowerShield().reason === "in-setup"`)).toBe(true);
  });

  it("is refused with firing in a tick that has already fired, and firing with shield-up in a tick that has raised it", () => {
    expect(reasons(`onTick(() => { fire("gun"); log(raiseShield(0).reason); });`, 1)).toEqual([[1, "firing"]]);
    expect(reasons(`onTick(() => { raiseShield(0); log(fire("gun").reason); });`, 1)).toEqual([[1, "shield-up"]]);
    // Lowered, fired and asked for again: it has fired.
    expect(
      reasons(onTicks({ 1: "raiseShield(0);", 3: 'lowerShield(); fire("gun"); log(raiseShield(0).reason);' }), 3),
    ).toEqual([[3, "firing"]]);
  });

  it("is refused with shield-waiting during the wait, and then with no-energy while there is less than 10", () => {
    const heard = reasons(
      `let last = ""; onTick(() => { const { reason } = raiseShield(0); if (reason !== last) log(reason, robot.energy); last = reason; });`,
      251,
    );
    expect(heard).toEqual([
      [201, "shield-waiting", 0],
      [211, "no-energy", 2],
      [251, "", 10],
    ]);
  });

  it("goes by what was asked for last in a tick, so lowering it and raising it again only turns it", () => {
    const states = drive(
      4,
      onTicks({ 1: "raiseShield(0);", 2: "lowerShield(); raiseShield(90);", 3: "raiseShield(180); lowerShield();" }),
    );
    expect(states.map(({ shieldHeading }) => shieldHeading)).toEqual([null, 0, 12, null, null]);
  });
});

describe("a program's readings", () => {
  it("give its energy and its shield as they stood at the end of the tick before", () => {
    const program = `log(robot.energy, robot.shield); ${onTicks({ 1: "raiseShield(30);", 2: "log(robot.energy, robot.shield); lowerShield();", 3: "log(robot.energy, robot.shield);" })}`;
    expect(logged(battle([program], 3), 0)).toEqual([
      [0, 100, { up: false, heading: 0, waitTicks: 0 }],
      [2, 99.5, { up: true, heading: 30, waitTicks: 0 }],
      [3, 99.7, { up: false, heading: 0, waitTicks: 9 }],
    ]);
  });

  it("give the ruleset's numbers for them", () => {
    const names = [
      "startEnergy",
      "energyRefill",
      "shieldUpkeep",
      "shieldHitCost",
      "shieldLeastEnergy",
      "shieldTurnRate",
      "shieldWait",
    ];
    const recording = battle([`log(${names.map((name) => `rules.${name}`).join(", ")});`], 0);
    expect(logged(recording, 0)).toEqual([[0, 100, 0.2, 0.5, 1, 10, 12, 10]]);
  });
});
