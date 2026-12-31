import { describe, expect, it } from "vitest";
import { battle, drive, inSetup, inTick } from "./testing.ts";

const reply = (call: string, ok: boolean, reason: string, clamped = false) =>
  `(() => { const r = ${call}; return r.ok === ${ok} && r.reason === "${reason}" && r.clamped === ${clamped}; })()`;

describe("a robot's weapons", () => {
  it("start full: 100 health, 100 gun shots and 8 missiles, both loaded", () => {
    expect(inTick(`robot.health === 100`)).toBe(true);
    expect(inTick(`robot.gun.ammo === 100 && robot.gun.reloadTicks === 0 && robot.gun.ready === true`)).toBe(true);
    expect(inTick(`robot.missile.ammo === 8 && robot.missile.reloadTicks === 0 && robot.missile.ready === true`)).toBe(
      true,
    );
    expect(inSetup(`robot.health === 100 && robot.gun.ready && robot.missile.ammo === 8`)).toBe(true);
    expect(drive(0, ``)[0]).toMatchObject({ health: 100, gunAmmo: 100, missileAmmo: 8 });
  });

  it("are described by the ruleset's numbers", () => {
    expect(
      inTick(`rules.startHealth === 100 && rules.gunSpeed === 20 && rules.gunDamage === 5 && rules.gunReload === 20 && rules.gunAmmo === 100 &&
        rules.missileSpeed === 8 && rules.missileDamage === 25 && rules.missileReload === 120 && rules.missileAmmo === 8 && rules.blastRadius === 40`),
    ).toBe(true);
  });
});

