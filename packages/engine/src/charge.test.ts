import { describe, expect, it } from "vitest";
import { angleBetween } from "./angles.ts";
import { openField } from "./arena.ts";
import type { Recording } from "./battle.ts";
import { distanceToObstacle } from "./radar.ts";
import { anySpots, battle, drive, inSetup } from "./testing.ts";

/** Does something on each of the given ticks. */
const onTicks = (doing: Record<number, string>) =>
  `onTick(() => { ${Object.entries(doing)
    .map(([tick, what]) => `if (battle.tick === ${tick}) { ${what} }`)
    .join(" ")} });`;
const logged = (recording: Recording, robot = 0) =>
  recording.private[robot]!.log.map((entry) => [entry.tick, ...("values" in entry ? entry.values : [entry.message])]);

/** A robot starts with this seed facing open floor for longer than two charges in a row and braking after them, which take 576. */
const SEED = [...Array(500).keys()].find((seed) => {
  const start = battle([""], 0, seed).header.robots[0]!;
  return distanceToObstacle(openField, start, start.heading) > 600;
})!;

describe("a charge", () => {
  it("lasts 24 ticks, gaining 1 speed a tick up to 12, and then the robot brakes as usual", () => {
    const charging = drive(80, onTicks({ 41: "charge();" }), SEED).slice(41);
    const gaining = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    expect(charging.slice(0, 24).map(({ speed }) => speed)).toEqual([...gaining, ...Array<number>(13).fill(12)]);
    expect(charging.slice(24, 37).map(({ speed }) => speed)).toEqual([11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 0]);
    expect(charging.slice(0, 26).map(({ chargeTicks }) => chargeTicks)).toEqual([
      ...Array.from({ length: 24 }, (_, i) => 23 - i),
      0,
      0,
    ]);
  });

  it("gains its speed from however fast the robot was going, forwards or in reverse", () => {
    // Asked for as soon as it has got there, before it can back into anything.
    const from = (speed: number, tick: number) =>
      drive(tick + 4, onTicks({ 1: `setSpeed(${speed});`, [tick]: "charge();" }), SEED)
        .slice(tick - 1)
        .map((state) => state.speed);
    expect(from(6, 13)).toEqual([6, 7, 8, 9, 10, 11]);
    expect(from(-3, 7)).toEqual([-3, -2, -1, 0, 1, 2]);
  });

  it("costs 40 energy up front, which refills while it lasts", () => {
    const states = drive(4, onTicks({ 2: "charge();" }), SEED);
    expect(states.map(({ energy }) => energy)).toEqual([100, 100, 60.2, 60.4, 60.6]);
  });

  it("goes the way the body faces and cannot be steered, slowed or stopped: what is asked for waits until it ends", () => {
    const asked = "turnTo(robot.heading + 90); setSpeed(-3); aimBy(30);";
    const states = drive(70, onTicks({ 41: `turnBy(50); charge(); ${asked}`, 45: asked }), SEED);
    const { heading } = states[40]!;
    for (const state of states.slice(41, 65)) expect(state.heading).toBe(heading);
    expect(states[64]).toMatchObject({ speed: 12, chargeTicks: 0 });
    expect(angleBetween(heading, states[65]!.heading)).toBeCloseTo(6, 6);
    expect(states[65]!.speed).toBe(11);
    // The turret is not held.
    expect(angleBetween(states[40]!.turretHeading, states[45]!.turretHeading)).toBeGreaterThan(30);
  });

  it("is told of in the recording when it begins, and at no other time", () => {
    const { frames } = battle([onTicks({ 5: "charge();", 10: "charge();" })], 40, SEED);
    const told = frames.flatMap(({ tick, happened }) => happened.map((happening) => ({ tick, ...happening })));
    expect(told).toEqual([{ tick: 5, type: "charge", robot: 0 }]);
  });

  it("leaves the robot free to fire", () => {
    const { frames } = battle([onTicks({ 5: 'charge(); fire("gun");', 9: 'fire("missile");' })], 10, SEED);
    expect(frames[5]!.happened).toMatchObject([{ type: "charge" }, { type: "shot", weapon: "gun" }]);
    expect(frames[9]!.happened).toMatchObject([{ type: "shot", weapon: "missile" }]);
  });

  it("lowers the shield, which cannot be raised until it has ended", () => {
    const program = `let last; onTick(() => {
      if (battle.tick === 3) { raiseShield(20); log(charge().ok); }
      const { reason } = raiseShield(0);
      if (reason !== last) log(reason);
      last = reason;
    });`;
    const recording = battle([program], 30, SEED);
    expect(logged(recording)).toEqual([
      [1, ""],
      [3, true],
      [3, "charging"],
      [27, ""],
    ]);
    const up = recording.frames.flatMap(({ tick, robots }) => (robots[0]!.shieldHeading === null ? [] : [tick]));
    expect(up).toEqual([1, 2, 27, 28, 29, 30]);
  });

  it("ends at the boundary or a wall with the robot stopped, and its energy is lost", () => {
    const slab = anySpots({
      name: "Slab",
      width: 1000,
      height: 1000,
      walls: [{ x: 700, y: 0, width: 300, height: 1000 }],
    });
    for (const [arena, stopsAt] of [
      [openField, 980],
      [slab, 680],
    ] as const) {
      // Close enough that it arrives in the middle of a charge.
      const program = `let begun = false; onTick(() => {
        turnTo(90);
        setSpeed(robot.heading === 90 && robot.x < ${stopsAt - 100} ? 6 : 0);
        if (!begun && robot.heading === 90 && robot.x > ${stopsAt - 100}) begun = charge().ok;
      });`;
      const { frames } = battle([program], 400, 1, arena);
      const states = frames.map((frame) => frame.robots[0]!);
      const began = states.findIndex(({ chargeTicks }) => chargeTicks > 0);
      const ended = states.findIndex(({ chargeTicks }, tick) => tick > began && chargeTicks === 0);
      expect(ended - began).toBeLessThan(23);
      expect(states[ended - 1]!.speed).toBeGreaterThan(8);
      expect(states[ended]).toMatchObject({ speed: 0, health: 100 });
      expect(states[ended]!.x).toBeCloseTo(stopsAt, 5);
      expect(states[ended]!.energy).toBeLessThan(70);
      expect(frames[ended]!.happened).toMatchObject([{ type: "collision" }]);
    }
  });

  it("does not outlast its robot's program being shut down by more than its own length", () => {
    const states = drive(60, onTicks({ 5: "charge();", 8: "new Float64Array(4000000);" }), SEED);
    expect(states[28]).toMatchObject({ speed: 12, chargeTicks: 0 });
    expect(states[40]!.speed).toBe(0);
  });
});

