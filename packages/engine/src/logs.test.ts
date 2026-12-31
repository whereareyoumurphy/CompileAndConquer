import { describe, expect, it } from "vitest";
import type { LogEntry } from "./log.ts";
import { battle } from "./testing.ts";

/** The log of the one robot in a battle running this program. */
const logOf = (program: string, ticks = 1) => battle([program], ticks).private[0]!.log;
/** The values of a log's entries, leaving out the game's notes. */
const valuesOf = (entry: LogEntry | undefined) => (entry && "values" in entry ? entry.values : undefined);

describe("a robot's log", () => {
  it("holds what its program logged: the tick, the line of the program that wrote it, and the values", () => {
    const log = logOf(
      `onTick(() => {
        log("speed", robot.speed);
        if (battle.tick === 2) {
          log("second tick");
        }
      });`,
      2,
    );
    expect(log).toEqual([
      { tick: 1, line: 2, values: ["speed", 0] },
      { tick: 2, line: 2, values: ["speed", 0] },
      { tick: 2, line: 4, values: ["second tick"] },
    ]);
  });

  it("keeps the values as data: numbers, text, true and false, lists and records, nested as deep as they go", () => {
    const [entry] = logOf(
      `onTick(() => { log(1.5, "two", true, null, [1, [2, 3]], { at: { x: 4, y: 5 }, names: ["a", "b"] }); });`,
    );
    expect(entry).toMatchObject({
      values: [1.5, "two", true, null, [1, [2, 3]], { at: { x: 4, y: 5 }, names: ["a", "b"] }],
    });
  });

  it("keeps a logged scan result or reply as a structured record", () => {
    const [entry] = logOf(`onTick(() => { log("scan", scan(0, 10), setSpeed(99)); });`);
    expect(entry).toMatchObject({
      values: [
        "scan",
        {
          ok: true,
          reason: "",
          clamped: false,
          wallSeen: expect.any(Boolean),
          wallDistance: expect.any(Number),
          robots: [],
          missiles: [],
          mines: [],
          replenishments: [],
        },
        { ok: true, reason: "", clamped: true },
      ],
    });
  });

  it("may be an entry with no values at all", () => {
    expect(logOf(`onTick(() => { log(); });`)).toEqual([{ tick: 1, line: 1, values: [] }]);
  });

  it("turns what cannot be kept as data into text saying what it was", () => {
    const values = (expression: string) => valuesOf(logOf(`onTick(() => { log(${expression}); });`)[0]);
    expect(values(`undefined, NaN, Infinity, -Infinity`)).toEqual(["undefined", "NaN", "Infinity", "-Infinity"]);
    expect(values(`() => 1, function named() {}, Symbol("s"), 10n`)).toEqual([
      "[function]",
      "[function]",
      "Symbol(s)",
      "10n",
    ]);
    expect(values(`{ a: undefined, b: NaN, c: () => 1 }, [undefined, 2]`)).toEqual([
      { a: "undefined", b: "NaN", c: "[function]" },
      ["undefined", 2],
    ]);
    // A record that contains itself cannot be written out.
    expect(values(`(() => { const loop = { name: "loop" }; loop.self = loop; return loop; })(), "after"`)).toEqual([
      "[cannot be logged]",
      "after",
    ]);
    expect(values(`new Map([[1, 2]]), new Error("oops")`)).toEqual([{}, {}]);
  });

  it("records what setup logged under tick 0", () => {
    expect(logOf(`log("ready", battle.tick);\nonTick(() => { log("go"); });`)).toEqual([
      { tick: 0, line: 1, values: ["ready", 0] },
      { tick: 1, line: 2, values: ["go"] },
    ]);
  });

  it("gives the line of the program's own call, however deep the call was made", () => {
    const log = logOf(
      `const note = (text) => {
        log(text);
      };
      const twice = (text) => [1, 2].forEach(() => note(text));
      onHit(() => {});
      onTick(() => {
        twice("deep");
      });`,
    );
    expect(log.map((entry) => entry.line)).toEqual([2, 2]);
  });

  it("is each robot's own, stored with its program in the recording's private part", () => {
    const programs = [`onTick(() => { log("first"); });`, ``, `onTick(() => { log("third", robot.name); });`];
    const recording = battle(programs, 1);
    expect(recording.private.map((p) => p!.program)).toEqual(programs);
    expect(recording.private.map((p) => p!.log)).toEqual([
      [{ tick: 1, line: 1, values: ["first"] }],
      [],
      [{ tick: 1, line: 1, values: ["third", "Robot 3"] }],
    ]);
  });

  it("is not something a program can read back or reach the game through", () => {
    const [entry] = logOf(
      `onTick(() => { log(typeof log("a"), Object.getOwnPropertyNames(log).sort().join()); });`,
    ).slice(-1);
    expect(valuesOf(entry)).toEqual(["undefined", "length,name"]);
  });
});

