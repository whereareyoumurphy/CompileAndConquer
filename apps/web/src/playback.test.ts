import { describe, expect, it } from "vitest";
import { createPlayback } from "./playback.ts";

describe("playback", () => {
  it("starts paused at the beginning", () => {
    const playback = createPlayback(300);
    expect(playback.playing).toBe(false);
    expect(playback.time).toBe(0);
  });

  it("shows 30 ticks for every second that passes while playing", () => {
    const playback = createPlayback(300);
    playback.play();
    playback.advance(1000);
    expect(playback.time).toBe(30);
    playback.advance(50);
    expect(playback.time).toBe(31.5);
  });

  it("stands still while paused, and carries on from the same moment", () => {
    const playback = createPlayback(300);
    playback.play();
    playback.advance(2000);
    playback.pause();
    playback.advance(5000);
    expect(playback.time).toBe(60);
    playback.play();
    playback.advance(1000);
    expect(playback.time).toBe(90);
  });

  it("stops at the last tick and pauses itself", () => {
    const playback = createPlayback(45);
    playback.play();
    playback.advance(1000);
    playback.advance(1000);
    expect(playback.time).toBe(45);
    expect(playback.playing).toBe(false);
  });

  it("starts again from the beginning when played at the end", () => {
    const playback = createPlayback(45);
    playback.play();
    playback.advance(5000);
    playback.play();
    expect(playback.time).toBe(0);
    expect(playback.playing).toBe(true);
  });

  it("jumps to a tick and holds there, paused", () => {
    const playback = createPlayback(300);
    playback.play();
    playback.advance(1000);
    playback.seek(120);
    expect(playback.time).toBe(120);
    expect(playback.playing).toBe(false);
    playback.advance(1000);
    expect(playback.time).toBe(120);
    // Playing carries on from there.
    playback.play();
    playback.advance(1000);
    expect(playback.time).toBe(150);
  });

  it("jumps no further than the ends of the recording", () => {
    const playback = createPlayback(300);
    playback.seek(999);
    expect(playback.time).toBe(300);
    playback.seek(-5);
    expect(playback.time).toBe(0);
  });
});
