import { describe, expect, it } from "vitest";
import type { Robot, RobotStorage } from "./robotStorage.ts";

const robot = (id: string, name: string, program = "// nothing yet"): Robot => ({
  id,
  name,
  created: "2026-12-23T10:00:00.000Z",
  edited: "2026-12-23T10:00:00.000Z",
  versions: [
    { id: `${id}-v1`, number: 1, program, created: "2026-12-23T10:00:00.000Z", edited: "2026-12-23T10:00:00.000Z" },
  ],
});
const byId = (robots: Robot[]) => robots.sort((a, b) => a.id.localeCompare(b.id));

/**
 * What every kind of robot storage must do. `newStore` makes an empty store and answers with
 * a way to connect to it; each connection stands for one tab with the game open.
 */
export function describeRobotStorage(kind: string, newStore: () => () => RobotStorage): void {
  describe(`robot storage: ${kind}`, () => {
    it("is empty to begin with", async () => {
      expect(await newStore()().read()).toEqual([]);
    });

    it("keeps the robots it is handed, and still has them when connected to afresh", async () => {
      const connect = newStore();
      const answer = await connect().update(() => ({
        put: [robot("a", "Hunter"), robot("b", "Dodger")],
        result: "kept",
      }));
      expect(answer).toBe("kept");
      expect(byId(await connect().read())).toEqual([robot("a", "Hunter"), robot("b", "Dodger")]);
    });

    it("replaces a robot handed to it again, and deletes the robots it is told to", async () => {
      const connect = newStore();
      const storage = connect();
      await storage.update(() => ({
        put: [robot("a", "Hunter"), robot("b", "Dodger"), robot("c", "Spinner")],
        result: null,
      }));
      await storage.update(() => ({ put: [robot("a", "Stalker")], remove: ["b", "nobody"], result: null }));
      expect(byId(await connect().read())).toEqual([robot("a", "Stalker"), robot("c", "Spinner")]);
    });

    it("shows a change every robot as it stands, and gives its answer back", async () => {
      const storage = newStore()();
      await storage.update(() => ({ put: [robot("a", "Hunter"), robot("b", "Dodger")], result: null }));
      const names = await storage.update((robots) => ({ result: byId(robots).map((kept) => kept.name) }));
      expect(names).toEqual(["Hunter", "Dodger"]);
    });

    it("writes nothing when a change throws, and passes the error on", async () => {
      const storage = newStore()();
      await storage.update(() => ({ put: [robot("a", "Hunter")], result: null }));
      const refusal = new Error("no");
      await expect(
        storage.update((robots) => {
          robots[0]!.name = "Changed";
          throw refusal;
        }),
      ).rejects.toBe(refusal);
      expect(await storage.read()).toEqual([robot("a", "Hunter")]);
      // And it goes on working afterwards.
      await storage.update(() => ({ put: [robot("b", "Dodger")], result: null }));
      expect(await storage.read()).toHaveLength(2);
    });

    it("hands out copies: changing what was read changes nothing kept", async () => {
      const storage = newStore()();
      const handed = robot("a", "Hunter");
      await storage.update(() => ({ put: [handed], result: null }));
      handed.name = "Changed after";
      (await storage.read())[0]!.versions[0]!.program = "// scribbled on";
      expect(await storage.read()).toEqual([robot("a", "Hunter")]);
    });

    it("lets the most recent edit win when two tabs edit the same robot", async () => {
      const connect = newStore();
      const [one, two] = [connect(), connect()];
      await one.update(() => ({ put: [robot("a", "Hunter")], result: null }));
      await one.update(() => ({ put: [robot("a", "Hunter", "// from the first tab")], result: null }));
      await two.update(() => ({ put: [robot("a", "Hunter", "// from the second tab")], result: null }));
      expect(await one.read()).toEqual([robot("a", "Hunter", "// from the second tab")]);
      await one.update(() => ({ put: [robot("a", "Hunter", "// the first tab again")], result: null }));
      expect(await two.read()).toEqual([robot("a", "Hunter", "// the first tab again")]);
    });

    it("shows each tab's change what the other has already written, even when both change at once", async () => {
      const connect = newStore();
      const [one, two] = [connect(), connect()];
      await one.update(() => ({ put: [robot("a", "Hunter")], result: null }));
      // One tab renames while the other edits the program: neither may undo the other.
      await Promise.all([
        one.update((robots) => ({ put: [{ ...robots[0]!, name: "Stalker" }], result: null })),
        two.update((robots) => ({
          put: [{ ...robots[0]!, versions: [{ ...robots[0]!.versions[0]!, program: "// edited" }] }],
          result: null,
        })),
      ]);
      expect(await connect().read()).toEqual([robot("a", "Stalker", "// edited")]);
    });

    it("remembers no battle setup to begin with", async () => {
      expect(await newStore()().readSetup()).toBeNull();
    });

    it("remembers the last battle setup it was handed, for every tab, beside the robots", async () => {
      const connect = newStore();
      const storage = connect();
      await storage.update(() => ({ put: [robot("a", "Hunter")], result: null }));
      await storage.writeSetup({ arena: "Pillars", samples: { Spinner: 2 }, own: [], minutes: 5 });
      await storage.writeSetup({
        arena: "Divide",
        samples: { Spinner: 1 },
        own: [{ robot: "a", version: null }],
        minutes: 2,
      });
      expect(await connect().readSetup()).toEqual({
        arena: "Divide",
        samples: { Spinner: 1 },
        own: [{ robot: "a", version: null }],
        minutes: 2,
      });
      expect(await connect().read()).toEqual([robot("a", "Hunter")]);
    });

    it("remembers no choice of radar to begin with, then the last it was handed, beside the setup", async () => {
      const connect = newStore();
      const storage = connect();
      expect(await storage.readRadar()).toBeNull();
      await storage.writeSetup({ arena: "Pillars" });
      await storage.writeRadar("off");
      await storage.writeRadar("chosen");
      expect(await connect().readRadar()).toBe("chosen");
      expect(await connect().readSetup()).toEqual({ arena: "Pillars" });
    });

    it("remembers a phone's setup apart from a computer's", async () => {
      const connect = newStore();
      const storage = connect();
      expect(await storage.readPhoneSetup()).toBeNull();
      await storage.writePhoneSetup({ arena: "Divide", places: [{ sample: "Bull" }], minutes: 2 });
      expect(await storage.readSetup()).toBeNull();
      await storage.writeSetup({ arena: "Pillars" });
      expect(await connect().readPhoneSetup()).toEqual({ arena: "Divide", places: [{ sample: "Bull" }], minutes: 2 });
    });
  });
}
