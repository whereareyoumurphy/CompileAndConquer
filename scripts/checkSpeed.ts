import { loadSandbox, runBattle } from "@compile-and-conquer/engine";
import { fingerprintedBattles } from "./fingerprintedBattles.ts";
import { report } from "./report.ts";
import { fastest, judgeSpeed, TOO_SLOW } from "./speed.ts";
import baseline from "./speedBaseline.json" with { type: "json" };

// Times how long the fingerprinted battles take to compute: `pnpm check:speed`.

const sandbox = await loadSandbox();
const times: Record<string, number> = {};
for (const { name, setup } of fingerprintedBattles) times[name] = fastest(() => runBattle(setup, sandbox));

const { failures, rows } = judgeSpeed(times, baseline);
report(
  "Time to compute a battle",
  ["Battle", "Time", "Baseline", "Against the baseline"],
  rows,
  `Fails only at over ${TOO_SLOW} times the baseline, which is for GitHub's machines.`,
);
const measured = Object.fromEntries(Object.entries(times).map(([name, time]) => [name, Math.round(time)]));
console.log(`As a baseline, for scripts/speedBaseline.json:\n${JSON.stringify(measured, null, 2)}\n`);
for (const failure of failures) console.error(`FAILED  ${failure}\n`);
process.exitCode = failures.length === 0 ? 0 : 1;
