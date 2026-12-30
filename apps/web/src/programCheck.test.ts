import { loadSandbox, openField, runBattle } from "@compile-and-conquer/engine";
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
    ["at the end, for a handler never closed", `onTick(() => {\n  log(1);\n`, 3],
    ["in what a function takes, not after its sound body", `const f = (1) => {\n  log(1);\n};\nlog(2);`, 1],
  ])("is told the line the mistake is on: %s", (_, program, line) => {
    expect(check(program).refusal!.line).toBe(line);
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
