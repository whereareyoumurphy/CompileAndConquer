import { describe, expect, it } from "vitest";
import { divide } from "./arena.ts";
import type { HitHappening, Recording } from "./battle.ts";
import { battle, inSetup, pointRadar } from "./testing.ts";

interface Point {
  x: number;
  y: number;
}
const RADIUS = 20;
/** How far it is from a point to a robot's edge. */
const gap = (point: Point, robot: Point) => Math.max(0, Math.hypot(point.x - robot.x, point.y - robot.y) - RADIUS);
/** The place some way from another along a compass heading. */
const along = ({ x, y }: Point, heading: number, far: number): Point => ({
  x: x + Math.sin((heading * Math.PI) / 180) * far,
  y: y + Math.cos((heading * Math.PI) / 180) * far,
});
/** Lets a program drive to a place and stop there. */
const GO = `const go = ({ x, y }) => {
  const [far, way] = [distanceTo(x, y), headingTo(x, y)];
  if (far > 2) turnTo(way);
  setSpeed(Math.abs(angleBetween(robot.heading, way)) < 5 ? Math.min(6, far / 4) : 0);
};`;
/** A place, as a program writes it. */
const place = ({ x, y }: Point) => `{ x: ${x}, y: ${y} }`;
const mineHits = (recording: Recording) =>
  recording.frames.flatMap(({ tick, happened }) =>
    happened
      .filter((happening): happening is HitHappening => happening.type === "hit" && happening.weapon === "mine")
      .map((hit) => ({ tick, ...hit })),
  );
/** The mines that went off, with when. */
const wentOff = (recording: Recording) =>
  recording.frames.flatMap(({ tick, happened }) =>
    happened.flatMap((happening) => (happening.type === "mineBlast" ? [[tick, happening.mine]] : [])),
  );

/** Does something on each of the given ticks. */
const onTicks = (doing: Record<number, string>, always = "") =>
  `onTick(() => { ${always} ${Object.entries(doing)
    .map(([tick, what]) => `if (battle.tick === ${tick}) { ${what} }`)
    .join(" ")} });`;
const logged = (recording: Recording, robot = 0) =>
  recording.private[robot]!.log.map((entry) => [entry.tick, ...("values" in entry ? entry.values : [entry.message])]);

describe("laying a mine", () => {
  it("leaves one where the robot stands once it has moved, which goes live 24 ticks later", () => {
    const { frames } = battle([onTicks({ 5: "layMine();" }, "setSpeed(3);")], 20);
    const { x, y } = frames[5]!.robots[0]!;
    expect(frames[4]!.mines).toEqual([]);
    expect(frames[5]!.mines).toEqual([{ id: 1, owner: 0, x, y, liveAt: 29 }]);
    expect(frames[5]!.happened).toEqual([{ type: "mineLaid", robot: 0, mine: 1 }]);
    // It stays there while the robot drives on.
    expect(frames[20]!.mines).toEqual(frames[5]!.mines);
  });

  it("can be done 3 times, 120 ticks apart", () => {
    const { frames, result } = battle(["onTick(() => { setSpeed(4); turnBy(2); layMine(); });"], 400);
    const laid = frames.flatMap(({ tick, happened }) =>
      happened.flatMap(({ type }) => (type === "mineLaid" ? [tick] : [])),
    );
    expect(laid).toEqual([1, 121, 241]);
    expect([0, 1, 120, 121, 241, 400].map((tick) => frames[tick]!.robots[0]!.mineAmmo)).toEqual([3, 2, 2, 1, 0, 0]);
    expect([0, 1, 2, 119, 120, 121].map((tick) => frames[tick]!.robots[0]!.mineReload)).toEqual([
      0, 119, 118, 1, 0, 119,
    ]);
    expect(result.statistics[0]!.mine.fired).toBe(3);
  });

  it("answers ok, and why not when none can be laid", () => {
    expect(inSetup(`layMine().reason === "in-setup"`)).toBe(true);
    const program = `let last; onTick(() => {
      setSpeed(4); turnBy(2);
      const { ok, reason } = layMine();
      if (reason !== last) log(ok, reason);
      last = reason;
      if (battle.tick === 1) log(layMine().reason);
    });`;
    // With none left the answer is no-ammo, whether or not it has reloaded.
    expect(logged(battle([program], 400))).toEqual([
      [1, true, ""],
      [1, "reloading"],
      [2, false, "reloading"],
      [121, true, ""],
      [122, false, "reloading"],
      [241, true, ""],
      [242, false, "no-ammo"],
    ]);
  });

  it("is refused while the shield is up, and the shield in a tick that has laid one; nor do mines reload behind it", () => {
    const { frames, ...rest } = battle(
      [
        onTicks(
          {
            1: "layMine(); log(raiseShield(0).reason);",
            5: "raiseShield(0); log(layMine().reason);",
            7: "log(layMine().reason);",
            9: "lowerShield();",
          },
          "setSpeed(3);",
        ),
      ],
      10,
    );
    expect(logged({ frames, ...rest })).toEqual([
      [1, "firing"],
      [5, "shield-up"],
      [7, "shield-up"],
    ]);
    expect(frames.map(({ robots }) => robots[0]!.mineReload)).toEqual([
      0, 119, 118, 117, 116, 116, 116, 116, 116, 115, 114,
    ]);
  });

  it("can be done in the tick the shield is lowered, and during a charge", () => {
    const lowering = battle([onTicks({ 2: "raiseShield(0);", 4: "lowerShield(); layMine();" })], 4);
    expect(lowering.frames[4]!.mines).toHaveLength(1);
    expect(battle([onTicks({ 2: "charge();", 4: "layMine();" })], 4).frames[4]!.mines).toHaveLength(1);
  });

  it("can be told from the program's readings, and worked out from the ruleset's numbers", () => {
    const names = [
      "mineAmmo",
      "mineReload",
      "mineDelay",
      "mineTrigger",
      "mineDamage",
      "mineBlastRadius",
      "mineRadarRange",
    ];
    const program = `log(robot.mine, ${names.map((name) => `rules.${name}`).join(", ")});
      ${onTicks({ 1: "layMine();", 2: "log(robot.mine);" }, "setSpeed(3);")}`;
    expect(logged(battle([program], 2))).toEqual([
      [0, { ammo: 3, reloadTicks: 0, ready: true }, 3, 120, 24, 10, 35, 60, 300],
      [2, { ammo: 2, reloadTicks: 119, ready: false }],
    ]);
  });
});

