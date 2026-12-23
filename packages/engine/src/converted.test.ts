import { describe, expect, it } from "vitest";
import { openField } from "./arena.ts";
import { runBattle, type ConvertedProgram } from "./battle.ts";
import { sandbox } from "./testing.ts";

/** A battle of one robot whose program was written in one form and runs in another. */
const battleOf = (program: string, converted: ConvertedProgram, ticks = 1) =>
  runBattle({ arena: openField, robots: [{ name: "Typed", program, converted }], seed: 1, timeLimit: ticks }, sandbox);

// What the player wrote: the types take up lines that the JavaScript does not have.
const written = `interface Sighting {
  bearing: number;
}

const last: Sighting = { bearing: 0 };
log("ready");

onTick(() => {
  log("tick", last.bearing);
});`;

const javascript = `const last = { bearing: 0 };
log("ready");
onTick(() => {
    log("tick", last.bearing);
});`;
const lines = [5, 6, 8, 9, 10];

describe("a robot entered with a converted program", () => {
  it("runs the JavaScript, and its log gives the lines of the program as written", () => {
    const { log } = battleOf(written, { javascript, lines }).private[0]!;
    expect(log).toEqual([
      { tick: 0, line: 6, values: ["ready"] },
      { tick: 1, line: 9, values: ["tick", 0] },
    ]);
  });

  it("has the game's notes give lines of the program as written too", () => {
    const failing = `type Route = number[];

let route: Route | undefined;
onTick(() => {
  log(route.length);
});`;
    const converted = { javascript: `let route;\nonTick(() => {\n    log(route.length);\n});`, lines: [3, 4, 5, 6] };
    expect(battleOf(failing, converted).private[0]!.log).toEqual([
      { tick: 1, line: 5, note: "error", message: "TypeError: cannot read property 'length' of undefined" },
    ]);
  });

  it("is kept in the recording as it was written, not as it ran", () => {
    expect(battleOf(written, { javascript, lines }).private[0]!.program).toBe(written);
  });

  it("gives no line where the JavaScript's line came from none of the program's", () => {
    // The second line of what ran is beyond the line map.
    const { log } = battleOf(`log("a"); log("b");`, { javascript: `log("a");\nlog("b");`, lines: [1] }).private[0]!;
    expect(log).toEqual([
      { tick: 0, line: 1, values: ["a"] },
      { tick: 0, line: null, values: ["b"] },
    ]);
  });
});
