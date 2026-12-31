import { describe, expect, it } from "vitest";
import { angleBetween } from "./angles.ts";
import { divide, openField, type Arena } from "./arena.ts";
import { battle, firstTurn, inSetup, inTick, pointRadar, RADAR_ROUND } from "./testing.ts";

/**
 * A battle of two robots, the first running the test's program and the second doing nothing.
 * With seed 2 in Open field they start 447 apart, well inside radar range.
 */
const duel = (seed = 2, arena: Arena = openField) => {
  const starts = battle(["", ""], 0, seed, arena).header.robots;
  const me = starts[0]!;
  const them = starts[1]!;
  /** The compass heading from the first robot to the second, worked out the long way. */
  const bearing = ((Math.atan2(them.x - me.x, them.y - me.y) * 180) / Math.PI + 360) % 360;
  return {
    me,
    them,
    bearing,
    distance: Math.hypot(them.x - me.x, them.y - me.y),
    /**
     * Asks the first robot's program a question, once its radar points at the second robot or along
     * another heading given; it answers yes by turning 5° clockwise.
     */
    says: (expression: string, along = bearing) => {
      const program = `onTick(() => { ${pointRadar(along)} if (battle.tick === ${RADAR_ROUND} && (${expression})) turnBy(5); });`;
      const [before, after] = battle([program, ""], RADAR_ROUND, seed, arena).frames.slice(-2);
      return Math.round(angleBetween(before!.robots[0]!.heading, after!.robots[0]!.heading) * 1e6) / 1e6 === 5;
    },
  };
};
const reply = (call: string, ok: boolean, reason: string, clamped: boolean) =>
  `(() => { const r = ${call}; return r.ok === ${ok} && r.reason === "${reason}" && r.clamped === ${clamped}; })()`;
const EMPTY = `r.wallSeen === false && r.wallDistance === 0 && r.robots.length === 0 && r.missiles.length === 0 && r.mines.length === 0 && r.replenishments.length === 0`;

describe("a program's scan", () => {
  it("answers with a reply plus heading, wallSeen, wallDistance, robots, missiles, mines and replenishments", () => {
    expect(
      inTick(
        `Object.keys(scan(0, 10)).sort().join() === "clamped,heading,mines,missiles,ok,reason,replenishments,robots,wallDistance,wallSeen"`,
      ),
    ).toBe(true);
    expect(inTick(reply(`scan(0, 10)`, true, "", false))).toBe(true);
    expect(
      inTick(
        `(() => { const r = scan(0, 10); return Array.isArray(r.robots) && Array.isArray(r.missiles) && r.missiles.length === 0; })()`,
      ),
    ).toBe(true);
  });

  it("finds a robot it is pointed at, giving its name, bearing and distance", () => {
    const { bearing, distance, says } = duel();
    expect(distance).toBeLessThan(600);
    expect(says(`scan(${bearing}, 20).robots.length === 1 && scan.length === 2`)).toBe(true);
    expect(says(`scan(${bearing}, 20).robots[0].name === "Robot 2"`)).toBe(true);
    // 447 of 600 away: the error is at most three quarters of 5% on distance and of a quarter of the arc on bearing.
    expect(says(`Math.abs(scan(${bearing}, 20).robots[0].distance - ${distance}) <= ${distance} * 0.0375`)).toBe(true);
    expect(says(`Math.abs(angleBetween(${bearing}, scan(${bearing}, 20).robots[0].bearing)) <= 3.75`)).toBe(true);
    // It never finds itself, and finds nothing when pointed away.
    expect(says(`scan(${bearing} + 180, 45).robots.length === 0`, bearing + 180)).toBe(true);
  });

  it("reveals nothing of a robot but its name, bearing, distance and whether its shield is up", () => {
    const { bearing, says } = duel();
    expect(says(`Object.keys(scan(${bearing}, 20).robots[0]).sort().join() === "bearing,distance,name,shieldUp"`)).toBe(
      true,
    );
  });

  it("does not reach a robot more than 600 away", () => {
    // With seed 4 the two start 671 apart.
    const { bearing, distance, says } = duel(4);
    expect(distance).toBeGreaterThan(600);
    expect(says(`scan(${bearing}, 20).robots.length === 0`)).toBe(true);
  });

  it("is blocked by a wall, and sees through a gap", () => {
    // In Divide, seed 5 puts the upper wall between the two robots; seed 2 puts the gap between them.
    const hidden = duel(5, divide);
    expect(hidden.distance).toBeLessThan(600);
    expect(hidden.says(`scan(${hidden.bearing}, 20).robots.length === 0`)).toBe(true);
    const throughGap = duel(2, divide);
    expect(throughGap.says(`scan(${throughGap.bearing}, 20).robots.length === 1`)).toBe(true);
  });

  it("reports the wall or boundary on its centre line", () => {
    const { x, y } = battle([""], 0).header.robots[0]!;
    const seen = (heading: number) => {
      const program = `onTick(() => { ${pointRadar(heading)} if (battle.tick === ${RADAR_ROUND}) log(scan(${heading}, 10)); });`;
      const [entry] = battle([program], RADAR_ROUND).private[0]!.log;
      return "values" in entry! && entry.values[0];
    };
    // The one robot of a seed-1 battle starts 52 above the bottom boundary and 386 from the right.
    expect(seen(180)).toMatchObject({ wallSeen: true, wallDistance: expect.closeTo(y, 9) });
    expect(seen(90)).toMatchObject({ wallSeen: true, wallDistance: expect.closeTo(1000 - x, 9) });
    expect(seen(0)).toMatchObject({ wallSeen: false, wallDistance: 600 });
  });
});

