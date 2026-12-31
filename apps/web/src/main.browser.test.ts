import { expect, it, vi } from "vitest";
import { page as tester } from "vitest/browser";
import page from "../index.html?raw";

/** What version one of the game left in the browser: a robot, and the setup of the last battle. */
const versionOne = {
  robots: [
    {
      id: "old",
      name: "Old Timer",
      created: "2026-12-23T10:00:00.000Z",
      edited: "2026-12-23T10:00:00.000Z",
      versions: [
        {
          id: "old-1",
          number: 1,
          program: "// from version one",
          created: "2026-12-23T10:00:00.000Z",
          edited: "2026-12-23T10:00:00.000Z",
        },
      ],
    },
  ],
  setup: { arena: "Divide", samples: { Hunter: 3 }, own: [{ robot: "old", version: null }], minutes: 5 },
};

/** Opens the database version one kept everything in, laid out as version one laid it out. */
const openVersionOne = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("battle-arena", 2);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("robots", { keyPath: "id" });
      request.result.createObjectStore("remembered");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error!);
  });

const finished = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error!);
  });

async function leaveVersionOne() {
  const database = await openVersionOne();
  const transaction = database.transaction(["robots", "remembered"], "readwrite");
  for (const robot of versionOne.robots) transaction.objectStore("robots").put(robot);
  transaction.objectStore("remembered").put(versionOne.setup, "battle-setup");
  await finished(transaction);
  database.close();
}

async function readVersionOne() {
  const database = await openVersionOne();
  const transaction = database.transaction(["robots", "remembered"], "readonly");
  const robots = transaction.objectStore("robots").getAll();
  const setup = transaction.objectStore("remembered").get("battle-setup");
  await finished(transaction);
  database.close();
  return { robots: robots.result as unknown, setup: setup.result as unknown };
}

// The whole app, started as the browser starts it: the page's own markup, then the entry
// file the page names. Nothing else mounts the app, so nothing else notices an entry file
// that mounts nothing: the tests of its parts, the typecheck and the build all pass without it.
it("the app mounts: a player of version one starts as a new player, with their robots, the sample robots and Run", async () => {
  await leaveVersionOne();
  expect(page).toContain('<script type="module" src="/src/main.tsx"></script>');
  document.body.innerHTML = new DOMParser().parseFromString(page, "text/html").body.innerHTML;
  expect(document.getElementById("root")).not.toBeNull();

  // As large as on a computer: in a smaller window the game is laid out for a phone.
  await tester.viewport(1440, 900);
  await import("./main.tsx");

  const named = (element: string, name: string) => document.querySelector(`#root ${element}[aria-label="${name}"]`);
  await vi.waitFor(
    () => {
      const run = [...document.querySelectorAll("#root button")].find(
        (button) => button.textContent?.trim() === "▶ Run",
      );
      expect(run, "the Run button").toBeDefined();
      expect(named("section", "Robots"), "the robot list").not.toBeNull();
      expect(named("ul", "Sample robots")?.querySelectorAll("li"), "the sample robots").toHaveLength(8);
      // A new player is given a robot to begin with, and it opens in the editor.
      expect(named("ul", "Your robots")?.querySelectorAll("li"), "the player's robots").toHaveLength(1);
      expect(named("ul", "Your robots")?.textContent, "the player's robots").toContain("Robot 1");
      expect(
        named("section", "Editor")?.querySelector('input[aria-label="Robot name"]'),
        "the robot in the editor",
      ).not.toBeNull();
    },
    { timeout: 30_000, interval: 100 },
  );

  // The first battle's setup, not the one version one remembered.
  const setup = document.querySelector("#root [aria-label='Battle setup'] button[aria-pressed='true']");
  expect(setup?.textContent).toContain("Open field");
  // What version one kept is still there, as it was.
  expect(await readVersionOne()).toEqual(versionOne);
});
