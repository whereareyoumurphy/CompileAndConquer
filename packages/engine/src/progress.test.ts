import { describe, expect, it } from "vitest";
import { openField, runBattle } from "./index.ts";
import { sandbox } from "./testing.ts";

describe("progress", () => {
  it("is reported after every tick while a battle computes", () => {
    const reported: number[] = [];
    runBattle(
      { arena: openField, robots: [{ name: "Solo", program: "" }], seed: 1, timeLimit: 5 },
      sandbox,
      { onProgress: (tick) => reported.push(tick) },
    );
    expect(reported).toEqual([1, 2, 3, 4, 5]);
  });
});