describe("the radar's turn", () => {
  /** Runs one robot's program and gives its state at the end of each tick, the start first. */
  const states = (program: string, ticks: number) => battle([program], ticks).frames.map((f) => f.robots[0]!);
  const start = states("", 0)[0]!.heading;
  /** How far clockwise of where it started the radar points at the end of each tick. */
  const turned = (program: string, ticks: number) =>
    states(program, ticks).map((s) => Math.round(angleBetween(start, s.radarHeading) * 1e6) / 1e6);

  it("starts from the way the body faces, and with no scan stays still while the body and turret turn", () => {
    for (const { heading, radarHeading } of battle(["", "", ""], 0).frames[0]!.robots)
      expect(radarHeading).toBe(heading);
    const after = states(`onTick(() => { turnBy(6); aimBy(-12); setSpeed(3); });`, 10);
    expect(after[10]!.heading).not.toBeCloseTo(start, 0);
    for (const { radarHeading } of after) expect(radarHeading).toBe(start);
  });

  it("is up to 30° a tick, the shorter way round, and carries on when asked again", () => {
    expect(turned(`onTick(() => { scan(${start} + 100, 10); });`, 5)).toEqual([0, 30, 60, 90, 100, 100]);
    expect(turned(`onTick(() => { scan(${start} - 70, 10); });`, 4)).toEqual([0, -30, -60, -70, -70]);
    expect(turned(`onTick(() => { scan(${start} + 260, 10); });`, 4)).toEqual([0, -30, -60, -90, -100]);
    // It stops where it is as soon as no scan is made.
    expect(turned(`onTick(() => { if (battle.tick < 3) scan(${start} + 100, 10); });`, 5)).toEqual([
      0, 30, 60, 60, 60, 60,
    ]);
  });

  it("is made at once: the scan looks from where the radar gets to, says so, and is not refused for falling short", () => {
    const { bearing, me } = duel();
    const short = angleBetween(me.heading, bearing) > 0 ? 30 : -30;
    expect(Math.abs(angleBetween(me.heading, bearing))).toBeGreaterThan(60);
    const { frames, private: own } = battle([`onTick(() => { log(scan(${bearing}, 20)); });`, ""], RADAR_ROUND, 2);
    const heading = expect.closeTo((me.heading + short + 360) % 360, 9);
    const answers = own[0]!.log.map((entry) => "values" in entry && entry.values[0]);
    // The robot is there to be found, but not along the way the first scan really looked.
    expect(answers[0]).toMatchObject({ ok: true, reason: "", clamped: false, heading, robots: [] });
    expect(answers.at(-1)).toMatchObject({ heading: expect.closeTo(bearing, 9), robots: [{ name: "Robot 2" }] });
    // The recording's account of the scan gives the same heading, and so does the robot's state.
    expect(frames[1]!.happened).toEqual([{ type: "scan", robot: 0, heading, width: 20 }]);
    expect(frames[1]!.robots[0]!.radarHeading).toBe((frames[1]!.happened[0] as { heading: number }).heading);
  });

  it("is told to the program by robot.radarHeading, as it stood at the end of the tick before", () => {
    expect(inTick(`robot.radarHeading === ${start}`)).toBe(true);
    expect(inSetup(`robot.radarHeading === ${start}`)).toBe(true);
    expect(inTick(`scan(${start} + 20, 10).ok && robot.radarHeading === ${start}`)).toBe(true);
    const later = battle(
      [
        `let last = robot.radarHeading; onTick(() => { if (robot.radarHeading === last) aimBy(5); last = scan(${start} + 200, 10).heading; });`,
      ],
      5,
    ).frames.map((f) => f.robots[0]!.turretHeading);
    later.slice(1).forEach((heading, i) => expect(angleBetween(later[i]!, heading)).toBeCloseTo(5, 9));
  });

  it("can be worked out from rules.radarTurnRate", () => {
    expect(inTick("rules.radarTurnRate === 30")).toBe(true);
  });

  it("is not made by a scan that is refused, whose heading is where the radar points", () => {
    expect(turned(`onTick(() => { scan(NaN, 10); scan(${start} + 90); });`, 2)).toEqual([0, 0, 0]);
    expect(turned(`onTick(() => { scan(${start} + 10, 10); scan(${start} + 90, 10); });`, 2)).toEqual([0, 10, 10]);
    expect(inTick(`scan(NaN, 10).heading === ${start}`)).toBe(true);
    expect(inTick(`scan(${start} + 20, 10).heading === scan(0, 10).heading`)).toBe(true);
    expect(inSetup(`scan(0, 10).heading === ${start}`)).toBe(true);
  });

  it("is still made during a charge, which holds the body", () => {
    expect(turned(`onTick(() => { charge(); scan(${start} + 90, 10); });`, 3)).toEqual([0, 30, 60, 90]);
  });
});

