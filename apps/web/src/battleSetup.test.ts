import { describe, expect, it } from "vitest";
import {
  firstSetup,
  lineUp,
  robotCount,
  setupRefusal,
  setupSummary,
  tidySetup,
  versionToAdd,
  withOwn,
  withoutOwn,
  withSampleCount,
} from "./battleSetup.ts";
import type { Robot } from "./robotStorage.ts";

const at = "2026-12-23T10:00:00.000Z";
const robot = (id: string, name: string, versions = 1): Robot => ({
  id,
  name,
  created: at,
  edited: at,
  versions: Array.from({ length: versions }, (_, i) => ({
    id: `${id}-v${i + 1}`,
    number: i + 1,
    program: `// ${name} v${i + 1}`,
    created: at,
    edited: at,
  })),
});
const samples = ["Sitting Duck", "Spinner", "Wall-hugger", "Dodger", "Hunter"].map((name) => ({
  name,
  program: `// ${name}`,
  converted: { javascript: `// ${name}`, lines: [1] },
}));
const names = (entrants: { name: string }[]) => entrants.map((entrant) => entrant.name);

describe("a new player's first battle", () => {
  it("is their robot against one Sitting Duck and one Spinner in Open field", () => {
    const mine = robot("a", "Robot 1");
    expect(firstSetup.arena).toBe("Open field");
    expect(names(lineUp(firstSetup, { robot: "a", version: null }, [mine], samples))).toEqual([
      "Robot 1",
      "Sitting Duck",
      "Spinner",
    ]);
  });
});

describe("the version of a robot that can be added to a battle", () => {
  const mine = robot("a", "Stalker", 3);
  const barred = (...versions: number[]) =>
    new Map(versions.map((number) => [`a-v${number}`, { message: "SyntaxError", line: 1 }]));

  it("is the one asked for, or the latest", () => {
    expect(versionToAdd(mine, null, barred())).toEqual({ robot: "a", version: null });
    expect(versionToAdd(mine, "a-v1", barred())).toEqual({ robot: "a", version: "a-v1" });
    expect(versionToAdd(mine, "deleted", barred())).toEqual({ robot: "a", version: null });
  });

  it("is never one that cannot fight: a sound one takes its place, the newest if the latest cannot", () => {
    expect(versionToAdd(mine, "a-v1", barred(1))).toEqual({ robot: "a", version: null });
    expect(versionToAdd(mine, null, barred(3))).toEqual({ robot: "a", version: "a-v2" });
    expect(versionToAdd(mine, null, barred(2, 3))).toEqual({ robot: "a", version: "a-v1" });
  });

  it("is none when no version can fight", () => {
    expect(versionToAdd(mine, null, barred(1, 2, 3))).toBeNull();
  });
});

