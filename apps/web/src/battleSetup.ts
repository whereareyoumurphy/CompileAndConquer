import type { ConvertedProgram } from "@compile-and-conquer/engine";
import { latestVersion } from "./armoury.ts";
import type { Robot } from "./robotStorage.ts";
import type { Refusals } from "./versionChecks.ts";

/** One of the player's robots chosen for a battle, at one of its versions: null is its latest. */
export interface OwnChoice {
  robot: string;
  version: string | null;
}

/** What the player chooses before a battle. It is remembered from one battle to the next. */
export interface Setup {
  /** The arena, by name. */
  arena: string;
  /** How many of each sample robot enter, by the sample's name. */
  samples: Record<string, number>;
  /** More of the player's own robots, besides the one in the editor. */
  own: OwnChoice[];
  /** The time limit, in minutes. */
  minutes: number;
}

/** A new player's first battle: their robot against one Sitting Duck and one Spinner in Open field. */
export const firstSetup: Setup = {
  arena: "Open field",
  samples: { "Sitting Duck": 1, Spinner: 1 },
  own: [],
  minutes: 3,
};

/** The most robots a battle holds. */
export const MOST_ROBOTS = 8;

/** The time limits on offer, in minutes. */
export const TIME_LIMITS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/**
 * The running total: how many robots a setup enters. The robot in the editor, if there is
 * one, always enters and is counted.
 */
export function robotCount(setup: Setup, edited: boolean): number {
  return (edited ? 1 : 0) + Object.values(setup.samples).reduce((sum, count) => sum + count, 0) + setup.own.length;
}

/** The setup with this many of one sample robot, or as many as there is room for. */
export function withSampleCount(setup: Setup, sample: string, count: number, edited: boolean): Setup {
  const room = MOST_ROBOTS - robotCount(setup, edited) + (setup.samples[sample] ?? 0);
  return { ...setup, samples: { ...setup.samples, [sample]: Math.max(0, Math.min(room, count)) } };
}

/** The setup with one more of the player's robots, if there is room for it. */
export function withOwn(setup: Setup, choice: OwnChoice, edited: boolean): Setup {
  return robotCount(setup, edited) >= MOST_ROBOTS ? setup : { ...setup, own: [...setup.own, choice] };
}

/** The setup without one of the player's other robots, by its place among them. */
export function withoutOwn(setup: Setup, index: number): Setup {
  return { ...setup, own: setup.own.filter((_, i) => i !== index) };
}

/**
 * What adding a robot at the version asked for enters: null asks for its latest. In place of a
 * version that cannot fight it is the latest, or the newest that can; null if none can.
 */
export function versionToAdd(robot: Robot, asked: string | null, refusals: Refusals): OwnChoice | null {
  const sound = robot.versions.filter(({ id }) => !refusals.has(id));
  const newest = sound[sound.length - 1];
  if (!newest) return null;
  const chosen = sound.find(({ id }) => id === asked) ?? newest;
  return { robot: robot.id, version: chosen === latestVersion(robot) ? null : chosen.id };
}

/** A setup collapsed to one line. */
export function setupSummary(setup: Setup, edited: boolean): string {
  const count = robotCount(setup, edited);
  return `${setup.arena} · ${count} ${count === 1 ? "robot" : "robots"} · ${setup.minutes} min`;
}

/** Why a setup cannot be run as a battle, in words for the player, or null if it can. */
export function setupRefusal(setup: Setup, edited: boolean): string | null {
  return robotCount(setup, edited) < 2 ? "A battle needs at least two robots. Add an opponent in the setup." : null;
}

/** What a remembered setup is checked against: what is on offer now. */
export interface Known {
  /** The arenas, by name. */
  arenas: readonly string[];
  /** The sample robots, by name, in ladder order. */
  samples: readonly string[];
  robots: readonly Robot[];
  /** Whether a robot of the player's is in the editor, and so enters whatever is chosen. */
  edited: boolean;
}

/**
 * A setup as it was kept, made fit for use now: whatever was kept that cannot be read, is
 * no longer on offer or has been deleted gives way to the first battle's choice or is
 * dropped, and the robots are cut back to the most a battle holds. With nothing kept, it is
 * the first battle's setup.
 */