describe("the one scan a tick", () => {
  it("refuses a second scan in the same tick with already-scanned, and finds nothing", () => {
    const { bearing, says } = duel();
    expect(
      says(
        `(() => { scan(0, 10); const r = scan(${bearing}, 20); return r.ok === false && r.reason === "already-scanned" && r.clamped === false && ${EMPTY}; })()`,
      ),
    ).toBe(true);
  });

  it("allows one again on the next tick", () => {
    const turn = firstTurn(
      `let seconds = 0; onTick(() => { scan(0, 10); if (battle.tick === 1 && scan(0, 10).ok) turnBy(3); });`,
    );
    expect(turn).toBe(0);
    const later = battle(
      [`onTick(() => { if (battle.tick === 3 && scan(0, 10).ok && !scan(0, 10).ok) aimBy(5); scan(0, 10); });`],
      3,
    ).frames;
    expect(angleBetween(later[2]!.robots[0]!.turretHeading, later[3]!.robots[0]!.turretHeading)).toBeCloseTo(5, 9);
  });

  it("is each robot's own", () => {
    const scanner = `onTick(() => { if (scan(0, 10).ok) aimBy(5); });`;
    const { frames } = battle([scanner, scanner, scanner], 1);
    for (const i of [0, 1, 2])
      expect(angleBetween(frames[0]!.robots[i]!.turretHeading, frames[1]!.robots[i]!.turretHeading)).toBeCloseTo(5, 9);
  });
});

describe("a scan's arc", () => {
  it("is 1° to 45° wide: a width beyond that is clamped and the scan made", () => {
    const { bearing, says } = duel();
    expect(inTick(reply(`scan(0, 1)`, true, "", false))).toBe(true);
    expect(inTick(reply(`scan(0, 45)`, true, "", false))).toBe(true);
    for (const width of [`45.5`, `90`, `360`, `Infinity`, `0.5`, `0`, `-10`]) {
      expect(inTick(reply(`scan(0, ${width})`, true, "", true)), width).toBe(true);
    }
    // Asked for a full circle, it still looks only 22.5° either side: a robot 30° off the centre line is not seen.
    expect(says(`scan(${bearing} + 30, 360).robots.length === 0 `)).toBe(true);
    expect(says(`scan(${bearing} + 20, 360).robots.length === 1`)).toBe(true);
    // Asked for no width at all, it looks half a degree either side.
    expect(says(`scan(${bearing} + 0.4, 0).robots.length === 1`)).toBe(true);
    expect(says(`scan(${bearing} + 0.6, 0).robots.length === 0`)).toBe(true);
  });
});

