import { readRobots, writeRobots } from "./robotFile.ts";
import type { Robot, RobotStorage, RobotVersion } from "./robotStorage.ts";
import { starterProgram } from "./starterProgram.ts";

/** What an armoury needs from outside: the time, and ids that are never repeated. */
export interface ArmouryOptions {
  now?: () => Date;
  newId?: () => string;
  /** Names no robot of the player's may be given: those of the sample robots. */
  reserved?: readonly string[];
}

/**
 * An id that is never repeated: a random UUID. Browsers offer crypto.randomUUID only on a
 * page they count as secure, so elsewhere the same kind of id is made from random bytes.
 */
function randomId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  // The two fixed fields that mark a UUID as random (version 4).
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Something the armoury will not do, with the reason in words for the player. */
export class ArmouryRefusal extends Error {
  override name = "ArmouryRefusal";
}

/** A robot in a file that is already here, and is not the same here as there. */
export interface ImportMatch {
  id: string;
  /** What it is called and when it was last edited, here and in the file. */
  here: Pick<Robot, "name" | "edited">;
  file: Pick<Robot, "name" | "edited">;
  /** Whether the file's was last edited before the one here. */
  older: boolean;
}

/** What to do with the robots of a file that are already here and differ. */
export type ImportChoice = "replace" | "keep both";

/** What the player chose, and which robots they were told of when they did. */
export interface ImportAnswer {
  choice: ImportChoice;
  matches: readonly ImportMatch[];
}

/** An import that has been done. */
export interface ImportDone {
  is: "done";
  /** The robots brought in, as they now are here, in the file's order. */
  robots: Robot[];
  /** The robots here that the file has just the same. */
  skipped: Robot[];
  /** The robots given a number because their name is a sample robot's. */
  renamed: { from: string; to: string; sample: string }[];
}

/** What came of an import. Unless it is done, nothing was brought in or changed. */
export type ImportOutcome =
  | { is: "refused"; problem: string }
  /** The player has to say what to do with these. */
  | { is: "asking"; matches: ImportMatch[] }
  | ImportDone;

/** Two names are the same robot's name if they differ only in capitals. */
const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The name as it will be kept, if the reserved names and `robots` (leaving out the robot being named) allow it. */
function acceptedName(asked: string, robots: readonly Robot[], reserved: readonly string[], naming?: string): string {
  const name = asked.trim();
  if (name === "") throw new ArmouryRefusal("A robot needs a name.");
  const sample = reserved.find((kept) => sameName(kept, name));
  if (sample !== undefined) throw new ArmouryRefusal(`"${sample}" is a sample robot's name. Choose another.`);
  const taken = robots.find((robot) => robot.id !== naming && sameName(robot.name, name));
  if (taken) throw new ArmouryRefusal(`You already have a robot called "${taken.name}".`);
  return name;
}

/**
 * The first of `Robot 1`, `Robot 2`… (or `Stalker`, `Stalker 2`… for a name asked for) that no robot has and that
 * is not reserved. With `numbered`, the name asked for always gets a number.
 */
function freeName(robots: readonly Robot[], reserved: readonly string[], wanted?: string, numbered = false): string {
  const free = (name: string) =>
    !robots.some((robot) => sameName(robot.name, name)) && !reserved.some((kept) => sameName(kept, name));
  if (wanted !== undefined && !numbered && free(wanted)) return wanted;
  for (let n = wanted === undefined ? 1 : 2; ; n++) {
    const name = `${wanted ?? "Robot"} ${n}`;
    if (free(name)) return name;
  }
}

/**
 * Whether a robot in a file is just as it is here: the same name and the same programs, in the
 * same order. A name that only has the number importing had to give it counts as the same.
 */
function isSame(file: Robot, here: Robot, robots: readonly Robot[], reserved: readonly string[]): boolean {
  if (file.versions.length !== here.versions.length) return false;
  if (!file.versions.every(({ program }, i) => program === here.versions[i]!.program)) return false;
  if (file.name === here.name) return true;
  const others = robots.filter((robot) => robot !== here);
  const isNumbered = here.name.startsWith(`${file.name} `) && /^\d+$/.test(here.name.slice(file.name.length + 1));
  return isNumbered && freeName(others, reserved, file.name) !== file.name;
}

