import { describe, expect, it } from "vitest";
import { createPlayback, SPEEDS, type Playback } from "./playback.ts";

describe("playback", () => {
  it("starts paused at the beginning", () => {
    const playback = createPlayback(300);
    expect(playback.playing).toBe(false);
    expect(playback.time).toBe(0);
  });

  it("shows 24 ticks for every second that passes while playing", () => {
    const playback = createPlayback(300);
    playback.play();
    playback.advance(1000);
    expect(playback.time).toBe(24);
    playback.advance(125);
    expect(playback.time).toBe(27);
  });

  it("stands still while paused, and carries on from the same moment", () => {
    const playback = createPlayback(300);
    playback.play();
    playback.advance(2000);
    playback.pause();
    playback.advance(5000);
    expect(playback.time).toBe(48);
    playback.play();
    playback.advance(1000);
    expect(playback.time).toBe(72);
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
    expect(playback.time).toBe(144);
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
    expect(playback.time).toBe(192);
    playback.setSpeed(0.5);
    playback.advance(1000);
    expect(playback.time).toBe(204);
    expect(playback.speed).toBe(0.5);
  });

  it("steps one tick on or back to a whole tick, and holds there paused", () => {
    const playback = createPlayback(300);
    playback.play();
    playback.advance(437.5);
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
    playback.advance(62.5);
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

  describe("past the end", () => {
    /** Played to the end of a recording of 45 ticks, a moment ago. */
    const ended = (speed = 1) => {
      const playback = createPlayback(45);
      playback.setSpeed(speed);
      playback.play();
      while (playback.pastEnd === null) playback.advance(100);
      return playback;
    };

    it("goes on for five seconds once the recording has played, at any speed, and says when they are over", () => {
      for (const speed of SPEEDS) {
        const playback = ended(speed);
        expect(playback.pastEnd).toBe(0);
        expect(playback.advance(2500)).toBe(false);
        expect(playback.pastEnd).toBe(60);
        expect(playback.time).toBe(45);
        expect(playback.playing).toBe(false);
        expect(playback.advance(2500)).toBe(true);
        expect(playback.pastEnd).toBeNull();
        expect(playback.advance(1000)).toBe(false);
      }
    });

    it("is not gone into when the end is come to by hand", () => {
      const playback = createPlayback(45);
      playback.seek(45);
      expect(playback.advance(1000)).toBe(false);
      expect(playback.pastEnd).toBeNull();
      playback.seek(44);
      playback.step(1);
      expect(playback.advance(1000)).toBe(false);
      expect(playback.pastEnd).toBeNull();
    });

    it("can be cut short, staying at the last tick", () => {
      const playback = ended();
      playback.skipPastEnd();
      expect(playback.pastEnd).toBeNull();
      expect(playback.time).toBe(45);
      expect(playback.advance(6000)).toBe(false);
    });

    it("is cancelled by going anywhere, and comes again when the end is played to again", () => {
      for (const go of [
        (playback: Playback) => playback.seek(40),
        (playback: Playback) => playback.step(-1),
        (playback: Playback) => playback.play(),
      ]) {
        const playback = ended();
        playback.advance(1000);
        go(playback);
        expect(playback.pastEnd).toBeNull();
        expect(playback.time).toBeLessThan(45);
        playback.play();
        expect(playback.advance(2000)).toBe(false);
        expect(playback.pastEnd).toBe(0);
      }
    });
  });
});
