import { useEffect, type RefObject } from "react";
import { entriesReached } from "./logView.ts";
import type { Playback } from "./playback.ts";
import styles from "./Playground.module.css";

/** Where each key goes from a row, in a list with this last row. */
const MOVES: Record<string, (row: number, last: number) => number> = {
  ArrowUp: (row) => Math.max(0, row - 1),
  ArrowDown: (row, last) => Math.min(last, row + 1),
  Home: () => 0,
  End: (_row, last) => last,
};

/** The part of a row the keyboard goes to, and the only one that can have the focus. */
const tickOf = (row: Element) => row.querySelector<HTMLElement>(`.${styles.entryTick}`)!;

/**
 * Keeps a list of timed rows in step with playback, and makes it one tab stop. Rows not yet reached are dimmed and
 * the latest is highlighted and kept in sight. Tab goes to the latest, or to the first if none is reached, and the
 * arrow keys, Home and End go from row to row. While the keyboard is on a row, that row is the tab stop and playback
 * does not scroll the list. The rows are all on the page from the start, and only those whose state changed are
 * touched, so this is cheap enough to do on every animation frame.
 */
export function useTimedList(
  list: RefObject<HTMLElement | null>,
  items: readonly { tick: number }[],
  playback: Playback,
): void {
  useEffect(() => {
    // With nothing in it, a list may not be on the page. One that is there stays for as long as its items do.
    const element = list.current;
    if (!element) return;
    const rows = element.children;
    let marked = -1;
    let stop: HTMLElement | null = null;

    /** The tick the keyboard is on, if it is on one. */
    const heldTick = () => {
      const active = document.activeElement;
      return active !== element && element.contains(active) ? (active as HTMLElement) : null;
    };

    const moveStop = (next: HTMLElement | null) => {
      if (next === stop) return;
      if (stop) stop.tabIndex = -1;
      if (next) next.tabIndex = 0;
      stop = next;
    };

    const mark = () => {
      // Out of sight, nothing can be scrolled to: the marks catch up once the list is back on show.
      if (element.clientHeight === 0) return;
      const reached = entriesReached(items, playback.time);
      const held = heldTick();
      const landing = rows[Math.max(0, reached - 1)];
      moveStop(held ?? (landing ? tickOf(landing) : null));
      if (reached === marked) return;
      // The first time all the rows are marked, and then only those between the old mark and the new.
      const from = marked < 0 ? 0 : Math.min(reached, marked) - 1;
      const to = marked < 0 ? rows.length : Math.max(reached, marked);
      for (let i = Math.max(0, from); i < to && i < rows.length; i++) {
        rows[i]!.classList.toggle(styles.future!, i >= reached);
        rows[i]!.classList.toggle(styles.latest!, i === reached - 1);
      }
      marked = reached;
      if (held) return;
      if (reached > 0) rows[reached - 1]?.scrollIntoView({ block: "nearest" });
      else element.scrollTop = 0;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const move = MOVES[event.key];
      if (!move || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
      const held = heldTick();
      if (!held) return;
      const row = Array.from(rows).indexOf(held.parentElement!);
      // Nor does the key scroll anything, even where there is no further to go.
      event.preventDefault();
      const next = rows[move(row, rows.length - 1)]!;
      tickOf(next).focus({ preventScroll: true });
      next.scrollIntoView({ block: "nearest" });
    };

    element.addEventListener("keydown", onKeyDown);
    // At once, not on the next frame: Tab may be pressed again before it.
    element.addEventListener("focusin", mark);
    element.addEventListener("focusout", mark);
    let request = requestAnimationFrame(function loop() {
      mark();
      request = requestAnimationFrame(loop);
    });
    return () => {
      cancelAnimationFrame(request);
      element.removeEventListener("keydown", onKeyDown);
      element.removeEventListener("focusin", mark);
      element.removeEventListener("focusout", mark);
      // Another recording's rows can take the place of these in the same list.
      moveStop(null);
    };
  }, [list, items, playback]);
}
