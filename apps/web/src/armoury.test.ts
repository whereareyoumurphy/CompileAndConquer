import { afterEach, describe, expect, it, vi } from "vitest";
import { ArmouryRefusal, createArmoury } from "./armoury.ts";
import { firstSetup, lineUp, tidySetup } from "./battleSetup.ts";
import { createMemoryStorage } from "./robotStorage.ts";
import { sampleRobots } from "./sampleRobots.ts";
import { starterProgram } from "./starterProgram.ts";

const realCrypto = globalThis.crypto;

/** An armoury over storage of its own, with a clock that the test moves and ids that count up. */
function armoury(reserved: string[] = []) {
  const clock = { time: Date.parse("2026-12-23T10:00:00.000Z") };
  let ids = 0;
  const made = createArmoury(createMemoryStorage(), {
    now: () => new Date(clock.time),
    newId: () => `id-${++ids}`,
    reserved,
  });
  /** Moves the clock on by so many minutes. */
  const later = (minutes: number) => void (clock.time += minutes * 60_000);
  return { ...made, later };
}

describe("a new robot", () => {
  it("starts as version 1 with the starter program, and has its own id and times", async () => {
    const { create, robots } = armoury();
    const robot = await create("Hunter");
    expect(robot).toEqual({
      id: "id-1",
      name: "Hunter",
      created: "2026-12-23T10:00:00.000Z",
      edited: "2026-12-23T10:00:00.000Z",
      versions: [
        {
          id: "id-2",
          number: 1,
          program: starterProgram,
          created: "2026-12-23T10:00:00.000Z",
          edited: "2026-12-23T10:00:00.000Z",
        },
      ],
    });
    expect(await robots()).toEqual([robot]);
  });

  it("is given a name of its own when none is asked for", async () => {
    const { create } = armoury();
    expect((await create()).name).toBe("Robot 1");
    expect((await create()).name).toBe("Robot 2");
    await create("Robot 4");
    expect((await create()).name).toBe("Robot 3");
    expect((await create()).name).toBe("Robot 5");
  });
});

describe("a robot's name", () => {
  it("is kept without the spaces around it", async () => {
    const { create } = armoury();
    expect((await create("  Hunter  ")).name).toBe("Hunter");
  });

  it("must be unique among the player's robots, whatever the capitals", async () => {
    const { create, robots } = armoury();
    await create("Hunter");
    await expect(create("hunter ")).rejects.toThrow(new ArmouryRefusal(`You already have a robot called "Hunter".`));
    expect(await robots()).toHaveLength(1);
  });

  it("cannot be empty", async () => {
    const { create } = armoury();
    await expect(create("   ")).rejects.toThrow(new ArmouryRefusal("A robot needs a name."));
  });

  it("can be changed, which counts as an edit of the robot but of none of its versions", async () => {
    const { create, rename, robots, later } = armoury();
    const hunter = await create("Hunter");
    later(5);
    const renamed = await rename(hunter.id, " Stalker ");
    expect(renamed).toMatchObject({
      id: hunter.id,
      name: "Stalker",
      created: "2026-12-23T10:00:00.000Z",
      edited: "2026-12-23T10:05:00.000Z",
    });
    expect(renamed.versions).toEqual(hunter.versions);
    expect(await robots()).toEqual([renamed]);
  });

  it("cannot be changed to another robot's name, but can be changed in its own capitals", async () => {
    const { create, rename } = armoury();
    const hunter = await create("Hunter");
    await create("Dodger");
    await expect(rename(hunter.id, "dodger")).rejects.toThrow(
      new ArmouryRefusal(`You already have a robot called "Dodger".`),
    );
    expect((await rename(hunter.id, "HUNTER")).name).toBe("HUNTER");
  });
});

