import { defaultRuleset } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { apiReference } from "./apiReference.ts";
import robotApi from "./robotApi.d.ts?raw";

const sample = `// Everything a program can use.

// ---------- Plain values ----------

type Weapon = "gun" | "missile";

/** What every action answers. */
interface Reply {
  /** True if the action was accepted. */
  readonly ok: boolean;
  /**
   * Why not, when \`ok\` is false:
   * one of several reasons.
   */
  readonly reason: string;
  readonly clamped: boolean;
}

/** What a scan answers. */
interface ScanResult extends Reply {
  readonly robots: readonly RobotContact[];
}

// ---------- Readings (fixed for the whole tick) ----------

/** This robot, as it stood at the end of the previous tick. */
declare const robot: RobotReadings;

// ---------- Actions ----------

/** Sets the target speed. Negative reverses. */
declare function setSpeed(speed: number): Reply;
/** Sets what runs when this robot was hit. */
declare function onHit(handler: (hit: { readonly weapon: Weapon; readonly damage: number }) => void): void;
`;

describe("the reference read from the robot API's declarations", () => {
  const sections = apiReference(sample);

  it("has the declarations' own sections, in order, under their titles", () => {
    expect(sections.map((section) => section.title)).toEqual([
      "Plain values",
      "Readings (fixed for the whole tick)",
      "Actions",
    ]);
  });

  it("gives each function its name, how it is called and what the declarations say of it", () => {
    expect(sections[2]!.entries).toEqual([
      {
        kind: "function",
        name: "setSpeed",
        signature: "setSpeed(speed: number): Reply",
        doc: "Sets the target speed. Negative reverses.",
        members: [],
      },
      {
        kind: "function",
        name: "onHit",
        signature: "onHit(handler: (hit: { readonly weapon: Weapon; readonly damage: number }) => void): void",
        doc: "Sets what runs when this robot was hit.",
        members: [],
      },
    ]);
  });

  it("gives each reading its name and what kind of thing it is", () => {
    expect(sections[1]!.entries).toEqual([
      {
        kind: "value",
        name: "robot",
        signature: "robot: RobotReadings",
        doc: "This robot, as it stood at the end of the previous tick.",
        members: [],
      },
    ]);
  });

  it("gives each kind of value its parts, each with what is said of it, a comment over several lines joined into one", () => {
    expect(sections[0]!.entries).toEqual([
      { kind: "type", name: "Weapon", signature: 'Weapon = "gun" | "missile"', doc: "", members: [] },
      {
        kind: "type",
        name: "Reply",
        signature: "Reply",
        doc: "What every action answers.",
        members: [
          { name: "ok", signature: "ok: boolean", doc: "True if the action was accepted." },
          { name: "reason", signature: "reason: string", doc: "Why not, when `ok` is false: one of several reasons." },
          { name: "clamped", signature: "clamped: boolean", doc: "" },
        ],
      },
      {
        kind: "type",
        name: "ScanResult",
        signature: "ScanResult extends Reply",
        doc: "What a scan answers.",
        members: [{ name: "robots", signature: "robots: readonly RobotContact[]", doc: "" }],
      },
    ]);
  });
});

describe("the reference read from the real declarations", () => {
  const sections = apiReference(robotApi);
  const entries = sections.flatMap((section) => section.entries);
  const named = (name: string) => entries.find((entry) => entry.name === name)!;

  it("has every section a program can use", () => {
    expect(sections.map((section) => section.title)).toEqual([
      "Plain values",
      "Readings (fixed for the whole tick)",
      "Actions",
      "Handlers",
      "Helpers",
      "What the language has and a program does not",
    ]);
  });

  it("has every action, handler and helper of the API, each with something said of it", () => {
    const functions = entries.filter((entry) => entry.kind === "function");
    expect(functions.map((entry) => entry.name)).toEqual([
      "setSpeed",
      "turnTo",
      "turnBy",
      "aimTo",
      "aimBy",
      "raiseShield",
      "lowerShield",
      "charge",
      "layMine",
      "fire",
      "scan",
      "onTick",
      "onHit",
      "onShieldHit",
      "onCollide",
      "onShotLanded",
      "onReplenished",
      "onRobotDestroyed",
      "log",
      "random",
      "angleBetween",
      "headingTo",
      "distanceTo",
      "pointAt",
      "aimedAt",
      "budgetLeft",
    ]);
    for (const entry of functions) expect(entry.doc, entry.name).not.toBe("");
    expect(named("scan")).toMatchObject({
      signature: "scan(heading: number, width: number): ScanResult",
      doc: "Turns the radar towards a compass heading, the shortest way round and by no more than `rules.radarTurnRate` degrees, and looks from where it gets to with an arc `width` degrees wide. One scan a tick.",
    });
  });

  it("has the three readings, and the parts of what each one is", () => {
    expect(sections[1]!.entries.filter((entry) => entry.kind === "value").map((entry) => entry.signature)).toEqual([
      "robot: RobotReadings",
      "battle: BattleReadings",
      "rules: RulesetNumbers",
    ]);
    expect(named("RobotReadings").members.map((member) => member.name)).toEqual([
      "name",
      "x",
      "y",
      "heading",
      "speed",
      "turretHeading",
      "radarHeading",
      "health",
      "gun",
      "missile",
      "mine",
      "energy",
      "shield",
      "chargeTicks",
    ]);
    expect(named("BattleReadings").members.map((member) => member.name)).toEqual([
      "tick",
      "arenaWidth",
      "arenaHeight",
      "draining",
    ]);
    expect(named("ShieldReading").members.map((member) => member.name)).toEqual(["up", "heading", "waitTicks"]);
    expect(named("RobotContact").members.map((member) => member.name)).toEqual(["name", "shieldUp"]);
    expect(named("ScanResult").members.map((member) => member.name)).toEqual([
      "heading",
      "wallSeen",
      "wallDistance",
      "robots",
      "missiles",
      "mines",
      "replenishments",
    ]);
    expect(named("ReplenishmentContact").members.map((member) => member.name)).toEqual(["kind"]);
  });

  it("names only ruleset numbers the ruleset has, so each can be shown with its value", () => {
    const numbers = named("RulesetNumbers").members.map((member) => member.name);
    expect(numbers.length).toBeGreaterThan(30);
    for (const name of numbers) expect(defaultRuleset[name as keyof typeof defaultRuleset], name).toBeTypeOf("number");
    // And all of them, so that a new one cannot be forgotten.
    expect(new Set(numbers)).toEqual(new Set(Object.keys(defaultRuleset)));
  });

  it("names every reason an action can be refused for in what it says of a reply", () => {
    const reasons = [...named("Refusal").signature.matchAll(/"([\w-]+)"/g)].map(([, reason]) => reason!);
    expect(reasons).toEqual(expect.arrayContaining(["no-energy", "shield-up", "shield-waiting", "charging", "firing"]));
    const { doc } = named("Reply").members.find((member) => member.name === "reason")!;
    for (const reason of reasons) expect(doc).toContain(`"${reason}"`);
  });
});
