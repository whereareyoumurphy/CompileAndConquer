import { describe, expect, it } from "vitest";
import { angleBetween } from "./angles.ts";
import { battle, inSetup, inTick } from "./testing.ts";

const near = (expression: string, expected: number) => `Math.abs((${expression}) - (${expected})) < 1e-9`;

describe("the helpers a program is given", () => {
  // Where the one robot of a seed-1 battle starts; the helpers measure from there.
  const { x, y, heading } = battle([""], 0).header.robots[0]!;

  it("angleBetween gives the turn from one heading to another, clockwise positive, the shortest way", () => {
    expect(inTick(`angleBetween(10, 50) === 40 && angleBetween(50, 10) === -40`)).toBe(true);
    expect(inTick(`angleBetween(350, 20) === 30 && angleBetween(20, 350) === -30`)).toBe(true);
    expect(inTick(`angleBetween(0, 180) === 180 && angleBetween(90, 90) === 0 && angleBetween(-90, 450) === 180`)).toBe(
      true,
    );
  });

  it("headingTo gives the compass heading from the robot to a point", () => {
    expect(inTick(`headingTo(robot.x, robot.y + 100) === 0`)).toBe(true);
    expect(inTick(near(`headingTo(robot.x + 100, robot.y)`, 90))).toBe(true);
    expect(inTick(near(`headingTo(robot.x, robot.y - 100)`, 180))).toBe(true);
    expect(inTick(near(`headingTo(robot.x - 100, robot.y)`, 270))).toBe(true);
    expect(inTick(near(`headingTo(robot.x - 100, robot.y + 100)`, 315))).toBe(true);
    // To a fixed point, from wherever this robot started.
    const expected = ((Math.atan2(500 - x, 500 - y) * 180) / Math.PI + 360) % 360;
    expect(inTick(near(`headingTo(500, 500)`, expected))).toBe(true);
  });

  it("distanceTo gives the distance from the robot to a point", () => {
    expect(inTick(`distanceTo(robot.x, robot.y) === 0`)).toBe(true);
    expect(inTick(near(`distanceTo(robot.x + 30, robot.y - 40)`, 50))).toBe(true);
    expect(inTick(near(`distanceTo(500, 500)`, Math.hypot(500 - x, 500 - y)))).toBe(true);
  });

  it("pointAt gives the point a bearing and a distance from the robot lead to", () => {
    const at = (call: string, dx: number, dy: number) =>
      inTick(
        `(() => { const p = ${call}; return Object.keys(p).join() === "x,y" && ${near("p.x - robot.x", dx)} && ${near("p.y - robot.y", dy)}; })()`,
      );
    expect(at(`pointAt(0, 100)`, 0, 100)).toBe(true);
    expect(at(`pointAt(90, 50)`, 50, 0)).toBe(true);
    expect(at(`pointAt(180, 50)`, 0, -50)).toBe(true);
    expect(at(`pointAt(-90, 50)`, -50, 0)).toBe(true);
    expect(at(`pointAt(30, 200)`, 100, 100 * Math.sqrt(3))).toBe(true);
    // The way there and how far, from the helpers that go the other way.
    expect(inTick(near(`headingTo(pointAt(217, 80).x, pointAt(217, 80).y)`, 217))).toBe(true);
    expect(inTick(near(`distanceTo(pointAt(217, 80).x, pointAt(217, 80).y)`, 80))).toBe(true);
    expect(inSetup(near(`pointAt(90, 50).x - robot.x`, 50))).toBe(true);
  });

  it("aimedAt says whether the turret is within so many degrees of a heading", () => {
    // The turret starts aligned with the body.
    expect(inTick(`aimedAt(${heading}, 0)`)).toBe(true);
    expect(inTick(`aimedAt(${heading} + 3, 3) && aimedAt(${heading} - 3, 3) && aimedAt(${heading} + 363, 3)`)).toBe(
      true,
    );
    expect(
      inTick(`!aimedAt(${heading} + 3.5, 3) && !aimedAt(${heading} - 3.5, 3) && !aimedAt(${heading} + 180, 90)`),
    ).toBe(true);
  });

  it("work during setup too", () => {
    expect(
      inSetup(
        `angleBetween(350, 20) === 30 && distanceTo(robot.x, robot.y) === 0 && aimedAt(robot.turretHeading, 1) && headingTo(robot.x, robot.y + 1) === 0`,
      ),
    ).toBe(true);
  });

  it("measure from the robot's reading of the tick, not from where it started", () => {
    // Creeping forward for 40 ticks, it is still no distance from itself and is some way from its start.
    // It says so by swinging its turret.
    const program = `const startX = robot.x, startY = robot.y;
      onTick(() => { setSpeed(1);
        if (battle.tick === 40 && distanceTo(robot.x, robot.y) === 0 && distanceTo(startX, startY) > 30) aimBy(5); });`;
    const { frames } = battle([program], 40);
    expect(angleBetween(frames[39]!.robots[0]!.turretHeading, frames[40]!.robots[0]!.turretHeading)).toBeCloseTo(5, 9);
  });
});