/** A robot of a file, and what is here already. */
interface Arrival {
  file: Robot;
  /** Whether it goes by the id it has in the file. If not, it has none or shares it with one before it. */
  hasId: boolean;
  /** The robot here that has its id. */
  here: Robot | undefined;
  /** Whether that one is just the same. */
  same: boolean;
}

function recognise(files: readonly Robot[], existing: readonly Robot[], reserved: readonly string[]): Arrival[] {
  const ids = new Set([""]);
  return files.map((file) => {
    const hasId = !ids.has(file.id);
    ids.add(file.id);
    const here = hasId ? existing.find((robot) => robot.id === file.id) : undefined;
    return { file, hasId, here, same: here !== undefined && isSame(file, here, existing, reserved) };
  });
}

/** A robot's latest version: the only one that can be edited, and the one a new battle enters by default. */
export const latestVersion = (robot: Robot): RobotVersion => robot.versions[robot.versions.length - 1]!;

/**
 * A player's collection of robots, kept in the storage given. Every rule about robots and
 * their versions lives here; storage only keeps what it is handed.
 */
export function createArmoury(
  storage: RobotStorage,
  { now = () => new Date(), newId = randomId, reserved = [] }: ArmouryOptions = {},
) {
  const timestamp = () => now().toISOString();

  /** Changes one robot, as one step: `change` is handed a copy to alter, and the time to mark it with. */
  const changeRobot = (
    id: string,
    change: (robot: Robot, at: string, robots: readonly Robot[]) => void,
  ): Promise<Robot> =>
    storage.update((robots) => {
      const robot = robots.find((candidate) => candidate.id === id);
      if (!robot) throw new ArmouryRefusal("That robot has been deleted.");
      const at = timestamp();
      change(robot, at, robots);
      robot.edited = at;
      return { put: [robot], result: robot };
    });

  /** The robots that hold a reserved name: made before the names were reserved, or by a game that reserved fewer. */
  const misnamed = (robots: readonly Robot[]) =>
    robots.filter((robot) => reserved.some((kept) => sameName(kept, robot.name)));

  /**
   * Every robot as kept, once any that holds a reserved name has been given the next name
   * free and kept under it. Nothing else about such a robot changes, its times included.
   */
  const read = async (): Promise<Robot[]> => {
    const kept = await storage.read();
    if (misnamed(kept).length === 0) return kept;
    return storage.update((robots) => {
      const renamed = misnamed(robots);
      for (const robot of renamed) robot.name = freeName(robots, reserved, robot.name);
      return { put: renamed, result: robots };
    });
  };

  const robots = async () =>
    (await read()).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));

  return {
    /** Every robot, in order of name. */
    robots,

    /** Makes a robot whose first version is the starter program, with a name of its own if none is asked for. */
    create: (asked?: string): Promise<Robot> =>
      storage.update((robots) => {
        const at = timestamp();
        const name = asked === undefined ? freeName(robots, reserved) : acceptedName(asked, robots, reserved);
        const robot: Robot = {
          id: newId(),
          name,
          created: at,
          edited: at,
          versions: [{ id: newId(), number: 1, program: starterProgram, created: at, edited: at }],
        };
        return { put: [robot], result: robot };
      }),

    /**
     * Makes a robot as a copy of a sample robot: its first version is the sample's program,
     * and it is named after the sample, as "Hunter copy". It is the player's own from then on.
     */
    createCopy: (sample: { name: string; program: string }): Promise<Robot> =>
      storage.update((robots) => {
        const at = timestamp();
        const robot: Robot = {
          id: newId(),
          name: freeName(robots, reserved, `${sample.name} copy`),
          created: at,
          edited: at,
          versions: [{ id: newId(), number: 1, program: sample.program, created: at, edited: at }],
        };
        return { put: [robot], result: robot };
      }),

    /** Makes a new player's first robot, from the starter program. A player who has any robot is given none: the answer is null. */
    createFirst: (): Promise<Robot | null> =>
      storage.update((robots) => {
        if (robots.length > 0) return { result: null };
        const at = timestamp();
        const robot: Robot = {
          id: newId(),
          name: freeName(robots, reserved),
          created: at,
          edited: at,
          versions: [{ id: newId(), number: 1, program: starterProgram, created: at, edited: at }],
        };
        return { put: [robot], result: robot };
      }),

    /** Gives a robot another name. */
    rename: (id: string, asked: string) =>
      changeRobot(id, (robot, _at, robots) => {
        robot.name = acceptedName(asked, robots, reserved, id);
      }),

    /** Saves a program to a robot's version, which must be its latest: every other version is frozen. */
    edit: (id: string, versionId: string, program: string) =>
      changeRobot(id, (robot, at) => {
        const latest = latestVersion(robot);
        if (latest.id !== versionId) {
          const asked = robot.versions.find((version) => version.id === versionId);
          throw new ArmouryRefusal(
            asked
              ? `Version ${asked.number} of ${robot.name} is frozen. Only its latest version, ${latest.number}, can be edited.`
              : "That version does not exist.",
          );
        }
        latest.program = program;
        latest.edited = at;
      }),

    /**
     * Freezes a robot's latest version and starts the next as a copy: of the latest, or of
     * the older version given.
     */
    evolve: (id: string, fromVersionId?: string) =>
      changeRobot(id, (robot, at) => {
        const latest = latestVersion(robot);
        const from =
          fromVersionId === undefined ? latest : robot.versions.find((version) => version.id === fromVersionId);
        if (!from) throw new ArmouryRefusal("That version does not exist.");
        robot.versions.push({ id: newId(), number: latest.number + 1, program: from.program, created: at, edited: at });
      }),

    /** Deletes a whole robot, with every version of it. */
    remove: (id: string): Promise<void> => storage.update(() => ({ remove: [id], result: undefined })),

    /** One robot, with all its versions, as the text of a file. */
    exportRobot: async (id: string): Promise<string> => {
      const robot = (await storage.read()).find((candidate) => candidate.id === id);
      if (!robot) throw new ArmouryRefusal("That robot has been deleted.");
      return writeRobots([robot], now());
    },

    /** Every robot as the text of one backup file. */
    exportAll: async (): Promise<string> => writeRobots(await robots(), now()),

    /**
     * Takes in the robots of a file, all or none. A robot that is already here is known by its
     * id: one that is the same is skipped, and if any differ the answer says so and nothing is
     * done until the player has chosen. If what they were told of has changed by then, they are asked again.
     */
    importRobots: async (text: string, answer?: ImportAnswer): Promise<ImportOutcome> => {
      const read = readRobots(text);
      if (!read.ok) return { is: "refused", problem: read.problem };
      return storage.update<ImportOutcome>((existing) => {
        const arrivals = recognise(read.robots, existing, reserved);
        const matches = arrivals.flatMap(({ file, here, same }): ImportMatch[] => {
          if (!here || same) return [];
          return [
            {
              id: here.id,
              here: { name: here.name, edited: here.edited },
              file: { name: file.name, edited: file.edited },
              older: Date.parse(file.edited) < Date.parse(here.edited),
            },
          ];
        });
        if (matches.length > 0 && JSON.stringify(matches) !== JSON.stringify(answer?.matches))
          return { result: { is: "asking", matches } };

        const replacing = answer?.choice === "replace";
        const replaced = new Set(replacing ? matches.map(({ id }) => id) : []);
        // The names and the ids of what is replaced are free for what replaces it.
        const staying = existing.filter(({ id }) => !replaced.has(id));
        const versionIds = new Set(["", ...staying.flatMap(({ versions }) => versions.map(({ id }) => id))]);
        const done: ImportDone = { is: "done", robots: [], skipped: [], renamed: [] };
        for (const { file, hasId, here, same } of arrivals) {
          if (here && same) {
            done.skipped.push(here);
            continue;
          }
          const copying = here !== undefined && !replacing;
          const name = freeName([...staying, ...done.robots], reserved, file.name, copying);
          const sample = reserved.find((kept) => sameName(kept, file.name));
          if (sample !== undefined) done.renamed.push({ from: file.name, to: name, sample });
          const versions = file.versions.map((version) => {
            const id = copying || versionIds.has(version.id) ? newId() : version.id;
            versionIds.add(id);
            return { ...version, id };
          });
          done.robots.push({ ...file, id: hasId && !copying ? file.id : newId(), name, versions });
        }
        return { put: done.robots, result: done };
      });
    },
  };
}

export type Armoury = ReturnType<typeof createArmoury>;
