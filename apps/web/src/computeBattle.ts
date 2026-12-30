import type { BattleSetup, Recording } from "@compile-and-conquer/engine";
import type { BattleReply, BattleRequest } from "./battleService.ts";

/** A battle being computed off the page's thread. */
export interface BattleComputation {
  /** Settles with the recording, or rejects if the battle could not be computed. Never settles once cancelled. */
  recording: Promise<Recording>;
  /** Abandons the battle. Nothing of it is kept. */
  cancel(): void;
}

/**
 * Computes a battle in a Web Worker of its own, so the page stays responsive and
 * cancelling is simply ending the worker.
 */
export function computeBattle(
  setup: BattleSetup,
  onProgress: (tick: number, timeLimit: number) => void,
): BattleComputation {
  const worker = new Worker(new URL("./battleWorker.ts", import.meta.url), { type: "module" });

  const recording = new Promise<Recording>((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<BattleReply>) => {
      const reply = event.data;
      if (reply.type === "progress") return onProgress(reply.tick, reply.timeLimit);
      worker.terminate();
      if (reply.type === "done") resolve(reply.recording);
      else reject(new Error(reply.message));
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || "The battle worker could not start."));
    };
  });

  worker.postMessage({ type: "run", setup } satisfies BattleRequest);
  return { recording, cancel: () => worker.terminate() };
}
