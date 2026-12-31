import type { ConvertedProgram } from "@compile-and-conquer/engine";
import bull from "./samples/bull.ts?program";
import dodger from "./samples/dodger.ts?program";
import guard from "./samples/guard.ts?program";
import hunter from "./samples/hunter.ts?program";
import scavenger from "./samples/scavenger.ts?program";
import sittingDuck from "./samples/sittingDuck.ts?program";
import spinner from "./samples/spinner.ts?program";
import wallHugger from "./samples/wallHugger.ts?program";

/** A robot that ships with the game as an opponent and a worked example. Its program is an ordinary one. */
export interface SampleRobot {
  name: string;
  /** Its rung on the ladder: 1 is the easiest to beat. */
  level: number;
  /** What it does, in a line. */
  description: string;
  /** The program as written, in the language players use. */
  program: string;
  /** What the engine runs: the program converted to JavaScript when the app was built. */
  converted: ConvertedProgram;
}

/** The sample robots in ladder order: each beats the one before it more often than not. */
export const sampleRobots: SampleRobot[] = [
  { name: "Sitting Duck", description: "Does nothing at all.", ...sittingDuck },
  { name: "Spinner", description: "Stands still, sweeps its radar and shoots the gun.", ...spinner },
  { name: "Wall-hugger", description: "Circles the edge, firing inwards.", ...wallHugger },
  { name: "Dodger", description: "Wanders, sidesteps missiles and aims ahead.", ...dodger },
  { name: "Bull", description: "Lines up and charges, then circles while its energy comes back.", ...bull },
  { name: "Guard", description: "Raises its shield just as a shot is about to land.", ...guard },
  { name: "Scavenger", description: "Fetches replenishments and leaves mines behind it.", ...scavenger },
  { name: "Hunter", description: "Locks on, shields, fetches repairs and picks a weapon by distance.", ...hunter },
].map((sample, i) => ({ level: i + 1, ...sample }));

/** The sample robot of this name. */
export function sampleNamed(name: string): SampleRobot {
  const sample = sampleRobots.find((candidate) => candidate.name === name);
  if (!sample) throw new Error(`There is no sample robot called "${name}".`);
  return sample;
}
