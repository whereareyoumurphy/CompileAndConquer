import {
  enterOwn,
  enterSample,
  firstSetup,
  MOST_ROBOTS,
  named,
  TIME_LIMITS,
  type Entrant,
  type Known,
  type OwnChoice,
  type SampleEntry,
} from "./battleSetup.ts";
import type { Robot } from "./robotStorage.ts";

/** What fills one of a battle's places: a sample robot, by name, or one of the player's. */
export type PlaceChoice = { sample: string } | OwnChoice;

/**
 * What the player chooses before a battle on a phone. It is remembered apart from the setup on a
 * computer, which counts robots instead of placing them and always enters the one in the editor.
 */
export interface PhoneSetup {
  /** The arena, by name. */
  arena: string;
  /** The places filled, in order. A robot fights under its place's number and colour, so there are no gaps: the empty places come last. */
  places: PlaceChoice[];
  /** The time limit, in minutes. */
  minutes: number;
}

const FIRST_ARENA = "Pillars";

/** The setup offered on the first visit: one of every sample robot in Pillars. */
export const firstPhoneSetup = (samples: readonly string[]): PhoneSetup => ({
  arena: FIRST_ARENA,
  places: samples.slice(0, MOST_ROBOTS).map((sample) => ({ sample })),
  minutes: firstSetup.minutes,
});

/** The setup with a robot in one of its places. In an empty place, it takes the first that is. */
export function withPlace(setup: PhoneSetup, place: number, choice: PlaceChoice): PhoneSetup {
  const places = [...setup.places];
  places[Math.min(place, places.length)] = choice;
  return { ...setup, places };
}

/** The setup with one of its places emptied. Those after it move up. */
export const withoutPlace = (setup: PhoneSetup, place: number): PhoneSetup => ({
  ...setup,
  places: setup.places.filter((_, i) => i !== place),
});

/** The setup with every place that one of the player's robots holds emptied, whichever version of it is there. */
export const withoutRobot = (setup: PhoneSetup, robot: string): PhoneSetup => ({
  ...setup,
  places: setup.places.filter((choice) => !("robot" in choice) || choice.robot !== robot),
});

/** Why a setup cannot be run as a battle, in words for the player, or null if it can. */
export const phoneRefusal = (setup: PhoneSetup): string | null =>
  setup.places.length < 2 ? "A battle needs at least two robots." : null;

/**
 * A setup as it was kept, made fit for use now: the places of robots that are gone are emptied, and
 * an arena or a time limit no longer on offer gives way to the first visit's. With nothing kept that can be
 * read, it is the first visit's setup.
 */
export function tidyPhoneSetup(kept: unknown, known: Omit<Known, "edited">): PhoneSetup {
  const first = firstPhoneSetup(known.samples);
  if (typeof kept !== "object" || kept === null) return first;
  const { arena, places, minutes } = kept as Record<string, unknown>;
  if (!Array.isArray(places)) return first;
  const tidied = (places as unknown[]).flatMap((choice): PlaceChoice[] => {
    if (typeof choice !== "object" || choice === null) return [];
    const { sample, robot: id, version } = choice as Record<string, unknown>;
    if (sample !== undefined) return known.samples.filter((name) => name === sample).map((name) => ({ sample: name }));
    const robot = known.robots.find((candidate) => candidate.id === id);
    if (!robot) return [];
    return [{ robot: robot.id, version: robot.versions.find((candidate) => candidate.id === version)?.id ?? null }];
  });
  return {
    arena: known.arenas.find((name) => name === arena) ?? first.arena,
    places: tidied.slice(0, MOST_ROBOTS),
    minutes: TIME_LIMITS.find((limit) => limit === minutes) ?? first.minutes,
  };
}

/** The robots that enter a battle, in the order of their places. */
export const phoneLineUp = (setup: PhoneSetup, robots: readonly Robot[], samples: readonly SampleEntry[]): Entrant[] =>
  named(
    setup.places.flatMap((choice) =>
      "sample" in choice
        ? samples.filter(({ name }) => name === choice.sample).map(enterSample)
        : enterOwn(choice, robots),
    ),
  );
