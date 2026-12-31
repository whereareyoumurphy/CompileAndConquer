import { describe, expect, it } from "vitest";
import { normaliseHeading } from "./angles.ts";
import type { Happening } from "./battle.ts";
import { headingOf } from "./maths.ts";
import { battle, pointRadar } from "./testing.ts";

/** Does something on each of the given ticks, and something else on every tick. */
const onTicks = (doing: Record<number, string>, always = "") =>
  `onTick(() => { ${always} ${Object.entries(doing)
    .map(([tick, what]) => `if (battle.tick === ${tick}) { ${what} }`)
    .join(" ")} });`;
const types = (happened: Happening[]) => happened.map(({ type }) => type);

// With seed 3 two robots start 240 apart. A gun round fired on one tick strikes on the tenth after it, a missile on the 27th.
const SEED = 3;
const [first, second] = battle(["", ""], 0, SEED).header.robots;
const aim = normaliseHeading(headingOf(second!.x - first!.x, second!.y - first!.y));
const back = normaliseHeading(aim + 180);
/** The place so far from another along a compass heading. */
const along = ({ x, y }: { x: number; y: number }, heading: number, far: number) => ({
  x: x + Math.sin((heading * Math.PI) / 180) * far,
  y: y + Math.cos((heading * Math.PI) / 180) * far,
});
const closeTo = ({ x, y }: { x: number; y: number }) => ({ x: expect.closeTo(x, 6), y: expect.closeTo(y, 6) });

