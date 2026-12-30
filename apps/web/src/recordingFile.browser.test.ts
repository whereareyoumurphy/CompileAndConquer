import { openField, writeRecording } from "@compile-and-conquer/engine";
import { describe, expect, it } from "vitest";
import { computeBattle } from "./computeBattle.ts";
import { openRecording, packRecording } from "./recordingFile.ts";
import { walkers } from "./walkers.ts";

/** A battle as it stood in memory, computed as the app computes it. */
const original = await computeBattle({ arena: openField, robots: walkers, seed: 4, timeLimit: 600 }, () => {})
  .recording;

describe("a saved recording", () => {
  it("is gzipped, and matches the computed battle exactly when opened", async () => {
    const file = await packRecording(original);
    // The two bytes every gzip file starts with.
    expect([...new Uint8Array(await file.slice(0, 2).arrayBuffer())]).toEqual([0x1f, 0x8b]);
    expect(await openRecording(file)).toEqual({ ok: true, recording: original });
  });

  it("opens when it is not compressed too, whatever either file is called", async () => {
    const unpacked = new File([writeRecording(original)], "battle.json.gz");
    const packed = new File([await packRecording(original)], "holiday.txt");
    expect(await openRecording(unpacked)).toEqual({ ok: true, recording: original });
    expect(await openRecording(packed)).toEqual({ ok: true, recording: original });
  });
});

describe("a file that cannot be opened", () => {
  const gzip = (parts: BlobPart[]) =>
    new Response(new Blob(parts).stream().pipeThrough(new CompressionStream("gzip"))).blob();
  const megabyte = " ".repeat(1024 * 1024);

  it("is refused as damaged when its compression is cut short", async () => {
    const file = await packRecording(original);
    expect(await openRecording(file.slice(0, file.size / 2))).toEqual({
      ok: false,
      problem: "This recording is damaged or incomplete, and cannot be played.",
    });
  });

  it("is refused for what is in it, once unpacked, when that is no recording this game plays", async () => {
    expect(await openRecording(await gzip(["tick,x,y"]))).toEqual({
      ok: false,
      problem: "This file is not a recording: it is not JSON.",
    });
    expect(await openRecording(await gzip(['{"header":{"formatVersion":1}}']))).toEqual({
      ok: false,
      problem: "This recording was made under the first version's rules, and this game can no longer play it.",
    });
  });

  it("is refused as too large when it comes to more than 200 MB, compressed or not", async () => {
    const tooLarge = { ok: false, problem: "This recording is too large to open." };
    const full = Array.from({ length: 200 }, () => megabyte);
    const packed = await gzip([...full, " "]);
    expect(packed.size).toBeLessThan(1024 * 1024);
    expect(await openRecording(packed)).toEqual(tooLarge);
    expect(await openRecording(new Blob([...full, " "]))).toEqual(tooLarge);
    // At 200 MB exactly it is unpacked and read: this one is only spaces.
    expect(await openRecording(await gzip(full))).toEqual({
      ok: false,
      problem: "This file is not a recording: it is not JSON.",
    });
  });
});
