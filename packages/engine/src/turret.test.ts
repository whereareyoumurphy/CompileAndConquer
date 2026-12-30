import { describe, expect, it } from "vitest";
import { angleBetween } from "./angles.ts";
import { battle, drive, inSetup, inTick } from "./testing.ts";

const turrets = (states: { turretHeading: number }[], from: number, to: number) =>
  states.slice(from, to + 1).map((s) => Math.round(s.turretHeading * 1000) / 1000);

// Aiming at a heading takes at most 15 ticks (180° at 12° per tick), so every
// test below first spends 15 ticks bringing the turret to a known heading.
const AIMED = 15;

describe("the turret", () => {
  it("starts aligned with the body", () => {
    const { frames } = battle(["", "", ""], 0, 3);
    for (const robot of frames[0]!.robots) expect(robot.turretHeading).toBe(robot.heading);
  });

  it("turns to a heading at 12° per tick, then holds it", () => {
    const states = drive(AIMED + 9, `onTick(() => { aimTo(battle.tick <= ${AIMED} ? 0 : 90); });`);
    expect(states[AIMED]!.turretHeading).toBe(0);
    expect(turrets(states, AIMED + 1, AIMED + 9)).toEqual([12, 24, 36, 48, 60, 72, 84, 90, 90]);
  });

  it("takes the shortest way round, through north if need be", () => {
    const states = drive(AIMED + 4, `onTick(() => { aimTo(battle.tick <= ${AIMED} ? 10 : 330); });`);
    expect(turrets(states, AIMED, AIMED + 4)).toEqual([10, 358, 346, 334, 330]);
  });

  it("keeps turning on later ticks once asked: an aim is a standing order", () => {
    const states = drive(
      AIMED + 4,
      `onTick(() => { if (battle.tick <= ${AIMED}) aimTo(0); if (battle.tick === ${AIMED + 1}) aimTo(40); });`,
    );
    expect(turrets(states, AIMED + 1, AIMED + 4)).toEqual([12, 24, 36, 40]);
  });

  it("swings by an angle from where it points, fixed when asked", () => {
    // Asked once for 30° anticlockwise from north: it ends at 330, not 30° beyond wherever it has got to.
    const states = drive(
      AIMED + 4,
      `onTick(() => { if (battle.tick <= ${AIMED}) aimTo(0); if (battle.tick === ${AIMED + 1}) aimBy(-30); });`,
    );
    expect(turrets(states, AIMED + 1, AIMED + 4)).toEqual([348, 336, 330, 330]);
    // Asked every tick, it never gets there: each request starts from where the turret then points.
    const chasing = drive(AIMED + 3, `onTick(() => { if (battle.tick <= ${AIMED}) aimTo(0); else aimBy(30); });`);
    expect(turrets(chasing, AIMED + 1, AIMED + 3)).toEqual([12, 24, 36]);
  });

  it("is independent of the body: each keeps its own compass heading", () => {
    // The body turns to face south while the turret holds north, then the turret swings while the body holds.
    const states = drive(
      60,
      `onTick(() => { turnTo(battle.tick <= 30 ? 0 : 180); aimTo(battle.tick <= 50 ? 0 : 90); });`,
    );
    for (const s of states.slice(AIMED, 51)) expect(s.turretHeading).toBe(0);
    expect(states[45]!.heading).toBeCloseTo(90, 9);
    expect(states[60]!.heading).toBe(180);
    expect(turrets(states, 51, 53)).toEqual([12, 24, 36]);
    expect(states[53]!.heading).toBeCloseTo(138, 9);
  });

  it("is reported to the program as robot.turretHeading, as it stood at the end of the previous tick", () => {
    const { heading } = battle([""], 0).header.robots[0]!;
    expect(inTick(`robot.turretHeading === ${heading}`)).toBe(true);
    expect(inSetup(`robot.turretHeading === ${heading}`)).toBe(true);
    // Swings 12° at a time until it reads 24° of travel, then stops asking.
    const states = drive(
      6,
      `const from = robot.turretHeading; onTick(() => { if (angle(from, robot.turretHeading) < 24) aimBy(12); });
      const angle = (a, b) => (((b - a) % 360) + 360) % 360;`,
    );
    const travelled = states.map(
      (s) => Math.round(angleBetween(states[0]!.turretHeading, s.turretHeading) * 1e6) / 1e6,
    );
    expect(travelled).toEqual([0, 12, 24, 24, 24, 24, 24]);
  });

  it("stops where it is when its program is shut down", () => {
    const states = drive(6, `onTick(() => { aimBy(170); if (battle.tick === 3) new Float64Array(4000000); });`);
    expect(states[2]!.turretHeading).not.toBe(states[1]!.turretHeading);
    for (const s of states.slice(3)) expect(s.turretHeading).toBe(states[2]!.turretHeading);
  });
});

describe("an aim's reply", () => {
  const reply = (call: string, ok: boolean, reason: string, clamped: boolean) =>
    `(() => { const r = ${call}; return r.ok === ${ok} && r.reason === "${reason}" && r.clamped === ${clamped}; })()`;

  it("is ok for any heading, however far round", () => {
    for (const call of [`aimTo(90)`, `aimTo(725)`, `aimTo(-10)`, `aimBy(-400)`, `aimBy(0)`]) {
      expect(inTick(reply(call, true, "", false)), call).toBe(true);
    }
  });

  it("refuses a meaningless value with bad-value and leaves the earlier aim standing", () => {
    for (const call of [`aimTo(NaN)`, `aimTo(Infinity)`, `aimBy("90")`, `aimBy(-Infinity)`, `aimTo()`, `aimBy(null)`]) {
      expect(inTick(reply(call, false, "bad-value", false)), call).toBe(true);
    }
    const [start, next] = drive(1, `onTick(() => { aimBy(5); aimBy(NaN); aimTo("north"); });`);
    expect(angleBetween(start!.turretHeading, next!.turretHeading)).toBeCloseTo(5, 9);
  });

  it("is a refusal during setup", () => {
    for (const call of [`aimTo(90)`, `aimBy(5)`])
      expect(inSetup(reply(call, false, "in-setup", false)), call).toBe(true);
    const states = drive(3, `aimBy(90);`);
    expect(states[3]).toEqual(states[0]);
  });
});
