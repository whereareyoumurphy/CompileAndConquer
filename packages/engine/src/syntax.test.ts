import { describe, expect, it } from "vitest";
import { findSyntaxError } from "./sandbox.ts";
import { battle, sandbox } from "./testing.ts";

describe("asking whether a program can be read, without running it", () => {
  it("finds nothing wrong with a program that can", () => {
    expect(
      findSyntaxError(sandbox, `let look = 0;\nonTick(() => { look = scan(look, 30).robots.length; });`),
    ).toBeNull();
  });

  it("gives the message and the line for one that cannot", () => {
    expect(findSyntaxError(sandbox, `onTick(() => {});\nlet x = ;\n`)).toEqual({
      message: expect.stringMatching(/^SyntaxError: /),
      line: 2,
    });
  });

  it("gives the line for one that exports something and cannot, whether that is the first line or a later one", () => {
    expect(findSyntaxError(sandbox, `export const speed = ;\nonTick(() => {});`)).toMatchObject({ line: 1 });
    expect(findSyntaxError(sandbox, `export const speed = 4;\nonTick(() => {\n  let x = ;\n});`)).toMatchObject({
      line: 3,
    });
  });

  it("finds what only running would otherwise show: a name declared twice, and a return outside any function", () => {
    expect(findSyntaxError(sandbox, `let look = 0;\nlet look = 1;`)).toMatchObject({
      message: expect.stringMatching(/^SyntaxError: /),
      line: 2,
    });
    expect(findSyntaxError(sandbox, `onTick(() => {});\n\nreturn;`)).toMatchObject({
      message: expect.stringMatching(/^SyntaxError: /),
      line: 3,
    });
  });

  it("does not run the program", () => {
    // Running this would never end; reading it does.
    expect(findSyntaxError(sandbox, `while (true) {}`)).toBeNull();
    expect(findSyntaxError(sandbox, `export const speed = 4;\nwhile (true) {}`)).toBeNull();
    expect(findSyntaxError(sandbox, `export const speed = 4;\nthrow new Error("run");`)).toBeNull();
  });

  it.each([
    `export const speed = 4;\nonTick(() => { setSpeed(speed); });`,
    `import { speed } from "./speeds";\nonTick(() => { setSpeed(speed); });`,
    `let speed = 1;\nexport const fast = 4;\nonTick(() => { setSpeed(speed); });`,
    `let speed = 1;\nexport { slow };`,
    `log("the word export in text"); let look = 0;`,
    `export default function drive() {}\nonTick(() => { setSpeed(4); });`,
    `let look = 0;\nlet look = 1;`,
    `return;`,
    `onTick(() => { setSpeed(4); });`,
  ])("agrees with what happens when the program is entered in a battle: %s", (program) => {
    const failedSetup = battle([program], 1).private[0]!.log.some(
      (entry) => "note" in entry && entry.note === "setup-failed",
    );
    expect(findSyntaxError(sandbox, program) !== null).toBe(failedSetup);
  });

  it.each([
    ["lists", (depth: number) => `log(${"[".repeat(depth)}${"]".repeat(depth)});`],
    // QuickJS overflows while looking ahead in these, and blames something else.
    ["arrow functions", (depth: number) => `${"(() => ".repeat(depth)}1${")".repeat(depth)};`],
    ["objects", (depth: number) => `let a = ${"{ a: ".repeat(depth)}1${" }".repeat(depth)};`],
  ])("says of a program too deeply nested for a battle that it is: %s", (_, nest) => {
    for (const depth of [600, 700, 900, 5000])
      expect(findSyntaxError(sandbox, nest(depth))).toEqual({
        message: expect.stringContaining("nested too deeply"),
        line: 1,
      });
  });
});