describe("a live mine", () => {
  it("is set off by the robot that laid it, no sooner than it is live, and does 35 to one that stands on it", () => {
    const { frames, result } = battle([onTicks({ 1: "layMine();" })], 30);
    const { x, y } = frames[0]!.robots[0]!;
    expect(frames[24]).toMatchObject({ mines: [{ id: 1 }], happened: [], robots: [{ health: 100 }] });
    expect(frames[25]).toMatchObject({ mines: [], robots: [{ health: 65 }] });
    expect(frames[25]!.happened).toEqual([
      { type: "mineBlast", robot: 0, mine: 1, x, y },
      { type: "hit", robot: 0, by: 0, weapon: "mine", mine: 1, damage: 35, bearing: expect.any(Number), x, y },
    ]);
    expect(result.statistics[0]).toMatchObject({
      damageDealt: 0,
      damageTaken: 35,
      damageToSelf: 35,
      mine: { fired: 1, hit: 0, damage: 0 },
    });
  });

  it("is set off by an edge that comes within 10 units, and does less the further off that edge is", () => {
    const leaving = (speed: number) => battle([onTicks({ 1: "layMine();" }, `setSpeed(${speed});`)], 60);
    // By the tick it goes live the robot is 1 + 23 x 1.25 = 29.75 away, so its edge is 9.75: 35 x (1 - 9.75 / 60) = 29.3.
    expect(mineHits(leaving(1.25))).toMatchObject([{ tick: 25, damage: 29 }]);
    // At 1.3 a tick it is 30.9 away.
    expect(leaving(1.3).frames[60]!.mines).toHaveLength(1);
  });

  it("is set off by another robot, by where that stands once it has moved, and is told of to both", () => {
    // Robot 2 drives to where Robot 1 started and left its mine.
    const [layer] = battle(["", ""], 0, 5).header.robots;
    const listening = `onHit((hit) => log("hit", hit)); onShotLanded((shot) => log("landed", shot));`;
    const recording = battle(
      [
        `${listening} ${onTicks({ 40: "layMine();" }, "turnTo(90); setSpeed(battle.tick > 40 && robot.x < 850 ? 6 : 0);")}`,
        `${GO} ${listening} onTick(() => { go(${place(layer!)}); });`,
      ],
      200,
      5,
    );
    const [hit] = mineHits(recording);
    expect(mineHits(recording)).toHaveLength(1);
    const { tick, damage, bearing } = hit!;
    expect(hit).toMatchObject({ robot: 1, by: 0, x: layer!.x, y: layer!.y });
    const [before, after] = [tick - 1, tick].map((at) => gap(layer!, recording.frames[at]!.robots[1]!));
    expect(before).toBeGreaterThan(10);
    expect(after).toBeLessThanOrEqual(10);
    expect(damage).toBe(Math.round(35 - (35 / 60) * after!));
    expect(logged(recording, 0)).toEqual([[tick + 1, "landed", { weapon: "mine", target: "Robot 2", damage }]]);
    expect(logged(recording, 1)).toEqual([[tick + 1, "hit", { weapon: "mine", damage, bearing }]]);
    const [owner, target] = recording.result.statistics;
    expect(owner).toMatchObject({ damageDealt: damage, damageTaken: 0, mine: { fired: 1, hit: 1, damage } });
    expect(target).toMatchObject({ damageTaken: damage, damageToSelf: 0 });
  });

  it("has a blast that passes through walls", () => {
    // Either side of Divide's lower wall, 63 apart: the far edge is 43 from the mine, and 35 x (1 - 43 / 60) = 9.9.
    const [right, left] = [
      { x: 632, y: 200 },
      { x: 569, y: 200 },
    ];
    const recording = battle(
      [
        `${GO} ${onTicks({ 250: "layMine();" }, `go(${place(right)});`)}`,
        `${GO} onTick(() => { go(${place(left)}); });`,
      ],
      280,
      2,
      divide,
    );
    expect(mineHits(recording).map(({ tick, robot, damage }) => [tick, robot, damage])).toEqual([
      [274, 0, 35],
      [274, 1, 10],
    ]);
  });

  it("goes past a shield, which neither stops it nor pays for it", () => {
    const { frames, result } = battle([onTicks({ 1: "layMine();", 2: "raiseShield(0);" })], 25);
    // 24 ticks of the shield at 0.5.
    expect(frames[25]!.robots[0]).toMatchObject({ health: 65, energy: 88 });
    expect(result.statistics[0]!.shield).toEqual({ hits: 0, damage: 0 });
  });

  it("sets off another that its blast reaches one tick later, however far off the robots are, and none beyond", () => {
    const from = battle([""], 0).header.robots[0]!;
    /** Lays one, then another some way on, and stands on that. */
    const two = (far: number) =>
      battle(
        [
          `${GO} ${onTicks({ 1: "layMine();", 121: "layMine();" }, `if (battle.tick > 1) go(${place(along(from, from.heading, far))});`)}`,
        ],
        160,
      );
    const chained = two(48);
    expect(wentOff(chained)).toEqual([
      [145, 2],
      [146, 1],
    ]);
    // Its edge is 28 from the first one: 35 x (1 - 28 / 60) = 18.7.
    expect(mineHits(chained).map(({ damage }) => damage)).toEqual([35, 19]);
    expect(wentOff(two(64))).toEqual([[145, 2]]);
  });

  describe("on the way of shots", () => {
    // Robot 2 lays its mine as it draws straight away from Robot 1, and stops some way beyond it.
    const [shooter, target] = battle(["", ""], 0, 3).header.robots;
    const away = (Math.atan2(target!.x - shooter!.x, target!.y - shooter!.y) * 180) / Math.PI;
    const minedAt = along(target!, away, 60);
    const fight = (weapon: "gun" | "missile", at: number, laying: number, beyond: number) =>
      battle(
        [
          onTicks({ [at]: `fire("${weapon}");` }, `aimTo(${away});`),
          `${GO} ${onTicks({ [laying]: "layMine();" }, `go(battle.tick <= ${laying} ? ${place(minedAt)} : ${place(along(minedAt, away, beyond))});`)}`,
        ],
        300,
        3,
      );

    it("is set off by a missile's blast, in the same tick", () => {
      const recording = fight("missile", 200, 100, 45);
      const tick = wentOff(recording)[0]![0]!;
      const { happened } = recording.frames[tick]!;
      expect(happened.map(({ type }) => type)).toEqual(["blast", "hit", "mineBlast", "hit"]);
      // The missile strikes the near edge, 25 from the mine: 35 x (1 - 25 / 60) = 20.4.
      expect(happened[1]).toMatchObject({ robot: 1, by: 0, weapon: "missile", damage: 25 });
      expect(happened[3]).toMatchObject({ robot: 1, by: 1, weapon: "mine", damage: 20 });
    });

    it("is not set off by a blast that falls short of it", () => {
      // The near edge is 45 from the mine, and a missile's blast reaches 40.
      const recording = fight("missile", 200, 100, 65);
      expect(recording.result.statistics[0]!.missile.hit).toBe(1);
      expect(recording.frames.at(-1)!.mines).toHaveLength(1);
    });

    it("is passed over by a gun shot", () => {
      const recording = fight("gun", 200, 100, 45);
      expect(recording.result.statistics[0]!.gun.hit).toBe(1);
      expect(recording.frames.at(-1)!.mines).toHaveLength(1);
    });

    it("is not set off by a blast before it is live, then or later", () => {
      const recording = fight("missile", 176, 200, 45);
      const { tick, happened } = recording.frames.find((frame) => frame.happened.some(({ type }) => type === "blast"))!;
      const blast = happened.find((happening) => happening.type === "blast")!;
      const [mine] = recording.frames[tick]!.mines;
      expect(mine!.liveAt).toBeGreaterThan(tick);
      expect(Math.hypot(blast.x - mine!.x, blast.y - mine!.y)).toBeLessThan(40);
      expect(recording.frames.at(-1)!.mines).toEqual([mine]);
    });
  });
});

