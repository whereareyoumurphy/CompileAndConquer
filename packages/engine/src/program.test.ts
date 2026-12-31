import quickjsPackage from "@jitl/quickjs-wasmfile-release-sync/package.json" with { type: "json" };
import { describe, expect, it } from "vitest";
import enginePackage from "../package.json" with { type: "json" };
import { angleBetween } from "./angles.ts";
import { battle, drive, firstTurn, inSetup, inTick } from "./testing.ts";

/** A number between -6 and 6 worked out inside a program, read back as a turn. */
const numberInTick = (expression: string) => firstTurn(`onTick(() => { turnBy(${expression}); });`);

const speeds = (states: { speed: number }[]) => states.map((s) => s.speed);

describe("a program", () => {
  it("is JavaScript text whose tick handler drives its robot", () => {
    const states = drive(3, `onTick(() => { setSpeed(6); });`);
    expect(speeds(states)).toEqual([0, 0.5, 1, 1.5]);
  });

  it("may do nothing at all", () => {
    expect(speeds(drive(3, ``))).toEqual([0, 0, 0, 0]);
    expect(speeds(drive(3, `const plan = "none";`))).toEqual([0, 0, 0, 0]);
  });

  it("keeps its own variables from tick to tick", () => {
    // Counts its ticks, and sets off only on the fourth.
    const states = drive(5, `let ticks = 0; onTick(() => { ticks++; if (ticks >= 4) setSpeed(6); });`);
    expect(speeds(states)).toEqual([0, 0, 0, 0, 0.5, 1]);
  });

  it("has its own instance in every robot, copies of one program included", () => {
    // Each copy speeds up only on its own count; a shared counter would reach 4 after two ticks.
    const copy = `let ticks = 0; onTick(() => { ticks++; if (ticks >= 4) setSpeed(6); });`;
    const { frames } = battle([copy, copy, copy], 5);
    for (const robot of [0, 1, 2]) {
      expect(frames.map((f) => f.robots[robot]!.speed)).toEqual([0, 0, 0, 0, 0.5, 1]);
    }
  });
});

describe("readings", () => {
  it("describe the robot as it stood at the end of the previous tick", () => {
    // Speeds up until it reads a speed of 2, then asks for a stop for that one tick.
    const states = drive(8, `onTick(() => { setSpeed(robot.speed >= 2 ? 0 : 6); });`);
    expect(speeds(states)).toEqual([0, 0.5, 1, 1.5, 2, 1, 1.5, 2, 1]);
  });

  it("give the tick being played, the first being 1", () => {
    const states = drive(4, `onTick(() => { if (battle.tick === 3) setSpeed(6); });`);
    expect(speeds(states)).toEqual([0, 0, 0, 0.5, 1]);
  });

  it("give the robot's name and position, and the arena's size", () => {
    const { header } = battle([""], 0);
    const { x, y, heading } = header.robots[0]!;
    expect(
      inTick(`robot.name === "Robot 1" && robot.x === ${x} && robot.y === ${y} && robot.heading === ${heading}`),
    ).toBe(true);
    expect(inTick(`battle.arenaWidth === 1000 && battle.arenaHeight === 1000`)).toBe(true);
  });

  it("are there during setup too, as the robot stands at the start", () => {
    const { x } = battle([""], 0).header.robots[0]!;
    expect(inSetup(`robot.x === ${x} && robot.speed === 0 && battle.tick === 0`)).toBe(true);
  });

  it("are fixed for the tick: a program cannot change them", () => {
    expect(inTick(`(() => { try { robot.x = -1; } catch {} return robot.x !== -1; })()`)).toBe(true);
    expect(inTick(`(() => { try { battle.tick = 99; } catch {} return battle.tick === 1; })()`)).toBe(true);
    // Asking for a turn does not move the heading a program reads later in the same tick.
    expect(
      inTick(`(() => { const before = robot.heading; turnTo(before + 90); return robot.heading === before; })()`),
    ).toBe(true);
  });

  it("include the ruleset's numbers", () => {
    expect(
      inTick(`rules.topSpeedForward === 6 && rules.topSpeedReverse === 3 && rules.acceleration === 0.5 &&
        rules.braking === 1 && rules.bodyTurnRate === 6 && rules.robotRadius === 20 && rules.tickBudget === 5 &&
        rules.turretTurnRate === 12 && rules.radarRange === 600 && rules.radarArcMin === 1 && rules.radarArcMax === 45 &&
        rules.radarDistanceError === 0.05 && rules.radarBearingError === 0.25`),
    ).toBe(true);
    expect(
      inTick(`(() => { try { rules.topSpeedForward = 60; } catch {} return rules.topSpeedForward === 6; })()`),
    ).toBe(true);
  });
});

