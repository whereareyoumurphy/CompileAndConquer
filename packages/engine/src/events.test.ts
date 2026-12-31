import { describe, expect, it } from "vitest";
import { angleBetween, normaliseHeading } from "./angles.ts";
import { openField, type Arena } from "./arena.ts";
import type { Happening, Recording } from "./battle.ts";
import { anySpots, battle } from "./testing.ts";

const field = (count: number, seed: number, arena: Arena = openField) => {
  const starts = battle(
    Array.from({ length: count }, () => ""),
    0,
    seed,
    arena,
  ).header.robots;
  return {
    starts,
    bearing: (from: number, to: number) =>
      normaliseHeading((Math.atan2(starts[to]!.x - starts[from]!.x, starts[to]!.y - starts[from]!.y) * 180) / Math.PI),
  };
};
const shooter = (heading: number, weapon: "gun" | "missile") =>
  `onTick(() => { aimTo(${heading}); if (aimedAt(${heading}, 0.001)) fire("${weapon}"); });`;
const ticksOf = (recording: Recording, type: Happening["type"]) =>
  recording.frames.filter((f) => f.happened.some((h) => h.type === type)).map((f) => f.tick);
/** The ticks in which a robot's turret moved: how a program under test says "now". */
const swungOn = (recording: Recording, robot: number) =>
  recording.frames
    .filter((f, i) => i > 0 && f.robots[robot]!.turretHeading !== recording.frames[i - 1]!.robots[robot]!.turretHeading)
    .map((f) => f.tick);
const turnedOn = (recording: Recording, robot: number) =>
  recording.frames
    .filter((f, i) => i > 0 && f.robots[robot]!.heading !== recording.frames[i - 1]!.robots[robot]!.heading)
    .map((f) => f.tick);

// With seed 3 two robots start 240 apart; a third stands 400 from the first.
const SEED = 3;
const { bearing } = field(2, SEED);
const gunner = shooter(bearing(0, 1), "gun");

describe("the hit event", () => {
  it("tells a robot on the next tick what hit it, for how much, and the bearing it came from", () => {
    // The robot hit swings its turret by 5° on any tick it is told of a 5-point gun hit.
    const victim = `let told = false; onHit((hit) => { told = hit.weapon === "gun" && hit.damage === 5; }); onTick(() => { if (told) aimBy(5); told = false; });`;
    const recording = battle([gunner, victim], 45, SEED);
    const hits = ticksOf(recording, "hit");
    expect(hits.length).toBeGreaterThan(1);
    expect(swungOn(recording, 1)).toEqual(hits.map((tick) => tick + 1).filter((tick) => tick <= 45));

    // Another points its turret along the bearing it is given: back towards the shooter.
    const pointer = `onHit((hit) => { aimTo(hit.bearing); });`;
    const pointed = battle([gunner, pointer], 60, SEED);
    expect(pointed.frames[60]!.robots[1]!.turretHeading).toBeCloseTo(bearing(1, 0), 2);
  });

  it("carries only the weapon, the damage and the bearing, as a record the program cannot change", () => {
    const victim = `onHit((hit) => { try { hit.damage = 0; } catch {} if (Object.keys(hit).sort().join() === "bearing,damage,weapon" && hit.damage === 5) aimBy(5); });`;
    const recording = battle([gunner, victim], 30, SEED);
    expect(swungOn(recording, 1)).toEqual([ticksOf(recording, "hit")[0]! + 1]);
  });
});

