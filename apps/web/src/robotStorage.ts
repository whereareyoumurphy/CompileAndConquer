/** One numbered state of a robot, with its own program. Only a robot's latest version can be edited. */
export interface RobotVersion {
  /** Permanent, and unique among all versions of all robots. */
  id: string;
  /** 1 for a robot's first version, counting up. */
  number: number;
  program: string;
  /** When it was started and when its program last changed, as ISO 8601 text. */
  created: string;
  edited: string;
}

/** A robot as it is kept: a named line of versions, oldest first. */
export interface Robot {
  /** Permanent, and unique among robots: the name can change, this cannot. */
  id: string;
  name: string;
  /** When it was made and when anything about it last changed, as ISO 8601 text. */
  created: string;
  edited: string;
  versions: RobotVersion[];
}

/** What a change to the stored robots decides: what to write, what to take away, and what to answer. */
export interface Update<T> {
  put?: Robot[];
  /** The ids of robots to delete. */
  remove?: string[];
  result: T;
}

/**
 * Where a player's robots are kept. This small interface is all the rest of the app knows of
 * storage, so that the browser's can be replaced without touching anything else.
 */
export interface RobotStorage {
  /** Every robot, in no particular order. */
  read(): Promise<Robot[]>;
  /**
   * Reads every robot, lets `change` decide, and writes what it decided, as one step that
   * nothing else can come between. If `change` throws, nothing is written and the error is passed on.
   */
  update<T>(change: (robots: Robot[]) => Update<T>): Promise<T>;
  /** The battle setup last handed to `writeSetup`, as it was handed over, or null if none ever was. */
  readSetup(): Promise<unknown>;
  /** Remembers a battle setup in place of the one before it. */
  writeSetup(setup: unknown): Promise<void>;
  /** The setup last handed to `writePhoneSetup`, as it was handed over, or null if none ever was. A phone's is apart from a computer's. */
  readPhoneSetup(): Promise<unknown>;
  /** Remembers a phone's setup in place of the one before it. */
  writePhoneSetup(setup: unknown): Promise<void>;
  /** The choice of radar last handed to `writeRadar`, as it was handed over, or null if none ever was. */
  readRadar(): Promise<unknown>;
  /** Remembers a choice of radar in place of the one before it. */
  writeRadar(radar: unknown): Promise<void>;
}

/** What storage in memory keeps. */
export interface MemoryStore {
  robots: Map<string, Robot>;
  setup: unknown;
  phoneSetup: unknown;
  radar: unknown;
}

/**
 * Storage that lasts only as long as the page: for tests, and for a browser that offers none.
 * Storages made over the same `kept` share what they keep, as two tabs share a browser's storage.
 */
export function createMemoryStorage(
  kept: MemoryStore = { robots: new Map(), setup: null, phoneSetup: null, radar: null },
): RobotStorage {
  // What is kept is copied on the way in and out, as real storage copies it.
  const read = () => [...kept.robots.values()].map((robot) => structuredClone(robot));
  return {
    read: async () => read(),
    async update(change) {
      const { put = [], remove = [], result } = change(read());
      for (const id of remove) kept.robots.delete(id);
      for (const robot of put) kept.robots.set(robot.id, structuredClone(robot));
      return result;
    },
    readSetup: async () => structuredClone(kept.setup),
    async writeSetup(setup) {
      kept.setup = structuredClone(setup);
    },
    readPhoneSetup: async () => structuredClone(kept.phoneSetup),
    async writePhoneSetup(setup) {
      kept.phoneSetup = structuredClone(setup);
    },
    readRadar: async () => structuredClone(kept.radar),
    async writeRadar(radar) {
      kept.radar = structuredClone(radar);
    },
  };
}