describe("firing", () => {
  it("sends a shot from the robot's centre along its turret's heading: 20 units a tick for the gun", () => {
    const { frames } = battle([`onTick(() => { if (battle.tick === 1) fire("gun"); });`], 3);
    const { x, y, turretHeading } = frames[1]!.robots[0]!;
    const radians = (turretHeading * Math.PI) / 180;
    expect(frames[0]!.projectiles).toEqual([]);
    for (const tick of [1, 2, 3]) {
      expect(frames[tick]!.projectiles).toHaveLength(1);
      const shot = frames[tick]!.projectiles[0]!;
      expect(shot).toMatchObject({ weapon: "gun", owner: 0, heading: turretHeading });
      expect(shot.x).toBeCloseTo(x + Math.sin(radians) * 20 * tick, 9);
      expect(shot.y).toBeCloseTo(y + Math.cos(radians) * 20 * tick, 9);
    }
  });

  it("sends a missile at 8 units a tick", () => {
    const { frames } = battle([`onTick(() => { if (battle.tick === 1) fire("missile"); });`], 2);
    const { x, y } = frames[1]!.robots[0]!;
    const shot = frames[2]!.projectiles[0]!;
    expect(shot.weapon).toBe("missile");
    expect(Math.hypot(shot.x - x, shot.y - y)).toBeCloseTo(16, 9);
  });

  it("leaves along the turret's heading after this tick's swing, from where the robot has moved to", () => {
    // Under way and swinging the turret, it fires on tick 20: the shot starts from the end-of-tick position and heading.
    const { frames } = battle([`onTick(() => { setSpeed(3); aimBy(12); if (battle.tick === 20) fire("gun"); });`], 20);
    const after = frames[20]!.robots[0]!;
    const shot = frames[20]!.projectiles[0]!;
    expect(shot.heading).toBe(after.turretHeading);
    expect(Math.hypot(shot.x - after.x, shot.y - after.y)).toBeCloseTo(20, 9);
    expect(frames[19]!.robots[0]!.turretHeading).not.toBe(after.turretHeading);
  });

  it("answers ok, uses one round and is listed in what happened that tick", () => {
    expect(inTick(reply(`fire("gun")`, true, ""))).toBe(true);
    expect(inTick(reply(`fire("missile")`, true, ""))).toBe(true);
    const { frames } = battle([`onTick(() => { if (battle.tick === 2) { fire("gun"); fire("missile"); } });`], 2);
    expect(frames[1]!.robots[0]).toMatchObject({ gunAmmo: 100, missileAmmo: 8 });
    expect(frames[2]!.robots[0]).toMatchObject({ gunAmmo: 99, missileAmmo: 7 });
    const [gun, missile] = frames[2]!.projectiles;
    expect(frames[1]!.happened).toEqual([]);
    expect(frames[2]!.happened).toEqual([
      { type: "shot", robot: 0, weapon: "gun", projectile: gun!.id },
      { type: "shot", robot: 0, weapon: "missile", projectile: missile!.id },
    ]);
    expect(gun!.id).not.toBe(missile!.id);
  });

  it("takes 20 ticks to reload the gun and 120 the missile, counted down in the readings", () => {
    // Fires whenever it can; notes each reload reading by never doing anything else.
    const always = battle([`onTick(() => { fire("gun"); fire("missile"); });`], 245).frames;
    const firedOn = (weapon: string) =>
      always.filter((f) => f.happened.some((h) => h.type === "shot" && h.weapon === weapon)).map((f) => f.tick);
    expect(firedOn("gun")).toEqual([1, 21, 41, 61, 81, 101, 121, 141, 161, 181, 201, 221, 241]);
    expect(firedOn("missile")).toEqual([1, 121, 241]);
    // The tick after firing the reading is 19, and it reaches 0 on the tick the gun can fire again.
    const program = (expression: string) =>
      `onTick(() => { if (battle.tick === 1) fire("gun"); if (battle.tick > 1 && (${expression})) aimBy(5); });`;
    const saysOn = (tick: number, expression: string) => {
      const frames = battle([program(`battle.tick === ${tick} && ${expression}`)], tick).frames;
      return frames[tick]!.robots[0]!.turretHeading !== frames[tick - 1]!.robots[0]!.turretHeading;
    };
    expect(saysOn(2, `robot.gun.reloadTicks === 19 && robot.gun.ready === false && robot.gun.ammo === 99`)).toBe(true);
    expect(saysOn(20, `robot.gun.reloadTicks === 1 && !robot.gun.ready`)).toBe(true);
    expect(saysOn(21, `robot.gun.reloadTicks === 0 && robot.gun.ready`)).toBe(true);
  });

  it("is refused with reloading while the weapon reloads, and for a second shot in the same tick", () => {
    expect(inTick(`(() => { fire("gun"); const r = fire("gun"); return !r.ok && r.reason === "reloading"; })()`)).toBe(
      true,
    );
    const { frames } = battle(
      [
        `onTick(() => { if (battle.tick === 1) fire("gun"); if (battle.tick === 5 && ${reply(`fire("gun")`, false, "reloading")}) aimBy(5); });`,
      ],
      5,
    );
    expect(frames[5]!.robots[0]!.turretHeading).not.toBe(frames[4]!.robots[0]!.turretHeading);
    expect(frames[5]!.projectiles).toHaveLength(1);
    // One weapon reloading does not hold up the other.
    expect(inTick(`(() => { fire("gun"); return fire("missile").ok; })()`)).toBe(true);
  });

  it("is refused with no-ammo once the rounds are gone", () => {
    // Eight missiles take 841 ticks to fire. From then on the answer is no-ammo, loaded or not.
    const { frames } = battle(
      [
        `onTick(() => { const r = fire("missile"); if (!r.ok && r.reason === "no-ammo" && robot.missile.ammo === 0 && !robot.missile.ready) aimBy(5); });`,
      ],
      900,
    );
    expect(frames.filter((f) => f.happened.some((h) => h.type === "shot")).map((f) => f.tick)).toEqual([
      1, 121, 241, 361, 481, 601, 721, 841,
    ]);
    expect(frames[841]!.robots[0]!.missileAmmo).toBe(0);
    const swung = (tick: number) =>
      frames[tick]!.robots[0]!.turretHeading !== frames[tick - 1]!.robots[0]!.turretHeading;
    expect(swung(841)).toBe(false);
    expect(swung(842)).toBe(true);
    expect(swung(900)).toBe(true);
  });

  it("is refused with bad-value for anything but the two weapons", () => {
    for (const call of [`fire()`, `fire("laser")`, `fire("GUN")`, `fire(1)`, `fire(null)`, `fire({})`]) {
      expect(inTick(reply(call, false, "bad-value")), call).toBe(true);
    }
    expect(drive(1, `onTick(() => { fire("laser"); });`)[1]).toMatchObject({ gunAmmo: 100, missileAmmo: 8 });
  });

  it("is refused during setup", () => {
    expect(inSetup(reply(`fire("gun")`, false, "in-setup"))).toBe(true);
    const { frames } = battle([`fire("gun"); fire("missile");`], 2);
    expect(frames[2]!.projectiles).toEqual([]);
    expect(frames[2]!.robots[0]).toMatchObject({ gunAmmo: 100, missileAmmo: 8 });
  });
});