describe("the shot-landed event", () => {
  it("tells the robot that fired which weapon damaged which robot, and for how much", () => {
    const proud = `let told = false; onShotLanded((shot) => { told = shot.weapon === "gun" && shot.target === "Robot 2" && shot.damage === 5 && Object.keys(shot).length === 3; });
      onTick(() => { aimTo(${bearing(0, 1)}); if (aimedAt(${bearing(0, 1)}, 0.001)) fire("gun"); if (told) turnBy(5); told = false; });`;
    const recording = battle([proud, ""], 45, SEED);
    const hits = ticksOf(recording, "hit");
    expect(hits.length).toBeGreaterThan(1);
    expect(turnedOn(recording, 0)).toEqual(hits.map((tick) => tick + 1).filter((tick) => tick <= 45));
  });

  it("comes once for each robot a blast damages", () => {
    // Robot 0 drives up to robot 1 until they touch, then fires one missile into it: the blast catches both.
    const rammer = `let landed = [], hurt = 0; onShotLanded((shot) => { landed.push(shot.target + ":" + shot.damage); }); onHit(() => { hurt++; });
      let target = null, fired = false; onCollide((bump) => { if (bump.with === "robot") target = bump.bearing; });
      onTick(() => {
        if (target === null) { turnTo(${bearing(0, 1)}); setSpeed(6); }
        else { setSpeed(0); aimTo(target); if (!fired && aimedAt(target, 0.001)) fired = fire("missile").ok; }
        if (landed.join() === "Robot 2:25" && hurt === 1) turnBy(90); });`;
    const recording = battle([rammer, ""], 120, SEED);
    const [blast] = ticksOf(recording, "blast");
    expect(recording.frames[blast!]!.happened.filter((h) => h.type === "hit")).toMatchObject([
      { robot: 0, by: 0, damage: 25 },
      { robot: 1, by: 0, damage: 25 },
    ]);
    expect(turnedOn(recording, 0).filter((tick) => tick > blast!)[0]).toBe(blast! + 1);
  });
});

describe("the robot-destroyed event", () => {
  const three = field(3, SEED);

  it("gives every robot still standing the name of the robot destroyed", () => {
    const listener = `onRobotDestroyed((gone) => { if (gone.name === "Robot 2" && Object.keys(gone).join() === "name") aimBy(5); });`;
    const recording = battle(
      [shooter(three.bearing(0, 1), "gun") + listener.replace("aimBy(5)", "turnBy(5)"), "", listener],
      500,
      SEED,
    );
    const [end] = ticksOf(recording, "destroyed");
    expect(swungOn(recording, 2)).toEqual([end! + 1]);
    expect(turnedOn(recording, 0)).toEqual([end! + 1]);
  });
});

