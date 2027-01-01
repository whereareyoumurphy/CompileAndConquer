import { describe, expect, it } from "vitest";
import {
  firstPhoneSetup,
  phoneLineUp,
  phoneRefusal,
  tidyPhoneSetup,
  withoutPlace,
  withoutRobot,
  withPlace,
  type PhoneSetup,
} from "./phoneSetup.ts";
import type { Robot } from "./robotStorage.ts";

const robot = (id: string, name: string, versions = 1): Robot => ({
  id,
  name,
  created: "2026-12-31T10:00:00.000Z",
  edited: "2026-12-31T10:00:00.000Z",
  versions: Array.from({ length: versions }, (_, i) => ({
    id: `${id}-v${i + 1}`,
    number: i + 1,
    program: `// ${id} ${i + 1}`,
    created: "2026-12-31T10:00:00.000Z",
    edited: "2026-12-31T10:00:00.000Z",
  })),
});
const sampleNames = ["Sitting Duck", "Spinner", "Wall-hugger", "Dodger", "Bull", "Guard", "Scavenger", "Hunter"];
const samples = sampleNames.map((name) => ({ name, program: `// ${name}`, converted: { javascript: name } as never }));
const known = { arenas: ["Open field", "Pillars", "Divide"], samples: sampleNames, robots: [robot("a", "Magpie", 2)] };
const setup = (...places: PhoneSetup["places"]): PhoneSetup => ({ arena: "Divide", places, minutes: 5 });

describe("the first battle set up on a phone", () => {
  it("is one of every sample robot in Pillars", () => {
    const first = tidyPhoneSetup(null, known);
    expect(first).toEqual(firstPhoneSetup(sampleNames));
    expect(first.arena).toBe("Pillars");
    expect(phoneLineUp(first, [], samples).map(({ name }) => name)).toEqual(sampleNames);
  });
});

describe("the places of a battle", () => {
  it("take another robot in place of the one that was there", () => {
    const changed = withPlace(setup({ sample: "Bull" }, { sample: "Guard" }), 0, { sample: "Hunter" });
    expect(changed.places).toEqual([{ sample: "Hunter" }, { sample: "Guard" }]);
  });

  it("fill from the first, whichever empty one was tapped", () => {
    expect(withPlace(setup({ sample: "Bull" }), 6, { sample: "Hunter" }).places).toEqual([
      { sample: "Bull" },
      { sample: "Hunter" },
    ]);
  });

  it("close up when one is emptied, so that each robot fights under its place's number and colour", () => {
    const emptied = withoutPlace(setup({ sample: "Bull" }, { sample: "Guard" }, { sample: "Hunter" }), 1);
    expect(emptied.places).toEqual([{ sample: "Bull" }, { sample: "Hunter" }]);
  });
});

describe("the places of a robot that is deleted", () => {
  it("are emptied, whichever version is in them", () => {
    const places = [{ robot: "a", version: null }, { sample: "Bull" }, { robot: "a", version: "a-v1" }];
    const left = withoutRobot(setup(...places, { robot: "b", version: null }), "a");
    expect(left.places).toEqual([{ sample: "Bull" }, { robot: "b", version: null }]);
  });
});

describe("the robots that enter from the places", () => {
  it("keep the order of the places, the player's own among the samples, and are numbered where they share a name", () => {
    const entered = phoneLineUp(
      setup({ sample: "Spinner" }, { robot: "a", version: null }, { sample: "Spinner" }),
      known.robots,
      samples,
    );
    expect(entered.map(({ name }) => name)).toEqual(["Spinner 1", "Magpie", "Spinner 2"]);
    expect(entered.map(({ source }) => source)).toEqual([null, { robot: "a", version: "a-v2" }, null]);
    expect(entered[1]!.program).toBe("// a 2");
  });

  it("must be at least two", () => {
    expect(phoneRefusal(setup({ sample: "Bull" }))).toBe("A battle needs at least two robots.");
    expect(phoneRefusal(setup({ sample: "Bull" }, { sample: "Bull" }))).toBeNull();
  });
});

describe("a phone's remembered setup", () => {
  it("is what was kept, when all of it is still on offer", () => {
    const kept = setup({ sample: "Bull" }, { robot: "a", version: "a-v1" }, { robot: "a", version: null });
    expect(tidyPhoneSetup(structuredClone(kept), known)).toEqual(kept);
    expect(tidyPhoneSetup(setup(), known)).toEqual(setup());
  });

  it("is the first battle's when what was kept cannot be read", () => {
    for (const kept of ["Pillars", 4, {}, { arena: "Divide", places: "none", minutes: 5 }])
      expect(tidyPhoneSetup(kept, known)).toEqual(firstPhoneSetup(sampleNames));
  });

  it("empties the places of robots that are gone, and never holds more than eight", () => {
    const kept = {
      arena: "Crossroads",
      minutes: 45,
      places: [{ sample: "Gone" }, { robot: "gone", version: null }, null, ...Array(10).fill({ sample: "Bull" })],
    };
    expect(tidyPhoneSetup(kept, known)).toEqual({
      arena: "Pillars",
      minutes: 3,
      places: Array(8).fill({ sample: "Bull" }),
    });
  });

  it("falls back to a robot's latest version when the one chosen is gone", () => {
    expect(tidyPhoneSetup(setup({ robot: "a", version: "a-v9" }), known).places).toEqual([
      { robot: "a", version: null },
    ]);
  });
});