// The steps of a tick, in the order the spec lists them. Each test holds one step to coming after the one before it.
// That 9 comes after 8 is held by the test in replenishments.test.ts of a robot destroyed as it would have taken one.
describe("within a tick", () => {
  it("1. the radar turns as a scan is made, which answers from there, before 3. bodies and turrets turn", () => {
    const { frames, private: own } = battle(
      [onTicks({ 5: "turnBy(-6); aimBy(-12); log(robot.radarHeading, scan(robot.heading + 90, 10).heading);" })],
      5,
    );
    const [before, after] = [frames[4]!.robots[0]!, frames[5]!.robots[0]!];
    const heading = expect.closeTo(normaliseHeading(before.heading + 30), 9);
    expect(own[0]!.log).toMatchObject([{ values: [before.heading, heading] }]);
    expect(frames[5]!.happened).toEqual([{ type: "scan", robot: 0, heading, width: 10 }]);
    // The turns of the body and the turret in the same tick do not carry it with them.
    expect(after).toMatchObject({
      heading: expect.closeTo(normaliseHeading(before.heading - 6), 9),
      turretHeading: expect.closeTo(normaliseHeading(before.heading - 12), 9),
      radarHeading: heading,
    });
  });

  it("1. every program runs against the same snapshot, 2. and only then do shields go up", () => {
    const raising = onTicks({ 7: "raiseShield(0);" });
    const looking = (heading: number) =>
      onTicks(
        {
          7: `log(scan(${heading}, 10).robots[0].shieldUp);`,
          8: `log(scan(${heading}, 10).robots[0].shieldUp);`,
        },
        pointRadar(heading),
      );
    const seen = (programs: string[], robot: number) =>
      battle(programs, 8, SEED).private[robot]!.log.map((entry) => "values" in entry && entry.values[0]);
    expect(seen([looking(aim), raising], 0)).toEqual([false, true]);
    expect(seen([raising, looking(back)], 1)).toEqual([false, true]);
  });

  it("2. charges begin, 3. and then bodies turn, but not a charging one", () => {
    const { frames } = battle([onTicks({ 5: "turnBy(90); charge();" })], 5);
    expect(frames[5]!.happened).toEqual([{ type: "charge", robot: 0 }]);
    expect(frames[5]!.robots[0]!.heading).toBe(frames[4]!.robots[0]!.heading);
  });

  it("3. bodies turn, 4. and then robots move, along their new headings", () => {
    const { frames } = battle([onTicks({ 5: "turnBy(6);" }, "setSpeed(3);")], 5);
    const [before, after] = [frames[4]!.robots[0]!, frames[5]!.robots[0]!];
    expect(after.heading).toBeCloseTo(normaliseHeading(before.heading + 6), 9);
    expect(after).toMatchObject(closeTo(along(before, after.heading, after.speed)));
  });

  it("4. robots move, 5. and then mines are laid and shots leave, 6. which move in the same tick", () => {
    const { frames } = battle([onTicks({ 5: `layMine(); fire("gun");` }, "setSpeed(3);")], 5);
    const { robots, mines, projectiles } = frames[5]!;
    const [robot] = robots;
    expect(robot!.speed).toBeGreaterThan(0);
    expect(mines[0]).toMatchObject({ x: robot!.x, y: robot!.y });
    expect(projectiles[0]).toMatchObject(closeTo(along(robot!, robot!.turretHeading, 20)));
  });

  it("4. ramming does its damage, 6. then shots do theirs, and then mines", () => {
    // Robot 2 lays a mine where it stands, which goes off under it in tick 60. Robot 1's charge and shot arrive with it.
    const arriving = (charge: number, shot: number) =>
      battle(
        [
          onTicks({ [charge]: "charge();", [shot]: `fire("gun");` }, `turnTo(${aim}); aimTo(${aim});`),
          onTicks({ 36: "layMine();" }),
        ],
        60,
        SEED,
      ).frames[60]!.happened;
    // The charge covers the 200 between them in 23 ticks. The shot leaves from close by, late in it.
    expect(
      arriving(38, 59).map((happening) =>
        happening.type === "hit" ? [happening.robot, happening.weapon] : happening.type,
      ),
    ).toEqual([
      "collision",
      "collision",
      [1, "ramming"],
      [0, "ramming"],
      [1, "gun"],
      "mineBlast",
      [0, "mine"],
      [1, "mine"],
    ]);
  });

  it("6. damage is done, 7. and then a shield is paid for, and drops with no energy left", () => {
    // Raised from tick 1, it has 5 energy left after tick 190, and a gun round lands in tick 191.
    const { frames } = battle(
      [onTicks({ 181: `fire("gun");` }, `aimTo(${aim});`), onTicks({ 1: `raiseShield(${back});` })],
      191,
      SEED,
    );
    expect(frames[190]!.robots[1]!.energy).toBe(5);
    expect(types(frames[191]!.happened)).toEqual(["shieldHit", "shieldOut"]);
    expect(frames[191]!.robots[1]).toMatchObject({ energy: 0, shieldHeading: null });
  });

  it("7. a shield is paid for, 8. and then robots with no health left are destroyed, all at once", () => {
    // Each stands on its own mines, laid in ticks 1, 121 and 241: the third takes the last of its health.
    const program = onTicks({ 1: "layMine();", 121: "layMine();", 241: "layMine();", 250: "raiseShield(0);" });
    const { frames, result } = battle([program, program], 400, SEED);
    expect(result).toMatchObject({ ended: "last-robot-standing", ticks: 265 });
    expect(types(frames[265]!.happened)).toEqual(["mineBlast", "hit", "mineBlast", "hit", "destroyed", "destroyed"]);
    for (const robot of [0, 1])
      expect(frames[265]!.robots[robot]!.energy).toBe(frames[264]!.robots[robot]!.energy - 0.5);
    expect(result.ranking.map(({ place }) => place)).toEqual([1, 1]);
  });

  /** A robot that waits at the first replenishment to come, and has no use for it until it fires. */
  const waiting = (firing: number) => {
    for (let seed = 1; seed < 200; seed++) {
      const { kind, x, y } = battle([""], 240, seed).frames[240]!.replenishment!;
      if (kind !== "ammunition") continue;
      const going = `const [far, way] = [distanceTo(${x}, ${y}), headingTo(${x}, ${y})]; if (far > 2) turnTo(way);
        setSpeed(Math.abs(angleBetween(robot.heading, way)) < 5 ? Math.min(6, far / 4) : 0);`;
      return battle([onTicks({ [firing]: `fire("gun");` }, going)], 400, seed);
    }
    throw new Error("No such seed");
  };

  it("9. replenishments are taken, 10. and then the drain starts, and one still lying out vanishes", () => {
    const { frames } = waiting(360);
    expect(types(frames[360]!.happened)).toEqual(["shot", "replenished"]);
    expect(frames[360]).toMatchObject({ draining: true, replenishment: null });
    // A tick later there is nothing left to take.
    const late = waiting(361).frames;
    expect(late[359]!.replenishment).not.toBeNull();
    expect(late.flatMap(({ happened }) => types(happened))).toEqual(["shot"]);
  });

  it("10. the drain takes its health, 11. and then the end of the battle is checked", () => {
    const { frames, result } = battle(["", ""], 4320, SEED);
    expect(frames.slice(-2).map(({ robots }) => robots.map(({ health }) => health))).toEqual([
      [2, 2],
      [1, 1],
    ]);
    expect(result.ended).toBe("drain");
  });
});
