import type { Robot, RobotStorage } from "./robotStorage.ts";

/**
 * The database the game keeps a player's robots in. Version one kept its own in another, "battle-arena":
 * those are neither shown nor deleted, so nothing here may open that one.
 */
const DATABASE = "compile-and-conquer";
const ROBOTS = "robots";
/** Where what is remembered besides the robots is kept, each thing under a name of its own. */
const REMEMBERED = "remembered";
const SETUP = "battle-setup";
const PHONE_SETUP = "phone-battle-setup";
const RADAR = "radar";

/**
 * Robot storage in the browser's IndexedDB: one record per robot, with its versions inside
 * it, and beside them the battle setups and the choice of radar last used. Every tab that opens the same database shares its robots.
 */
export function openBrowserStorage(name: string = DATABASE): RobotStorage {
  let opening: Promise<IDBDatabase> | undefined;
  /** Forgets the connection, so that the next use opens one afresh. */
  const forget = () => {
    opening = undefined;
  };
  const open = () =>
    new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(ROBOTS, { keyPath: "id" });
        request.result.createObjectStore(REMEMBERED);
      };
      request.onsuccess = () => {
        const opened = request.result;
        // A later version of the game, open in another tab, must not be kept waiting to upgrade.
        opened.onversionchange = () => {
          opened.close();
          forget();
        };
        // The browser closes a connection itself when its storage is cleared or runs short.
        opened.onclose = forget;
        resolve(opened);
      };
      request.onerror = () => reject(request.error ?? new Error("The browser's storage could not be opened."));
    });
  const database = () => {
    if (!opening) {
      const attempt = open();
      opening = attempt;
      // A connection that could not be opened is not remembered: the next use tries again.
      attempt.catch(() => {
        if (opening === attempt) forget();
      });
    }
    return opening;
  };

  /** What was last remembered under a name, or null if nothing was. */
  const recall = async (key: string) => {
    const store = (await database()).transaction(REMEMBERED, "readonly").objectStore(REMEMBERED);
    return new Promise<unknown>((resolve, reject) => {
      const request = store.get(key);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => reject(request.error ?? new Error("The browser's storage could not be read."));
    });
  };
  const remember = async (key: string, value: unknown) => {
    const transaction = (await database()).transaction(REMEMBERED, "readwrite");
    transaction.objectStore(REMEMBERED).put(value, key);
    return new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () =>
        reject(transaction.error ?? new Error("The browser's storage could not be written to."));
    });
  };

  return {
    async read() {
      const store = (await database()).transaction(ROBOTS, "readonly").objectStore(ROBOTS);
      return new Promise<Robot[]>((resolve, reject) => {
        const request = store.getAll();
        request.onsuccess = () => resolve(request.result as Robot[]);
        request.onerror = () => reject(request.error ?? new Error("The browser's storage could not be read."));
      });
    },

    async update<T>(change: Parameters<RobotStorage["update"]>[0]) {
      // One transaction covers the reading and the writing, so no other tab's change can come
      // between them: the browser makes a second transaction on the same robots wait its turn.
      const transaction = (await database()).transaction(ROBOTS, "readwrite");
      const store = transaction.objectStore(ROBOTS);
      return new Promise<T>((resolve, reject) => {
        let result: T;
        /** Why the change was abandoned, if `change` itself threw. */
        let thrown: { error: unknown } | undefined;
        const reading = store.getAll();
        reading.onsuccess = () => {
          try {
            const decided = change(reading.result as Robot[]);
            for (const id of decided.remove ?? []) store.delete(id);
            for (const robot of decided.put ?? []) store.put(robot);
            result = decided.result as T;
          } catch (error) {
            thrown = { error };
            transaction.abort();
          }
        };
        transaction.oncomplete = () => resolve(result);
        transaction.onabort = () =>
          reject(
            thrown ? thrown.error : (transaction.error ?? new Error("The browser's storage could not be written to.")),
          );
      });
    },

    readSetup: () => recall(SETUP),
    writeSetup: (setup) => remember(SETUP, setup),
    readPhoneSetup: () => recall(PHONE_SETUP),
    writePhoneSetup: (setup) => remember(PHONE_SETUP, setup),
    readRadar: () => recall(RADAR),
    writeRadar: (radar) => remember(RADAR, radar),
  };
}