describe("the collided event", () => {
  /** Program text: head for a compass heading flat out, and point the turret along the bearing of anything of this kind run into. */
  const runInto = (heading: number, kind: string) =>
    `let bumped = false; onCollide((bump) => { if (bump.with === "${kind}" && Object.keys(bump).sort().join() === "bearing,with") { bumped = true; aimTo(bump.bearing); } });
     onTick(() => { turnTo(${heading}); if (!bumped) aimTo(${heading} + 180); setSpeed(bumped ? 0 : 6); });`;

  it("tells a robot it ran into the boundary, and the bearing of the side it met", () => {
    for (const heading of [0, 90, 180, 270]) {
      const recording = battle([runInto(heading, "boundary")], 250);
      const [first] = ticksOf(recording, "collision");
      expect(recording.frames[first!]!.happened).toContainEqual({
        type: "collision",
        robot: 0,
        with: "boundary",
        bearing: heading,
      });
      expect(recording.frames[250]!.robots[0]!.turretHeading, `heading ${heading}`).toBe(heading);
    }
  });

  it("tells a robot it ran into a wall, and the bearing of the wall from where it stopped", () => {
    const arena = anySpots({
      name: "Side wall",
      width: 1000,
      height: 1000,
      walls: [{ x: 700, y: 0, width: 300, height: 1000 }],
    });
    const recording = battle([runInto(90, "wall")], 250, 1, arena);
    const [first] = ticksOf(recording, "collision");
    expect(recording.frames[first!]!.happened).toContainEqual({
      type: "collision",
      robot: 0,
      with: "wall",
      bearing: 90,
    });
    expect(recording.frames[250]!.robots[0]!.turretHeading).toBe(90);
  });

  it("is not repeated while a robot goes on pushing against what stopped it", () => {
    // Still asking for full speed against the boundary for 100 ticks more: one collision, until it backs off and runs in again.
    const pusher = `onTick(() => { turnTo(90); setSpeed(battle.tick > 300 && battle.tick < 320 ? -3 : 6); });`;
    const recording = battle([pusher], 400);
    const collisions = ticksOf(recording, "collision");
    expect(collisions).toHaveLength(2);
    expect(collisions[0]).toBeLessThan(250);
    expect(collisions[1]).toBeGreaterThan(320);
    // The same between robots: with seed 6 the first drives into the second and keeps pushing.
    const six = field(2, 6);
    const rammed = battle([`onTick(() => { turnTo(${six.bearing(0, 1)}); setSpeed(6); });`, ""], 200, 6);
    // Each of the two is told once. (It works its way past in the end, and goes on to the boundary.)
    const met = rammed.frames.flatMap((f) => f.happened.filter((h) => h.type === "collision" && h.with === "robot"));
    expect(met).toMatchObject([{ robot: 0 }, { robot: 1 }]);
  });

  it("comes once for a whole slide round another robot, and again after separating", () => {
    // Aimed to pass 20 from the other's centre, it slides round it and off; then it turns back and does it again.
    const six = field(2, 6);
    const [a, b] = six.starts;
    const off = (Math.asin(20 / Math.hypot(a!.x - b!.x, a!.y - b!.y)) * 180) / Math.PI;
    const heading = six.bearing(0, 1) + off;
    const recording = battle(
      [`onTick(() => { turnTo(${heading}); setSpeed(battle.tick < 120 ? 6 : 0); });`, ""],
      120,
      6,
    );
    expect(ticksOf(recording, "collision")).toHaveLength(1);
    // From the far side, straight back at it.
    const back = `const x = ${b!.x}, y = ${b!.y}; onTick(() => {
      if (battle.tick < 110) { turnTo(${heading}); setSpeed(6); return; }
      turnTo(headingTo(x, y)); setSpeed(Math.abs(angleBetween(robot.heading, headingTo(x, y))) < 1 ? 6 : 0); });`;
    expect(ticksOf(battle([back, ""], 300, 6), "collision")).toHaveLength(2);
  });

  it("comes to a robot that arrived exactly at the boundary without being stopped, once it pushes", () => {
    // From x 980, 1.5 a tick brings it to exactly 20: touching, and not yet stopped by anything.
    const exact = `onTick(() => { turnTo(battle.tick <= 250 ? 90 : 270); setSpeed(battle.tick <= 250 ? 6 : robot.heading === 270 ? 1.5 : 0); });`;
    const recording = battle([exact], 1000);
    expect(recording.frames[250]!.robots[0]!.x).toBe(980);
    const landed = recording.frames.find((f) => f.tick > 250 && f.robots[0]!.x === 20)!;
    expect(landed.robots[0]!.speed).toBe(1.5);
    expect(ticksOf(recording, "collision").slice(1)).toEqual([landed.tick + 1]);
  });

  it("tells both robots of a collision between them, each with the bearing of the other", () => {
    // With seed 6 two robots start 218 apart. The first drives into the second, which is standing still.
    const six = field(2, 6);
    const pointer = `onCollide((bump) => { if (bump.with === "robot") aimTo(bump.bearing); });`;
    const recording = battle([runInto(six.bearing(0, 1), "robot"), pointer], 120, 6);
    const [first] = ticksOf(recording, "collision");
    expect(recording.frames[first!]!.happened.filter((h) => h.type === "collision")).toMatchObject([
      { robot: 0, with: "robot", other: 1 },
      { robot: 1, with: "robot", other: 0 },
    ]);
    // Where they came to rest, side by side: each points its turret at the other's centre.
    const [a, b] = recording.frames[120]!.robots;
    expect(Math.hypot(a!.x - b!.x, a!.y - b!.y)).toBeCloseTo(40, 3);
    const towardsB = normaliseHeading((Math.atan2(b!.x - a!.x, b!.y - a!.y) * 180) / Math.PI);
    expect(angleBetween(a!.turretHeading, towardsB)).toBeCloseTo(0, 6);
    expect(angleBetween(b!.turretHeading, towardsB + 180)).toBeCloseTo(0, 6);
  });
});

