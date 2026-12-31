import { loadSandbox, openField, runBattle } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { readingsAt, shieldText } from "./readings.ts";

// A robot that drives, turns, fires both weapons whenever they are loaded, and logs what it reads of itself each tick.
const program = `
onTick(() => {
  log(robot.x, robot.y, robot.heading, robot.turretHeading, robot.speed, robot.health, robot.gun.ammo, robot.gun.reloadTicks, robot.missile.ammo, robot.missile.reloadTicks, robot.energy, robot.shield);
  setSpeed(3);
  turnBy(4);
  aimBy(-7);
  fire("gun");
  if (battle.tick >= 3) fire("missile");
});
`;
const recording = runBattle(
  {
    arena: openField,
    robots: [
      { name: "Reader", program },
      { name: "Other", program: "" },
    ],
    seed: 5,
    timeLimit: 130,
  },
  await loadSandbox(),
);

describe("a robot's readings at a tick of a recording", () => {
  it("are what its program read of itself in the tick that followed", () => {
    const log = recording.private[0]!.log;
    expect(log).toHaveLength(130);
    for (const entry of log) {
      if ("note" in entry) throw new Error(entry.message);
      const [
        x,
        y,
        heading,
        turretHeading,
        speed,
        health,
        gunAmmo,
        gunReload,
        missileAmmo,
        missileReload,
        energy,
        shield,
      ] = entry.values;
      expect(readingsAt(recording, 0, entry.tick - 1), `tick ${entry.tick}`).toMatchObject({
        x,
        y,
        heading,
        turretHeading,
        speed,
        health,
        gun: { ammo: gunAmmo, reloadTicks: gunReload },
        missile: { ammo: missileAmmo, reloadTicks: missileReload },
        energy,
        shield,
      });
    }
  });

  it("follow the shield up and down, with weapons that do not reload behind it", async () => {
    const program = `onTick(() => {
      log(robot.energy, robot.shield, robot.gun.reloadTicks);
      if (battle.tick === 1) fire("gun");
      if (battle.tick === 3) raiseShield(135);
      if (battle.tick === 6) lowerShield();
    });`;
    const shielded = runBattle(
      { arena: openField, robots: [{ name: "Shielded", program }], seed: 1, timeLimit: 20 },
      await loadSandbox(),
    );
    for (const entry of shielded.private[0]!.log) {
      if ("note" in entry) throw new Error(entry.message);
      const [energy, shield, reloadTicks] = entry.values;
      expect(readingsAt(shielded, 0, entry.tick - 1), `tick ${entry.tick}`).toMatchObject({
        energy,
        shield,
        gun: { reloadTicks },
      });
    }
    expect(readingsAt(shielded, 0, 5)).toMatchObject({ shield: { up: true, heading: 135 }, gun: { reloadTicks: 18 } });
  });

  it("count a weapon's reload down from the tick it fired: 20 ticks for the gun, 120 for the missile", () => {
    // The gun first fires in tick 1 and the missile in tick 3.
    expect(readingsAt(recording, 0, 0)).toMatchObject({
      gun: { ammo: 100, reloadTicks: 0 },
      missile: { ammo: 8, reloadTicks: 0 },
    });
    expect(readingsAt(recording, 0, 1).gun).toEqual({ ammo: 99, reloadTicks: 19 });
    expect(readingsAt(recording, 0, 20).gun).toEqual({ ammo: 99, reloadTicks: 0 });
    expect(readingsAt(recording, 0, 21).gun).toEqual({ ammo: 98, reloadTicks: 19 });
    expect(readingsAt(recording, 0, 3).missile).toEqual({ ammo: 7, reloadTicks: 119 });
    expect(readingsAt(recording, 0, 122).missile).toEqual({ ammo: 7, reloadTicks: 0 });
    expect(readingsAt(recording, 0, 123).missile).toEqual({ ammo: 6, reloadTicks: 119 });
  });

  it("give the budget the program used in that tick out of what a tick allows, in whole units", () => {
    expect(readingsAt(recording, 0, 50).budget).toEqual({
      used: recording.private[0]!.budgetUsed[50],
      allowed: 5,
      of: "tick",
    });
    expect(readingsAt(recording, 0, 50).budget!.used).toBeLessThanOrEqual(5);
  });

  it("give, before the first tick, what setup used out of what setup allows", async () => {
    // Setup that does far more work than a tick may: it is measured against setup's own budget of 50.
    const busy = `let sum = 0; for (let i = 0; i < 30000; i++) sum += i; onTick(() => {});`;
    const slow = runBattle(
      { arena: openField, robots: [{ name: "Busy", program: busy }], seed: 1, timeLimit: 2 },
      await loadSandbox(),
    );
    const { budget } = readingsAt(slow, 0, 0);
    expect(budget).toEqual({ used: slow.private[0]!.budgetUsed[0], allowed: 50, of: "setup" });
    expect(budget!.used).toBeGreaterThan(5);
    expect(readingsAt(slow, 0, 1).budget).toMatchObject({ allowed: 5, of: "tick" });
  });

  it("give no budget when the recording leaves the robot's private part out", () => {
    expect(readingsAt({ ...recording, private: [null, null] }, 0, 50).budget).toBeNull();
  });

  it("say when the robot has been destroyed", () => {
    expect(readingsAt(recording, 0, 50).destroyed).toBe(false);
    const fallen = structuredClone(recording);
    fallen.frames[50]!.robots[0]!.health = 0;
    expect(readingsAt(fallen, 0, 50)).toMatchObject({ health: 0, destroyed: true });
  });
});

describe("the shield reading in words", () => {
  const down = { up: false, heading: 0, waitTicks: 0 };

  it("says whether it is up and where it points, how long it must wait, what energy it needs, or that it is ready", () => {
    expect(shieldText({ energy: 100, shield: down }, 10)).toBe("ready");
    expect(shieldText({ energy: 10, shield: down }, 10)).toBe("ready");
    expect(shieldText({ energy: 4, shield: { up: true, heading: 135.2, waitTicks: 0 } }, 10)).toBe("up, 135°");
    expect(shieldText({ energy: 60, shield: { up: true, heading: 359.8, waitTicks: 0 } }, 10)).toBe("up, 0°");
    expect(shieldText({ energy: 60, shield: { ...down, waitTicks: 6 } }, 10)).toBe("waiting 6");
    expect(shieldText({ energy: 9.8, shield: down }, 10)).toBe("needs 10 energy");
  });

  it("names the energy it needs before the wait, which is over sooner", () => {
    expect(shieldText({ energy: 0, shield: { ...down, waitTicks: 10 } }, 10)).toBe("needs 10 energy");
  });
});
