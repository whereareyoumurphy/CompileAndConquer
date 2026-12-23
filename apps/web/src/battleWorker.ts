import { createBattleService, type BattleReply, type BattleRequest } from "./battleService.ts";
import { fetchSandbox } from "./fetchSandbox.ts";

// The Web Worker the engine and every robot's runtime live in. All it adds to the battle
// service is the plumbing: fetching QuickJS's WebAssembly file and passing messages.

/** The little of a dedicated worker's global scope this file uses. */
interface WorkerScope {
  onmessage: ((event: MessageEvent<BattleRequest>) => void) | null;
  postMessage(reply: BattleReply): void;
}
const worker = self as unknown as WorkerScope;

const service = createBattleService(fetchSandbox);

worker.onmessage = (event) => void service(event.data, (reply) => worker.postMessage(reply));
