import type { Recording } from "@compile-and-conquer/engine";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createBattleView, type BattleView, type Picked, type ViewOptions } from "./battleView.ts";
import type { Playback } from "./playback.ts";
import { saidBy, type Said } from "./winnerMoment.ts";

/** Whether a key is pressed for itself: not to change another, and not for one of the browser's own shortcuts. */
const isPlainKey = ({ key, ctrlKey, altKey, metaKey }: KeyboardEvent) =>
  !ctrlKey && !altKey && !metaKey && !/^(Shift|Control|Alt|AltGraph|Meta|CapsLock|F\d+)$/.test(key);

/**
 * What each battle begun was left like, beside what its playback knows: whether the result was open. The layout for a
 * computer and the one for a phone each have a player, and either goes on from where the other left off.
 */
const leftWith = new WeakMap<Playback, { resultShown: boolean }>();

interface Watching {
  recording: Recording;
  playback: Playback;
  /** Whether the battle is in sight. It starts to play when it is first seen. */
  inSight: boolean;
  /** What is drawn, and so what a click is on. */
  shown: ViewOptions;
  /** The element the battle is drawn in, which it fills. */
  arena: RefObject<HTMLElement | null>;
  /** Where a click that skips the winner moment does nothing more: the arena with what is over it, and Play, which was Pause until a moment ago. */
  skipOnly: readonly RefObject<HTMLElement | null>[];
  /** Called on every animation frame, to put straight on the page what moves too often for React. */
  onFrame: () => void;
}

/**
 * Plays a recording back in an element of the page: draws it on every animation frame, and when playback ends has
 * the winner shown for a while, and then the result. What is round the arena is up to the caller, on a computer or a phone.
 */
export function usePlayer({ recording, playback, inSight, shown, arena, skipOnly, onFrame }: Watching) {
  const lastTick = recording.frames.length - 1;

  // React knows which tick is showing and whether the battle is playing. The moving picture is
  // drawn, and `onFrame` called, on every animation frame.
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [speed, setSpeed] = useState(playback.speed);
  /** How much the winner moment has said, if it is on. */
  const [said, setSaid] = useState<Said>("nothing");
  // The result is shown once the winner moment is over, or when asked for, until it is closed or the end is no longer what is showing.
  const [resultShown, setResultShown] = useState(() => leftWith.get(playback)?.resultShown ?? false);
  const viewRef = useRef<BattleView | null>(null);
  // Without 3D there is no picture, but the battle can still be followed by everything round it.
  const [undrawable, setUndrawable] = useState(false);

  // What the drawing loop and the listeners read afresh each time.
  const latest = useRef({ shown, onFrame, skipOnly });
  useLayoutEffect(() => {
    latest.current = { shown, onFrame, skipOnly };
  });

  // One view serves every recording: a browser is slow to set up drawing in 3D. This comes before the loop that draws with it.
  useEffect(() => {
    let made: BattleView;
    try {
      made = createBattleView(arena.current!);
    } catch (error) {
      console.error("The battle cannot be drawn.", error);
      // oxlint-disable-next-line react/set-state-in-effect
      setUndrawable(true);
      return;
    }
    viewRef.current = made;
    return () => {
      viewRef.current = null;
      made.dispose();
    };
  }, [arena]);

  useEffect(() => {
    // Only the first time it is seen: after that it waits wherever it was left, the very beginning included.
    if (!inSight || leftWith.has(playback)) return;
    leftWith.set(playback, { resultShown: false });
    // A log entry beside the code may have taken it somewhere already.
    if (playback.time === 0) playback.play();
  }, [playback, inSight]);

  useEffect(() => {
    playback.setSpeed(speed);
    // As it was left, and for a new recording put away before that is painted, not a frame later when the loop first runs.
    // oxlint-disable-next-line react/set-state-in-effect
    setResultShown(leftWith.get(playback)?.resultShown ?? false);
    setSaid("nothing");
    let previous = performance.now();
    let request = requestAnimationFrame(function loop(now) {
      // Already off the page, a moment before this is told to stop.
      if (!arena.current) return;
      // A tab left in the background must not leap ahead when it comes back. And the first
      // frame's time can be a moment before the clock read above: time never runs backwards.
      const over = playback.advance(Math.max(0, Math.min(100, now - previous)));
      previous = now;
      const { pastEnd } = playback;
      if (over) setResultShown(true);
      else if (playback.time < lastTick || pastEnd !== null) setResultShown(false);
      setSaid(saidBy(pastEnd));
      viewRef.current?.draw(recording, playback.time + (pastEnd ?? 0), latest.current.shown);
      latest.current.onFrame();
      setPlaying(playback.playing);
      setTime(Math.floor(playback.time));
      request = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(request);
    // The speed is passed on when it is chosen; here it only carries over to a new recording.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [recording, playback, lastTick]);
  useEffect(() => {
    const left = leftWith.get(playback);
    if (left) left.resultShown = resultShown;
  }, [playback, resultShown]);

  // Any click, tap or key skips the winner moment, before anything else on the page hears of it.
  useEffect(() => {
    const skip = () => {
      playback.skipPastEnd();
      setSaid("nothing");
      setResultShown(true);
    };
    const onClick = (event: MouseEvent) => {
      if (playback.pastEnd === null) return;
      skip();
      // On any other button it is that button's click as well.
      const on = event.target as Node;
      if (latest.current.skipOnly.some(({ current }) => current?.contains(on))) event.stopPropagation();
    };
    /** The key that skipped it, until it is let go: a button can be pressed by the letting go of Space. */
    let skippedWith: string | null = null;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.repeat) {
        skippedWith = null;
        if (playback.pastEnd === null || !isPlainKey(event)) return;
        skip();
        skippedWith = event.code;
      } else if (event.code !== skippedWith) return;
      // Held down, it goes on doing nothing else.
      event.preventDefault();
      event.stopPropagation();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === skippedWith) event.preventDefault();
      skippedWith = null;
    };
    window.addEventListener("click", onClick, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    return () => {
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
    };
  }, [playback]);

  return {
    /** The tick showing: held within this recording, whatever was showing of the one before it. */
    tick: Math.max(0, Math.min(lastTick, time)),
    playing,
    /** Plays if it is paused, and pauses if it is playing. */
    toggle: () => (playback.playing ? playback.pause() : playback.play()),
    speed,
    chooseSpeed(choice: number) {
      playback.setSpeed(choice);
      setSpeed(choice);
    },
    said,
    resultShown,
    /** Goes to the end, and shows the result at once. */
    showResult: () => {
      playback.seek(lastTick);
      setResultShown(true);
    },
    closeResult: () => setResultShown(false),
    undrawable,
    /** What is at a point of the page in the picture. */
    pick: (clientX: number, clientY: number): Picked =>
      viewRef.current?.pick(recording, playback.time, shown, clientX, clientY) ?? { robot: null, onMap: false },
  };
}