describe("an action's reply", () => {
  const reply = (call: string, ok: boolean, reason: string, clamped: boolean) =>
    `(() => { const r = ${call}; return r.ok === ${ok} && r.reason === "${reason}" && r.clamped === ${clamped}; })()`;
  /** Whether the robot is under way after a few ticks of this handler body. */
  const moves = (body: string) => drive(3, `onTick(() => { ${body} });`)[3]!.speed !== 0;

  it("is ok for a sensible value", () => {
    expect(inTick(reply("setSpeed(4)", true, "", false))).toBe(true);
    expect(inTick(reply("setSpeed(-3)", true, "", false))).toBe(true);
    expect(moves(`if (${reply("turnTo(725)", true, "", false)}) setSpeed(6);`)).toBe(true);
    expect(moves(`if (${reply("turnBy(-400)", true, "", false)}) setSpeed(6);`)).toBe(true);
  });

  it("says when a number beyond a limit was clamped, and accepts it", () => {
    expect(inTick(reply("setSpeed(7)", true, "", true))).toBe(true);
    expect(inTick(reply("setSpeed(-3.5)", true, "", true))).toBe(true);
    expect(inTick(reply("setSpeed(Infinity)", true, "", true))).toBe(true);
    // Squares up to open ground first, so the boundary does not get in the way of reaching top speed.
    const flatOut = `const open = robot.x < 500 ? 90 : 270; onTick(() => { turnTo(open); if (battle.tick > 30) setSpeed(1000); });`;
    expect(speeds(drive(50, flatOut)).at(-1)).toBe(6);
  });

  it("refuses a meaningless value with bad-value and changes nothing", () => {
    for (const value of [`NaN`, `"fast"`, `undefined`, `null`, `{}`, `[3]`, `true`, ``]) {
      expect(inTick(reply(`setSpeed(${value})`, false, "bad-value", false)), `setSpeed(${value})`).toBe(true);
    }
    for (const call of [`turnTo(NaN)`, `turnTo(Infinity)`, `turnBy("90")`, `turnBy(-Infinity)`, `turnTo()`]) {
      expect(moves(`if (${reply(call, false, "bad-value", false)}) setSpeed(6);`), call).toBe(true);
    }
    // The earlier order stands.
    expect(speeds(drive(3, `onTick(() => { setSpeed(6); setSpeed(NaN); });`))).toEqual([0, 0.5, 1, 1.5]);
    expect(firstTurn(`onTick(() => { turnBy(5); turnBy(NaN); turnTo("north"); });`)).toBe(5);
  });

  it("refuses every action during setup", () => {
    for (const call of [`setSpeed(6)`, `turnTo(90)`, `turnBy(5)`]) {
      expect(inSetup(reply(call, false, "in-setup", false)), call).toBe(true);
    }
    const states = drive(3, `setSpeed(6); turnBy(5);`);
    expect(states[3]).toEqual(states[0]);
  });
});

