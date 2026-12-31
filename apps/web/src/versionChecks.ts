import type { ImportOutcome } from "./armoury.ts";
import type { Refusal } from "./programCheck.ts";
import type { Robot } from "./robotStorage.ts";

/** The versions that cannot fight, each by its id, with the reason. A version not in it can fight, or has not been checked. */
export type Refusals = ReadonlyMap<string, Refusal>;

/** Whether any version of a robot can fight. */
export const canFight = (robot: Robot, refusals: Refusals) => robot.versions.some(({ id }) => !refusals.has(id));

/** How long checking may keep the page waiting at a stretch, in milliseconds. */
const STRETCH = 30;

/**
 * The way to check every version of some robots. `load` fetches what checks one program, the
 * first time there is one to check. A version is checked again only once its program has changed.
 */
export function createVersionChecks(load: () => Promise<(program: string) => Refusal | null>) {
  const known = new Map<string, { program: string; refusal: Refusal | null }>();
  return async (robots: readonly Robot[]): Promise<Refusals> => {
    const refusals = new Map<string, Refusal>();
    let since = performance.now();
    for (const { id, program } of robots.flatMap(({ versions }) => versions)) {
      let found = known.get(id);
      if (found?.program !== program) {
        const check = await load();
        if (performance.now() - since > STRETCH) {
          await new Promise((resume) => setTimeout(resume, 0));
          since = performance.now();
        }
        found = { program, refusal: check(program) };
        known.set(id, found);
      }
      if (found.refusal) refusals.set(id, found.refusal);
    }
    return refusals;
  };
}

export type VersionChecks = ReturnType<typeof createVersionChecks>;

/** What the player should know of an import that is done, in words for them: nothing, if all is as they would expect. */
export function importMessages(
  { robots, skipped, renamed }: Extract<ImportOutcome, { is: "done" }>,
  refusals: Refusals,
): string[] {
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