describe("the names robots are shown under in a battle", () => {
  const mine = robot("a", "Stalker", 3);
  const setup = (own: { robot: string; version: string | null }[], counts: Record<string, number> = {}) => ({
    ...firstSetup,
    samples: counts,
    own,
  });

  it("are their own names while each is the only one of its robot", () => {
    expect(names(lineUp(setup([], { Spinner: 1, Dodger: 1 }), { robot: "a", version: null }, [mine], samples))).toEqual(
      ["Stalker", "Spinner", "Dodger"],
    );
  });

  it("carry the version whenever more than one version of a robot is present", () => {
    const entered = lineUp(setup([{ robot: "a", version: "a-v2" }]), { robot: "a", version: null }, [mine], samples);
    expect(names(entered)).toEqual(["Stalker v3", "Stalker v2"]);
  });

  it("are numbered for copies of the same version", () => {
    const entered = lineUp(
      setup([
        { robot: "a", version: "a-v2" },
        { robot: "a", version: "a-v2" },
      ]),
      { robot: "a", version: null },
      [mine],
      samples,
    );
    expect(names(entered)).toEqual(["Stalker v3", "Stalker v2 1", "Stalker v2 2"]);
    const copies = lineUp(
      setup([{ robot: "a", version: null }], { Spinner: 2 }),
      { robot: "a", version: "a-v3" },
      [mine],
      samples,
    );
    expect(names(copies)).toEqual(["Stalker 1", "Spinner 1", "Spinner 2", "Stalker 2"]);
  });

  it("never repeat, even when a robot of the player's has a sample robot's name", () => {
    const entered = lineUp(setup([], { Spinner: 1 }), { robot: "s", version: null }, [robot("s", "spinner")], samples);
    expect(names(entered)).toEqual(["spinner 1", "Spinner 2"]);
  });

  it("never repeat, even when a robot of the player's is named as a numbered copy would be", () => {
    const entered = lineUp(
      setup([], { Spinner: 2 }),
      { robot: "s", version: null },
      [robot("s", "Spinner 1")],
      samples,
    );
    expect(names(entered)).toEqual(["Spinner 1", "Spinner 2", "Spinner 3"]);
    // A robot whose own name is what a copy has already been numbered as takes the next number free.
    const taken = lineUp(
      setup([{ robot: "t", version: null }], { Spinner: 2 }),
      { robot: "s", version: null },
      [robot("s", "Spinner 1"), robot("t", "spinner 2")],
      samples,
    );
    expect(names(taken)).toEqual(["Spinner 1", "Spinner 3", "Spinner 4", "spinner 2"]);
  });
});

describe("the robots that enter a battle", () => {
  it("bring the program of the version chosen, and say which robot and version of the player's they are", () => {
    const mine = robot("a", "Stalker", 2);
    const entered = lineUp(
      { ...firstSetup, samples: { Dodger: 1 }, own: [{ robot: "a", version: "a-v1" }] },
      { robot: "a", version: null },
      [mine],
      samples,
    );
    expect(entered.map(({ program, source }) => ({ program, source }))).toEqual([
      { program: "// Stalker v2", source: { robot: "a", version: "a-v2" } },
      { program: "// Dodger", source: null },
      { program: "// Stalker v1", source: { robot: "a", version: "a-v1" } },
    ]);
    expect(entered[1]!.converted).toEqual({ javascript: "// Dodger", lines: [1] });
  });

  it("leave out a robot that has been deleted since it was chosen", () => {
    const entered = lineUp(
      { ...firstSetup, samples: {}, own: [{ robot: "gone", version: null }] },
      { robot: "a", version: null },
      [robot("a", "Stalker")],
      samples,
    );
    expect(names(entered)).toEqual(["Stalker"]);
  });
});

describe("the running total of robots in a setup", () => {
  it("counts the robot in the editor, every sample robot and the player's other robots", () => {
    expect(robotCount(firstSetup, true)).toBe(3);
    expect(robotCount(firstSetup, false)).toBe(2);
    expect(
      robotCount({ ...firstSetup, samples: { Spinner: 2, Hunter: 3 }, own: [{ robot: "a", version: null }] }, true),
    ).toBe(7);
  });

  it("never passes 8: a count asked for beyond that is cut to what there is room for", () => {
    const full = withSampleCount(firstSetup, "Hunter", 20, true);
    expect(full.samples).toEqual({ "Sitting Duck": 1, Spinner: 1, Hunter: 5 });
    expect(robotCount(full, true)).toBe(8);
    expect(withOwn(full, { robot: "a", version: null }, true)).toEqual(full);
    // Without a robot in the editor there is room for one more.
    expect(withSampleCount(firstSetup, "Hunter", 20, false).samples.Hunter).toBe(6);
  });

  it("goes down as robots are taken out, and a sample robot's count never goes below none", () => {
    expect(withSampleCount(firstSetup, "Spinner", -1, true).samples).toEqual({ "Sitting Duck": 1, Spinner: 0 });
    const two = withOwn(
      withOwn(firstSetup, { robot: "a", version: "a-v1" }, true),
      { robot: "b", version: null },
      true,
    );
    expect(robotCount(two, true)).toBe(5);
    expect(withoutOwn(two, 0).own).toEqual([{ robot: "b", version: null }]);
  });
});