describe("the game's notes in a robot's log", () => {
  it("record an error the program let escape, with its message and line, after what the program logged that tick", () => {
    const log = logOf(
      `onTick(() => {
        log("before");
        if (battle.tick === 2) throw new Error("out of ideas");
        log("after");
      });`,
      3,
    );
    expect(log).toEqual([
      { tick: 1, line: 2, values: ["before"] },
      { tick: 1, line: 4, values: ["after"] },
      { tick: 2, line: 2, values: ["before"] },
      { tick: 2, line: 3, note: "error", message: "Error: out of ideas" },
      { tick: 3, line: 2, values: ["before"] },
      { tick: 3, line: 4, values: ["after"] },
    ]);
  });

  it("name the kind of error and where it happened, for the mistakes a program makes by accident", () => {
    const [mistake] = logOf(`onTick(() => {\n  const target = null;\n  aimTo(target.bearing);\n});`);
    expect(mistake).toMatchObject({ tick: 1, line: 3, note: "error" });
    expect((mistake as { message: string }).message).toMatch(/^TypeError: .*bearing/);
    const [unknown] = logOf(`onTick(() => {\n\n  fireEverything();\n});`);
    expect(unknown).toMatchObject({
      line: 3,
      note: "error",
      message: expect.stringMatching(/^ReferenceError: .*fireEverything/),
    });
  });

  it("record an error thrown in an event handler, and anything thrown that is not an error", () => {
    expect(logOf(`onTick(() => {\n  throw "just text";\n});`)).toEqual([
      { tick: 1, line: null, note: "error", message: "Thrown: just text" },
    ]);
    expect(logOf(`onTick(() => { throw { code: 7 }; });`)).toEqual([
      { tick: 1, line: null, note: "error", message: 'Thrown: {"code":7}' },
    ]);
    // Rammed into the boundary, the collide handler throws.
    const log = logOf(`onCollide(() => {\n  throw new RangeError("ouch");\n});\nonTick(() => { setSpeed(6); });`, 400);
    expect(log.length).toBeGreaterThan(0);
    expect(log[0]).toMatchObject({ line: 2, note: "error", message: "RangeError: ouch" });
  });

  it("record an overrun, with a line in the function that was running", () => {
    const log = logOf(
      `const patience = 3;

      onTick(() => {
        log("thinking");
        while (true) {
          robot.x + 1;
        }
      });`,
      2,
    );
    expect(log).toMatchObject([
      { tick: 1, values: ["thinking"] },
      { tick: 1, note: "overrun", message: "The program used up its budget of 5 units and its turn was cut short." },
      { tick: 2, values: ["thinking"] },
      { tick: 2, note: "overrun" },
    ]);
    // The stock QuickJS build cannot say which line of the loop it stopped on, only where the function last made a call or began.
    expect(log[1]!.line).toBeGreaterThanOrEqual(3);
    expect(log[1]!.line).toBeLessThanOrEqual(7);
  });

  it("record a setup that failed, and why: an error, a program that will not parse, or an overrun", () => {
    expect(logOf(`log("starting");\nthrow new Error("no plan");\nonTick(() => { log("never"); });`, 3)).toEqual([
      { tick: 0, line: 1, values: ["starting"] },
      {
        tick: 0,
        line: 2,
        note: "setup-failed",
        message: "Setup failed with Error: no plan. The robot sits idle for the rest of the battle.",
      },
    ]);
    const [syntax] = logOf(`onTick(() => {});\nlet x = ;\n`, 3);
    expect(syntax).toMatchObject({
      tick: 0,
      line: 2,
      note: "setup-failed",
      message: expect.stringMatching(
        /^Setup failed with SyntaxError: .*\. The robot sits idle for the rest of the battle\.$/,
      ),
    });
    const [notAFunction] = logOf(`onTick("soon");`);
    expect(notAFunction).toMatchObject({
      tick: 0,
      line: 1,
      note: "setup-failed",
      message: "Setup failed with TypeError: onTick needs a function. The robot sits idle for the rest of the battle.",
    });
    const overrun = logOf(`onTick(() => { log("never"); });\nwhile (true) {}`, 3);
    expect(overrun).toMatchObject([
      {
        tick: 0,
        note: "setup-failed",
        message: "Setup used up its budget of 50 units. The robot sits idle for the rest of the battle.",
      },
    ]);
    expect(overrun).toHaveLength(1);
  });

  it.each([
    ["the word export in a comment", `// export\nawait 1;\nlog(1);\nonTick(() => log(2));`],
    ["an export", `let a = 1;\nexport {};\nawait 1;`],
    ["its handler set first", `export {};\nonTick(() => log(2));\nawait 1;`],
  ])("record a setup left unfinished at an await, with %s", (_, program) => {
    expect(logOf(program, 3)).toEqual([
      {
        tick: 0,
        line: null,
        note: "setup-failed",
        message:
          "Setup was left unfinished, as happens when a program uses `await` outside any function. The robot sits idle for the rest of the battle.",
      },
    ]);
  });

  it("blame the budget, not the await, when setup used it up before getting there", () => {
    expect(logOf(`export {};\nwhile (true) {}\nawait 1;`)).toMatchObject([
      { tick: 0, note: "setup-failed", message: expect.stringMatching(/^Setup used up its budget of 50 units\./) },
    ]);
  });

  const waiting = (tick: number) => ({
    tick,
    line: null,
    note: "error",
    message:
      "The program left something to run later, as an `await` or a promise's `then` does. The game never comes back to it, so it will not run.",
  });

  it.each([
    ["an await in an async function", `async function wait() { await 1; log("after"); }\nwait();`],
    ["an await in a program that exports", `async function wait() { await 1; log("after"); }\nwait(); export {};`],
    ["a promise's then", `const wait = Promise.resolve(1);\nwait.then(() => log("then"));`],
  ])("record, once, that setup left something to run later: %s", (_, program) => {
    expect(logOf(`${program}\nonTick(() => log("tick"));`, 2)).toEqual([
      waiting(0),
      { tick: 1, line: 3, values: ["tick"] },
      { tick: 2, line: 3, values: ["tick"] },
    ]);
  });

  it("record, once a battle, that a turn left something to run later", () => {
    const program = `onTick(async () => {\n  log("before");\n  if (battle.tick > 1) await 1;\n  log("after");\n});`;
    expect(logOf(program, 3)).toEqual([
      { tick: 1, line: 2, values: ["before"] },
      { tick: 1, line: 4, values: ["after"] },
      { tick: 2, line: 2, values: ["before"] },
      waiting(2),
      { tick: 3, line: 2, values: ["before"] },
    ]);
  });

  it("record what a turn left to run later even if it then failed", () => {
    expect(logOf(`onTick(() => {\n  Promise.resolve(1).then(() => {});\n  throw new Error("oops");\n});`)).toEqual([
      { tick: 1, line: 3, note: "error", message: "Error: oops" },
      waiting(1),
    ]);
  });

  it("say nothing of a promise that nothing waits for, or of a program that only exports", () => {
    expect(logOf(`Promise.resolve(1);\nexport const a = 1;\nonTick(() => {});`, 2)).toEqual([]);
  });

  it("record the memory cap being exceeded, in setup or in a tick", () => {
    const inTick = logOf(`onTick(() => { log("tick"); if (battle.tick === 2) new Float64Array(4000000); });`, 4);
    expect(inTick).toEqual([
      { tick: 1, line: 1, values: ["tick"] },
      { tick: 2, line: 1, values: ["tick"] },
      {
        tick: 2,
        line: null,
        note: "memory-cap",
        message: "The program went over the memory cap of 16 MB. The robot sits idle for the rest of the battle.",
      },
    ]);
    const inSetup = logOf(`const big = new Float64Array(4000000);`, 2);
    expect(inSetup).toEqual([
      {
        tick: 0,
        line: null,
        note: "memory-cap",
        message: "The program went over the memory cap of 16 MB. The robot sits idle for the rest of the battle.",
      },
    ]);
    const hoarding = logOf(`const hoard = []; onTick(() => { for (;;) hoard.push(new Array(1000).fill(1)); });`, 3);
    // Allocating without end, it overruns first; the memory check that follows shuts it down.
    expect(hoarding.map((entry) => "note" in entry && entry.note)).toEqual(["overrun", "memory-cap"]);
  });

  it("do not record refused actions: a program can log the reply itself", () => {
    const log = logOf(
      `setSpeed(1); onTick(() => { setSpeed(NaN); turnTo("north"); fire("laser"); fire("gun"); fire("gun"); scan(0, 10); scan(0, 10); log(scan(0, 10).reason); });`,
      2,
    );
    expect(log).toEqual([
      { tick: 1, line: 1, values: ["already-scanned"] },
      { tick: 2, line: 1, values: ["already-scanned"] },
    ]);
  });

  it("leave the log of a program that never goes wrong to the program", () => {
    expect(logOf(`onTick(() => { setSpeed(6); turnBy(3); scan(0, 20); });`, 50)).toEqual([]);
  });
});