describe("a mine that outlasts its owner", () => {
  it("still counts what it does as damage dealt by that robot", () => {
    const [layer] = battle(["", "", ""], 0, 6).header.robots;
    const rest = { x: 400, y: 60 };
    const recording = battle(
      [
        `${GO} ${onTicks({ 1: "layMine();" }, `if (battle.tick > 1) go(${place(rest)});`)}`,
        // Shoots the first robot down where it stands, and only then drives to its mine.
        `${GO} let gone = false; onRobotDestroyed(() => { gone = true; });
          onTick(() => { if (gone) return go(${place(layer!)}); aimTo(headingTo(400, 60)); if (battle.tick > 90) fire("gun"); });`,
        "",
      ],
      700,
      6,
    );
    const [hit] = mineHits(recording);
    expect(hit).toMatchObject({ robot: 1, by: 0 });
    expect(recording.frames[hit!.tick]!.robots[0]!.health).toBe(0);
    expect(recording.result.statistics[0]).toMatchObject({
      damageDealt: hit!.damage,
      mine: { fired: 1, hit: 1, damage: hit!.damage },
    });
  });
});

describe("a robot destroyed by a mine", () => {
  it("is told of by whose it was, and is nobody's kill when it was its own", () => {
    const { frames, result } = battle(["onTick(() => { layMine(); });"], 400);
    // 35 each for the mines laid in ticks 1 and 121, and the 30 left for the one laid in tick 241.
    expect(frames).toHaveLength(266);
    expect(frames[265]!.happened).toMatchObject([
      { type: "mineBlast", robot: 0, mine: 3 },
      { type: "hit", damage: 30 },
      { type: "destroyed", robot: 0, by: [{ robot: 0, weapon: "mine" }] },
    ]);
    expect(result.statistics[0]).toMatchObject({ kills: 0, damageToSelf: 100, mine: { fired: 3, hit: 0, damage: 0 } });
  });
});

