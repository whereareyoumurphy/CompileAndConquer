import { parentPort } from "node:worker_threads";
import { loadSandbox, runBattle, type BattleSetup } from "@compile-and-conquer/engine";

// A thread of its own that fights the battles it is sent, one at a time: see battles.ts. Node runs this file as it
// is, without Vite, so it can import nothing but the engine.

/** What is told of a battle. The recording stays here, being large. */
export interface Fought {
  /** The robots in first place, by their place in the setup. */
  winners: number[];
  drained: boolean;
  /** The first robot whose program overran or failed, with what its log says of it. */
  wrong: { name: string; entry: string } | null;
}

const sandbox = await loadSandbox();

parentPort!.on("message", (setup: BattleSetup) => {
  const { result, private: owned } = runBattle(setup, sandbox);
  let wrong: Fought["wrong"] = null;
  for (const [i, { name }] of setup.robots.entries()) {
    const entry = owned[i]!.log.find((one) => "note" in one);
    if (entry) wrong ??= { name, entry: JSON.stringify(entry) };
  }
  const winners = result.ranking.filter(({ place }) => place === 1).map(({ robot }) => robot);
  parentPort!.postMessage({ winners, drained: result.ended === "drain", wrong } satisfies Fought);
});
