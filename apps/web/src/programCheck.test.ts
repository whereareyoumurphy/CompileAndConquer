import { loadSandbox, openField, runBattle, type ConvertedProgram } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { checkProgram } from "./programCheck.ts";

const sandbox = await loadSandbox();
const check = (program: string) => checkProgram(sandbox, program);

// Types that take up lines of their own, and every way of writing one that spreads over lines.
const typed = `interface Sighting {
  bearing: number;
  distance: number;
}

type Mode = "search" | "attack";
enum Side {
  Left = 1,
  Right,
}

class Memory {
  last?: Sighting;
  constructor(
    private mode: Mode,
    readonly side = Side.Right,
  ) {}
  say(): string { return this.mode + this.side; }
}
const memory = new Memory("search" as
  Mode);
log("ready", memory.say());

onTick(() => {
  const seen = scan(robot.turretHeading, 30);
  if (battle.tick === 2) {
    log("second tick", seen!.robots.length);
    memory.last.bearing;
  }
});
`;

describe("a program written with types", () => {
  it("runs in a battle, with its log pointing at the lines the player wrote", () => {
    const { converted, refusal } = check(typed);
    expect(refusal).toBeNull();
    const robots = [{ name: "Typed", program: typed, converted: converted! }];
    const recording = runBattle({ arena: openField, robots, seed: 1, timeLimit: 3 }, sandbox);

    expect(recording.private[0]!.program).toBe(typed);
    expect(recording.private[0]!.log).toEqual([
      { tick: 0, line: 22, values: ["ready", "search2"] },
      { tick: 2, line: 27, values: ["second tick", 0] },
      { tick: 2, line: 28, note: "error", message: "TypeError: cannot read property 'bearing' of undefined" },
    ]);
  });
});

