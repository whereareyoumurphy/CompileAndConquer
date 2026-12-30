import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { ignoredByPnpm, judgeAudit } from "./audit.ts";

// Checks what the project depends on for known vulnerabilities: `pnpm check:dependencies`.
// It is `pnpm audit`, with exceptions that need a reason and run out: see auditExceptions.json.

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

// Through a shell, since on Windows pnpm is a script and not a program. The level and the
// optional packages are asked for, since a setting could leave either out of the report.
const { stdout, stderr } = spawnSync("pnpm audit --json --audit-level info --optional", {
  shell: true,
  cwd: new URL("..", import.meta.url),
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
});
let report: unknown;
try {
  report = JSON.parse(stdout);
} catch {
  report = { error: { message: stderr || stdout || "pnpm said nothing." } };
}

const today = new Date().toISOString().slice(0, 10);
const { failures, notes } = judgeAudit(report, JSON.parse(read("auditExceptions.json")), today);
for (const advisory of ignoredByPnpm(read("../pnpm-workspace.yaml"))) {
  failures.push(`${advisory} is ignored in pnpm-workspace.yaml. Except it in scripts/auditExceptions.json instead.`);
}

for (const note of notes) console.log(`${note}\n`);
for (const failure of failures) console.error(`FAILED  ${failure}\n`);
console.log(failures.length === 0 ? "No vulnerability stands in the way." : `${failures.length} to put right.`);
process.exitCode = failures.length === 0 ? 0 : 1;
