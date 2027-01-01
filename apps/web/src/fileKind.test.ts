import { loadSandbox, openField, runBattle, writeRecording } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { createArmoury } from "./armoury.ts";
import { openRecording, packRecording } from "./recordingFile.ts";
import { openRobotFile } from "./robotFile.ts";
import { createMemoryStorage } from "./robotStorage.ts";
import { walkers } from "./walkers.ts";

const battle = runBattle({ arena: openField, robots: walkers, seed: 4, timeLimit: 60 }, await loadSandbox());
const armoury = createArmoury(createMemoryStorage());
await armoury.create("Hunter");
const robots = await armoury.exportAll();

describe("a file opened with the wrong button", () => {
  const recording = { ok: false, problem: "This is a recording, not a robot file. Open it with Load recording." };

  it("is pointed to the right one: a recording under Import, compressed or not", async () => {
    expect(await openRobotFile(await packRecording(battle))).toEqual(recording);
    expect(await openRobotFile(new Blob([writeRecording(battle)]))).toEqual(recording);
  });

  it("is pointed to the right one even when the recording is over a robot file's limit", async () => {
    expect(await openRobotFile(new Blob([writeRecording(battle), " ".repeat(11 * 1024 * 1024)]))).toEqual(recording);
  });

  it("is pointed to the button by the name it has where the file was chosen", async () => {
    expect(await openRobotFile(await packRecording(battle), "Open recording")).toEqual({
      ok: false,
      problem: "This is a recording, not a robot file. Open it with Open recording.",
    });
  });

  it("is pointed to the right one: a robot file under Load recording", async () => {
    expect(await openRecording(new Blob([robots]))).toEqual({
      ok: false,
      problem: "This is a robot file, not a recording. Bring it in with Import.",
    });
  });
});

describe("a robot file", () => {
  it("is opened whatever it is called, up to 10 MB, and refused over that", async () => {
    const full = robots.padEnd(10 * 1024 * 1024);
    expect(await openRobotFile(new File([full], "holiday.txt"))).toEqual({ ok: true, text: full });
    expect(await openRobotFile(new Blob([full, " "]))).toEqual({
      ok: false,
      problem: "This file is too large to import. A robot file can be up to 10 MB.",
    });
  });
});
