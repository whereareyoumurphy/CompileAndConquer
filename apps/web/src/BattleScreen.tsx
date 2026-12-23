import { openField, runBattle } from "@battle-arena/engine";
import { useEffect, useMemo, useRef, useState } from "react";
import styles from "./BattleScreen.module.css";
import { createBattleView } from "./battleView.ts";
import { createPlayback, TICKS_PER_SECOND } from "./playback.ts";
import { walkers } from "./walkers.ts";

const TIME_LIMIT = 5400;

function clockText(time: number, lastTick: number): string {
  const seconds = Math.floor(time / TICKS_PER_SECOND);
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return `tick ${Math.floor(time)} / ${lastTick} · ${clock}`;
}

export function BattleScreen() {
  const [seed, setSeed] = useState(1);
  const recording = useMemo(
    () => runBattle({ arena: openField, robots: walkers(), seed, timeLimit: TIME_LIMIT }),
    [seed],
  );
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
    <main className={styles.screen}>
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
        <button type="button" className={styles.button} onClick={() => setSeed((s) => s + 1)}>
          New battle
        </button>
        <span className={styles.seed}>seed {seed}</span>
        <span ref={clockRef} className={styles.clock} />
      </div>
    </main>
  );
}