describe("editing a robot's program", () => {
  it("saves to its latest version, and marks when", async () => {
    const { create, edit, robots, later } = armoury();
    const hunter = await create("Hunter");
    later(2);
    const edited = await edit(hunter.id, hunter.versions[0]!.id, "onTick(() => {});");
    expect(edited.edited).toBe("2026-12-23T10:02:00.000Z");
    expect(edited.versions).toEqual([
      {
        id: hunter.versions[0]!.id,
        number: 1,
        program: "onTick(() => {});",
        created: "2026-12-23T10:00:00.000Z",
        edited: "2026-12-23T10:02:00.000Z",
      },
    ]);
    expect(await robots()).toEqual([edited]);
  });

  it("is refused for a robot that has been deleted", async () => {
    const { create, edit, remove, robots } = armoury();
    const hunter = await create("Hunter");
    await remove(hunter.id);
    await expect(edit(hunter.id, hunter.versions[0]!.id, "// lost")).rejects.toThrow(
      new ArmouryRefusal("That robot has been deleted."),
    );
    expect(await robots()).toEqual([]);
  });
});

describe("evolving a robot", () => {
  it("freezes its latest version and starts the next as a copy of it", async () => {
    const { create, edit, evolve, later } = armoury();
    const hunter = await create("Hunter");
    const v1 = hunter.versions[0]!;
    await edit(hunter.id, v1.id, "// first idea");
    later(10);
    const evolved = await evolve(hunter.id);
    expect(evolved.edited).toBe("2026-12-23T10:10:00.000Z");
    expect(evolved.versions).toEqual([
      {
        id: v1.id,
        number: 1,
        program: "// first idea",
        created: "2026-12-23T10:00:00.000Z",
        edited: "2026-12-23T10:00:00.000Z",
      },
      {
        id: expect.not.stringMatching(v1.id),
        number: 2,
        program: "// first idea",
        created: "2026-12-23T10:10:00.000Z",
        edited: "2026-12-23T10:10:00.000Z",
      },
    ]);

    // The frozen version never changes; the new one is where edits go.
    await expect(edit(hunter.id, v1.id, "// too late")).rejects.toThrow(
      new ArmouryRefusal("Version 1 of Hunter is frozen. Only its latest version, 2, can be edited."),
    );
    const v2 = evolved.versions[1]!;
    expect((await edit(hunter.id, v2.id, "// second idea")).versions.map((v) => v.program)).toEqual([
      "// first idea",
      "// second idea",
    ]);
  });

  it("from an older version starts a new latest version as a copy of that one", async () => {
    const { create, edit, evolve } = armoury();
    const hunter = await create("Hunter");
    await edit(hunter.id, hunter.versions[0]!.id, "// one");
    const two = await evolve(hunter.id);
    await edit(hunter.id, two.versions[1]!.id, "// two");
    const three = await evolve(hunter.id);
    await edit(hunter.id, three.versions[2]!.id, "// three");

    // Going back to version 2's approach makes version 4, a copy of 2.
    const four = await evolve(hunter.id, two.versions[1]!.id);
    expect(four.versions.map((v) => [v.number, v.program])).toEqual([
      [1, "// one"],
      [2, "// two"],
      [3, "// three"],
      [4, "// two"],
    ]);
  });
});

describe("deleting a robot", () => {
  it("takes the whole robot away, every version of it, and frees its name", async () => {
    const { create, evolve, remove, robots } = armoury();
    const hunter = await create("Hunter");
    const dodger = await create("Dodger");
    await evolve(hunter.id);
    await remove(hunter.id);
    expect(await robots()).toEqual([dodger]);
    expect((await create("Hunter")).versions).toHaveLength(1);
  });
});

