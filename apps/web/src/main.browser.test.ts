import { expect, it, vi } from "vitest";
import page from "../index.html?raw";

// The whole app, started as the browser starts it: the page's own markup, then the entry
// file the page names. Nothing else mounts the app, so nothing else notices an entry file
// that mounts nothing: the tests of its parts, the typecheck and the build all pass without it.
it("the app mounts: a new player sees their robots, the sample robots and Run", async () => {
  expect(page).toContain('<script type="module" src="/src/main.tsx"></script>');
  document.body.innerHTML = new DOMParser().parseFromString(page, "text/html").body.innerHTML;
  expect(document.getElementById("root")).not.toBeNull();

  await import("./main.tsx");

  const named = (element: string, name: string) => document.querySelector(`#root ${element}[aria-label="${name}"]`);
  await vi.waitFor(
    () => {
      const run = [...document.querySelectorAll("#root button")].find(
        (button) => button.textContent?.trim() === "▶ Run",
      );
      expect(run, "the Run button").toBeDefined();
      expect(named("section", "Robots"), "the robot list").not.toBeNull();
      expect(named("ul", "Sample robots")?.querySelectorAll("li"), "the sample robots").toHaveLength(5);
      // A new player is given a robot to begin with, and it opens in the editor.
      expect(named("ul", "Your robots")?.textContent, "the player's robots").toContain("Robot 1");
      expect(
        named("section", "Editor")?.querySelector('input[aria-label="Robot name"]'),
        "the robot in the editor",
      ).not.toBeNull();
    },
    { timeout: 30_000, interval: 100 },
  );
});
