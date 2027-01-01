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

/** The row a key goes to from this one, or null if the key does not go from row to row. */
export function rowAfterKey(event: KeyboardEvent, row: number, last: number): number | null {
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return null;
  return MOVES[event.key]?.(row, last) ?? null;
}

/** The part of a row the keyboard goes to, and the only one that can have the focus. */
export const tickOf = (row: Element) => row.querySelector<HTMLElement>(`.${styles.entryTick}`)!;

/**
 * Keeps a list of timed rows in step with playback, and makes it one tab stop. Rows not yet reached are dimmed and
 * the latest is highlighted and kept in sight. Tab goes to the latest, or to the first if none is reached, and the
 * arrow keys, Home and End go from row to row. A row with the focus is the tab stop, and while the keyboard is on
 * one, playback does not scroll the list. The rows are all on the page from the start, and only those whose state
 * changed are touched, so this is cheap enough to do on every animation frame.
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
    /** Whether the keyboard has held the list where it is since the latest row was last brought into sight. */
    let wasHeld = false;
    let stop: HTMLElement | null = null;
    /** The tick with the focus, and whether it was the keyboard that went to it. */
    let focused: HTMLElement | null = null;
    let byKeyboard = false;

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

    /** Takes in where the focus is, and puts the tab stop where it belongs. */
    const followFocus = () => {
      const tick = heldTick();
      // The same tick has the focus again when the player comes back to the window.
      if (tick !== focused) {
        focused = tick;
        // Asked only now: a browser can show the focus a click gave as soon as any key is pressed.
        byKeyboard = tick?.matches(":focus-visible") ?? false;
      }
      const latest = rows[Math.max(0, entriesReached(items, playback.time) - 1)];
      moveStop(tick ?? (latest ? tickOf(latest) : null));
    };

    const mark = () => {
      // Out of sight, nothing can be scrolled to: the marks catch up once the list is back on show.
      if (element.clientHeight === 0) return;
      // In case a browser does not tell of a focus lost because the list was hidden.
      followFocus();
      const reached = entriesReached(items, playback.time);
      const moved = reached !== marked;
      if (moved) {
        // The first time all the rows are marked, and then only those between the old mark and the new.
        const from = marked < 0 ? 0 : Math.min(reached, marked) - 1;
        const to = marked < 0 ? rows.length : Math.max(reached, marked);
        for (let i = Math.max(0, from); i < to && i < rows.length; i++) {
          rows[i]!.classList.toggle(styles.future!, i >= reached);
          rows[i]!.classList.toggle(styles.latest!, i === reached - 1);
        }
        marked = reached;
      }
      // A click gives a tick the focus too, but only the keyboard holds the list where it is.
      if (byKeyboard) {
        wasHeld = true;
        return;
      }
      // Once the keyboard has left the list, the latest row comes back into sight. Not when it was the mouse that
      // took the focus to another part of the list: the rows would move under it.
      if (!moved && !(wasHeld && !element.contains(document.activeElement))) return;
      wasHeld = false;
      if (reached > 0) rows[reached - 1]?.scrollIntoView({ block: "nearest" });
      else element.scrollTop = 0;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const held = heldTick();
      if (!held) return;
      const to = rowAfterKey(event, Array.from(rows).indexOf(held.closest("li")!), rows.length - 1);
      if (to === null) return;
      // Nor does the key scroll anything, even where there is no further to go.
      event.preventDefault();
      const next = rows[to]!;
      tickOf(next).focus({ preventScroll: true });
      byKeyboard = true;
      next.scrollIntoView({ block: "nearest" });
    };

    element.addEventListener("keydown", onKeyDown);
    // At once, not on the next frame: Tab may be pressed again before it.
    element.addEventListener("focusin", followFocus);
    element.addEventListener("focusout", followFocus);
    let request = requestAnimationFrame(function loop() {
      mark();
      request = requestAnimationFrame(loop);
    });
    return () => {
      cancelAnimationFrame(request);
      element.removeEventListener("keydown", onKeyDown);
      element.removeEventListener("focusin", followFocus);
      element.removeEventListener("focusout", followFocus);
      // Another recording's rows can take the place of these in the same list.
      moveStop(null);
    };
  }, [list, items, playback]);
}