describe("asking to charge", () => {
  it("answers ok, and why not during setup, during a charge or with less than 40 energy", () => {
    expect(inSetup(`charge().reason === "in-setup"`)).toBe(true);
    const program = `let last; onTick(() => {
      const { ok, reason } = charge();
      if (reason !== last) log(ok, reason, robot.energy);
      last = reason;
      if (battle.tick === 1) log(charge().reason);
    });`;
    // Two charges leave 100 - 80 + 48 × 0.2 = 29.6 energy, which takes 52 more ticks to come back to 40.
    expect(logged(battle([program], 102, SEED))).toEqual([
      [1, true, "", 100],
      [1, "charging"],
      [2, false, "charging", 60.2],
      [25, true, "", 64.8],
      [26, false, "charging", 25],
      [49, false, "no-energy", 29.6],
      [101, true, "", 40],
      [102, false, "charging", 0.2],
    ]);
  });

  it("can be told from the reading of how much of it is left", () => {
    const program = `log(robot.chargeTicks); ${onTicks({ 1: "charge();", 2: "log(robot.chargeTicks);", 24: "log(robot.chargeTicks);", 25: "log(robot.chargeTicks);" })}`;
    expect(logged(battle([program], 25, SEED))).toEqual([
      [0, 0],
      [2, 23],
      [24, 1],
      [25, 0],
    ]);
  });

  it("is something a program can work out from the ruleset's numbers", () => {
    const names = [
      "chargeCost",
      "chargeTicks",
      "chargeSpeed",
      "chargeAcceleration",
      "rammingDamage",
      "rammingDamageToSelf",
    ];
    const recording = battle([`log(${names.map((name) => `rules.${name}`).join(", ")});`], 0);
    expect(logged(recording)).toEqual([[0, 40, 24, 12, 1, 2, 1.25]]);
  });
});