export function tidySetup(kept: unknown, known: Known): Setup {
  if (typeof kept !== "object" || kept === null) return firstSetup;
  const { arena, samples, own, minutes } = kept as Record<string, unknown>;
  if (typeof samples !== "object" || samples === null || Array.isArray(samples) || !Array.isArray(own))
    return firstSetup;

  // One place is the robot in the editor's, while there is one.
  let room = MOST_ROBOTS - (known.edited ? 1 : 0);
  const counts: Record<string, number> = {};
  for (const name of known.samples) {
    const count = (samples as Record<string, unknown>)[name];
    if (typeof count !== "number" || !Number.isInteger(count) || count < 1) continue;
    counts[name] = Math.min(count, room);
    room -= counts[name];
    if (counts[name] === 0) delete counts[name];
  }
  const others: OwnChoice[] = [];
  for (const choice of own as unknown[]) {
    if (room === 0) break;
    if (typeof choice !== "object" || choice === null) continue;
    const { robot: id, version } = choice as Record<string, unknown>;
    const robot = known.robots.find((candidate) => candidate.id === id);
    if (!robot) continue;
    others.push({ robot: robot.id, version: robot.versions.find((candidate) => candidate.id === version)?.id ?? null });
    room--;
  }
  return {
    arena: known.arenas.find((name) => name === arena) ?? firstSetup.arena,
    samples: counts,
    own: others,
    minutes: TIME_LIMITS.find((limit) => limit === minutes) ?? firstSetup.minutes,
  };
}

/** What the line-up needs to know of a sample robot. */
export interface SampleEntry {
  name: string;
  program: string;
  converted: ConvertedProgram;
}

/** A robot entered into a battle. */
export interface Entrant {
  /** The name it is shown under in the battle. */
  name: string;
  /** Its program as written. */
  program: string;
  /** What the engine runs, where that is already known: a sample robot's is converted when the app is built. */
  converted?: ConvertedProgram;
  /** The robot and version of the player's that it is, or null for a sample robot. */
  source: { robot: string; version: string } | null;
}

/** A robot entered, with what tells it from another version of the same robot. */
export type Entered = Entrant & { versionNumber?: number };

/** A sample robot, entered. */
export const enterSample = ({ name, program, converted }: SampleEntry): Entered => ({
  name,
  program,
  converted,
  source: null,
});

/** The version of a robot that a choice of version is: null, or one that is gone, is its latest. */
export const versionChosen = (robot: Robot, version: string | null) =>
  robot.versions.find(({ id }) => id === version) ?? latestVersion(robot);

/** One of the player's robots, entered at the version chosen, or none if it has been deleted. */
export function enterOwn(choice: OwnChoice, robots: readonly Robot[]): Entered[] {
  const robot = robots.find((candidate) => candidate.id === choice.robot);
  if (!robot) return [];
  const version = versionChosen(robot, choice.version);
  return [
    {
      name: robot.name,
      program: version.program,
      source: { robot: robot.id, version: version.id },
      versionNumber: version.number,
    },
  ];
}

/**
 * The robots that enter a battle, in order: the robot in the editor, the sample robots in
 * ladder order, then the player's other robots as chosen.
 */
export function lineUp(
  setup: Setup,
  edited: OwnChoice | null,
  robots: readonly Robot[],
  samples: readonly SampleEntry[],
): Entrant[] {
  return named([
    ...(edited ? enterOwn(edited, robots) : []),
    ...samples.flatMap((sample) => Array.from({ length: setup.samples[sample.name] ?? 0 }, () => enterSample(sample))),
    ...setup.own.flatMap((choice) => enterOwn(choice, robots)),
  ]);
}

/**
 * Gives the robots entered the names they are shown under. A robot is named with its version
 * whenever more than one version of it is present, and robots left sharing a name are numbered.
 */
export function named(entered: readonly Entered[]): Entrant[] {
  const versionsOf = (robot: string) =>
    new Set(entered.filter(({ source }) => source?.robot === robot).map(({ source }) => source!.version)).size;
  const labels = entered.map(({ name, source, versionNumber }) =>
    source && versionsOf(source.robot) > 1 ? `${name} v${versionNumber}` : name,
  );
  // Names are told apart as the armoury tells them: capitals make no difference.
  const key = (name: string) => name.toLowerCase();
  const sharing = (label: string) => labels.filter((other) => key(other) === key(label)).length;
  // A name that only one robot has is its own. Robots sharing one are numbered, passing over any number that makes a name already given.
  const given = new Set(labels.filter((label) => sharing(label) === 1).map(key));
  return entered.map(({ versionNumber: _, ...entrant }, i) => {
    const label = labels[i]!;
    if (sharing(label) === 1) return { ...entrant, name: label };
    let number = 1;
    while (given.has(key(`${label} ${number}`))) number++;
    given.add(key(`${label} ${number}`));
    return { ...entrant, name: `${label} ${number}` };
  });
}
