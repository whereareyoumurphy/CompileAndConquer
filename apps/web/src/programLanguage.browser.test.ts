import { describe, expect, it } from "vitest";
import { examineProgram, openProgram } from "./programLanguage.ts";
import { sampleRobots } from "./sampleRobots.ts";
import { starterProgram } from "./starterProgram.ts";
import { walkers } from "./walkers.ts";

/** What the editor makes of a program: its problems, and what it converts to if it may be run. */
async function examine(source: string) {
  const model = openProgram(source);
  try {
    return await examineProgram(model);
  } finally {
    model.dispose();
  }
}
const problemsWith = async (source: string) => (await examine(source)).problems;

describe("the problems the editor finds in a program", () => {
  it("are none for plain JavaScript that uses the robot API as it is meant to be used", async () => {
    // Homer trips over a mistake on purpose; the rest are sound.
    for (const { name, program } of walkers.filter((walker) => walker.name !== "Homer")) {
      expect(await problemsWith(program), name).toEqual([]);
    }
  });

  it("are none for any sample robot's program: they are written in the language players use", async () => {
    for (const { name, program } of sampleRobots) expect(await problemsWith(program), name).toEqual([]);
  });

  it("are none for the starter program: a new robot begins without a warning", async () => {
    expect(await problemsWith(starterProgram)).toEqual([]);
  });

  it("are none for a program that uses every part of the robot API, with or without annotations", async () => {
    const everything = `
      let seen: ScanResult | undefined;
      let hits = 0;
      const speed: number = rules.topSpeedForward;
      onHit((hit) => { hits += hit.damage; log(hit.weapon, hit.bearing); });
      onCollide((bump) => { if (bump.with === "boundary") turnBy(bump.bearing); });
      onShotLanded((shot) => { log(shot.weapon, shot.target, shot.damage); });
      onRobotDestroyed((gone) => { log(gone.name); });
      onTick(() => {
        seen = scan(robot.turretHeading, rules.radarArcMax);
        const reply = setSpeed(speed);
        if (!reply.ok && reply.reason === "in-setup") return;
        turnTo(headingTo(battle.arenaWidth / 2, battle.arenaHeight / 2));
        aimBy(angleBetween(robot.turretHeading, robot.heading));
        aimTo(seen.robots[0]?.bearing ?? seen.missiles[0]?.bearing ?? 0);
        if (aimedAt(robot.heading, 2) && robot.gun.ready && robot.missile.reloadTicks === 0 && budgetLeft() > 1) fire("gun");
        if (seen.wallSeen && seen.wallDistance < distanceTo(0, 0) && random() < 0.5 && robot.health > 0) fire("missile");
        const { x, y } = pointAt(seen.heading, rules.radarTurnRate);
        log(x, y, robot.radarHeading);
        log(battle.tick, robot.name, robot.x, robot.y, robot.speed, robot.missile.ammo, reply.clamped);
      });`;
    expect(await problemsWith(everything)).toEqual([]);
  });

  it("are a syntax error where the program cannot be read, and a type problem where it only looks wrong", async () => {
    const problems = await problemsWith(`let speed = 4;
speed = "fast";
onTick(() => {
  setSpeed(speed;
});`);
    expect(problems.map(({ kind, line, message }) => ({ kind, line, message }))).toEqual([
      { kind: "type", line: 2, message: "Type 'string' is not assignable to type 'number'." },
      { kind: "syntax", line: 4, message: "')' expected." },
    ]);
  });

  it("include using what a program does not have: the page, timers, and names the API does not give", async () => {
    const problems = await problemsWith(`document.title = "mine";\nsetTimeout(() => {}, 10);\nfire("laser");`);
    expect(problems.map(({ kind, line }) => ({ kind, line }))).toEqual([
      { kind: "type", line: 1 },
      { kind: "type", line: 2 },
      { kind: "type", line: 3 },
    ]);
  });
});

describe("a program that TypeScript lets through but that cannot fight", () => {
  it.each([
    ["a name declared twice", `let look = 0;\nlet look = 1;\nonTick(() => {});`, 2],
    ["a namespace", `onTick(() => {});\nnamespace Speeds {\n  export const fast = 4;\n}`, 2],
    ["an old-style import", `onTick(() => {});\n\nimport round = Math.round;`, 3],
  ])("has a syntax error and is not converted: %s", async (_, source, line) => {
    const { problems, converted } = await examine(source);
    expect(problems.filter((problem) => problem.kind === "syntax").map((problem) => problem.line)).toEqual([line]);
    expect(converted).toBeNull();
  });
});

describe("a program that TypeScript calls a syntax error but that can fight", () => {
  it("has only a warning, and is converted", async () => {
    // TypeScript refuses `?` on a parameter that has a value of its own; Sucrase drops it.
    const { problems, converted } = await examine(`const f = (a?: number = 1) => a;\nonTick(() => { log(f()); });`);
    expect(problems.map(({ kind, line }) => ({ kind, line }))).toEqual([{ kind: "type", line: 1 }]);
    expect(converted).not.toBeNull();
  });
});

describe("a program that exports something", () => {
  it("has no problems and is converted, since the sandbox runs it", async () => {
    const { problems, converted } = await examine(`export const speed = 4;\nonTick(() => { setSpeed(speed); });`);
    expect(problems).toEqual([]);
    expect(converted).not.toBeNull();
  });
});

describe("what the language has and the sandbox takes away", () => {
  it("is warned about, with what to use instead", async () => {
    const problems = await problemsWith(
      `onTick(() => {\n  turnBy(Math.random() * 90);\n  log(Date.now(), new Date());\n  log(Math.round(random()));\n});`,
    );
    expect(problems.map(({ kind, line, message }) => ({ kind, line, message }))).toEqual([
      { kind: "type", line: 2, message: "A program has no Math.random. Use random() instead." },
      { kind: "type", line: 3, message: "A program has no Date. Use battle.tick to tell the time." },
      { kind: "type", line: 3, message: "A program has no Date. Use battle.tick to tell the time." },
    ]);
  });
});

describe("examining a program that is edited meanwhile", () => {
  it("answers for one state of the program: what was written, its problems and its conversion all agree", async () => {
    const model = openProgram(`onTick(() => { log("first"); });`);
    try {
      const examining = examineProgram(model);
      model.setValue(`onTick(() => {\n  log("second";\n});`);
      const broken = await examining;
      // Whichever state it answers for, it is one state: the first is sound, the second is not.
      if (broken.program.includes("first")) {
        expect(broken.converted?.javascript).toContain(`log("first")`);
        expect(broken.problems).toEqual([]);
      } else {
        expect(broken.program).toBe(model.getValue());
        expect(broken.converted).toBeNull();
        expect(broken.problems).toMatchObject([{ kind: "syntax", line: 2 }]);
      }

      const again = examineProgram(model);
      model.setValue(`onTick(() => { log("third"); });`);
      const mended = await again;
      if (mended.program.includes("third")) {
        expect(mended.problems).toEqual([]);
        expect(mended.converted?.javascript).toContain(`log("third")`);
      } else {
        expect(mended.converted).toBeNull();
      }
    } finally {
      model.dispose();
    }
  });
});
