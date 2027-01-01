import { defineConfig } from "vitest/config";
import { programs } from "./programPlugin.ts";

// The nightly balance reports: `pnpm report:balance`, with the name of one to run it alone. They are apart from the
// unit tests because they fight thousands of battles, and because their results are open to chance.
export default defineConfig({
  plugins: [programs()],
  test: {
    include: ["balance/*.balance.ts"],
    // As long as the nightly job has.
    testTimeout: 2_400_000,
    // Each report has every processor to itself: see balance/battles.ts.
    fileParallelism: false,
    // The one Vitest picks for a coding agent leaves out what a passing test prints, which is the report.
    reporters: ["default"],
  },
});