describe("a scan that makes no sense", () => {
  it("is refused with bad-value and finds nothing", () => {
    for (const call of [
      `scan()`,
      `scan(90)`,
      `scan(NaN, 10)`,
      `scan(90, NaN)`,
      `scan("north", 10)`,
      `scan(90, "wide")`,
      `scan(Infinity, 10)`,
      `scan(null, 10)`,
      `scan({}, [])`,
    ]) {
      expect(
        inTick(
          `(() => { const r = ${call}; return r.ok === false && r.reason === "bad-value" && r.clamped === false && ${EMPTY}; })()`,
        ),
        call,
      ).toBe(true);
    }
  });

  it("does not use up the tick's scan", () => {
    expect(inTick(`(() => { scan(NaN, 10); return scan(0, 10).ok; })()`)).toBe(true);
  });

  it("is refused during setup, like any action", () => {
    expect(
      inSetup(
        `(() => { const r = scan(0, 10); return r.ok === false && r.reason === "in-setup" && r.clamped === false && ${EMPTY}; })()`,
      ),
    ).toBe(true);
    // A scan refused in setup does not count against the first tick's.
    expect(firstTurn(`scan(0, 10); onTick(() => { if (scan(0, 10).ok) turnBy(5); });`)).toBe(5);
  });
});

describe("the recording of a battle", () => {
  it("lists each scan in its tick's account of what happened: who looked, along what heading, with what arc", () => {
    // Each looks along a heading its radar can reach from where it started.
    const [one, , three] = battle(["", "", ""], 0).header.robots.map(({ heading }) => heading);
    const { frames } = battle(
      [
        `onTick(() => { if (battle.tick !== 2) scan(${one} + 10 * battle.tick, 10 * battle.tick); });`,
        ``,
        `onTick(() => { scan(${three} - 20, 30); });`,
      ],
      3,
    );
    const first = (turn: number, width: number) => {
      return { type: "scan", robot: 0, heading: expect.closeTo((one! + turn) % 360, 9), width };
    };
    const third = { type: "scan", robot: 2, heading: expect.closeTo((three! + 340) % 360, 9), width: 30 };
    expect(frames.map((f) => f.happened)).toEqual([[], [first(10, 10), third], [third], [first(30, 30), third]]);
  });

  it("records the arc actually used, and leaves out scans that were refused", () => {
    const { frames } = battle(
      [
        `scan(10, 10); onTick(() => { ${pointRadar(5)} if (battle.tick < ${RADAR_ROUND}) return; scan(NaN, 10); scan(725, 90); scan(50, 10); });`,
      ],
      RADAR_ROUND,
    );
    expect(frames[RADAR_ROUND]!.happened).toEqual([{ type: "scan", robot: 0, heading: 5, width: 45 }]);
  });
});

describe("radar error in a battle", () => {
  // Aims the turret along whatever bearing the radar reports, so the recording shows what the program was told.
  const tracker = (bearing: number) =>
    `onTick(() => { const seen = scan(${bearing}, 45).robots[0]; if (seen) aimTo(seen.bearing); });`;
  const run = (seed: number) =>
    battle([tracker(duel(seed).bearing), ""], 40, seed).frames.map((f) => f.robots[0]!.turretHeading);

  it("is identical when the battle is run again from the same seed", () => {
    const first = run(2);
    expect(run(2)).toEqual(first);
    // The reported bearing wanders from tick to tick, so the turret never settles.
    expect(new Set(first.slice(-10)).size).toBeGreaterThan(5);
  });

  it("does not shift the numbers a program draws from random", () => {
    const draws = `if (battle.tick === 9) turnBy(random() * 6);`;
    const turned = (program: string) => {
      const { frames } = battle([program, ""], 9, 2);
      return angleBetween(frames[8]!.robots[0]!.heading, frames[9]!.robots[0]!.heading);
    };
    const { bearing } = duel();
    expect(turned(`onTick(() => { scan(${bearing}, 45); ${draws} });`)).toBe(turned(`onTick(() => { ${draws} });`));
  });

  it("is each robot's own: one robot's scanning does not change what another is told", () => {
    const { bearing } = duel();
    const watched = (other: string) =>
      battle([tracker(bearing), other], 20, 2).frames.map((f) => f.robots[0]!.turretHeading);
    expect(watched(`onTick(() => { scan(${bearing} + 180, 45); });`)).toEqual(watched(``));
  });
});
