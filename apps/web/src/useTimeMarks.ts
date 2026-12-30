import { useEffect, type RefObject } from "react";
import { entriesReached } from "./logView.ts";
import type { Playback } from "./playback.ts";
import styles from "./Playground.module.css";

/**
 * Keeps a list of timed rows in step with playback: rows not yet reached are dimmed and the
 * latest is highlighted and kept in sight. The rows are all on the page from the start, and
 * only those whose state changed are touched, so this is cheap enough to do on every animation frame.
 */
export function useTimeMarks(
  list: RefObject<HTMLElement | null>,
  items: readonly { tick: number }[],
  playback: Playback,
): void {
  useEffect(() => {
    let marked: { rows: HTMLCollection | null; reached: number } = { rows: null, reached: -1 };
    const mark = () => {
      // Out of sight, nothing can be scrolled to: the marks catch up once the list is back on show.
      if (!list.current || list.current.clientHeight === 0) return;
      const rows = list.current.children;
      const reached = entriesReached(items, playback.time);
      if (rows === marked.rows && reached === marked.reached) return;
      // Unless another list has taken this one's place, only the rows between the old mark and the new.
      const from = rows === marked.rows ? Math.min(reached, marked.reached) - 1 : 0;
      const to = rows === marked.rows ? Math.max(reached, marked.reached) : rows.length;
      for (let i = Math.max(0, from); i < to && i < rows.length; i++) {
        rows[i]!.classList.toggle(styles.future!, i >= reached);
        rows[i]!.classList.toggle(styles.latest!, i === reached - 1);
      }
      if (reached > 0) rows[reached - 1]?.scrollIntoView({ block: "nearest" });
      else list.current.scrollTop = 0;
      marked = { rows, reached };
    };
    let request = requestAnimationFrame(function loop() {
      mark();
      request = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(request);
  }, [list, items, playback]);
}
