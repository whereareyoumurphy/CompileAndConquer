import { openField } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { computeBattle } from "./computeBattle.ts";
import { convertProgram, examineProgram, examineSource, openProgram } from "./programLanguage.ts";
import { sampleRobots } from "./sampleRobots.ts";
import { walkers } from "./walkers.ts";

// A program as a player might write it: types that take up lines of their own, and blank lines.
const typed = `interface Sighting {
  bearing: number;
  distance: number;
}

type Mode = "search" | "attack";

let mode: Mode = "search";
let last: Sighting | undefined;
log("ready", mode);

onTick(() => {
  const seen = scan(robot.turretHeading, 30);
  if (battle.tick === 2) {
    log("second tick", seen.robots.length);
    last.bearing;
  }
});
`;

describe("a program written in the editor's language", () => {
  it("is converted by Monaco's own worker to JavaScript that says the same, without the types", async () => {
    const { javascript } = await convertProgram(typed);
    expect(javascript).not.toMatch(/interface|Sighting|Mode/);
    expect(javascript).toContain(`let mode = "search";`);
    expect(javascript).toContain(`const seen = scan(robot.turretHeading, 30);`);
  });

  it("runs in a battle with its log pointing at the lines the player wrote", async () => {
    const setup = {
      arena: openField,
      robots: [{ name: "Typed", program: typed, converted: await convertProgram(typed) }],
      seed: 1,
      timeLimit: 3,
    };
    const recording = await computeBattle(setup, () => {}).recording;

    expect(recording.private[0]!.program).toBe(typed);
    expect(recording.private[0]!.log).toEqual([
      { tick: 0, line: 10, values: ["ready", "search"] },
      { tick: 2, line: 15, values: ["second tick", 0] },
      { tick: 2, line: 16, note: "error", message: "TypeError: cannot read property 'bearing' of undefined" },
    ]);
  });
});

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

describe("a program that TypeScript lets through but the sandbox cannot read", () => {
  it.each([
    ["a name declared twice", `let look = 0;\nlet look = 1;\nonTick(() => {});`, 2],
    ["a return outside any function", `onTick(() => {});\n\nreturn;`, 3],
    ["an import", `import { speed } from "./speeds";\nonTick(() => { setSpeed(speed); });`, 1],
  ])("has a syntax error and is not converted: %s", async (_, source, line) => {
    const { problems, converted } = await examine(source);
    expect(problems.filter((problem) => problem.kind === "syntax").map((problem) => problem.line)).toEqual([line]);
    expect(converted).toBeNull();
  });

  it("gives the line as the player wrote it, not as it was converted", async () => {
    const { problems } = await examine(`interface Sighting {\n  bearing: number;\n}\n\nlet look = 0;\nlet look = 1;`);
    expect(problems.filter((problem) => problem.kind === "syntax")).toMatchObject([
      { line: 6, message: expect.stringMatching(/^SyntaxError: /) },
    ]);
  });

  it("is not said of a program that exports something, which the sandbox runs", async () => {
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

describe("a program that is not open in an editor", () => {
  it("is examined as an open one is: converted if it can enter a battle, and not if a syntax error keeps it out", async () => {
    const good = await examineSource(typed);
    expect(good.program).toBe(typed);
    expect(good.converted).toEqual(await convertProgram(typed));

    const broken = await examineSource("onTick(() => {\n  setSpeed(3;\n});\n");
    expect(broken.converted).toBeNull();
    expect(broken.problems.find((problem) => problem.kind === "syntax")?.line).toBe(2);
  });

  it("is examined while another program is open, without closing it", async () => {
    const open = openProgram(typed);
    try {
      expect((await examineSource(typed)).converted).not.toBeNull();
      expect(open.isDisposed()).toBe(false);
      expect((await examineProgram(open)).converted).not.toBeNull();
    } finally {
      open.dispose();
    }
  });
});