describe("the limits on a log", () => {
  const notes = (log: LogEntry[]) => log.filter((entry) => "note" in entry);
  const written = (log: LogEntry[], tick: number) =>
    log.filter((entry) => entry.tick === tick && "values" in entry).map(valuesOf);

  it("are in the ruleset", () => {
    expect(
      logOf(
        `onTick(() => { log(rules.logEntriesPerTick, rules.logEntryCharacters, rules.logEntriesPerBattle); });`,
      ).map(valuesOf),
    ).toEqual([[20, 2000, 20000]]);
  });

  it("keep 20 entries a tick and drop the rest, with one note from the game", () => {
    const log = logOf(`onTick(() => { for (let i = 1; i <= 25; i++) log(i); });`, 2);
    expect(written(log, 1)).toEqual(Array.from({ length: 20 }, (_, i) => [i + 1]));
    expect(notes(log).filter((n) => n.tick === 1)).toEqual([
      {
        tick: 1,
        line: null,
        note: "log-limit",
        message: "More than 20 entries were logged this tick. The rest were dropped.",
      },
    ]);
    // The note stands where the dropped entries would have been, and the next tick starts afresh.
    expect(log[20]).toMatchObject({ note: "log-limit" });
    expect(written(log, 2)).toHaveLength(20);
    expect(notes(log)).toHaveLength(2);
  });

  it("allow exactly 20 a tick without comment, in setup as in a tick", () => {
    expect(notes(logOf(`onTick(() => { for (let i = 0; i < 20; i++) log(i); });`, 3))).toEqual([]);
    const setup = logOf(`for (let i = 0; i < 30; i++) log(i);`, 0);
    expect(written(setup, 0)).toHaveLength(20);
    expect(notes(setup)).toEqual([
      {
        tick: 0,
        line: null,
        note: "log-limit",
        message: "More than 20 entries were logged this tick. The rest were dropped.",
      },
    ]);
  });

  it("drop an entry longer than 2,000 characters, with one note a tick however many there were", () => {
    // Written out as data, a text of n letters takes n + 4 characters: ["..."].
    const log = logOf(
      `onTick(() => { log("a".repeat(1996)); log("b".repeat(1997)); log("short"); log("c".repeat(5000), [1, 2, 3]); });`,
      2,
    );
    expect(written(log, 1)).toEqual([["a".repeat(1996)], ["short"]]);
    expect(log.filter((entry) => entry.tick === 1).map((entry) => ("note" in entry ? entry.note : "written"))).toEqual([
      "written",
      "log-limit",
      "written",
    ]);
    expect(notes(log)[0]).toEqual({
      tick: 1,
      line: 1,
      note: "log-limit",
      message: "An entry longer than 2,000 characters was dropped, as any other this tick will be.",
    });
    expect(notes(log)).toHaveLength(2);
  });

  it("do not count an entry dropped for its length against the 20 a tick", () => {
    const log = logOf(`onTick(() => { log("x".repeat(3000)); for (let i = 1; i <= 20; i++) log(i); });`);
    expect(written(log, 1)).toHaveLength(20);
    expect(notes(log)).toHaveLength(1);
  });

  it("keep 20,000 entries a battle and drop the rest, with one note for the whole battle", () => {
    // Twenty entries a tick fill the log in 1,000 ticks.
    const log = logOf(`onTick(() => { for (let i = 0; i < 20; i++) log(battle.tick); });`, 1100);
    expect(log.filter((entry) => "values" in entry)).toHaveLength(20000);
    expect(notes(log)).toEqual([
      {
        tick: 1001,
        line: null,
        note: "log-limit",
        message: "The log is full at 20,000 entries. Nothing more the program logs in this battle is kept.",
      },
    ]);
    expect(log.at(-1)).toMatchObject({ tick: 1001 });
  });

  it("never drop the game's own notes, and do not count them", () => {
    // Twenty entries and then an error every tick: every error is noted, and the log still fills only at tick 1,000.
    const log = logOf(`onTick(() => { for (let i = 0; i < 20; i++) log(i); throw new Error("again"); });`, 1010);
    expect(notes(log).filter((n) => "note" in n && n.note === "error")).toHaveLength(1010);
    expect(log.filter((entry) => "values" in entry)).toHaveLength(20000);
    expect(notes(log).filter((n) => "note" in n && n.note === "log-limit")).toHaveLength(1);
  });
});

