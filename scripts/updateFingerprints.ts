import { writeFileSync } from "node:fs";
import { loadSandbox, runBattle } from "@compile-and-conquer/engine";
import { fingerprintedBattles } from "./fingerprintedBattles.ts";
import { fingerprint } from "./fingerprints.ts";
import kept from "./fingerprints.json" with { type: "json" };

// Keeps the fingerprints of the battles as they come out now: `pnpm update:fingerprints`.
// The tests compare against them: see fingerprints.test.ts.

const before: Record<string, string | undefined> = kept;
const sandbox = await loadSandbox();
const now = Object.fromEntries(
  fingerprintedBattles.map(({ name, setup }) => [name, fingerprint(runBattle(setup, sandbox))]),
);
writeFileSync(new URL("fingerprints.json", import.meta.url), `${JSON.stringify(now, null, 2)}\n`);

const changed = Object.keys(now).filter((name) => now[name] !== before[name]);
console.log(changed.length === 0 ? "No fingerprint changed." : `Updated:\n  ${changed.join("\n  ")}`);
