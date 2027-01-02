import { describe, expect, it } from "vitest";
import { readRecording, writeRecording } from "./recordingFile.ts";
import { battle } from "./testing.ts";

const fighter = `
  let look = 0;
  onTick(() => {
    const seen = scan(look, 45);
    if (seen.robots.length === 0) { look += 45; return; }
    look = seen.robots[0].bearing;
    aimTo(look);
    if (fire("gun").ok) log("fired at", seen.robots[0].name);
    setSpeed(3);
  });`;

const recording = battle([fighter, fighter, "onTick(() => { while (true) {} });"], 120, 7);
const file = writeRecording(recording);

/** The file with something in it changed, as text. */
const altered = (change: (contents: any) => void) => {
  const contents = JSON.parse(file);
  change(contents);
  return JSON.stringify(contents);
};
const problemWith = (text: string) => {
  const read = readRecording(text);
  return read.ok ? "none" : read.problem;
};

describe("a recording file", () => {
  it("is one piece of JSON holding the header, a frame for every tick, the result and the private parts", () => {
    const contents = JSON.parse(file);
    expect(Object.keys(contents)).toEqual(["header", "frames", "result", "private"]);
    expect(contents.header.formatVersion).toBe(2);
    expect(contents.header.ruleset.number).toBe(2);
    expect(contents.frames).toHaveLength(121);
    expect(contents.private).toHaveLength(3);
  });

  it("reads back as the recording it was written from", () => {
    const read = readRecording(file);
    expect(read.ok).toBe(true);
    expect(read.ok && read.recording).toEqual(recording);
  });
});

