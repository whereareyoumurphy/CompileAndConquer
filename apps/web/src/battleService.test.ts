import { loadSandbox, openField, type BattleSetup } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { createBattleService, type BattleReply } from "./battleService.ts";

const setup: BattleSetup = {
  arena: openField,
  robots: [
    { name: "Runner", program: `onTick(() => { setSpeed(6); });` },
    { name: "Statue", program: `` },
  ],
  seed: 11,
  timeLimit: 150,
};

/** Sends one request to a service and collects everything it posts back. */
async function ask(service: ReturnType<typeof createBattleService>, request: Parameters<typeof service>[0]) {
  const replies: BattleReply[] = [];
  await service(request, (reply) => replies.push(reply));
  return replies;
}

describe("the battle service a worker runs", () => {
  it("computes the battle it is asked for and posts the recording last", async () => {
    const replies = await ask(createBattleService(loadSandbox), { type: "run", setup });

    const done = replies.at(-1)!;
    if (done.type !== "done") throw new Error(`expected a recording, got ${done.type}`);
    expect(replies.filter((r) => r.type === "done")).toHaveLength(1);
    expect(done.recording.header.seed).toBe(11);
    expect(done.recording.header.robots.map((r) => r.name)).toEqual(["Runner", "Statue"]);
    expect(done.recording.frames).toHaveLength(151);
    // The programs really ran: one robot has travelled, the other never moved.
    const { x, y } = done.recording.frames[0]!.robots[0]!;
    const end = done.recording.frames[150]!.robots[0]!;
    expect(Math.hypot(end.x - x, end.y - y)).toBeGreaterThan(50);
    expect(done.recording.frames[150]!.robots[1]).toEqual(done.recording.frames[0]!.robots[1]);
  });

  it("posts progress every two seconds of battle time, and at the end", async () => {
    const replies = await ask(createBattleService(loadSandbox), { type: "run", setup });
    expect(replies.slice(0, -1)).toEqual([
      { type: "progress", tick: 48, timeLimit: 150 },
      { type: "progress", tick: 96, timeLimit: 150 },
      { type: "progress", tick: 144, timeLimit: 150 },
      { type: "progress", tick: 150, timeLimit: 150 },
    ]);
  });

  it("gives the same recording for the same request, asked twice of one service", async () => {
    const service = createBattleService(loadSandbox);
    const first = await ask(service, { type: "run", setup });
    const second = await ask(service, { type: "run", setup });
    expect(JSON.stringify(second.at(-1))).toBe(JSON.stringify(first.at(-1)));
  });

  it("posts a failure, and no recording, when the sandbox cannot be loaded", async () => {
    const service = createBattleService(() => Promise.reject(new Error("could not fetch quickjs.wasm")));
    expect(await ask(service, { type: "run", setup })).toEqual([
      { type: "failed", message: "could not fetch quickjs.wasm" },
    ]);
  });
});
