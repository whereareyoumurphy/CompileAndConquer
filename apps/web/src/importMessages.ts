import type { ImportDone } from "./armoury.ts";
import { canFight, type Refusals } from "./versionChecks.ts";

/** What the player should know of an import that is done, in words for them: nothing, if all is as they would expect. */
export function importMessages({ robots, skipped, renamed }: ImportDone, refusals: Refusals): string[] {
  const messages = renamed.map(
    ({ from, to, sample }) => `Your robot ${from} is now called ${to}, because ${sample} is a sample robot.`,
  );
  if (skipped.length > 0) {
    const names = skipped.map(({ name }) => name).join(", ");
    messages.push(
      `Skipped ${names}: ${skipped.length === 1 ? "it is" : "they are"} already here, the same as in the file.`,
    );
  }
  const barred = robots.flatMap(({ name, versions }) =>
    versions.flatMap(({ id, number }) => {
      const refusal = refusals.get(id);
      if (!refusal) return [];
      return [`${name} v${number}${refusal.line === null ? "" : ` (error on line ${refusal.line})`}`];
    }),
  );
  if (barred.length > 0) {
    const none = robots.filter((robot) => !canFight(robot, refusals)).map(({ name }) => name);
    messages.push(
      `${barred.length === 1 ? "This version" : "These versions"} cannot fight: ${barred.join(", ")}.` +
        (none.length === 0 ? "" : ` No version of ${none.join(" or ")} can fight.`),
    );
  }
  return messages;
}
