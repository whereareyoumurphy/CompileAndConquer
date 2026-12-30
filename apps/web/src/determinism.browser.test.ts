import { systemArenas, writeRecording, type BattleSetup } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { commands } from "vitest/browser";
import { computeBattle } from "./computeBattle.ts";
import { sha256 } from "./sha256.ts";
import { walkers } from "./walkers.ts";

declare module "vitest/browser" {
  interface BrowserCommands {
    recordingInNode(setup: BattleSetup): Promise<{ length: number; sha256: string }>;
  }
}

describe("a battle computed in a browser's Web Worker and in Node", () => {
  // Eight armed robots that scan, shoot, draw on random, log, make a mistake and overrun, for a full three minutes.
  it.each(systemArenas.map((arena) => [arena.name, arena] as const))(
    "gives identical recordings in %s",
    async (_, arena) => {
      const setup: BattleSetup = { arena, robots: walkers, seed: 20261223, timeLimit: 5400 };

      // The app's own way of computing a battle: the real battle worker, with QuickJS fetched as the app fetches it.
      const inWorker = writeRecording(await computeBattle(setup, () => {}).recording);
      const inNode = await commands.recordingInNode(setup);

      expect(inWorker.length).toBeGreaterThan(1_000_000);
      expect({ length: inWorker.length, sha256: await sha256(inWorker) }).toEqual(inNode);
    },
  );
});
