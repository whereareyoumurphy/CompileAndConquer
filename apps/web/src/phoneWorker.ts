import { defaultRuleset, runBattle, type BattleSetup } from "@battle-arena/engine";
import { fetchSandbox } from "./fetchSandbox.ts";
// PROTOTYPE. Computes a battle and times it, or computes battles over and over and says when it was awake.
const normal = defaultRuleset.startHealth;
self.onmessage = async ({ data }: MessageEvent<{ setup: BattleSetup; health?: number; forever?: boolean }>) => {
  const post = (m: unknown) => (self as unknown as { postMessage(m: unknown): void }).postMessage(m);
  try {
    const t0 = performance.now(), sandbox = await fetchSandbox(), loaded = performance.now() - t0;
    defaultRuleset.startHealth = data.health ?? normal;
    if (data.forever) for (;;) { runBattle(data.setup, sandbox, { onProgress: (t) => { if (t % 60 === 0) post({ awake: Date.now() }); } }); post({ battle: Date.now() }); await new Promise((r) => setTimeout(r, 0)); }
    const t1 = performance.now(), recording = runBattle(data.setup, sandbox), ms = performance.now() - t1;
    post({ recording, ms, loaded });
  } catch (e) { post({ error: String(e) }); }
};
