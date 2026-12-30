import { describe, expect, it } from "vitest";
import { entryRefusal, programProblems, runRefusal, type Problem } from "./problems.ts";

const program = `let speed: number = "fast";
onTick(() => {
  setSpeed(speed;
});`;

describe("the problems listed under the editor", () => {
  it("are what TypeScript found, each with its place in the program, in the order they come in it", () => {
    const problems = programProblems(
      program,
      // The `;` on line 3, where a closing bracket was wanted: the 60th character of the program.
      [{ start: 59, length: 1, messageText: "')' expected." }],
      // `speed` on line 1: its 5th to 9th characters.
      [{ start: 4, length: 5, messageText: "Type 'string' is not assignable to type 'number'." }],
      { refusal: { message: 'SyntaxError: Unexpected token, expected ","', line: 3 } },
    );
    expect(problems).toEqual([
      {
        kind: "type",
        line: 1,
        column: 5,
        endLine: 1,
        endColumn: 10,
        message: "Type 'string' is not assignable to type 'number'.",
      },
      { kind: "syntax", line: 3, column: 17, endLine: 3, endColumn: 18, message: "')' expected." },
    ]);
  });

  it("are only warnings for a program that can fight, whatever TypeScript found", () => {
    const found = [{ start: 0, length: 3, messageText: "TypeScript does not like it." }];
    expect(programProblems(program, found, found, { refusal: null }).map(({ kind }) => kind)).toEqual(["type", "type"]);
  });
});

describe("why a program cannot fight", () => {
  it("is the error to fix, not something above it that only TypeScript minds", () => {
    const problems = programProblems(
      `const f = (a?: number = 1) => a;\nnamespace A {}`,
      [{ start: 11, length: 1, messageText: "Parameter cannot have question mark and initializer." }],
      [],
      { refusal: { message: "A program cannot use `namespace`.", line: 2 } },
    );
    expect(problems.map(({ kind, line }) => [kind, line])).toEqual([
      ["type", 1],
      ["syntax", 2],
    ]);
    expect(runRefusal(problems)).toBe("Fix the error on line 2 before running.");
  });

  const source = `let look = 0;\n  let look = 1;\nonTick(() => {});`;

  it("is listed as a syntax error on the whole of its line, with the reason", () => {
    expect(
      programProblems(source, [], [], { refusal: { message: "SyntaxError: redeclaration of 'look'", line: 2 } }),
    ).toEqual([
      {
        kind: "syntax",
        line: 2,
        column: 3,
        endLine: 2,
        endColumn: 16,
        message: "SyntaxError: redeclaration of 'look'",
      },
    ]);
  });

  it("is put on the first line when it could not be said where", () => {
    expect(programProblems(source, [], [], { refusal: { message: "SyntaxError: no", line: null } })).toMatchObject([
      { kind: "syntax", line: 1, column: 1, endColumn: 14 },
    ]);
  });
});

describe("a robot that is not in the editor and cannot fight", () => {
  it("is named, with the line and the reason", () => {
    expect(entryRefusal("Ada v2", { message: "A program cannot use `namespace`.", line: 3 })).toBe(
      "Ada v2 cannot enter the battle: its program has an error on line 3. A program cannot use `namespace`.",
    );
    expect(entryRefusal("Ada v2", { message: "SyntaxError: no", line: null })).toBe(
      "Ada v2 cannot enter the battle: its program has an error. SyntaxError: no",
    );
  });
});

describe("using what a program does not have", () => {
  it("is a warning that says so and what to use instead", () => {
    const source = `const turn = Math.random() * 90;\nconst now = Date.now();\nconst later = new Date();`;
    const unavailable = [
      { start: 18, length: 6 },
      { start: 45, length: 4 },
      { start: 75, length: 4 },
    ];
    expect(
      programProblems(source, [], [], { unavailable }).map(({ kind, line, column, message }) => ({
        kind,
        line,
        column,
        message,
      })),
    ).toEqual([
      { kind: "type", line: 1, column: 19, message: "A program has no Math.random. Use random() instead." },
      { kind: "type", line: 2, column: 13, message: "A program has no Date. Use battle.tick to tell the time." },
      { kind: "type", line: 3, column: 19, message: "A program has no Date. Use battle.tick to tell the time." },
    ]);
  });
});

describe("whether a program may be run", () => {
  const at = (kind: Problem["kind"], line: number): Problem => ({
    kind,
    line,
    column: 1,
    endLine: line,
    endColumn: 2,
    message: "…",
  });

  it("is refused for a syntax error, saying which line to fix", () => {
    expect(runRefusal([at("syntax", 3)])).toBe("Fix the error on line 3 before running.");
  });

  it("names the first line to fix when there are several syntax errors", () => {
    expect(runRefusal([at("type", 1), at("syntax", 4), at("syntax", 9)])).toBe(
      "Fix the error on line 4 before running.",
    );
  });

  it("is allowed with type problems, which are only warnings, and with no problems at all", () => {
    expect(runRefusal([at("type", 1), at("type", 2)])).toBeNull();
    expect(runRefusal([])).toBeNull();
  });
});
