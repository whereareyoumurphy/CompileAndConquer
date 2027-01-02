import { describe, expect, it } from "vitest";
import { openField } from "./arena.ts";
import { runBattle } from "./battle.ts";
import { sandbox } from "./testing.ts";

/** Lets a program drive to a place and stop there. */
const GO = `const go = (x, y) => {
  const [far, way] = [distanceTo(x, y), headingTo(x, y)];
  if (far > 2) turnTo(way);
  setSpeed(Math.abs(angleBetween(robot.heading, way)) < 5 ? Math.min(6, far / 4) : 0);
};`;
/** Does something on each of the given ticks, and something else on every tick before it. */
const onTicks = (doing: Record<number, string>, always: string) =>
  `${GO} onTick(() => { ${always} ${Object.entries(doing)
    .map(([tick, what]) => `if (battle.tick === ${tick}) { ${what} }`)
    .join(" ")} });`;
/** Logs every event that tells of harm, with bearings to the nearest degree and damage to the nearest point. */
const TELL = `
  const tell = (...what) => log(what.join(" "));
  onHit(({ weapon, damage, bearing }) => { tell("hit", weapon, Math.round(damage), Math.round(bearing)); });
  onShieldHit(({ weapon, bearing }) => { tell("shieldHit", weapon, Math.round(bearing)); });
  onShotLanded(({ weapon, target }) => { tell("landed", weapon, target); });
  onRobotDestroyed(({ name }) => { tell("destroyed", name); });`;

/**
 * What each robot is told in the last tick in which Target is told of anything, with West listed first and with East
 * listed first. Starting positions are dealt by place in the list, so robots drive to places of their own before
 * anything happens. Target is always last.
 */
const bothWays = (programs: { West: string; East: string; Target: string; Bystander?: string }, ticks: number) =>
  [
    ["West", "East"],
    ["East", "West"],
  ].map((pair) => {
    const names = [...pair, ...(programs.Bystander === undefined ? [] : ["Bystander"]), "Target"];
    const robots = names.map((name) => ({ name, program: TELL + programs[name as keyof typeof programs] }));
    const recording = runBattle({ arena: openField, robots, seed: 6, timeLimit: ticks }, sandbox);
    const logOf = (name: string) => recording.private[names.indexOf(name)]!.log;
    const last = logOf("Target").at(-1)?.tick;
    return Object.fromEntries(
      ["West", "East", "Target"].map((name) => [
        name,
        logOf(name)
          .filter(({ tick }) => tick === last)
          .map((entry) => ("values" in entry ? entry.values[0] : entry)),
      ]),
    );
  });

const waiting = (doing: Record<number, string> = {}) => onTicks(doing, "go(500, 500);");
/** Goes to a place beside Target, and from there does something on each of the given ticks, aiming at it. */
const beside = (x: number, doing: Record<number, string>) =>
  onTicks(doing, `go(${500 + x}, 500); aimTo(headingTo(500, 500));`);
const GUN = `fire("gun");`;
const MISSILE = `fire("missile");`;

describe("what a program is told of one tick, whichever robot is listed first,", () => {
  it("has the hits on its robot in order of bearing", () => {
    for (const told of bothWays(
      { West: beside(-210, { 250: GUN }), East: beside(210, { 250: GUN }), Target: waiting() },
      300,
    ))
      expect(told.Target).toEqual(["hit gun 5 90", "hit gun 5 270"]);
  });

  it("has the hits its shield stopped among them, by their bearings", () => {
    for (const [heading, expected] of [
      [90, ["shieldHit gun 90", "hit gun 5 270"]],
      [270, ["hit gun 5 90", "shieldHit gun 270"]],
    ] as const) {
      const Target = waiting({ 240: `raiseShield(${heading});` });
      for (const told of bothWays({ West: beside(-210, { 250: GUN }), East: beside(210, { 250: GUN }), Target }, 300))
        expect(told.Target).toEqual(expected);
    }
  });

  it("has what its robot's shots did to others before what others' did to it", () => {
    // Target and West hit each other, as East's round hits Target.
    const Target = waiting({ 250: GUN }).replace("go(500, 500);", "go(500, 500); aimTo(headingTo(290, 500));");
    for (const told of bothWays({ West: beside(-210, { 250: GUN }), East: beside(210, { 250: GUN }), Target }, 300)) {
      expect(told.Target).toEqual(["landed gun West", "hit gun 5 90", "hit gun 5 270"]);
      expect(told.West).toEqual(["landed gun Target", "hit gun 5 90"]);
    }
  });

  it("has the robots its blast caught in order of their bearing from its robot", () => {
    // West and East stand either side of the line that Target's missile flies north along, to the boundary.
    const standing = (x: number) => onTicks({}, `go(${500 + x}, 960);`);
    const Target = onTicks({ 300: MISSILE }, "go(500, 700); aimTo(0);");
    for (const told of bothWays({ West: standing(-35), East: standing(35), Target }, 400))
      expect(told.Target).toEqual(["landed missile East", "landed missile West"]);
  });

  it("has the robots destroyed in order of their bearing from its robot", () => {
    // Each stands on its own mines, and the third of them destroys it. With a bystander, the battle goes on.
    const mined = (x: number) =>
      onTicks({ 250: "layMine();", 371: "layMine();", 492: "layMine();" }, `go(${500 + x}, 500);`);
    for (const told of bothWays({ West: mined(-210), East: mined(210), Target: waiting(), Bystander: "" }, 540))
      expect(told.Target).toEqual(["destroyed East", "destroyed West"]);
  });

  it("has the mines that caught its robot in order of bearing", () => {
    // Target stops between the two mines before either is live.
    const laying = (x: number, away: number) =>
      onTicks(
        { 300: "layMine();" },
        `if (battle.tick < 260) go(${500 + x}, 500); else turnTo(${away}); if (battle.tick >= 300) setSpeed(6);`,
      );
    const Target = onTicks({}, "go(500, battle.tick < 290 ? 570 : 500);");
    for (const told of bothWays({ West: laying(-20, 270), East: laying(25, 90), Target }, 340)) {
      expect(told.Target).toEqual([
        expect.stringMatching(/^hit mine \d+ [89]\d$/),
        expect.stringMatching(/^hit mine \d+ 2[67]\d$/),
      ]);
    }
  });

  it("has the rammings of its robot in order of bearing", () => {
    const ramming = (x: number) =>
      onTicks(
        { 260: "charge();" },
        `if (battle.tick < 220) go(${500 + x}, 500); else { turnTo(headingTo(500, 500)); setSpeed(0); }`,
      );
    for (const told of bothWays({ West: ramming(-200), East: ramming(200), Target: waiting() }, 300))
      expect(told.Target).toEqual(["hit ramming 24 90", "hit ramming 24 270"]);
  });
});
