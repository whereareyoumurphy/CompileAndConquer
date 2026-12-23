/** Playback at normal speed shows this many ticks per second. */
export const TICKS_PER_SECOND = 30;

/** The moving "now" of a recording being watched. */
export interface Playback {
  /** The moment being shown, in ticks; fractional between ticks. */
  readonly time: number;
  readonly playing: boolean;
  /** Start playing; from the beginning if the recording has already finished. */
  play(): void;
  pause(): void;
  /** Jump to a tick, no further than either end of the recording, and hold there paused. */
  seek(tick: number): void;
  /** Tell the playback that real time has passed. Does nothing while paused. */
  advance(milliseconds: number): void;
}

export function createPlayback(lastTick: number): Playback {
  let time = 0;
  let playing = false;

  return {
    get time() {
      return time;
    },
    get playing() {
      return playing;
    },
    play() {
      if (time >= lastTick) time = 0;
      playing = true;
    },
    pause() {
      playing = false;
    },
    seek(tick) {
      time = Math.max(0, Math.min(lastTick, tick));
      playing = false;
    },
    advance(milliseconds) {
      if (!playing) return;
      time += (milliseconds / 1000) * TICKS_PER_SECOND;
      if (time >= lastTick) {
        time = lastTick;
        playing = false;
      }
    },
  };
}
