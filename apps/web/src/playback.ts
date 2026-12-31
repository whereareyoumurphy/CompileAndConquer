/** Playback at normal speed shows this many ticks per second. */
export const TICKS_PER_SECOND = 24;

/** The speeds a recording can be watched at, as multiples of normal speed. */
export const SPEEDS = [0.5, 1, 2, 4, 8];

/** The moving "now" of a recording being watched. */
export interface Playback {
  /** The moment being shown, in ticks; fractional between ticks. */
  readonly time: number;
  readonly playing: boolean;
  /** How fast it plays, as a multiple of normal speed. */
  readonly speed: number;
  setSpeed(speed: number): void;
  /** Start playing; from the beginning if the recording has already finished. */
  play(): void;
  pause(): void;
  /** Jump to a tick, no further than either end of the recording, and hold there paused. */
  seek(tick: number): void;
  /** Move on (1) or back (-1) by one tick, to a whole tick, and hold there paused. */
  step(ticks: 1 | -1): void;
  /**
   * Tell the playback that real time has passed. Does nothing while paused. Answers true
   * when this is what played the recording to its end.
   */
  advance(milliseconds: number): boolean;
}

export function createPlayback(lastTick: number): Playback {
  let time = 0;
  let playing = false;
  let speed = 1;

  return {
    get time() {
      return time;
    },
    get playing() {
      return playing;
    },
    get speed() {
      return speed;
    },
    setSpeed(next) {
      speed = next;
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
    step(ticks) {
      this.seek(Math.floor(time) + ticks);
    },
    advance(milliseconds) {
      if (!playing) return false;
      time += (milliseconds / 1000) * TICKS_PER_SECOND * speed;
      if (time < lastTick) return false;
      time = lastTick;
      playing = false;
      return true;
    },
  };
}