describe("the budget a program used", () => {
  const used = (program: string, ticks: number) => battle([program], ticks).private[0]!.budgetUsed;

  it("is recorded for every tick in whole units, setup first", () => {
    const light = used(`onTick(() => { setSpeed(6); });`, 5);
    // One figure for setup and one for each tick; a light program uses none.
    expect(light).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it("counts the work done: more for a longer loop, and no more than the budget for an overrun", () => {
    const busy = used(
      `onTick(() => { if (battle.tick === 2) for (let i = 0; i < 8000; i++) {} if (battle.tick === 4) while (true) {} });`,
      5,
    );
    expect(busy[1]).toBe(0);
    expect(busy[2]).toBeGreaterThanOrEqual(1);
    expect(busy[2]).toBeLessThan(5);
    expect(Number.isInteger(busy[2])).toBe(true);
    expect(busy[3]).toBe(0);
    expect(busy[4]).toBe(5);
    expect(busy[5]).toBe(0);
  });

  it("counts setup's work against setup's own budget", () => {
    expect(used(`for (let i = 0; i < 60000; i++) {}`, 1)[0]).toBeGreaterThan(5);
    expect(used(`while (true) {}`, 2)).toEqual([50, 0, 0]);
  });

  it("is nothing for a robot that is idle or destroyed", () => {
    // Setup fails, so the robot is idle from the start.
    expect(used(`while (true) {} onTick(() => { for (let i = 0; i < 8000; i++) {} });`, 3).slice(1)).toEqual([0, 0, 0]);
    // A robot that blows itself up against the boundary: its program is busy every tick until then.
    const kamikaze = `onTick(() => { for (let i = 0; i < 8000; i++) {} turnTo(0); aimTo(0); setSpeed(6); if (robot.y > battle.arenaHeight - 21) fire("missile"); });`;
    const recording = battle([kamikaze, `throw new Error("idle from the start");`], 600, 2);
    const fell = recording.frames.find((f) => f.happened.some((h) => h.type === "destroyed"))!.tick;
    const figures = recording.private[0]!.budgetUsed;
    expect(figures).toHaveLength(recording.frames.length);
    expect(figures[fell]).toBeGreaterThanOrEqual(1);
    expect(recording.private[1]!.budgetUsed.every((units) => units === 0)).toBe(true);
  });
});
