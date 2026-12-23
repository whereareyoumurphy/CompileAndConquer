import { describe, expect, it } from "vitest";
import { createPlayback, SPEEDS } from "./playback.ts";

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

  it("plays at half speed up to eight times speed, and at normal speed until told otherwise", () => {
    expect(SPEEDS).toEqual([0.5, 1, 2, 4, 8]);
    const playback = createPlayback(3000);
    expect(playback.speed).toBe(1);
    playback.play();
    playback.setSpeed(8);
    playback.advance(1000);
    expect(playback.time).toBe(240);
    playback.setSpeed(0.5);
    playback.advance(1000);
    expect(playback.time).toBe(255);
    expect(playback.speed).toBe(0.5);
  });

  it("steps one tick on or back to a whole tick, and holds there paused", () => {
    const playback = createPlayback(300);
    playback.play();
    playback.advance(350);
    expect(playback.time).toBe(10.5);
    playback.step(1);
    expect(playback.time).toBe(11);
    expect(playback.playing).toBe(false);
    playback.step(1);
    expect(playback.time).toBe(12);
    playback.step(-1);
    expect(playback.time).toBe(11);
    // From part-way through a tick, a step back goes to the tick before the one under way.
    playback.play();
    playback.advance(50);
    expect(playback.time).toBe(12.5);
    playback.step(-1);
    expect(playback.time).toBe(11);
  });

  it("steps no further than the ends of the recording", () => {
    const playback = createPlayback(2);
    playback.step(-1);
    expect(playback.time).toBe(0);
    playback.seek(2);
    playback.step(1);
    expect(playback.time).toBe(2);
  });

  it("says when it has played to the end, once, and not when the end is reached any other way", () => {
    const playback = createPlayback(45);
    playback.play();
    expect(playback.advance(1000)).toBe(false);
    expect(playback.advance(1000)).toBe(true);
    expect(playback.advance(1000)).toBe(false);
    // Taken to the end by hand, there was nothing left to play.
    playback.seek(45);
    expect(playback.advance(1000)).toBe(false);
    playback.seek(44);
    playback.step(1);
    expect(playback.advance(1000)).toBe(false);
  });
});