describe("exporting and importing robots", () => {
  /** An armoury holding Hunter (two versions) and Dodger (one). */
  async function stocked() {
    const made = armoury();
    const first = await made.create("Hunter");
    await made.edit(first.id, first.versions[0]!.id, "// hunter one");
    const hunter = await made.evolve(first.id);
    const dodger = await made.create("Dodger");
    return { ...made, hunter, dodger };
  }

  it("writes one robot, with all its versions, as a file another armoury can take in", async () => {
    const { exportRobot, hunter } = await stocked();
    const file = await exportRobot(hunter.id);

    const elsewhere = armoury();
    const read = await elsewhere.importRobots(file);
    const [arrived] = await elsewhere.robots();
    expect(read).toEqual({ is: "done", robots: [arrived], skipped: [], renamed: [] });
    expect(arrived!.versions.map((v) => [v.number, v.program])).toEqual([
      [1, "// hunter one"],
      [2, "// hunter one"],
    ]);
    expect(arrived).toMatchObject({ created: hunter.created, edited: hunter.edited });
  });

  it("writes everything as one backup file", async () => {
    const { exportAll } = await stocked();
    const elsewhere = armoury();
    await elsewhere.importRobots(await exportAll());
    expect((await elsewhere.robots()).map((robot) => [robot.name, robot.versions.length])).toEqual([
      ["Dodger", 1],
      ["Hunter", 2],
    ]);
  });

  it.each([
    ["not JSON", "{ robots: ", "This file is not a robot file: it is not JSON."],
    [
      "a recording",
      `{"header":{"formatVersion":2},"frames":[]}`,
      "This is a recording, not a robot file. Open it with Load recording.",
    ],
    ["something else", `{"name":"Hunter"}`, "This file is not a robot file."],
    [
      "from version one",
      `{"robotsFormatVersion":1,"robots":[{"name":"Hunter","created":"2026-12-23T10:00:00.000Z","edited":"2026-12-23T10:00:00.000Z","versions":[{"number":1,"program":"","created":"2026-12-23T10:00:00.000Z","edited":"2026-12-23T10:00:00.000Z"}]}]}`,
      "This robot file was made under the first version's rules, and this game can no longer import it.",
    ],
    [
      "a later format",
      `{"robotsFormatVersion":3,"robots":[]}`,
      "This robot file is in format version 3. This game reads version 2.",
    ],
    ["empty", `{"robotsFormatVersion":2,"robots":[]}`, "This robot file has no robots in it."],
    [
      "a robot with no versions",
      `{"robotsFormatVersion":2,"robots":[{"name":"Hunter","created":"2026-12-23T10:00:00.000Z","edited":"2026-12-23T10:00:00.000Z","versions":[]}]}`,
      "This robot file is damaged or incomplete, and cannot be imported.",
    ],
    [
      "a version without a program",
      `{"robotsFormatVersion":2,"robots":[{"name":"Hunter","created":"2026-12-23T10:00:00.000Z","edited":"2026-12-23T10:00:00.000Z","versions":[{"number":1,"created":"2026-12-23T10:00:00.000Z","edited":"2026-12-23T10:00:00.000Z"}]}]}`,
      "This robot file is damaged or incomplete, and cannot be imported.",
    ],
  ])("refuses a file that is %s, and takes nothing in", async (_, text, problem) => {
    const { importRobots, robots } = armoury();
    expect(await importRobots(text)).toEqual({ is: "refused", problem });
    expect(await robots()).toEqual([]);
  });

  it("takes in all of a file's robots or none of them", async () => {
    const { exportAll } = await stocked();
    const file = JSON.parse(await exportAll()) as { robots: { versions: unknown[] }[] };
    file.robots[1]!.versions = [];
    expect(file.robots).toHaveLength(2);
    const elsewhere = armoury();
    expect(await elsewhere.importRobots(JSON.stringify(file))).toMatchObject({ is: "refused" });
    expect(await elsewhere.robots()).toEqual([]);
  });

  it("numbers an imported robot's versions from 1 in the order the file has them", async () => {
    const text = JSON.stringify({
      robotsFormatVersion: 2,
      robots: [
        {
          name: "Odd",
          created: "2026-01-01T00:00:00.000Z",
          edited: "2026-01-02T00:00:00.000Z",
          versions: [3, 7].map((number) => ({
            number,
            program: `// ${number}`,
            created: "2026-01-01T00:00:00.000Z",
            edited: "2026-01-01T00:00:00.000Z",
          })),
        },
      ],
    });
    const { importRobots, robots } = armoury();
    await importRobots(text);
    expect((await robots())[0]!.versions.map((v) => [v.number, v.program])).toEqual([
      [1, "// 3"],
      [2, "// 7"],
    ]);
  });
});

