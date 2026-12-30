import { createHash } from "node:crypto";
import { writeRecording, type Recording } from "@compile-and-conquer/engine";

/** The SHA-256 of a battle's recording: any change to what happened in it, or to the rules it was fought under, gives another. */
export const fingerprint = (recording: Recording): string =>
  createHash("sha256").update(writeRecording(recording)).digest("hex");

/** What is wrong when a battle's fingerprint is not the one kept for it, or null when it is. */
export function fingerprintProblem(battle: string, kept: string | undefined, now: string): string | null {
  if (kept === now) return null;
  const update = "run `pnpm update:fingerprints` and commit scripts/fingerprints.json in the same pull request";
  if (kept === undefined) return `The battle "${battle}" has no fingerprint kept. To keep one, ${update}.`;
  return `The battle "${battle}" no longer comes out as it did. If a rule, a recording or a robot in it was meant to change, ${update}. If not, a rule changed by accident: fix that instead.`;
}
