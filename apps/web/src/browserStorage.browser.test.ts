import { describe, expect, it } from "vitest";
import { openBrowserStorage } from "./browserStorage.ts";
import { describeRobotStorage } from "./robotStorage.contract.ts";

let stores = 0;

// The real thing: the browser's IndexedDB, a database of its own for every test.
describeRobotStorage("the browser's IndexedDB", () => {
  const name = `compile-and-conquer-test-${Date.now()}-${++stores}`;
  return () => openBrowserStorage(name);
});

describe("the browser's IndexedDB, when the robots are cleared away under the game", () => {
  const robot = {
    id: "a",
    name: "Hunter",
    created: "2026-12-23T10:00:00.000Z",
    edited: "2026-12-23T10:00:00.000Z",
    versions: [],
  };
  const clear = (name: string) =>
    new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase(name);
      request.onsuccess = () => resolve();
      request.onerror = request.onblocked = () => reject(new Error("the database could not be deleted"));
    });

  it("does not stand in the way, and goes on working afterwards with nothing kept", async () => {
    const name = `compile-and-conquer-test-cleared-${Date.now()}`;
    const storage = openBrowserStorage(name);
    await storage.update(() => ({ put: [robot], result: null }));
    await clear(name);
    expect(await storage.read()).toEqual([]);
    await storage.update(() => ({ put: [robot], result: null }));
    expect(await openBrowserStorage(name).read()).toEqual([robot]);
  });

  it("tries again after the browser has refused to open its storage", async () => {
    const name = `compile-and-conquer-test-refused-${Date.now()}`;
    const open = indexedDB.open.bind(indexedDB);
    let refusing = true;
    indexedDB.open = (...args) => {
      if (refusing) throw new DOMException("storage is blocked", "SecurityError");
      return open(...args);
    };
    try {
      const storage = openBrowserStorage(name);
      await expect(storage.read()).rejects.toThrow("storage is blocked");
      refusing = false;
      expect(await storage.read()).toEqual([]);
    } finally {
      indexedDB.open = open;
    }
  });
});
