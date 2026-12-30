import { readFileSync, writeFileSync } from "node:fs";
import { loadSandbox, runBattle } from "@compile-and-conquer/engine";
import { fingerprintedBattles } from "./fingerprintedBattles.ts";
import { fingerprint } from "./fingerprints.ts";

// Keeps the fingerprints of the battles as they come out now: `pnpm update:fingerprints`.
// The tests compare against them: see fingerprints.test.ts.

const file = new URL("fingerprints.json", import.meta.url);

/** The fingerprints kept until now. None, if the file is missing or a merge left it in pieces: it is written anew. */
function keptBefore(): Record<string, string | undefined> {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Record<string, string | undefined>;
  } catch {
    return {};
  }
}

const before = keptBefore();
const sandbox = await loadSandbox();
const now = Object.fromEntries(
  fingerprintedBattles.map(({ name, setup }) => [name, fingerprint(runBattle(setup, sandbox))]),
);
writeFileSync(file, `${JSON.stringify(now, null, 2)}\n`);

const changed = Object.keys(now).filter((name) => now[name] !== before[name]);
console.log(changed.length === 0 ? "No fingerprint changed." : `Updated:\n  ${changed.join("\n  ")}`);
