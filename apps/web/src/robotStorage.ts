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
}

/**
 * Storage that lasts only as long as the page: for tests, and for a browser that offers none.
 * Storages made over the same `kept` share their robots, as two tabs share a browser's storage.
 */
export function createMemoryStorage(kept: Map<string, Robot> = new Map()): RobotStorage {
  // Robots are copied on the way in and out, as real storage copies them.
  const read = () => [...kept.values()].map((robot) => structuredClone(robot));
  return {
    read: async () => read(),
    async update(change) {
      const { put = [], remove = [], result } = change(read());
      for (const id of remove) kept.delete(id);
      for (const robot of put) kept.set(robot.id, structuredClone(robot));
      return result;
    },
  };
}
