/** Playback at normal speed shows this many ticks per second. */
export const TICKS_PER_SECOND = 24;

/** A tick as the time on a clock. */
export function clockText(tick: number): string {
  const seconds = Math.floor(tick / TICKS_PER_SECOND);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** How long playback goes on past the end of a recording, for the winner to be shown: five seconds. */
const PAST_END_TICKS = 5 * TICKS_PER_SECOND;

/** The speeds a recording can be watched at, as multiples of normal speed. */
export const SPEEDS = [0.5, 1, 2, 4, 8];

/** The moving "now" of a recording being watched. */
export interface Playback {
  /** The moment being shown, in ticks; fractional between ticks. */
  readonly time: number;
  readonly playing: boolean;
  /** How fast it plays, as a multiple of normal speed. */
  readonly speed: number;
  /**
   * How far past the end it is, in ticks at normal speed whatever the speed: only for a while once the recording
   * has played to its end, and otherwise null. Going anywhere puts an end to it, and `time` stays at the last tick.
   */
  readonly pastEnd: number | null;
  /** Cut short the while past the end. */
  skipPastEnd(): void;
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
   * when this is what brought the while past the end to its close.
   */
  advance(milliseconds: number): boolean;
}

export function createPlayback(lastTick: number): Playback {
  let time = 0;
  let playing = false;
  let speed = 1;
  let pastEnd: number | null = null;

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
    get pastEnd() {
      return pastEnd;
    },
    skipPastEnd() {
      pastEnd = null;
    },
    setSpeed(next) {
      speed = next;
    },
    play() {
      if (time >= lastTick) time = 0;
      pastEnd = null;
      playing = true;
    },
    pause() {
      playing = false;
    },
    seek(tick) {
      time = Math.max(0, Math.min(lastTick, tick));
      pastEnd = null;
      playing = false;
    },
    step(ticks) {
      this.seek(Math.floor(time) + ticks);
    },
    advance(milliseconds) {
      const ticks = (milliseconds / 1000) * TICKS_PER_SECOND;
      if (pastEnd !== null) {
        pastEnd += ticks;
        if (pastEnd < PAST_END_TICKS) return false;
        pastEnd = null;
        return true;
      }
      if (!playing) return false;
      time += ticks * speed;
      if (time < lastTick) return false;
      time = lastTick;
      playing = false;
      pastEnd = 0;
      return false;
    },
  };
}