describe("a program that cannot fight", () => {
  it.each([
    ["a bracket left open", `onTick(() => {\n  setSpeed(3;\n});`, 2],
    ["a name declared twice", `interface Sighting {\n  bearing: number;\n}\nlet look = 0;\nlet look = 1;`, 5],
    ["a return outside any function", `onTick(() => {});\n\nreturn;`, 3],
  ])("is refused with the line: %s", (_, program, line) => {
    expect(check(program)).toEqual({
      converted: null,
      refusal: { line, message: expect.stringMatching(/^SyntaxError: /) },
    });
  });

  it("is refused with the line for importing something, since there is nothing to import", () => {
    const program = `\nimport { speed } from "./speeds";\nonTick(() => { setSpeed(speed); });`;
    expect(check(program).refusal).toEqual({ line: 2, message: expect.stringContaining("speeds") });
  });

  // Sucrase itself blames the arrow of the outermost function that the mistake is in.
  it.each([
    ["in a handler", `onTick(() => {\n  log(1);\n  let x = ;\n});`, 3],
    ["where a bracket closes nothing", `onTick(() => {\n  log(1);\n  let x = );\n});`, 3],
    ["in a handler with a typed parameter", `onHit((hit: HitEvent) => {\n  log(hit.damage;\n});`, 2],
    ["in a handler with a typed result", `onTick((): void => {\n  setSpeed(3;\n});`, 2],
    ["in a function within a handler", `onTick(() => {\n  const f = () => {\n    log(1;\n  };\n});`, 3],
    ["in the second handler", `onTick(() => {\n  log(1);\n});\nonHit((hit) => {\n  log(2 3);\n});`, 5],
    ["in a function without a block", `const f = (x) =>\n  log(x;\nlog(1);`, 2],
    ["in a type with two lists of its own types", `log(1);\nlet x: <T><U>() => void;`, 2],
    ["at the end, for a handler never closed", `onTick(() => {\n  log(1);\n`, 3],
    ["in what a function takes, not after its sound body", `const f = (1) => {\n  log(1);\n};\nlog(2);`, 1],
  ])("is told the line the mistake is on: %s", (_, program, line) => {
    expect(check(program).refusal!.line).toBe(line);
  });

  it.each([
    ["with a result of several parts", `const f = (x: number): { a: 1; b: 2 } => {\n  log(1);\n  log(1 2);\n};`, 3],
    ["whose result is a function", `const f = (x: number): (() => void) => {\n  log(1);\n  log(1 2);\n};`, 3],
    ["with a type of its own", `const f = <T,>(x: T) => {\n  log(1);\n  log(1 2);\n};`, 3],
  ])("is told the line the mistake is on in a function %s", (_, program, line) => {
    expect(check(program).refusal!.line).toBe(line);
  });

  it.each([
    ["an object", "(x: number): {\n  a: number;\n}"],
    ["one of several", "(x: number): 'a' |\n  'b'"],
    ["a function in brackets", "(x: number): ((\n  a: number,\n) => void)"],
    ["a function", "(x: number): (\n  a: number,\n) => () => void"],
    ["what it says of a parameter", "(x: any): x is {\n  a: number;\n}"],
    ["an object, after a type of its own", "<T,>(x: T): {\n  a: T;\n}"],
    ["an object, after a type of its own that extends another", "<T extends object>(x: T): {\n  a: T;\n}"],
    ["an object, after a type that extends on a new line", "<T\n  extends object>(x: T): {\n  a: T;\n}"],
    ["an object, after a type of its own with a default", "<T = object>(x: T): {\n  a: T;\n}"],
  ])("is told the mistake in a function whose result's type is over several lines: %s", (_, head) => {
    const { line, message } = check(`const f = ${head} => {\n  let b = );\n};`).refusal!;
    expect({ line, message }).toEqual({ line: head.split("\n").length + 1, message: "SyntaxError: Unexpected token" });
  });

  // There Sucrase takes the type for something else at first, and blames a place inside it.
  it.each([
    ["an object, in a conditional", "true ? (x: number): {\n  a: number;\n} => {", "} : 1"],
    ["one of several, in a conditional", "true ? (x: number): 'a' |\n  'b' => {", "} : 1"],
    ["a list of functions, in a conditional", "true ? (x: number): (() => void)[] => {", "} : 1"],
    ["an object of any names", "true ? (x: any): { [k: string]: number } => {", "} : 1"],
    ["an object of any names, over lines", "true ? (x: any): {\n  [k: string]: number;\n} => {", "} : 1"],
    ["an object that cannot change", "true ? (x: any): { readonly a: number } => {", "} : 1"],
    ["an object with methods", "true ? (x: any): {\n  f(): void;\n  g(): void;\n} => {", "} : 1"],
    ["a function whose result has a method", "true ? (x: any): (a: number) => { b(): void } => {", "} : 1"],
    ["one after a space", "true ? (x: any) : (() => void)[] => {", "} : 1"],
    ["one after a comment and a line break", "true ? (x: any) /* a */ // b\n  : {\n  a: number;\n} => {", "} : 1"],
    ["what it says of a parameter, in a call", "log((x: any): x is {\n  a: number;\n} => {", "})"],
  ])("is told the mistake in a function whose result's type is itself blamed: %s", (_, before, after) => {
    const { line, message } = check(`const f = ${before}\n  let b = );\n${after};`).refusal!;
    expect({ line, message }).toEqual({
      line: before.split("\n").length + 1,
      message: "SyntaxError: Unexpected token",
    });
  });

  // More of these would hang the test if the check slowed down with each one, so there are just enough to tell.
  it.each([
    ["a banner", "/".repeat(42)],
    ["comments with slashes in them", "// // turn\n".repeat(17)],
    ["comments beside each other", "/* a */".repeat(32)],
  ])("is told of a mistake in under half a second after a bracket and %s", (_, comments) => {
    const start = performance.now();
    const program = `log(1)\n${comments}\nlet b = );`;
    expect(check(program).refusal!.line).toBe(program.split("\n").length);
    expect(performance.now() - start).toBeLessThan(500);
  });

  it("is told the line of a mistake in handlers inside each other with many conditionals", () => {
    const conditionals = "  x = c ? f(x) : 0;\n".repeat(10);
    const program = `${`onTick(() => {\n${conditionals}`.repeat(70)}let b = );\n${"});\n".repeat(70)}`;
    expect(check(program).refusal!.line).toBe(771);
  });

  it("is told the line once, not again in the message by the converter's own count", () => {
    expect(check("setSpeed(3;").refusal!.message).toBe('SyntaxError: Unexpected token, expected ","');
  });

  it.each([
    ["namespace", `namespace Speeds {\n  export const fast = 4;\n}`],
    ["namespace", `namespace Speeds.Fast {}`],
    ["namespace", `export namespace Speeds {}`],
    ["namespace", `declare namespace Speeds {}`],
    ["namespace", `{ namespace Speeds {} }`],
    // The older way of writing the same thing.
    ["namespace", `module Speeds {}`],
    ["import x = ...", `import speeds = require("./speeds");`],
    ["import x = ...", `import type speeds = require("./speeds");`],
    ["import x = ...", `import round = Math.round;`],
    ["import x = ...", `export import round = Math.round;`],
    ["export = ...", `export = 4;`],
    ["export = ...", `export\n= 4;`],
  ])("is refused with the line for using %s: %s", (syntax, barred) => {
    const { converted, refusal } = check(`// A comment.\nlet look: number = 0;\n${barred}\nonTick(() => {});`);
    expect(converted).toBeNull();
    expect(refusal).toEqual({ line: 3, message: expect.stringContaining(`\`${syntax}\``) });
  });

  it.each([
    ["with neither word in it", `log(1);\n\nawait 1;`, 3],
    ["with export in a comment", `// export\nawait 1;\nlog(1);\nonTick(() => log(2));`, 2],
    ["with an export", `let a = 1;\nexport {};\nawait 1;`, 3],
    ["below types", `interface A {\n  b: 1;\n}\nconst a: A = await f();`, 4],
    ["of something in brackets", `log(1);\nawait (1);`, 2],
    ["of a list", `log(1);\nawait [1];`, 2],
    ["within a call", `log(\n  await f(),\n);`, 2],
    ["in a block", `if (true) {\n  await 1;\n}\nexport {};`, 2],
    ["in a loop", `export {};\nfor await (const x of [1]) log(x);`, 2],
    ["in the name of a method", `export {};\nconst a = { [await 1]() {} };`, 2],
    ["where another function has the name", `function f(await: any) {}\nawait (f(1));`, 2],
    ["on the line after a break", `export {};\nfor (;;) {\n  if (true) break\n  await 1\n}`, 4],
    ["on the line after a continue", `export {};\nfor (const a of [1]) {\n  if (a) continue\n  await 1\n}`, 4],
    ["on the line after something called as", `export {};\nlet as = 1, b = as\nawait 1`, 3],
    ["in a field of a class", `class A {\n  b = await (1);\n}`, 2],
    ["on the line after a field called as", `export {};\nconst a = { as: 1 };\na.as\nawait 1;`, 4],
    ["in a handler that is not async", `onTick(() => {\n  await setSpeed(1);\n});`, 2],
    ["of something in brackets, in a handler that is not async", `onTick(() => {\n  await (1);\n});`, 2],
    ["in a function, in a program that exports", `export {};\nfunction f() {\n  await 1;\n}`, 3],
    ["in a method that is not async", `class A {\n  b() {\n    return await this;\n  }\n}`, 3],
  ])("is refused with the line for using await: %s", (_, program, line) => {
    expect(check(program)).toEqual({
      converted: null,
      refusal: {
        line,
        message:
          "A program cannot use `await`. Nothing in the robot API needs waiting for: every function answers at once.",
      },
    });
  });

  it.each([
    ["a function", `log(1);\nasync function f() { await 1; }\nf();`, 2],
    ["a function that never awaits", `\nasync function f() {}`, 2],
    ["a function with a result's type", `interface A {\n  b: 1;\n}\nasync function f(): Promise<void> {}`, 4],
    ["a function without a name", `log(1);\n(async function () { await 1; })();`, 2],
    ["a function that is exported", `log(1);\nexport default async function () {}`, 2],
    ["a generator", `log(1);\nasync function* f() { yield 1; }`, 2],
    ["a handler", `log(1);\nonTick(async () => { await 1; });`, 2],
    ["an arrow function whose parameters have brackets", `log(1);\nconst f = async ({ a }: any, b = (1)) => a;`, 2],
    ["an arrow function with a type of its own", `log(1);\nconst f = async <T,>(x: T): Promise<T> => x;`, 2],
    ["an arrow function of one name", `log(1);\nconst f = async x => await x;`, 2],
    ["an arrow function within a call of something called async", `async(\n  async () => 1);`, 2],
    ["a method of a class", `class A {\n  async b() { await 1; }\n}`, 2],
    ["a method of a class that is static", `class A {\n  private static async b() {}\n}`, 2],
    ["a private method", `class A {\n  async #b() {}\n}`, 2],
    ["a method of an object", `const a = {\n  async b() { await 1; },\n};`, 2],
    ["a method of an object named by a value", `const a = {\n  async ["b"]() {},\n};`, 2],
    ["a method of an object named by a word", `const a = {\n  async delete() {},\n};`, 2],
    ["a method of an object that is a generator", `const a = {\n  async *b() {},\n};`, 2],
    ["a function on the line after a field called as", `const a = { as: 1 };\na.as\nasync function f() {}`, 3],
    ["a function on the line after a label called as", `as: for (;;) {\n  break as\n  async function f() {}\n}`, 3],
    ["a function, before an await outside any", `async function f() {}\nawait f();`, 1],
    ["a function, where something is called await", `let await = 1;\nasync function f() {}`, 2],
  ])("is refused with the line for using async on %s", (_, program, line) => {
    expect(check(program)).toEqual({
      converted: null,
      refusal: {
        line,
        message:
          "A program cannot use `async`. Nothing in the robot API needs waiting for: every function answers at once.",
      },
    });
  });

  it("is refused for an await before an async function", () => {
    expect(check(`await 1;\nasync function f() {}`).refusal).toMatchObject({
      line: 1,
      message: expect.stringContaining("cannot use `await`"),
    });
  });

  it("is refused for the first barred syntax in it", () => {
    expect(check(`log(1);\nexport = 4;\nnamespace A {}`).refusal!.line).toBe(2);
  });
});

describe("a program that can fight", () => {
  it.each([
    ["in a comment", `// namespace A {}\n/* import x = y;\nexport = x; */`],
    ["in text", `log("namespace A {}", 'import x = y', "export = x");`],
    ["in a template", "log(`\nnamespace A {}\nimport x = y;\nexport = x;\n${`export = x`}`);"],
    ["in a regular expression", `log(/namespace A {}/.test("export = x"));`],
    ["as names", `let namespace = 1;\nlet module = 2;\nnamespace = module;\nmodule = namespace;`],
    ["as names on lines of their own", `let namespace = 1, A = 2;\nnamespace\nA\n{ log(1); }`],
    [
      "as names of fields",
      `class A { export = 1; import = 2; namespace = 3; }\nconst a = new A();\na.export = a.import;`,
    ],
    ["as names in an enum", `enum A { export = 1, import = 2, namespace = 3 }`],
    ["as names in types", `interface A {\n  namespace: { a: 1 };\n  module: 1;\n  export: 1;\n}`],
    ["as a parameter a type is about", `function f(namespace: any): namespace is { a: 1 } { return true; }`],
    ["as a parameter a type is sure of", `function f(module: any): asserts module is { a: 1 } {}`],
  ])("may have the barred words in it %s", (_, program) => {
    expect(check(program).refusal).toBeNull();
  });

  it.each([
    ["in a comment", `// export await 1;\n/* await 1; */`],
    ["in text", `log("export", "await 1;");`],
    ["in a template", "log(`\nexport\nawait 1;`);"],
    ["in a regular expression", `log(/await 1/.test("export"));`],
    ["as the name of a value", `let await = 1;`],
    ["as the name of a function that is called", `function await(x: number) { log(x); }\nawait(1);`],
    ["as names of fields", `const a = { await: (x: number) => x };\na.await(1);\na?.await(1);\nexport {};`],
    ["as a field made by a constructor", `class A { constructor(public await: number) {} }\nlog(1);`],
    ["as the name of an enum", `enum await { A }\nlog(1);`],
    ["as the name of a method", `class A { await(x: number) { return x; } }\nnew A().await(1);\nexport {};`],
    ["as a private name", `class A { #await = (x: any) => x; b() { this.#await(1); } }\nexport {};`],
    ["as a name in an enum", `enum A { await = 1, b }\nexport {};`],
    ["as a name in types", `interface A { await: 1; b(await: 1): void }\nexport {};`],
    ["as the name of an export", `const a = 1;\nexport { a as await };`],
    ["as the name of a type brought in", `import type { await as a } from "./b";`],
    ["as a name in a function", `function f() {\n  const await = (x: number) => x;\n  await(1);\n}`],
    ["as what a function takes", `function f(await: any) { await(1); }`],
    ["as a name from outside the function", `let await = (x: number) => x;\nonTick(() => { await(1); });`],
    [
      "as names of fields in a function",
      `onTick(() => {\n  const a = { await: 1, b: 2 };\n  log(a.await, a?.await);\n});`,
    ],
    ["as the name of a method in a function", `onTick(() => {\n  const a = { await() {} };\n  a.await();\n});`],
  ])("may have the word await in it %s", (_, program) => {
    expect(check(program).refusal).toBeNull();
  });

  it.each([
    ["in a comment", `// async function f() {}\n/* async () => 1 */`],
    ["in text", `log("async function f() {}", \`async () => 1\`);`],
    ["in a regular expression", `log(/async x => x/.test("a"));`],
    ["as the name of a value", `let async = 1;\nasync = 2;\nlog(async);`],
    ["as a name on a line of its own", `let async = 1;\nasync\nfunction f() {}`],
    ["as the name of a function that is called", `function async(x: any) { return x; }\nasync(1);\nlog(async((2)));`],
    ["as the name of a function given another", `function async(x: any, y: any) {}\nasync(1, (x: any) => x);`],
    ["as what an arrow function takes", `const f = (async: any) => async;\nconst g = (async: any, x: any) => x;`],
    ["as names of fields", `const a = { async: 1, b: 2 };\na.async;\nlog(a?.async);`],
    ["as a field before a line without a semicolon", `const a = { async: 1 };\na.async\nfunction f() {}`],
    ["as a field that takes its name", `const async = 1;\nconst a = { async };\nconst b = { b: 1, async, c: 2 };`],
    ["as the name of a method", `class A { async() {} static async() {} }\nconst a = { async() {} };`],
    ["as the name of a getter", `class A { get async() { return 1; } }\nconst a = { get async() { return 1; } };`],
    ["as a field of a class", `class A { async = 1; #async = 2; }\nclass B {\n  async\n  b() {}\n}`],
    ["as a label", `async: for (;;) {\n  break async\n  log(1)\n}`],
    ["as the name of an export", `const a = 1;\nexport { a as async };`],
    ["as a name that is exported", `const async = 1;\nexport { async as b };`],
    ["as a name in types", `interface A { async: 1; b(async: 1): void }\ntype async = 1;`],
    ["as the name of a type brought in", `import type { async as a } from "./b";`],
  ])("may have the word async in it %s", (_, program) => {
    expect(check(program).refusal).toBeNull();
  });

  it.each([
    ["type problems", `let speed: number = "fast";\nspeed.nothing();\nfire("laser");`],
    ["an export", `export const speed = 4;\nonTick(() => { setSpeed(speed); });`],
    ["plain JavaScript", `let look = 0;\nonTick(() => { look = scan(look, 30).robots.length; });`],
    ["nothing in it", ``],
  ])("may have %s", (_, program) => {
    expect(check(program).refusal).toBeNull();
  });

  it("is not run to find that out", () => {
    expect(check("while (true) {}").refusal).toBeNull();
  });
});

/** The log of a program's first tick, with its setup. */
function logOf(program: string, converted: ConvertedProgram) {
  const robots = [{ name: "Typed", program, converted }];
  return runBattle({ arena: openField, robots, seed: 1, timeLimit: 1 }, sandbox).private[0]!.log;
}

/** What a program logs while it is set up, or the note on why that failed. */
function logged(program: string) {
  const { converted, refusal } = check(program);
  if (refusal) return refusal;
  return logOf(program, converted).map((entry) => ("note" in entry ? entry.message : [entry.line, ...entry.values]));
}

/** The line that the game's first note in a program's log is given. */
const notedLine = (program: string) => logOf(program, check(program).converted!).find((entry) => "note" in entry)?.line;

describe("a program whose lines end without semicolons", () => {
  // Without the types, JavaScript would end a statement too early, or run two into one.
  it.each([
    ["a cast after return", `function f() {\n  return <any>\n    5\n}\nlog(f())`, [[5, 5]]],
    ["a generic function after return", `const f = () => {\n  return <T,\n  >(x: T) => x\n}\nlog(f()(5))`, [[5, 5]]],
    ["a cast after yield", `function* f() {\n  yield <any>\n    5\n}\nlog([...f()])`, [[5, [5]]]],
    ["a cast after yield after return", `function* f() {\n  return yield <any>\n 5\n}\nlog([...f()])`, [[5, [5]]]],
    ["an interface before a list", `let a = 1\ninterface B { c: 1 }\n[2].forEach((n) => log(a, n))`, [[3, 1, 2]]],
    ["a type before a bracket", `let a = 1\ntype B = number\n(log(a))`, [[3, 1]]],
    ["a type before a sign", `let a = 1, c = 5\ntype B = number\n-c\nlog(a)`, [[4, 1]]],
    [
      "a declaration before a regular expression",
      `let a = 1\ndeclare const b: number\n/x/g.test("x")\nlog(a)`,
      [[4, 1]],
    ],
    ["an annotation and an interface", `let a: number\ninterface B {}\n[2].forEach((n) => log(n))`, [[3, 2]]],
    ["an assertion before a bracket", `let a = 1 as number\n(log(a))`, [[2, 1]]],
    ["an assertion before a list", `let a = 1 satisfies number\n;[2].forEach((n) => log(a, n))`, [[2, 1, 2]]],
    [
      "an interface after a bare return",
      `function f(d: any) {\n  if (d) return\n  interface Q { a: 1 }\n  log("go")\n}\nf(false)`,
      [[4, "go"]],
    ],
    [
      "a type after a bare yield",
      `function* f() {\n  yield\n  type A = number\n  log("after")\n}\nf().next()\nlog("first")`,
      [[7, "first"]],
    ],
    [
      "a cast after yield, below a bare return",
      `function* f(d: any) {\n  if (d) return\n  yield <any>\n    5\n}\nlog([...f(false)])`,
      [[6, [5]]],
    ],
    [
      "a cast on the line after a bare return",
      `function f() {\n  return\n  <any>\n  5\n}\nlog(f())`,
      [[6, "undefined"]],
    ],
    [
      "an import of types before a bracket",
      `let a = (x: any) => log("bad")\nimport type { z } from "./y"\n(log("ok"))`,
      [[3, "ok"]],
    ],
    [
      "an export of types before a bracket",
      `interface Q {}\nlet a = (x: any) => log("bad")\nexport type { Q }\n(log("ok"))`,
      [[4, "ok"]],
    ],
    [
      "an assertion after a sure thing",
      `let b = [3]! as number[]\n[0, 1].forEach((x) => log(x))`,
      [
        [2, 0],
        [2, 1],
      ],
    ],
    [
      "an interface after a sure thing",
      `const o: any = { a: 1 }\nlet b = o!\ninterface T {}\n[1].forEach((x) => log(x))`,
      [[4, 1]],
    ],
    ["an assertion in a class", `class A {\n  a = 1 as number\n  ["b"] = 2\n}\nlog(new A().a, new A().b)`, [[5, 1, 2]]],
  ])("does what it says, with %s", (_, program, expected) => {
    expect(logged(program)).toEqual(expected);
  });

  it.each([
    ["a sum after an assertion", `let a = 1 as number\n  + 2\nlog(a)`, [[3, 3]]],
    ["a call with its own types", `const f = <T,>(x: T) => x\nlog(f<number>\n  (5))`, [[2, 5]]],
    ["a call of something sure to be there", `const f = (x: number) => x\nlog(f!\n  (5))`, [[2, 5]]],
    ["a function's types and what it takes", `function f<T>\n(x: T) { return x }\nlog(f(5))`, [[3, 5]]],
    ["a double cast that starts a line", `const a =\n  <any><unknown>\n  [1]\nlog(a)`, [[4, [1]]]],
    ["a cast of a regular expression", `const a =\n  <any>\n  /x/.test("x")\nlog(a)`, [[4, true]]],
    [
      "what a function takes after its own type for this",
      `function f(\n  this: any,\n  [a, b]: number[],\n) { return a + b; }\nlog(f([1, 2]));`,
      [[5, 3]],
    ],
    ["a list after a cast in a call", `const f = (...x: any[]) => x.length\nlog(f(1, <any>\n  [2]))`, [[2, 2]]],
    ["a result's type on a line of its own", `const f = (x: number):\n  number => x\nlog(f(5))`, [[3, 5]]],
  ])("still runs on where it is meant to: %s", (_, program, expected) => {
    expect(logged(program)).toEqual(expected);
  });
});

describe("a program with a line break inside the text of a type", () => {
  it.each([
    [
      "a template, in a call's own types",
      "type B = 1;\nconst f = <A, B>(x: number) => x;\nlet i = 1, n = 2;\nconst x = [i < n, f<`\n`, B>(1)];",
    ],
    ["a string, in a variable's type", "let a: '\\\n' = 1;"],
    ["a string, at the very start", "type A = '\\\n';"],
    ["several, in one type", "let a: '\\\n' | `\n\n` |\n '\\\n' = 1;"],
    ["a string, in a function's result", "const f = (x: any): '\\\n' => x;"],
    ["a string, in a cast after return", "function f() { return <'\\\n'>5 }"],
    ["a string, in an assertion before a list", "let a = 1 as '\\\n'\n[2].forEach((x) => x);"],
    ["a string, in a type that a type is looked up in", "let a: '\\\n'['length'] = 1;"],
    [
      "strings, all over a class",
      "class A<T> { a: '\\\n' = 1; b?: '\\\n'; constructor(private c: '\\\n') {} d(e: '\\\n'): '\\\n' { return e; } }",
    ],
    ["a string, in a function's result of several lines", "const f = (x: any): '\\\n' |\n 'b' => x;"],
  ])("has its logs and errors point at the lines the player wrote: %s", (_, text) => {
    const line = text.split("\n").length + 1;
    expect(logged(`${text}\nlog("after");`)).toEqual([[line, "after"]]);
    expect(notedLine(`${text}\nlet none: any;\nnone.x;`)).toBe(line + 1);
    expect(check(`${text}\nlet twice = 1;\nlet twice = 2;`).refusal!.line).toBe(line + 1);
  });
});

describe("a program that exports something", () => {
  it.each([
    ["a function, as its default", `export default function f() {}\nlog(1)`, [[2, 1]]],
    ["a value, after other code", `let a: number = 1;\nexport const b = 2;\nlog(a, b);`, [[3, 1, 2]]],
  ])("can fight, and does: %s", (_, program, expected) => {
    expect(logged(program)).toEqual(expected);
  });

  it("has its mistakes noted with their line", () => {
    expect(logged(`let a: any;\nexport const b = 2;\na.x;`)).toEqual([expect.stringContaining("TypeError")]);
  });
});

/** Something with itself inside it, this many times over. */
const within = (open: string, middle: string, close: string) => (depth: number) =>
  open.repeat(depth) + middle + close.repeat(depth);

/** Ways to nest a program, each given how deep. */
const nestings: [string, (depth: number) => string][] = [
  ["lists", (depth) => `log(${within("[", "", "]")(depth)});`],
  ["lists that are exported", (depth) => `export const a = ${within("[", "", "]")(depth)};`],
  ["lists taken apart", (depth) => `const f = (${within("[", "a", "] = []")(depth)}) => 1;`],
  ["brackets", (depth) => `log(${within("(", "1", ")")(depth)});`],
  ["calls", (depth) => `const f = (x: any) => x;\nlog(${within("f(", "1", ")")(depth)});`],
  ["blocks", within("{", "log(1);", "}")],
  ["conditions", within("if (true) {", "log(1);", "}")],
  ["conditions after else", (depth) => `${"if (false) {} else ".repeat(depth)}log(1);`],
  ["objects", (depth) => `let a = ${within("{ a: ", "1", " }")(depth)};`],
  ["templates", (depth) => `log(${within("`${", "1", "}`")(depth)});`],
  ["functions", within("function f() {", "", "}")],
  ["arrow functions", within("(() => ", "1", ")")],
  ["functions called at once", within("(() => ", "1", ")()")],
  ["choices", (depth) => `log(${"0 ? 1 : ".repeat(depth)}1);`],
  ["signs", (depth) => `log(${"!".repeat(depth)}1);`],
  ["groups in a regular expression", (depth) => `log(/${within("(?:", "a", ")")(depth)}/.test("a"));`],
];
const nestedTooDeeply = expect.stringContaining("nested too deeply");

describe("a deeply nested program", () => {
  // Deep enough for the sandbox to give up on, then for Sucrase to as well.
  it.each(nestings)("is refused for it, however deep: %s", (_, nest) => {
    for (const depth of [3000, 20_000]) {
      const { converted, refusal } = check(nest(depth));
      expect(converted).toBeNull();
      expect(refusal!.message).toEqual(nestedTooDeeply);
    }
  });

  it.each(nestings)("is either refused for it or runs in a battle: %s", (_, nest) => {
    // The depths at which the check and the engine have disagreed, or the reason given was another.
    for (const depth of [50, 99, 101, 113, 185, 225, 255, 256, 288, 403, 505, 700, 900, 1041, 1500]) {
      const program = nest(depth);
      const { converted, refusal } = check(program);
      if (refusal) expect(refusal.message).toEqual(nestedTooDeeply);
      else {
        const robots = [{ name: "Deep", program, converted }];
        const { log } = runBattle({ arena: openField, robots, seed: 1, timeLimit: 1 }, sandbox).private[0]!;
        expect(log.filter((entry) => "note" in entry)).toEqual([]);
      }
    }
  });

  it("can fight with a hundred brackets inside each other, and no more", () => {
    // The brackets of `log` are the first.
    expect(check(`log(${within("[", "", "]")(99)});`).refusal).toBeNull();
    expect(check(`log(${within("[", "", "]")(100)});`).refusal).toEqual({ line: 1, message: nestedTooDeeply });
  });

  it("is told the line where it gets too deep", () => {
    expect(check(`interface A {}\nlog(\n${within("[\n", "", "]\n")(200)});`).refusal!.line).toBe(102);
    // Here nothing but the sandbox can tell.
    const { line, message } = check(`let a = 1;\n${"if (a > 1) {}\nelse ".repeat(1000)}{}`).refusal!;
    expect(message).toEqual(nestedTooDeeply);
    expect(line).toBeGreaterThan(100);
    expect(line).toBeLessThan(400);
  });

  it("is told the line where Sucrase can no longer read it, below what it can", () => {
    const { line, message } = check(`${"log(1);\n".repeat(50)}log(${within("[", "", "]")(20_000)});\nlog(2);`).refusal!;
    expect({ line, message }).toEqual({ line: 51, message: nestedTooDeeply });
  });

  it.each([
    ["lists", `log(${within("[", "", "]")(90)});`],
    ["conditions", within("if (true) {", "log(1);", "}")(99)],
  ])("is still told of another mistake in it: %s", (_, nested) => {
    const program = `${nested}\nlet a = 1;\nlet a = 2;`;
    expect(check(program).refusal).toEqual({ line: 3, message: expect.stringMatching(/^SyntaxError: .*redefinition/) });
  });

  // Sucrase alone takes several times as long for each level of these.
  const slowest: [string, (depth: number) => string][] = [
    ["classes in static fields", (depth) => `log(${within("(class { static a = ", "1", " })")(depth)});`],
    ["classes in fields", (depth) => `log(${within("class { a = ", "1", " }")(depth)});`],
    ["default values", within("(a = ", "1", ") => 1")],
  ];

  it.each(slowest)("is checked in under a second: %s", (_, nest) => {
    for (const depth of [13, 20, 45, 100, 1000]) {
      const start = performance.now();
      check(nest(depth));
      expect(performance.now() - start).toBeLessThan(1000);
    }
  });

  it("is told the line when its default values are what is nested too deeply", () => {
    const { line, message } = check(`let a = 1;\n${within("(a =\n", "1", ") => 1")(40)};`).refusal!;
    expect(message).toEqual(nestedTooDeeply);
    expect(line).toBeGreaterThan(1);
    expect(line).toBeLessThanOrEqual(42);
  });

  it("can have classes in fields as deep as anything else, and a few default values", () => {
    expect(check(within("(class { static a = ", "1", " })")(50)).refusal).toBeNull();
    expect(check(within("(a = ", "1", ") => 1")(10)).refusal).toBeNull();
  });

  it("does not get async functions past the check by their nesting", () => {
    for (const depth of [5, 16, 40])
      expect(check(within("async <T>(a = ", "1", ") => 1")(depth)).refusal).not.toBeNull();
  });

  it("is refused for its nesting whichever time it is read shows it", () => {
    // Taking out the type leaves far less to read, and the import has it read once more.
    const nested = (depth: number) =>
      `type T = "${"t".repeat(400_000)}";\nx = ${within("(a = ", "1", ") => 1")(depth)};\nimport "x";`;
    expect(check(nested(5)).refusal!.line).toBe(3);
    expect(check(nested(16)).refusal).toEqual({ line: 2, message: nestedTooDeeply });
  });

  it.each([
    ["default values", within("(a = ", "1", ") => 1")(15)],
    ["casts", within("<any>(", "1", ")")(12)],
  ])("is told of a mistake after it in under a second: %s", (_, nested) => {
    const program = within("onTick(() => {\n", `x = ${nested};\nlet y = ;\n`, "});\n")(60);
    const start = performance.now();
    expect(check(program).refusal!.message).toMatch(/^SyntaxError/);
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it("is told the line where Sucrase can no longer read it, after nesting that is slow to read", () => {
    const slow = `x = ${within("<any>(", "1", ")")(12)};\n`;
    const logs = "log(1);\n".repeat(400);
    const { line, message } = check(`${slow}${logs}${within("[", "1", "]")(20_000)};\n${logs}`).refusal!;
    expect({ line, message }).toEqual({ line: 402, message: nestedTooDeeply });
  });

  it("is allowed no more nesting for being long", () => {
    const nested = within("(a = ", "1", ") => 1");
    for (const before of ["", `//${" ".repeat(1_000_000)}\n`]) {
      expect(check(`${before}x = ${nested(15)};`).refusal).toBeNull();
      expect(check(`${before}x = ${nested(17)};`).refusal!.message).toEqual(nestedTooDeeply);
    }
  });

  it("is not mistaken for one when it only has a long list, which Sucrase goes back over too", () => {
    expect(check(`const masks = [${"1 << 3, ".repeat(1000)}];`).refusal).toBeNull();
  });
});

/** This many of the same entry in one list. */
const listOf = (entry: string, count: number) => `[${`${entry}, `.repeat(count)}]`;

describe("a program with a long list", () => {
  // Sucrase tries whatever follows a `<` or `<<` as a list of types, which can seem to go on to the end.
  it.each([
    ["shifts", listOf("1 << 3", 4000)],
    ["shifts of names", listOf("a << b", 4000)],
    ["comparisons with a number", listOf("a < 1", 4000)],
    ["comparisons of numbers", listOf("1 < 2", 4000)],
    ["comparisons of names", listOf("i < n", 4000)],
    ["comparisons one way, then the other", `[${"i < n, ".repeat(4000)}${"n > i, ".repeat(4000)}]`],
    ["comparisons one way, then shifts the other", `[${"i < n, ".repeat(4000)}${"n >> i, ".repeat(2000)}]`],
    [
      "comparisons both ways inside 3 default values",
      within("(a = ", `[${"i < n, ".repeat(1000)}${"n > i, ".repeat(1000)}]`, ") => 1")(3),
    ],
    ["shifts, then generic functions", `[${"1 << 3, ".repeat(4000)}${"<T>(x: T) => x, ".repeat(500)}]`],
    ["shifts, then something greater", `[${"1 << 3, ".repeat(4000)}5 > 2]`],
    ["shifts, then something greater in brackets", `[${"1 << 3, ".repeat(4000)}5 > (2)]`],
    ["shifts inside 3 default values", within("(a = ", listOf("1 << 3", 1000), ") => 1")(3)],
    // After a variable called `async`, Sucrase also tries what follows as an async function with types.
    ["comparisons of `async`, then something greater", `[${"async < n, ".repeat(4000)}n > 1]`],
    ["comparisons of `async`, then something greater in brackets", `[${"async < n, ".repeat(4000)}n > (1)]`],
  ])("can fight, and is checked in under a second: %s", (_, list) => {
    const start = performance.now();
    expect(check(`let a = 1, b = 2, i = 3, n = 4, async = 5;\nconst list = ${list};`).refusal).toBeNull();
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it("is refused with the line, and not for nesting, when it still takes too long to check", () => {
    // The `+` has Sucrase go back at every entry. That is quick each time, but there are too many.
    const program = `let i = 1, n = 2;\nconst list = ${listOf("i < n + 1", 60_000)};`;
    const start = performance.now();
    const { line, message } = check(program).refusal!;
    expect(performance.now() - start).toBeLessThan(5000);
    expect({ line, message }).toEqual({ line: 2, message: expect.stringContaining("too long to check") });
  });

  it("does what it says with types among its comparisons, wherever they are", () => {
    const less = (count: number) => "i < n, ".repeat(count);
    const deep = within("b<", "1", " >")(300);
    // Each with how many entries it has, and how many of them are true.
    const lists: [string, number, number][] = [
      [`${less(100)}a<b>, ${less(400)}a<b>, 5`, 503, 500],
      [`${`${less(100)}a<b>, `.repeat(5)}5 > 2`, 506, 501],
      [`${less(150)}${"a<b>, ".repeat(4000)}5`, 4151, 150],
      [`${less(100)}a<${deep}>, ${less(400)}5`, 502, 500],
      [`${less(300)}${"n > i, ".repeat(300)}a<b>, 5`, 602, 600],
    ];
    for (const [list, length, areTrue] of lists) {
      const program = `let i = 1, n = 2, a = 1;\nconst x: any[] = [${list}];\nlog(x.length, x.filter((y) => y === true).length);`;
      expect(logged(program)).toEqual([[3, length, areTrue]]);
    }
  });

  it("has its types converted the same after a comparison, which Sucrase first tries as types with them", () => {
    // A line break inside a type shows whether all of it was read.
    const converted = (first: string) =>
      check(`let i = 1, n = 2;\nconst f = <A, B>(x: number) => x;\nlog(${first}, f<\`\n\`, B>(1));`).converted!;
    expect(converted("i < n").javascript).toBe(converted("i + n").javascript.replace("i + n", "i < n"));
  });

  it("is refused for an async function in its types, not for a mistake it does not have", () => {
    // Sucrase tries the inner `async <` in two ways. Only as part of a type is `>>` read as two.
    const types = "(a = async <T, async < 1>(x = async >> 2) => 1) => number";
    const program = `const async = <T,>(x: number) => x;\nlog(\`\${async<${types}>((1))}\`);`;
    expect(check(program).refusal).toEqual({ line: 2, message: expect.stringContaining("cannot use `async`") });
  });

  it("can have deep types in a default value, which Sucrase reads as two things", () => {
    const deep = within("C<", "D", ">")(201);
    const program = `const f = <T,>(x: number) => x;\nlog(f<(a = (b: ${deep}) => 1) => void>(5));`;
    expect(logged(program)).toEqual([[2, 5]]);
  });

  it("can have types inside each other as deep as it likes", () => {
    const nested = `const f = <T,>(x?: T) => 5;\nlog(f<${within("Set<", "1", ">")(900)}>());`;
    expect(logged(nested)).toEqual([[2, 5]]);
  });

  it.each([
    ["on one line", "1 << 3, a < (b) => c, ".repeat(2000)],
    ["in a list", listOf("a < (b) => c", 2500)],
  ])("is told of a mistake in it in under two seconds: %s", (_, list) => {
    const start = performance.now();
    expect(check(`let a = 1;\n${list};`).refusal).toEqual({ line: 2, message: expect.stringMatching(/^SyntaxError/) });
    expect(performance.now() - start).toBeLessThan(2000);
  });
});
