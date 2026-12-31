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