describe("the sandbox", () => {
  it("gives a program no dates, no timers and no built-in random function", () => {
    for (const name of ["Date", "Math.random", "setTimeout", "setInterval", "queueMicrotask", "performance"]) {
      expect(inSetup(`typeof ${name} === "undefined"`), name).toBe(true);
    }
  });

  it("exposes nothing but the language and the robot API", () => {
    const language = `Error EvalError RangeError ReferenceError SyntaxError TypeError URIError InternalError AggregateError
      Array Object Function Iterator parseInt parseFloat isNaN isFinite decodeURI decodeURIComponent encodeURI
      encodeURIComponent escape unescape Infinity NaN undefined eval Number Boolean String Math Reflect Symbol
      globalThis BigInt RegExp JSON Proxy Map Set WeakMap WeakSet ArrayBuffer SharedArrayBuffer Uint8ClampedArray
      Int8Array Uint8Array Int16Array Uint16Array Int32Array Uint32Array BigInt64Array BigUint64Array Float16Array
      Float32Array Float64Array DataView Promise WeakRef FinalizationRegistry`;
    const api = `setSpeed turnTo turnBy aimTo aimBy raiseShield lowerShield charge layMine fire scan log onHit onShieldHit onCollide onShotLanded onReplenished onRobotDestroyed random budgetLeft angleBetween headingTo distanceTo pointAt aimedAt onTick robot battle rules`;
    const allowed = JSON.stringify(`${language} ${api}`.split(/\s+/));
    expect(inTick(`Object.getOwnPropertyNames(globalThis).every((name) => ${allowed}.includes(name))`)).toBe(true);
    expect(inTick(`${JSON.stringify(api.split(" "))}.every((name) => name in globalThis)`)).toBe(true);
  });

  it("keeps the game's side out of reach of the API's own functions", () => {
    // Nothing hangs off the API functions, and the reply is a plain record.
    expect(inTick(`Object.getOwnPropertyNames(setSpeed).sort().join() === "length,name"`)).toBe(true);
    expect(inTick(`Object.keys(setSpeed(1)).sort().join() === "clamped,ok,reason"`)).toBe(true);
    expect(
      inTick(
        `(() => { try { return typeof Function("return this")().process === "undefined"; } catch { return true; } })()`,
      ),
    ).toBe(true);
    expect(
      inTick(`typeof require === "undefined" && typeof process === "undefined" && typeof fetch === "undefined"`),
    ).toBe(true);
  });

  it("gives each robot seeded random numbers of its own", () => {
    expect(
      inTick(`(() => { const a = random(), b = random(); return a >= 0 && a < 1 && b >= 0 && b < 1 && a !== b; })()`),
    ).toBe(true);
    // Two copies turn by their first random number: each gets a different one, the same on every run.
    const turner = `onTick(() => { if (battle.tick === 1) turnBy(random() * 6); });`;
    const turns = (seed: number) => {
      const { frames } = battle([turner, turner], 1, seed);
      return [0, 1].map((i) => angleBetween(frames[0]!.robots[i]!.heading, frames[1]!.robots[i]!.heading));
    };
    const [first, second] = turns(4);
    expect(first).not.toBe(second);
    expect(turns(4)).toEqual([first, second]);
    expect(turns(5)).not.toEqual([first, second]);
  });

  it("records the pinned QuickJS version with the battle", () => {
    const { version } = quickjsPackage;
    expect(battle([""], 0).header.quickjsVersion).toBe(`quickjs-emscripten ${version} release-sync`);

    // Pinned exactly: no range that could drift to another build.
    const { dependencies } = enginePackage;
    expect(dependencies["@jitl/quickjs-wasmfile-release-sync"]).toBe(version);
    expect(dependencies["quickjs-emscripten-core"]).toBe(version);
  });
});

describe("the budget", () => {
  it("starts each tick at 5 units", () => {
    expect(numberInTick(`budgetLeft()`)).toBe(5);
  });

  it("runs down as the program works", () => {
    // Thousands of loop turns cost at least a unit; the program is still running, so some is left.
    expect(
      inTick(
        `(() => { for (let i = 0; i < 20000; i++) {} const left = budgetLeft(); return left < 5 && left >= 0 && Number.isInteger(left); })()`,
      ),
    ).toBe(true);
  });

  it("cuts an infinite loop off, keeps the actions already requested, and runs the program again next tick", () => {
    const states = drive(
      4,
      `let ticks = 0; onTick(() => { ticks++; if (ticks >= 3) setSpeed(6); while (true) {} setSpeed(0); });`,
    );
    // The counter survived each overrun, and the speed set before the loop counted.
    expect(speeds(states)).toEqual([0, 0, 0, 0.5, 1]);
  });

  it("cannot be dodged by catching the overrun", () => {
    const states = drive(
      3,
      `onTick(() => { setSpeed(6); try { while (true) {} } catch { setSpeed(0); } finally { setSpeed(0); } });`,
    );
    expect(speeds(states)).toEqual([0, 0.5, 1, 1.5]);
  });

  it("allows about 5 units of work in a tick and no more", () => {
    // Each pass of the outer loop is a few units of work; the handler records how far it got by turning.
    const passes = numberInTick(
      `(() => { let passes = 0; turnBy(0); for (;;) { for (let i = 0; i < 2500; i++) {} passes++; turnBy(passes / 10); } })()`,
    );
    expect(passes).toBeGreaterThan(0.2);
    expect(passes).toBeLessThan(3);
  });

  it("gives setup 50 units, and leaves a robot idle for the whole battle if setup overruns", () => {
    expect(inSetup(`budgetLeft() === 50`)).toBe(true);
    // More work than a tick allows, but well within setup's allowance.
    expect(speeds(drive(2, `for (let i = 0; i < 60000; i++) {} onTick(() => { setSpeed(6); });`))).toEqual([0, 0.5, 1]);
    // The handler was registered before the endless loop, yet the robot never moves.
    const states = drive(5, `onTick(() => { setSpeed(6); turnBy(5); }); while (true) {}`);
    expect(states[5]).toEqual(states[0]);
  });
});

