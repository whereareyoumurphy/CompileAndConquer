import type { ConvertedProgram, RobotEntry } from "@compile-and-conquer/engine";
import type { Entrant } from "./battleSetup.ts";
import { theSandbox } from "./fetchSandbox.ts";
import { entryRefusal } from "./problems.ts";
import { createVersionChecks } from "./versionChecks.ts";

const programChecker = async () => {
  const [{ checkProgram }, sandbox] = await Promise.all([import("./programCheck.ts"), theSandbox()]);
  return (program: string) => checkProgram(sandbox, program);
};

/** Checks which versions of the player's robots can fight. It needs no editor, so it does not fetch one. */
export const checkVersions = createVersionChecks(async () => {
  const check = await programChecker();
  return (program) => check(program).refusal;
});

/** A program converted already, and the version of the player's robot that it is the program of. */
export interface AlreadyConverted {
  version: string;
  program: string;
  converted: ConvertedProgram;
}

/**
 * What the engine is given of the robots that enter a battle, or why one of them may not, in words for the player.
 * No program of the player's that cannot fight enters a battle. Each is checked as the editor's own is, which needs no editor.
 */
export async function battleEntries(
  entrants: readonly Entrant[],
  inEditor: AlreadyConverted | null = null,
): Promise<{ entries: RobotEntry[] } | { refused: string }> {
  const conversions = new Map<string, ConvertedProgram>();
  const entries: RobotEntry[] = [];
  for (const { name, program, converted, source } of entrants) {
    if (converted) {
      entries.push({ name, program, converted });
    } else if (inEditor && source?.version === inEditor.version) {
      entries.push({ name, program: inEditor.program, converted: inEditor.converted });
    } else {
      const key = source?.version ?? name;
      if (!conversions.has(key)) {
        const checked = (await programChecker())(program);
        if (checked.refusal) return { refused: entryRefusal(name, checked.refusal) };
        conversions.set(key, checked.converted);
      }
      entries.push({ name, program, converted: conversions.get(key)! });
    }
  }
  return { entries };
}