describe("a mine on radar", () => {
  const start = battle([""], 0).header.robots[0]!;
  /** What a robot finds of the mine it left at its start, looking back from some way north of it. */
  const looking = (far: number, width = 20) => {
    const program = `${GO} ${onTicks(
      { 1: "layMine();", 200: `const seen = scan(180, ${width}); log(seen.mines, robot.y - ${start.y});` },
      `${pointRadar(180, 200)} if (battle.tick > 1) go(${place(along(start, 0, far))});`,
    )}`;
    const [[, mines, distance]] = logged(battle([program], 200)) as [[number, { distance: number }[], number]];
    return { mines, distance };
  };

  it("is found within 300 units, a robot's own mine too, and nothing is told but its bearing and distance", () => {
    const { mines, distance } = looking(290);
    expect(distance).toBeGreaterThan(285);
    expect(mines).toEqual([{ bearing: expect.any(Number), distance: expect.any(Number) }]);
    // Under half of the radar's range, so the error is under half of its 5% at most.
    expect(Math.abs(mines[0]!.distance - distance)).toBeLessThan(0.025 * distance);
    const far = looking(312);
    expect(far.distance).toBeGreaterThan(301);
    expect(far.mines).toEqual([]);
  });

  it("is listed nearest first", () => {
    const program = `${GO} ${onTicks(
      {
        1: "layMine();",
        125: "layMine();",
        240: "log(scan(180, 20).mines.map(({ distance }) => Math.round(distance / 50)));",
      },
      `${pointRadar(180, 240)} if (battle.tick > 1) go(battle.tick <= 125 ? ${place(along(start, 0, 100))} : ${place(along(start, 0, 250))});`,
    )}`;
    expect(logged(battle([program], 240))).toEqual([[240, [3, 5]]]);
  });

  it("is hidden by a wall", () => {
    // From one side of Divide's lower wall to a mine on the other, and with no wall there.
    const found = (arena: typeof divide) =>
      logged(
        battle(
          [
            `${GO} ${onTicks({ 250: "layMine();" }, `go({ x: 660, y: 200 });`)}`,
            `${GO} ${onTicks({ 260: "log(scan(90, 20).mines.length);" }, `${pointRadar(90, 260)} go({ x: 540, y: 200 });`)}`,
          ],
          260,
          2,
          arena,
        ),
        1,
      );
    expect(found(divide)).toEqual([[260, 0]]);
    expect(found({ ...divide, walls: [] })).toEqual([[260, 1]]);
  });
});