describe("events", () => {
  it("arrive in the order they happened, before the tick handler runs", () => {
    // In a three-robot battle the shooter's last shot lands and destroys its target in the same tick.
    const three = field(3, SEED);
    const b = three.bearing(0, 1);
    const orderly = `let order = [], seenInTick = ""; onShotLanded(() => { order.push("landed"); }); onRobotDestroyed(() => { order.push("destroyed"); });
      onTick(() => { aimTo(${b}); if (aimedAt(${b}, 0.001)) fire("gun"); if (order.join() === "landed,destroyed") turnBy(5); order = []; });`;
    const recording = battle([orderly, "", ""], 500, SEED);
    const [end] = ticksOf(recording, "destroyed");
    expect(turnedOn(recording, 0)).toEqual([end! + 1]);
  });

  it("are handled one call each: two hits in a tick call the handler twice", () => {
    // Robots 0 and 2 both shoot robot 1 with the gun; sooner or later two shots arrive in the same tick.
    const three = field(3, SEED);
    const counter = `let calls = 0; onHit(() => { calls++; }); onTick(() => { if (calls === 2) aimBy(5); calls = 0; });`;
    const b2 = three.bearing(2, 1);
    // The third fires every 21 ticks against the first's 20, so their shots drift into step.
    const offbeat = `onTick(() => { aimTo(${b2}); if (aimedAt(${b2}, 0.001) && battle.tick % 21 === 0) fire("gun"); });`;
    const recording = battle([shooter(three.bearing(0, 1), "gun"), counter, offbeat], 200, SEED);
    const doubles = recording.frames
      .filter((f) => f.happened.filter((h) => h.type === "hit").length === 2)
      .map((f) => f.tick);
    expect(doubles.length).toBeGreaterThan(0);
    expect(swungOn(recording, 1)).toEqual(
      doubles.map((tick) => tick + 1).filter((tick) => tick <= recording.result.ticks),
    );
  });

  it("share the tick's budget: an overrun in an event handler ends the turn before the tick handler", () => {
    const stuck = `onHit(() => { while (true) {} }); onTick(() => { aimBy(5); });`;
    const recording = battle([gunner, stuck], 45, SEED);
    const hits = ticksOf(recording, "hit");
    const all = Array.from({ length: 45 }, (_, i) => i + 1);
    expect(swungOn(recording, 1)).toEqual(all.filter((tick) => !hits.includes(tick - 1)));
  });

  it("lose the turn to an error thrown in a handler too, and the program runs again next tick", () => {
    const clumsy = `onHit(() => { null.oops; }); onTick(() => { aimBy(5); });`;
    const recording = battle([gunner, clumsy], 45, SEED);
    const hits = ticksOf(recording, "hit");
    expect(swungOn(recording, 1)).toHaveLength(45 - hits.filter((tick) => tick < 45).length);
  });

  it("need no handler: a program without one carries on", () => {
    const recording = battle([gunner, `onTick(() => { aimBy(5); });`], 45, SEED);
    expect(swungOn(recording, 1)).toHaveLength(45);
  });

  it("refuse a handler that is not a function, as a setup error", () => {
    for (const name of ["onHit", "onCollide", "onShotLanded", "onRobotDestroyed"]) {
      const states = battle([`onTick(() => { aimBy(5); }); ${name}("nothing");`], 3).frames;
      expect(states[3]!.robots[0], name).toEqual(states[0]!.robots[0]);
    }
  });
});

describe("missiles on radar", () => {
  const b = bearing(0, 1);
  const back = bearing(1, 0);

  it("show up in another robot's scan, with a bearing and a distance and nothing else", () => {
    const watcher = `onTick(() => { const seen = scan(${back}, 45).missiles; if (seen.length === 1 && Object.keys(seen[0]).sort().join() === "bearing,distance" && seen[0].distance < 240) aimBy(5); });`;
    const recording = battle([shooter(b, "missile"), watcher], 50, SEED);
    const [fired] = ticksOf(recording, "shot");
    const [landed] = ticksOf(recording, "blast");
    expect(landed).toBeGreaterThan(fired! + 20);
    // Fired in one tick, it is in the next tick's snapshot, and is on radar until the tick it lands in.
    expect(swungOn(recording, 1)).toEqual(Array.from({ length: landed! - fired! }, (_, i) => fired! + 1 + i));
  });

  it("do not include gun shots", () => {
    const watcher = `onTick(() => { if (scan(${back}, 45).missiles.length > 0) aimBy(5); });`;
    const recording = battle([shooter(b, "gun"), watcher], 30, SEED);
    expect(ticksOf(recording, "shot").length).toBeGreaterThan(0);
    expect(swungOn(recording, 1)).toEqual([]);
  });

  it("do not include the scanning robot's own missiles", () => {
    const selfWatcher = `onTick(() => { aimTo(${b}); if (aimedAt(${b}, 0.001)) fire("missile"); if (scan(${b}, 45).missiles.length > 0) turnBy(5); });`;
    const recording = battle([selfWatcher, ""], 30, SEED);
    expect(ticksOf(recording, "shot").length).toBeGreaterThan(0);
    expect(turnedOn(recording, 0)).toEqual([]);
  });
});
