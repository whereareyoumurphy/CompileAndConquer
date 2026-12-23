import type { Recording } from "@battle-arena/engine";
import { useEffect, useMemo, useRef, useState } from "react";
import styles from "./BattleScreen.module.css";
import { createBattleView } from "./battleView.ts";
import { createPlayback, TICKS_PER_SECOND } from "./playback.ts";

function clockText(time: number, lastTick: number): string {
  const seconds = Math.floor(time / TICKS_PER_SECOND);
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return `tick ${Math.floor(time)} / ${lastTick} · ${clock}`;
}

/** Plays a recording back: the canvas, the play and pause button and the clock. */
export function BattlePlayer({ recording, children }: { recording: Recording; children?: React.ReactNode }) {
  const lastTick = recording.frames.length - 1;
  const playback = useMemo(() => createPlayback(lastTick), [recording, lastTick]);

  // React only knows whether the battle is playing, for the button. The moving picture
  // and the clock are drawn straight to the page on every animation frame.
  const [playing, setPlaying] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const clockRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const view = createBattleView(canvasRef.current!);
    playback.play();
    let previous = performance.now();
    let request = requestAnimationFrame(function loop(now) {
      // A tab left in the background must not leap ahead when it comes back.
      playback.advance(Math.min(100, now - previous));
      previous = now;
      view.draw(recording, playback.time);
      clockRef.current!.textContent = clockText(playback.time, lastTick);
      setPlaying(playback.playing);
      request = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(request);
  }, [recording, playback, lastTick]);

  return (
    <>
      <div className={styles.stage}>
        <canvas ref={canvasRef} className={styles.canvas} />
      </div>
      <div className={styles.controls}>
        <button
          type="button"
          className={styles.play}
          aria-label={playing ? "Pause" : "Play"}
          onClick={() => (playback.playing ? playback.pause() : playback.play())}
        >
          {playing ? "❚❚" : "▶"}
        </button>
        {children}
        <span ref={clockRef} className={styles.clock} />
      </div>
    </>
  );
}
