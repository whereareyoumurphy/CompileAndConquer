import {
  loadSandbox,
  openField,
  readRecording,
  runBattle,
  writeRecording,
  type Recording,
} from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { logFileName, logText, recordingFileName } from "./recordingFile.ts";
import { sceneAt } from "./scene.ts";
import { walkers } from "./walkers.ts";

/** A battle as it stood in memory, and the file downloaded from it. Made once; the sandbox is not used again. */
const original = runBattle({ arena: openField, robots: walkers, seed: 4, timeLimit: 600 }, await loadSandbox());
const file = writeRecording(original);

describe("a downloaded recording, loaded back in", () => {
  it("plays back as the battle did, with no program run", () => {
    const read = readRecording(file);
    if (!read.ok) throw new Error(read.problem);
    const loaded: Recording = read.recording;
    const last = original.result.ticks;
    expect(last).toBe(600);
    // Every tick and the moments between them: the scene is all the battle view draws.
    for (let time = 0; time <= last; time += 0.5) {
      expect(sceneAt(loaded, time), `at ${time}`).toEqual(sceneAt(original, time));
    }
    // The fight is in it: by the end robots have been hurt.
    expect(sceneAt(loaded, last).robots.some((robot) => robot.health < 100)).toBe(true);
    expect(loaded.private[1]!.log[0]).toEqual({
      tick: 0,
      line: 2,
      values: ["Circler ready in an arena", 1000, "by", 1000],
    });
  });
});

describe("a robot's log as plain text", () => {
  it("is one line per entry, starting with its tick", () => {
    expect(
      logText([
        { tick: 0, line: 2, values: ["ready", { x: 100, y: 250 }] },
        { tick: 12, line: 8, values: ["seen", "Hunter", 120.5] },
        { tick: 12, line: 9, note: "error", message: "TypeError: cannot read property 'x' of undefined" },
        {
          tick: 13,
          line: null,
          note: "log-limit",
          message: "More than 20 entries were logged this tick. The rest were dropped.",
        },
        { tick: 5400, line: 3, values: [] },
      ]),
    ).toBe(
      [
        '0 ready {"x":100,"y":250}',
        "12 seen Hunter 120.5",
        "12 [game] TypeError: cannot read property 'x' of undefined",
        "13 [game] More than 20 entries were logged this tick. The rest were dropped.",
        "5400 ",
        "",
      ].join("\n"),
    );
  });

  it("keeps an entry on its one line even when the program logged text with line breaks", () => {
    expect(logText([{ tick: 3, line: 1, values: ["first\nsecond\r\nthird", "x"] }])).toBe(
      "3 first\\nsecond\\r\\nthird x\n",
    );
  });

  it("is empty for an empty log", () => {
    expect(logText([])).toBe("");
  });
});

describe("the names of downloaded files", () => {
  it("name a recording after its arena and seed", () => {
    expect(recordingFileName(original)).toBe("battle-open-field-seed-4.json.gz");
  });

  it("name a log after its robot too", () => {
    expect(logFileName(original, 6)).toBe("battle-open-field-seed-4-lookout-log.txt");
    const odd = {
      ...original,
      header: { ...original.header, robots: [{ ...original.header.robots[0]!, name: "Señor <Crash> / v2!" }] },
    };
    expect(logFileName(odd, 0)).toBe("battle-open-field-seed-4-se-or-crash-v2-log.txt");
  });
});