describe("a program that goes wrong", () => {
  it("loses the rest of its turn to a thrown error, and runs again next tick", () => {
    const states = drive(
      4,
      `let ticks = 0; onTick(() => { ticks++; if (ticks >= 3) setSpeed(6); null.oops; setSpeed(0); });`,
    );
    expect(speeds(states)).toEqual([0, 0, 0, 0.5, 1]);
  });

  it("sits idle for the whole battle if setup throws or will not parse", () => {
    for (const program of [
      `onTick(() => { setSpeed(6); }); throw new Error("no");`,
      `onTick(() => { setSpeed(6); }); let x = ;`,
      `onTick("not a function");`,
    ]) {
      const states = drive(5, program);
      expect(states[5], program).toEqual(states[0]);
    }
  });

  it("is stopped by the memory cap and sits idle for the rest of the battle", () => {
    // Sets off, then on tick 3 allocates without end: from there it is idle, braking to a halt and never steering again.
    const states = drive(
      20,
      `const hoard = [];
      onTick(() => {
        setSpeed(1);
        turnBy(5);
        if (battle.tick < 3) return;
        for (;;) hoard.push(new Array(1000).fill(battle.tick));
      });`,
    );
    const turnedAt = (tick: number) => angleBetween(states[tick - 1]!.heading, states[tick]!.heading);
    expect(turnedAt(2)).toBeCloseTo(5, 9);
    for (let tick = 3; tick <= 20; tick++) expect(turnedAt(tick)).toBe(0);
    expect(speeds(states).slice(0, 6)).toEqual([0, 0.5, 1, 0, 0, 0]);
  });

  it("is stopped by the memory cap in setup too", () => {
    const states = drive(
      3,
      `onTick(() => { setSpeed(6); }); const hoard = []; for (;;) hoard.push(new Array(1000).fill(1));`,
    );
    expect(states[3]).toEqual(states[0]);
  });

  it("is stopped soon after it goes over the memory cap, and not only once its budget is spent", () => {
    // Each takes about 8 MB in 1,000 pushes, and would take over 100 MB in a tick's budget and 1 GB in setup's.
    const hoard = `for (;;) hoard.push(new Array(1000).fill(1));`;
    for (const [turn, program] of [
      [0, `const hoard = []; ${hoard}`],
      [1, `const hoard = []; onTick(() => { ${hoard} });`],
    ] as const) {
      const { log, budgetUsed } = battle([program], 3).private[0]!;
      expect(
        log.map((entry) => "note" in entry && [entry.tick, entry.note]),
        program,
      ).toEqual([[turn, "memory-cap"]]);
      expect(budgetUsed[turn], program).toBeLessThanOrEqual(2);
    }
  });

  it.each([
    ["in an async function, which takes the error for its own", 1, `onTick(() => { (async () => { HOARD })(); });`],
    [
      "in an async function, on a tick before one with an error",
      2,
      `onTick(() => { if (battle.tick === 2) (async () => { HOARD })(); if (battle.tick === 3) null.oops; });`,
    ],
    ["in an async function in setup", 0, `(async () => { HOARD })();`],
    ["in a module that is left unfinished", 0, `{ HOARD } await null; export const a = 1;`],
    ["while the error it threw is read, in setup", 0, `throw { get message() { HOARD } };`],
    ["while the error it threw is read, in a tick", 1, `onTick(() => { throw { get message() { HOARD } }; });`],
  ])("is shut down, and told why, when it goes over the memory cap %s", (_, turn, program) => {
    const hoard = `const hoard = []; for (;;) hoard.push(new Array(1000).fill(1));`;
    const { log } = battle([program.replace("HOARD", hoard)], 5).private[0]!;
    expect(log.map((entry) => "note" in entry && [entry.tick, entry.note])).toEqual([[turn, "memory-cap"]]);
  });

  it("is told that it went over the memory cap even when the game finds out while giving it its readings", () => {
    /** Takes 24 MB in quiet steps on tick 1, after so many passes of a loop. */
    const afterPasses = (passes: number, ticks: number) =>
      battle(
        [
          `let big;
          onTick(() => {
            if (battle.tick > 1) return;
            for (let i = 0; i < ${passes}; i++) {}
            big = [1, 2, 3].map(() => new Float64Array(1000000));
          });`,
        ],
        ticks,
      ).private[0]!;
    // The fewest passes that use up a unit in tick 1. With a few less, it is used up soon after: often in the readings.
    let [without, using] = [0, 20_000];
    while (using - without > 1) {
      const passes = Math.floor((without + using) / 2);
      if (afterPasses(passes, 1).budgetUsed[1]! > 0) using = passes;
      else without = passes;
    }
    for (let passes = using - 40; passes < using; passes += 4) {
      const notes = afterPasses(passes, 31).log.map((entry) => "note" in entry && entry.note);
      expect(notes, `${passes} passes`).toEqual(["memory-cap"]);
    }
  });

  it("is stopped by the memory cap even when the memory is taken in one quiet step", () => {
    // 32 MB in a single allocation costs no budget at all.
    const inSetup = drive(3, `onTick(() => { setSpeed(6); }); const big = new Float64Array(4000000);`);
    expect(inSetup[3]).toEqual(inSetup[0]);
    const inTick = drive(5, `onTick(() => { setSpeed(6); if (battle.tick === 4) new Float64Array(4000000); });`);
    // Under way until tick 4, then idle: its orders are dropped and it brakes to a halt.
    expect(speeds(inTick)).toEqual([0, 0.5, 1, 1.5, 0.5, 0]);

    // Three 8 MB pieces taken on tick 2 and then held: the robot is idle by the next time its memory is measured.
    const states = drive(
      60,
      `let big = null;
      onTick(() => { if (battle.tick === 2) big = [1, 2, 3].map(() => new Float64Array(1000000)); turnBy(5); });`,
    );
    const turnedAt = (tick: number) => angleBetween(states[tick - 1]!.heading, states[tick]!.heading);
    expect(turnedAt(2)).toBeCloseTo(5, 9);
    for (let tick = 33; tick <= 60; tick++) expect(turnedAt(tick)).toBe(0);
  });

  it("is left alone while it stays under the memory cap", () => {
    // About 4 MB held for the whole battle.
    const states = drive(
      90,
      `const kept = new Float64Array(500000); onTick(() => { kept[battle.tick] = 1; turnBy(5); });`,
    );
    expect(angleBetween(states[89]!.heading, states[90]!.heading)).toBeCloseTo(5, 9);
  });

  it("gets an ordinary error for runaway recursion, which it can catch", () => {
    for (const dive of [
      `(function dive() { dive(); })()`,
      `(function dive() { [1].map(dive); })()`,
      `JSON.parse("[".repeat(100000) + "]".repeat(100000))`,
      `eval("(".repeat(50000) + "1" + ")".repeat(50000))`,
      `(() => { let deep = {}; const top = deep; for (let i = 0; i < 3000; i++) deep = deep.inner = {}; return JSON.stringify(top); })()`,
    ]) {
      const states = drive(3, `onTick(() => { try { ${dive}; } catch { setSpeed(6); } });`);
      expect(speeds(states), dive).toEqual([0, 0.5, 1, 1.5]);
    }
  });

  it("does not disturb the other robots", () => {
    const steady = `onTick(() => { setSpeed(2); });`;
    const alone = battle([steady, ``, ``, ``, ``], 30, 6).frames.map((f) => f.robots[0]);
    const amongWrecks = battle(
      [
        steady,
        `while (true) {}`,
        `onTick(() => { while (true) {} });`,
        `const hoard = []; onTick(() => { for (;;) hoard.push(new Array(1000).fill(1)); });`,
        `onTick(() => { (function dive() { dive(); })(); });`,
      ],
      30,
      6,
    ).frames.map((f) => f.robots[0]);
    expect(amongWrecks).toEqual(alone);
  });
});
