import { runBattle, type BattleSetup, type Recording, type Sandbox } from "@compile-and-conquer/engine";
import { TICKS_PER_SECOND } from "./playback.ts";

/** What the page asks of the battle worker. */
export type BattleRequest = { type: "run"; setup: BattleSetup };

/** What the battle worker posts back: progress while it computes, then a recording or a failure. */
export type BattleReply =
  | { type: "progress"; tick: number; timeLimit: number }
  | { type: "done"; recording: Recording }
  | { type: "failed"; message: string };

/** Progress is posted every this many ticks: two seconds of battle time. */
const PROGRESS_INTERVAL = 2 * TICKS_PER_SECOND;

/**
 * The battle worker's whole job, kept apart from the Worker plumbing so it can run anywhere:
 * take a request, compute the battle, post replies. The sandbox is loaded once, on first use.
 */
export function createBattleService(loadSandbox: () => Promise<Sandbox>) {
  let sandbox: Promise<Sandbox> | undefined;

  return async (request: BattleRequest, post: (reply: BattleReply) => void): Promise<void> => {
    try {
      const { setup } = request;
      const { timeLimit } = setup;
      const recording = runBattle(setup, await (sandbox ??= loadSandbox()), {
        onProgress(tick) {
          if (tick % PROGRESS_INTERVAL === 0 || tick === timeLimit) post({ type: "progress", tick, timeLimit });
        },
      });
      post({ type: "done", recording });
    } catch (error) {
      sandbox = undefined;
      post({ type: "failed", message: error instanceof Error ? error.message : String(error) });
    }
  };
}
