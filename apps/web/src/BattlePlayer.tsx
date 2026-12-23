import type { Recording } from "@battle-arena/engine";
import { useEffect, useMemo, useRef, useState } from "react";
import styles from "./BattleScreen.module.css";
import { createBattleView, ROBOT_COLOURS } from "./battleView.ts";
import { download } from "./download.ts";
import { entriesReached, entryText } from "./logView.ts";
import { createPlayback, TICKS_PER_SECOND } from "./playback.ts";
import { logFileName, logText } from "./recordingFile.ts";

function clockText(time: number, lastTick: number): string {
  const seconds = Math.floor(time / TICKS_PER_SECOND);
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return `tick ${Math.floor(time)} / ${lastTick} · ${clock}`;
}

/** Plays a recording back: the canvas, the selected robot's log, the play and pause button and the clock. */
export function BattlePlayer({ recording, children }: { recording: Recording; children?: React.ReactNode }) {
  const lastTick = recording.frames.length - 1;
  const playback = useMemo(() => createPlayback(lastTick), [recording, lastTick]);

  // React only knows whether the battle is playing, for the button. The moving picture
  // and the clock are drawn straight to the page on every animation frame.
  const [playing, setPlaying] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const clockRef = useRef<HTMLSpanElement>(null);

  // The robot whose log is shown. Its entries are all on the page from the start; how far
  // playback has got through them is marked on every animation frame, like the clock.
  const [selected, setSelected] = useState(0);
  // A recording can come without a robot's private part, and so without its log.
  const privatePart = recording.private[selected] ?? null;
  const log = privatePart?.log ?? [];
  const logRef = useRef<HTMLOListElement>(null);
  const shown = useRef({ log, reached: -1 });
  shown.current.log = log;

  useEffect(() => {
    const view = createBattleView(canvasRef.current!);
    playback.play();
    let marked: { rows: HTMLCollection | null; reached: number } = { rows: null, reached: -1 };
    const markReached = () => {
      const rows = logRef.current?.children ?? null;
      const reached = entriesReached(shown.current.log, playback.time);
      // Only the rows whose state changed are touched, unless another robot's log has taken the list's place.
      const from = rows === marked.rows ? Math.min(reached, marked.reached) - 1 : 0;
      const to = rows === marked.rows ? Math.max(reached, marked.reached) : (rows?.length ?? 0);
      if (!rows || (rows === marked.rows && reached === marked.reached)) return;
      for (let i = Math.max(0, from); i < to && i < rows.length; i++) {
        rows[i]!.classList.toggle(styles.future!, i >= reached);
        rows[i]!.classList.toggle(styles.latest!, i === reached - 1);
      }
      if (reached > 0) rows[reached - 1]?.scrollIntoView({ block: "nearest" });
      else logRef.current!.scrollTop = 0;
      marked = { rows, reached };
    };
    let previous = performance.now();
    let request = requestAnimationFrame(function loop(now) {
      // A tab left in the background must not leap ahead when it comes back.
      playback.advance(Math.min(100, now - previous));
      previous = now;
      view.draw(recording, playback.time);
      clockRef.current!.textContent = clockText(playback.time, lastTick);
      markReached();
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
      <aside className={styles.panel}>
        <div className={styles.tabs} role="tablist" aria-label="Robot">
          {recording.header.robots.map((robot, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={i === selected}
              className={i === selected ? styles.selectedTab : styles.tab}
              style={{ "--robot": ROBOT_COLOURS[i % ROBOT_COLOURS.length] } as React.CSSProperties}
              onClick={() => setSelected(i)}
            >
              {robot.name}
            </button>
          ))}
        </div>
        <div className={styles.logHead}>
          <span>Log · click an entry to jump to its tick</span>
          <button
            type="button"
            className={styles.smallButton}
            disabled={!privatePart}
            onClick={() => download(logFileName(recording, selected), logText(log), "text/plain")}
          >
            Download log
          </button>
        </div>
        {log.length === 0 ? (
          <p className={styles.logEmpty}>
            {privatePart ? "Nothing was logged in this battle." : "This recording does not include this robot's log."}
          </p>
        ) : (
          // A fresh list for each robot, so marks made on one log never carry over to another.
          <ol key={selected} ref={logRef} className={styles.log}>
            {log.map((entry, i) => (
              <li
                key={i}
                className={`${"note" in entry ? styles.gameNote : styles.entry} ${styles.future}`}
                onClick={() => playback.seek(entry.tick)}
              >
                <span className={styles.entryTick}>{entry.tick}</span>
                <span className={styles.entryText}>
                  {"note" in entry ? "⚠ " : ""}
                  {entryText(entry)}
                </span>
                {entry.line !== null && <span className={styles.entryLine}>line {entry.line}</span>}
              </li>
            ))}
          </ol>
        )}
      </aside>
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
