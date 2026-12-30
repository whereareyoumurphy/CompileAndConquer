/** A battle fails the check when it takes over this many times its baseline. The machines vary too much for less. */
export const TOO_SLOW = 3;

type Baseline = Record<string, number | undefined>;

const LEAST_RUNS = 3;
/** Short battles are run again until this many milliseconds have gone by. */
const LEAST_TIME = 1000;

/**
 * How long something takes at its fastest, in milliseconds, over several runs. Whatever else the
 * machine is doing can only make a run slower, so the fastest says most about the thing itself.
 */
export function fastest(run: () => void, now: () => number = () => performance.now()): number {
  const began = now();
  let best = Infinity;
  for (let runs = 0; runs < LEAST_RUNS || now() - began < LEAST_TIME; runs++) {
    const start = now();
    run();
    best = Math.min(best, now() - start);
  }
  return best;
}

/**
 * Judges how long battles took to compute, in milliseconds, against the baseline kept for each.
 * One without a baseline is only reported: the unit tests see to it that each has one.
 */
export function judgeSpeed(
  times: Record<string, number>,
  baseline: Baseline,
): { failures: string[]; rows: string[][] } {
  const failures: string[] = [];
  const rows: string[][] = [];
  for (const [battle, time] of Object.entries(times)) {
    const usual = baseline[battle];
    if (usual === undefined) {
      rows.push([battle, `${Math.round(time)} ms`, "none", "not known"]);
      continue;
    }
    rows.push([battle, `${Math.round(time)} ms`, `${usual} ms`, `${(time / usual).toFixed(1)} times`]);
    if (time > TOO_SLOW * usual) {
      failures.push(
        `The battle "${battle}" took ${Math.round(time)} ms to compute, over ${TOO_SLOW} times its baseline of ${usual} ms.`,
      );
    }
  }
  return { failures, rows };
}