describe("a setup collapsed to one line", () => {
  it("names the arena, the number of robots and the time limit", () => {
    expect(setupSummary(firstSetup, true)).toBe("Open field · 3 robots · 3 min");
    expect(setupSummary({ arena: "Divide", samples: { Hunter: 1 }, own: [], minutes: 10 }, false)).toBe(
      "Divide · 1 robot · 10 min",
    );
  });
});

describe("a remembered setup", () => {
  const known = {
    arenas: ["Open field", "Pillars", "Divide"],
    samples: samples.map((sample) => sample.name),
    robots: [robot("a", "Stalker", 2)],
    edited: true,
  };

  it("comes back as it was kept", () => {
    const kept = {
      arena: "Pillars",
      samples: { Hunter: 2 },
      own: [
        { robot: "a", version: "a-v1" },
        { robot: "a", version: null },
      ],
      minutes: 5,
    };
    expect(tidySetup(structuredClone(kept), known)).toEqual(kept);
  });

  it("is the first battle's setup when nothing, or nothing that can be read, was kept", () => {
    expect(tidySetup(null, known)).toEqual(firstSetup);
    expect(tidySetup("Pillars", known)).toEqual(firstSetup);
    expect(tidySetup({ arena: 4, samples: [], own: "none", minutes: "long" }, known)).toEqual(firstSetup);
  });

  it("falls back to Open field and three minutes where the arena or time limit kept is not on offer", () => {
    expect(tidySetup({ arena: "Crossroads", samples: { Hunter: 1 }, own: [], minutes: 45 }, known)).toEqual({
      arena: "Open field",
      samples: { Hunter: 1 },
      own: [],
      minutes: 3,
    });
  });

  it("drops what no longer exists: unknown sample robots, deleted robots, and a deleted version gives way to the latest", () => {
    const kept = {
      arena: "Divide",
      samples: { Sniper: 2, Dodger: 1.5, Hunter: -1, Spinner: 1 },
      own: [
        { robot: "gone", version: null },
        { robot: "a", version: "a-v9" },
      ],
      minutes: 2,
    };
    expect(tidySetup(kept, known)).toEqual({
      arena: "Divide",
      samples: { Spinner: 1 },
      own: [{ robot: "a", version: null }],
      minutes: 2,
    });
  });

  it("is cut back to 8 robots, counting the one in the editor", () => {
    const kept = {
      arena: "Divide",
      samples: { Spinner: 6, Hunter: 6 },
      own: [{ robot: "a", version: null }],
      minutes: 2,
    };
    const tidy = tidySetup(kept, known);
    expect(tidy.samples).toEqual({ Spinner: 6, Hunter: 1 });
    expect(tidy.own).toEqual([]);
  });

  it("has all 8 places to give while no robot is in the editor, as when a sample robot's program is on show", () => {
    const kept = {
      arena: "Divide",
      samples: { Spinner: 6, Hunter: 6 },
      own: [{ robot: "a", version: null }],
      minutes: 2,
    };
    expect(tidySetup(kept, { ...known, edited: false }).samples).toEqual({ Spinner: 6, Hunter: 2 });
    const mixed = { arena: "Divide", samples: { Spinner: 7 }, own: [{ robot: "a", version: null }], minutes: 2 };
    expect(tidySetup(mixed, { ...known, edited: false })).toEqual(mixed);
    expect(tidySetup(mixed, known).own).toEqual([]);
  });
});

describe("a battle that cannot be run", () => {
  it("is one with fewer than two robots", () => {
    expect(setupRefusal({ ...firstSetup, samples: {} }, true)).toBe(
      "A battle needs at least two robots. Add an opponent in the setup.",
    );
    expect(setupRefusal({ ...firstSetup, samples: { Spinner: 1 } }, false)).toBe(
      "A battle needs at least two robots. Add an opponent in the setup.",
    );
    expect(setupRefusal(firstSetup, true)).toBeNull();
    expect(setupRefusal(firstSetup, false)).toBeNull();
  });
});
