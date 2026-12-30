import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { report } from "./report.ts";

// Reports how much of the code the unit tests run: `pnpm report:coverage`. It judges nothing.

interface Summary {
  total: Record<"lines" | "branches" | "functions", { pct: number }>;
}

/** Runs a package's unit tests and gives a row of the report: also when they fail, which is for the Unit tests check. */
async function coverageOf(name: string, path: string): Promise<string[]> {
  const directory = mkdtempSync(join(tmpdir(), "coverage-"));
  try {
    const options = [
      "--coverage",
      "--coverage.include=src/**",
      "--coverage.reporter=json-summary",
      "--coverage.reportOnFailure",
      `--coverage.reportsDirectory=${directory}`,
      // Measuring slows the tests down, some past the five seconds they have otherwise.
      "--testTimeout=60000",
    ];
    const tests = spawn(process.execPath, ["node_modules/vitest/vitest.mjs", "run", ...options], {
      cwd: fileURLToPath(new URL(path, import.meta.url)),
      stdio: ["ignore", "inherit", "inherit"],
    });
    await new Promise((resolve, reject) => tests.on("close", resolve).on("error", reject));
    const { total } = JSON.parse(readFileSync(join(directory, "coverage-summary.json"), "utf8")) as Summary;
    return [name, ...[total.lines, total.branches, total.functions].map(({ pct }) => `${pct}%`)];
  } catch (error) {
    console.error(error);
    return [name, "not measured", "not measured", "not measured"];
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

report(
  "Test coverage",
  ["Package", "Lines", "Branches", "Functions"],
  await Promise.all([coverageOf("Engine", "../packages/engine"), coverageOf("Web app", "../apps/web")]),
  "By the unit tests alone: what only the browser tests run counts as not covered. This report never fails.",
);