describe("a file that is not a recording this game can play", () => {
  // Until a release the format changes without a new version, so an older recording cannot be told from a damaged one.
  const notWhole =
    "This recording cannot be played. It was made with an earlier build of the game, or is damaged or incomplete.";

  it("is refused when it is not JSON", () => {
    expect(problemWith("")).toBe("This file is not a recording: it is not JSON.");
    expect(problemWith("tick,x,y\n1,2,3")).toBe("This file is not a recording: it is not JSON.");
    expect(problemWith(file.slice(0, file.length / 2))).toBe("This file is not a recording: it is not JSON.");
  });

  it("is refused when it is JSON of some other kind", () => {
    const other = "This file is not a recording: it has no header with a format version.";
    expect(problemWith("null")).toBe(other);
    expect(problemWith("[1, 2, 3]")).toBe(other);
    expect(problemWith('{"name": "something else"}')).toBe(other);
    expect(problemWith('{"header": {"title": "x"}}')).toBe(other);
  });

  it("is refused when it is from version one, whatever else is in it", () => {
    const refused = "This recording was made under the first version's rules, and this game can no longer play it.";
    expect(problemWith(altered((c) => (c.header.formatVersion = 1)))).toBe(refused);
    expect(problemWith('{"header": {"formatVersion": 1}}')).toBe(refused);
  });

  it("is refused when it is in a later version of the format", () => {
    expect(problemWith(altered((c) => (c.header.formatVersion = 3)))).toBe(
      "This recording is in format version 3. This game plays version 2.",
    );
  });

  it.each([
    ["no frames", (c: any) => delete c.frames],
    ["an empty list of frames", (c: any) => (c.frames = [])],
    ["no result", (c: any) => delete c.result],
    ["no arena", (c: any) => delete c.header.arena],
    ["an arena without a name", (c: any) => delete c.header.arena.name],
    ["an arena without walls", (c: any) => delete c.header.arena.walls],
    ["an arena without its replenishment spots", (c: any) => delete c.header.arena.replenishmentSpots],
    ["a replenishment spot that is nowhere", (c: any) => (c.header.arena.replenishmentSpots[1] = { x: 1 })],
    ["no list of robots", (c: any) => delete c.header.robots],
    ["a robot without a name", (c: any) => delete c.header.robots[1].name],
    ["a frame missing", (c: any) => c.frames.splice(40, 1)],
    ["a frame that is not one", (c: any) => (c.frames[40] = "frame")],
    ["a frame without one of the robots", (c: any) => c.frames[40].robots.pop()],
    ["a robot placed nowhere", (c: any) => (c.frames[40].robots[0].x = null)],
    ["a robot without health", (c: any) => delete c.frames[40].robots[2].health],
    ["a robot without energy", (c: any) => delete c.frames[40].robots[2].energy],
    ["a robot that does not say if its shield is up", (c: any) => delete c.frames[40].robots[2].shieldHeading],
    ["a robot that does not say which way its radar points", (c: any) => delete c.frames[40].robots[2].radarHeading],
    ["a robot that does not say if it is charging", (c: any) => delete c.frames[40].robots[2].chargeTicks],
    ["a robot without a weapon's reload", (c: any) => delete c.frames[40].robots[2].gunReload],
    ["a robot that does not say how many mines it has", (c: any) => delete c.frames[40].robots[2].mineAmmo],
    ["a robot that does not say when it can lay another mine", (c: any) => delete c.frames[40].robots[2].mineReload],
    ["a frame without its mines", (c: any) => delete c.frames[40].mines],
    [
      "a mine that does not say when it goes live",
      (c: any) => c.frames[40].mines.push({ id: 1, owner: 0, x: 1, y: 2 }),
    ],
    [
      "a mine laid by a robot not in the battle",
      (c: any) => c.frames[40].mines.push({ id: 1, owner: 3, x: 1, y: 2, liveAt: 30 }),
    ],
    [
      "a mine that exploded without saying where",
      (c: any) => c.frames[40].happened.push({ type: "mineBlast", robot: 1, mine: 1 }),
    ],
    [
      "a hit a shield stopped that does not say how much it stopped",
      (c: any) => c.frames[40].happened.push({ type: "shieldHit", robot: 1, by: 0, weapon: "gun" }),
    ],
    [
      "a hit a shield stopped that does not say who fired",
      (c: any) => c.frames[40].happened.push({ type: "shieldHit", robot: 1, weapon: "gun", damage: 5 }),
    ],
    [
      "a shield that ran out without saying where it pointed",
      (c: any) => c.frames[40].happened.push({ type: "shieldOut", robot: 1 }),
    ],
    ["a frame that does not say if a replenishment lies out", (c: any) => delete c.frames[40].replenishment],
    [
      "a replenishment of a kind there is none of",
      (c: any) => (c.frames[40].replenishment = { kind: "energy", x: 500, y: 500 }),
    ],
    ["a replenishment that lies nowhere", (c: any) => (c.frames[40].replenishment = { kind: "repair", x: 500 })],
    [
      "a replenishment taken without saying what was gained",
      (c: any) => c.frames[40].happened.push({ type: "replenished", robot: 1, kind: "repair" }),
    ],
    [
      "a replenishment taken without saying of what kind",
      (c: any) =>
        c.frames[40].happened.push({
          type: "replenished",
          robot: 1,
          gained: { health: 25, gunAmmo: 0, missileAmmo: 0, mineAmmo: 0 },
        }),
    ],
    ["a frame that does not say if the drain is on", (c: any) => delete c.frames[40].draining],
    ["statistics without what a robot lost to the drain", (c: any) => delete c.result.statistics[1].lostToDrain],
    ["an ending there is none of", (c: any) => (c.result.ended = "boredom")],
    ["a frame without its projectiles", (c: any) => delete c.frames[40].projectiles],
    ["a projectile without a heading", (c: any) => c.frames[40].projectiles.push({ id: 1, weapon: "gun", x: 1, y: 2 })],
    ["a frame without what happened", (c: any) => delete c.frames[40].happened],
    [
      "something that happened to a robot not in the battle",
      (c: any) => c.frames[40].happened.push({ type: "destroyed", robot: 3, by: [{ robot: 0, weapon: "gun" }] }),
    ],
    [
      "a robot destroyed that does not say who did it",
      (c: any) => c.frames[40].happened.push({ type: "destroyed", robot: 1 }),
    ],
    ["a robot destroyed by nobody", (c: any) => c.frames[40].happened.push({ type: "destroyed", robot: 1, by: [] })],
    [
      "a robot destroyed by one not in the battle",
      (c: any) => c.frames[40].happened.push({ type: "destroyed", robot: 1, by: [{ robot: 3, weapon: "gun" }] }),
    ],
    [
      "a robot destroyed that names one robot and not a list, as an earlier build did",
      (c: any) => c.frames[40].happened.push({ type: "destroyed", robot: 1, by: 0, weapon: "gun" }),
    ],
    [
      "a robot destroyed that does not say with what",
      (c: any) => c.frames[40].happened.push({ type: "destroyed", robot: 1, by: [{ robot: 0 }] }),
    ],
    [
      "a hit by a robot not in the battle",
      (c: any) =>
        c.frames[40].happened.push({
          type: "hit",
          robot: 1,
          by: 3,
          weapon: "gun",
          projectile: 1,
          damage: 5,
          bearing: 0,
          x: 1,
          y: 2,
        }),
    ],
    [
      "a hit that does not say who fired",
      (c: any) =>
        c.frames[40].happened.push({
          type: "hit",
          robot: 1,
          weapon: "gun",
          projectile: 1,
          damage: 5,
          bearing: 0,
          x: 1,
          y: 2,
        }),
    ],
    [
      "a hit that does not say what it cost",
      (c: any) =>
        c.frames[40].happened.push({
          type: "hit",
          robot: 1,
          by: 0,
          weapon: "gun",
          projectile: 1,
          bearing: 0,
          x: 1,
          y: 2,
        }),
    ],
    [
      "a hit that does not say with what",
      (c: any) =>
        c.frames[40].happened.push({ type: "hit", robot: 1, by: 0, projectile: 1, damage: 5, bearing: 0, x: 1, y: 2 }),
    ],
    ["a ruleset without what a charge costs", (c: any) => delete c.header.ruleset.chargeCost],
    ["a ruleset without how far a mine's blast reaches", (c: any) => delete c.header.ruleset.mineBlastRadius],
    ["a ruleset without the mines robots start with", (c: any) => delete c.header.ruleset.mineAmmo],
    ["statistics without a robot's mines", (c: any) => delete c.result.statistics[1].mine],
    ["statistics without the replenishments a robot took", (c: any) => delete c.result.statistics[1].replenishments],
    ["statistics without a robot's charges", (c: any) => delete c.result.statistics[1].charge],
    ["a ruleset without the energy robots start with", (c: any) => delete c.header.ruleset.startEnergy],
    ["statistics that do not say what a shield stopped", (c: any) => delete c.result.statistics[1].shield],
    ["a ruleset without the health robots start with", (c: any) => delete c.header.ruleset.startHealth],
    ["a ranking that leaves a robot out", (c: any) => c.result.ranking.pop()],
    ["statistics that leave a figure out", (c: any) => delete c.result.statistics[1].kills],
    ["statistics without the health a robot ended with", (c: any) => delete c.result.statistics[1].health],
    ["statistics without what a robot did to itself", (c: any) => delete c.result.statistics[1].damageToSelf],
    ["a weapon without the damage it did", (c: any) => delete c.result.statistics[0].missile.damage],
    ["statistics that do not say how a weapon did", (c: any) => (c.result.statistics[0].gun = {})],
    ["a ranking in which no robot is first", (c: any) => c.result.ranking.forEach((entry: any) => (entry.place += 1))],
    ["a private part that is not a list", (c: any) => (c.private = "secret")],
    ["a private part without a log", (c: any) => delete c.private[0].log],
  ])("is refused when it has %s", (_, damage) => {
    expect(problemWith(altered(damage))).toBe(notWhole);
  });

  it("is refused, and may be told of as older, when it was made before robots had energy and a shield", () => {
    const older = altered((c) => {
      for (const name of Object.keys(c.header.ruleset)) if (/energy|shield/i.test(name)) delete c.header.ruleset[name];
      for (const frame of c.frames)
        for (const robot of frame.robots)
          for (const name of ["gunReload", "missileReload", "energy", "shieldHeading", "shieldWait"])
            delete robot[name];
      for (const statistics of c.result.statistics) delete statistics.shield;
    });
    expect(problemWith(older)).toBe(notWhole);
  });

  it("is still a recording with every private part left out", () => {
    for (const leaveOut of [(c: any) => delete c.private, (c: any) => (c.private = [null, null, null])]) {
      const read = readRecording(altered(leaveOut));
      expect(read.ok && read.recording.private).toEqual([null, null, null]);
      expect(read.ok && read.recording.frames).toEqual(recording.frames);
    }
  });

  it("is still a recording with only some robots' private parts", () => {
    const read = readRecording(altered((c) => (c.private[1] = null)));
    expect(read.ok && read.recording.private.map((part) => part?.log.length ?? "left out")).toEqual([
      recording.private[0]!.log.length,
      "left out",
      120,
    ]);
  });
});