describe("importing a robot that is already there", () => {
  /** Two armouries, as on two computers: Hunter was made here and brought there, and has been changed there since. */
  async function apart() {
    const here = armoury();
    const hunter = await here.create("Hunter");
    // Ids are never repeated, wherever they are given out.
    let ids = 0;
    const clock = { time: Date.parse("2026-12-24T10:00:00.000Z") };
    const there = createArmoury(createMemoryStorage(), {
      now: () => new Date(clock.time),
      newId: () => `there-${++ids}`,
    });
    await there.importRobots(await here.exportRobot(hunter.id));
    await there.edit(hunter.id, hunter.versions[0]!.id, "// better");
    const better = await there.evolve(hunter.id);
    return { here, there, hunter, better, file: await there.exportRobot(hunter.id) };
  }

  const asked = async (importing: ReturnType<ReturnType<typeof armoury>["importRobots"]>) => {
    const outcome = await importing;
    if (outcome.is !== "asking") throw new Error(`Nothing was asked: the import was ${outcome.is}.`);
    return outcome.matches;
  };

  it("keeps its permanent id, and those of its versions, wherever it goes", async () => {
    const { there, hunter } = await apart();
    const [arrived] = await there.robots();
    expect(arrived!.id).toBe(hunter.id);
    expect(arrived!.versions[0]!.id).toBe(hunter.versions[0]!.id);
  });

  it("skips one that is the same", async () => {
    const { here, hunter } = await apart();
    const outcome = await here.importRobots(await here.exportRobot(hunter.id));
    expect(outcome).toEqual({ is: "done", robots: [], skipped: [hunter], renamed: [] });
    expect(await here.robots()).toEqual([hunter]);
  });

  it("asks what to do with one that differs, and changes nothing until it is told", async () => {
    const { here, hunter, better, file } = await apart();
    expect(await asked(here.importRobots(file))).toEqual([
      {
        id: hunter.id,
        here: { name: "Hunter", edited: "2026-12-23T10:00:00.000Z" },
        file: { name: "Hunter", edited: better.edited },
        older: false,
      },
    ]);
    expect(await here.robots()).toEqual([hunter]);
  });

  it("recognises one that has been renamed", async () => {
    const { here, hunter, file } = await apart();
    await here.rename(hunter.id, "Stalker");
    expect(await asked(here.importRobots(file))).toMatchObject([
      { id: hunter.id, here: { name: "Stalker" }, file: { name: "Hunter" } },
    ]);
  });

  it("says when the file's is the older", async () => {
    const { here, there, hunter } = await apart();
    const old = await here.exportRobot(hunter.id);
    expect(await asked(there.importRobots(old))).toMatchObject([{ older: true }]);
  });

  it("asks once for a whole file, about only those that differ", async () => {
    const { here, there, hunter } = await apart();
    const dodger = await here.create("Dodger");
    await there.importRobots(await here.exportRobot(dodger.id));
    await there.create("Newcomer");
    const file = await there.exportAll();
    const matches = await asked(here.importRobots(file));
    expect(matches.map(({ id }) => id)).toEqual([hunter.id]);
    expect(await here.importRobots(file, { choice: "replace", matches })).toMatchObject({
      is: "done",
      robots: [{ name: "Hunter" }, { name: "Newcomer" }],
      skipped: [{ name: "Dodger" }],
    });
  });

  it("replaces all its versions and its name, when told to", async () => {
    const { here, there, hunter } = await apart();
    const theirs = await there.rename(hunter.id, "Stalker");
    const file = await there.exportRobot(hunter.id);
    const matches = await asked(here.importRobots(file));
    const outcome = await here.importRobots(file, { choice: "replace", matches });
    expect(outcome).toEqual({ is: "done", robots: [theirs], skipped: [], renamed: [] });
    expect(await here.robots()).toEqual([theirs]);
  });

  it("gives a replaced robot a number when another robot has its new name", async () => {
    const { here, there, hunter } = await apart();
    await here.create("Stalker");
    await there.rename(hunter.id, "Stalker");
    const file = await there.exportRobot(hunter.id);
    const matches = await asked(here.importRobots(file));
    await here.importRobots(file, { choice: "replace", matches });
    expect((await here.robots()).map(({ id, name }) => [id === hunter.id, name])).toEqual([
      [false, "Stalker"],
      [true, "Stalker 2"],
    ]);
    // It now is as the file has it, but for the number.
    expect(await here.importRobots(file)).toMatchObject({ is: "done", skipped: [{ name: "Stalker 2" }] });
  });

  it("lets two robots that swapped names swap them here too", async () => {
    const { here, there, hunter } = await apart();
    const dodger = await here.create("Dodger");
    await there.importRobots(await here.exportRobot(dodger.id));
    await there.rename(hunter.id, "Passing");
    await there.rename(dodger.id, "Hunter");
    await there.rename(hunter.id, "Dodger");
    const file = await there.exportAll();
    const matches = await asked(here.importRobots(file));
    await here.importRobots(file, { choice: "replace", matches });
    expect((await here.robots()).map(({ id, name }) => [id, name])).toEqual([
      [hunter.id, "Dodger"],
      [dodger.id, "Hunter"],
    ]);
  });

  it("adds a copy with ids of its own and a number, when told to keep both, and goes on matching the original", async () => {
    const { here, hunter, better, file } = await apart();
    const matches = await asked(here.importRobots(file));
    await here.importRobots(file, { choice: "keep both", matches });
    const [original, copy] = await here.robots();
    expect(original).toEqual(hunter);
    expect(copy!.name).toBe("Hunter 2");
    expect(copy!.versions.map(({ program }) => program)).toEqual(better.versions.map(({ program }) => program));
    const before = new Set([...hunter.versions, ...better.versions].map(({ id }) => id));
    expect(copy!.id).not.toBe(hunter.id);
    expect(copy!.versions.filter(({ id }) => before.has(id))).toEqual([]);

    expect(await asked(here.importRobots(file))).toMatchObject([{ id: hunter.id }]);
  });

  it("numbers a copy even when the original has been given another name", async () => {
    const { here, hunter, file } = await apart();
    await here.rename(hunter.id, "Stalker");
    const matches = await asked(here.importRobots(file));
    await here.importRobots(file, { choice: "keep both", matches });
    expect((await here.robots()).map(({ name }) => name)).toEqual(["Hunter 2", "Stalker"]);
  });

  it("asks again if the robot changed while the player was deciding, so that nothing they were not told of is lost", async () => {
    const { here, hunter, file } = await apart();
    const matches = await asked(here.importRobots(file));
    here.later(5);
    const edited = await here.edit(hunter.id, hunter.versions[0]!.id, "// from another tab");
    expect(await asked(here.importRobots(file, { choice: "replace", matches }))).toMatchObject([
      { here: { edited: edited.edited } },
    ]);
    expect(await here.robots()).toEqual([edited]);
  });

  it("gives ids to what comes without any, or with one that is already used", async () => {
    const { here, hunter } = await apart();
    const file = JSON.parse(await here.exportRobot(hunter.id)) as { robots: Record<string, unknown>[] };
    const [robot] = file.robots;
    const versions = [...(robot!.versions as object[]), ...(robot!.versions as object[])];
    file.robots = [
      { ...robot, id: "other", name: "Thief", versions },
      { ...robot, id: "other", name: "Twin" },
      { ...robot, id: undefined, name: "Stray" },
    ];
    await here.importRobots(JSON.stringify(file));
    const all = await here.robots();
    expect(all.map(({ name }) => name)).toEqual(["Hunter", "Stray", "Thief", "Twin"]);
    const ids = all.flatMap((each) => [each.id, ...each.versions.map(({ id }) => id)]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain("");
    expect(all[0]).toEqual(hunter);
  });

  it("keeps a replaced robot's place in the battle setup", async () => {
    const { here, hunter, better, file } = await apart();
    const setup = {
      ...firstSetup,
      own: [
        { robot: hunter.id, version: null },
        { robot: hunter.id, version: hunter.versions[0]!.id },
      ],
    };
    const matches = await asked(here.importRobots(file));
    await here.importRobots(file, { choice: "replace", matches });
    const now = await here.robots();
    const known = { arenas: [setup.arena], samples: [], robots: now, edited: false };
    expect(tidySetup(setup, known).own).toEqual(setup.own);
    expect(lineUp({ ...setup, samples: {} }, null, now, []).map(({ source }) => source!.version)).toEqual([
      better.versions[1]!.id,
      better.versions[0]!.id,
    ]);
  });
});

describe("the robot list", () => {
  it("is in order of name, with numbers counted as numbers", async () => {
    const { create, robots } = armoury();
    for (const name of ["Robot 10", "hunter", "Robot 2", "Dodger"]) await create(name);
    expect((await robots()).map((robot) => robot.name)).toEqual(["Dodger", "hunter", "Robot 2", "Robot 10"]);
  });
});

describe("the ids an armoury gives out by itself", () => {
  afterEach(() => vi.unstubAllGlobals());
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  it("are unique, for robots and versions alike", async () => {
    const { create, evolve } = createArmoury(createMemoryStorage());
    const robot = await evolve((await create()).id);
    const ids = [robot.id, ...robot.versions.map((version) => version.id)];
    expect(new Set(ids).size).toBe(3);
    for (const id of ids) expect(id).toMatch(UUID);
  });

  it("are still given on a page the browser does not count as secure, which has no crypto.randomUUID", async () => {
    vi.stubGlobal("crypto", { getRandomValues: (into: Uint8Array<ArrayBuffer>) => realCrypto.getRandomValues(into) });
    const { create } = createArmoury(createMemoryStorage());
    const [one, two] = [await create(), await create()];
    expect(one.id).toMatch(UUID);
    expect(one.versions[0]!.id).toMatch(UUID);
    expect(new Set([one.id, one.versions[0]!.id, two.id, two.versions[0]!.id]).size).toBe(4);
  });
});

describe("a new player's first robot", () => {
  it("is made for them with the starter program, once: a player who has a robot is given no other", async () => {
    const { createFirst, create, robots } = armoury();
    const first = await createFirst();
    expect(first).toMatchObject({ name: "Robot 1", versions: [{ number: 1, program: starterProgram }] });
    // Asked again, as when two tabs open at once, it makes nothing.
    expect(await createFirst()).toBeNull();
    await create("Hunter");
    expect(await createFirst()).toBeNull();
    expect((await robots()).map((robot) => robot.name)).toEqual(["Hunter", "Robot 1"]);
  });
});

describe("the sample robots' names", () => {
  const samples = sampleRobots.map((sample) => sample.name);

  it("are reserved: a player cannot make a robot with one, whatever the capitals", async () => {
    const { create, robots } = armoury(samples);
    await expect(create("Hunter")).rejects.toThrow(
      new ArmouryRefusal('"Hunter" is a sample robot\'s name. Choose another.'),
    );
    await expect(create(" sitting duck ")).rejects.toThrow(
      new ArmouryRefusal('"Sitting Duck" is a sample robot\'s name. Choose another.'),
    );
    expect(await robots()).toEqual([]);
    expect((await create("Hunter 2")).name).toBe("Hunter 2");
  });

  it.each(["Bull", "Guard", "Scavenger"])("include %s", async (name) => {
    await expect(armoury(samples).create(name)).rejects.toThrow(
      new ArmouryRefusal(`"${name}" is a sample robot's name. Choose another.`),
    );
  });

  it("cannot be taken by renaming a robot either", async () => {
    const { create, rename, robots } = armoury(samples);
    const mine = await create("Stalker");
    await expect(rename(mine.id, "spinner")).rejects.toThrow(
      new ArmouryRefusal('"Spinner" is a sample robot\'s name. Choose another.'),
    );
    expect((await robots())[0]!.name).toBe("Stalker");
  });

  it("are passed over when a robot is imported: one that has a sample's name arrives under another, and the player is told", async () => {
    const elsewhere = armoury();
    const file = await elsewhere.exportRobot((await elsewhere.create("Bull")).id);
    const { importRobots, robots } = armoury(samples);
    const outcome = await importRobots(file);
    expect(outcome).toMatchObject({ is: "done", renamed: [{ from: "Bull", to: "Bull 2", sample: "Bull" }] });
    expect((await robots()).map((robot) => robot.name)).toEqual(["Bull 2"]);
    // The number is the game's doing, so the robot is still the one in the file.
    expect(await importRobots(file)).toMatchObject({
      is: "done",
      robots: [],
      skipped: [{ name: "Bull 2" }],
      renamed: [],
    });
  });
});

describe("a robot that was given a sample robot's name before the names were reserved", () => {
  const samples = sampleRobots.map((sample) => sample.name);

  it("is given the next name free when the robots are read, and keeps it: everything else about it is as it was", async () => {
    const storage = createMemoryStorage();
    const before = createArmoury(storage);
    const hunter = await before.create("hunter");
    await before.create("Hunter 2");
    await before.create("Stalker");

    const now = createArmoury(storage, { reserved: samples });
    expect((await now.robots()).map((robot) => robot.name)).toEqual(["Hunter 2", "hunter 3", "Stalker"]);
    // Stored under the new name, not only shown under it.
    expect((await createArmoury(storage).robots()).find((robot) => robot.id === hunter.id)).toEqual({
      ...hunter,
      name: "hunter 3",
    });
  });
});

describe("a copy of a sample robot", () => {
  const samples = sampleRobots.map((sample) => sample.name);
  const hunter = { name: "Hunter", program: "// locks on, chases\nonTick(() => {});\n" };

  it("is a new robot of the player's, named after the sample, whose first version is the sample's program", async () => {
    const { createCopy, robots } = armoury(samples);
    const copy = await createCopy(hunter);
    expect(copy).toEqual({
      id: "id-1",
      name: "Hunter copy",
      created: "2026-12-23T10:00:00.000Z",
      edited: "2026-12-23T10:00:00.000Z",
      versions: [
        {
          id: "id-2",
          number: 1,
          program: hunter.program,
          created: "2026-12-23T10:00:00.000Z",
          edited: "2026-12-23T10:00:00.000Z",
        },
      ],
    });
    expect(await robots()).toEqual([copy]);
  });

  it("is given a number when the player already has a copy by that name", async () => {
    const { createCopy, rename } = armoury(samples);
    await createCopy(hunter);
    expect((await createCopy(hunter)).name).toBe("Hunter copy 2");
    const third = await createCopy(hunter);
    expect(third.name).toBe("Hunter copy 3");
    // It is the player's own from then on: it can be edited and renamed like any robot.
    expect((await rename(third.id, "Stalker")).name).toBe("Stalker");
  });
});
