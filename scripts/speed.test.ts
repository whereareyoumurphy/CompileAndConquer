import { describe, expect, it } from "vitest";
import { fingerprintedBattles } from "./fingerprintedBattles.ts";
import { fastest, judgeSpeed } from "./speed.ts";
import baseline from "./speedBaseline.json" with { type: "json" };

describe("judging how long battles took to compute", () => {
  it("reports each battle's time against its baseline", () => {
    const { failures, rows } = judgeSpeed(
      { "One-on-one": 150, "Free-for-all": 900 },
      { "One-on-one": 100, "Free-for-all": 1000 },
    );
    expect(failures).toEqual([]);
    expect(rows).toEqual([
      ["One-on-one", "150 ms", "100 ms", "1.5 times"],
      ["Free-for-all", "900 ms", "1000 ms", "0.9 times"],
    ]);
  });

  it("fails only at over 3 times the baseline, naming the battle", () => {
    expect(judgeSpeed({ "One-on-one": 300 }, { "One-on-one": 100 }).failures).toEqual([]);
    const { failures } = judgeSpeed(
      { "One-on-one": 301, "Free-for-all": 100 },
      { "One-on-one": 100, "Free-for-all": 100 },
    );
    expect(failures).toHaveLength(1);
    expect(failures[0]).toContain('"One-on-one"');
  });

  it("reports a battle that has no baseline, without failing", () => {
    expect(judgeSpeed({ "One-on-one": 100 }, {})).toEqual({
      failures: [],
      rows: [["One-on-one", "100 ms", "none", "not known"]],
    });
  });
});

describe("timing", () => {
  /** Times runs that take as long as they are said to, by a clock of its own. The last goes on for ever. */
  const time = (...takes: number[]) => {
    let clock = 0;
    let runs = 0;
    const best = fastest(
      () => (clock += takes[Math.min(runs++, takes.length - 1)]!),
      () => clock,
    );
    return { best, runs };
  };

  it("goes by the fastest of at least three runs, so that a hiccup does not count", () => {
    expect(time(9000, 2000, 2500)).toEqual({ best: 2000, runs: 3 });
  });

  it("runs something short many times over", () => {
    expect(time(300, 100)).toEqual({ best: 100, runs: 8 });
  });
});

it("has a baseline kept for every fingerprinted battle, and no other", () => {
  expect(Object.keys(baseline).toSorted()).toEqual(fingerprintedBattles.map(({ name }) => name).toSorted());
});
