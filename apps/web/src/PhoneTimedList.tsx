import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { entriesReached, firstShown, MOST_SHOWN } from "./logView.ts";
import styles from "./PhoneTimedList.module.css";
import { clockText } from "./playback.ts";
import { TimedRow } from "./TimedRow.tsx";
import { rowAfterKey, tickOf } from "./useTimedList.ts";

/** The least time between two changes of a list, in milliseconds. Moving it on at every tick would hold playback up. */
const LIST_PAUSE = 150;

/** A value that follows another, but changes no more often than `LIST_PAUSE` allows. It always catches up. */
function useUnhurried(value: number): number {
  const [kept, setKept] = useState(value);
  const changed = useRef(0);
  useEffect(() => {
    if (value === kept) return;
    const wait = setTimeout(
      () => {
        changed.current = performance.now();
        setKept(value);
      },
      changed.current + LIST_PAUSE - performance.now(),
    );
    return () => clearTimeout(wait);
  }, [value, kept]);
  return kept;
}

/** How a row looks and what it says. */
export interface RowLook {
  className: string | undefined;
  style?: React.CSSProperties;
  text: React.ReactNode;
}

interface RowProps<Item> {
  item: Item;
  reached: "past" | "latest" | "future";
  tabStop: boolean;
  look: (item: Item) => RowLook;
  onChoose: (tick: number) => void;
}

// As playback goes on, only the rows it reaches are made again.
const Row = memo(function Row<Item extends { tick: number }>({
  item,
  reached,
  tabStop,
  look,
  onChoose,
}: RowProps<Item>) {
  const { text, ...looks } = look(item);
  return (
    <TimedRow
      tick={item.tick}
      shownAs={clockText(item.tick)}
      reached={reached}
      tabStop={tabStop}
      {...looks}
      onChoose={() => onChoose(item.tick)}
    >
      {text}
    </TimedRow>
  );
}) as <Item extends { tick: number }>(props: RowProps<Item>) => React.ReactNode;

interface Props<Item> {
  label: string;
  className: string | undefined;
  items: readonly Item[];
  /** The tick showing. */
  tick: number;
  /** Has to stay the same from one render to the next, as does `onChoose`. */
  look: (item: Item) => RowLook;
  onChoose: (tick: number) => void;
}

/** The part of a list on the page, and how it came to be that. */
interface Shown {
  /** The first entry on the page. */
  from: number;
  /** How many entries had been reached. */
  reached: number;
  /** The entry the player had got to when they asked for more, until playback reaches another. */
  turnedFrom: number | null;
  /** The entry to bring into sight, if any, and whether the keyboard goes to it. Before the first is the very top. */
  bring: { entry: number; block: ScrollLogicalPosition; focus?: boolean } | null;
}

/** The part with the latest entry, for a list that was shown starting with `from`. */
const withLatest = (from: number, reached: number, count: number): Shown => ({
  from: firstShown(from, reached, count),
  reached,
  turnedFrom: null,
  bring: { entry: reached - 1, block: "nearest" },
});

/**
 * The log or the commentary on a phone, in step with playback. However long it is, only some of it is on the page:
 * the part with the latest entry, until the player asks for what is before or after. On a computer all of it is, and
 * `useTimedList` marks it. The rows are one tab stop, with the same keys as there, and stay as they are while the
 * keyboard is on one. Another list needs another key.
 */
export function PhoneTimedList<Item extends { tick: number }>({
  label,
  className,
  items,
  tick,
  look,
  onChoose,
}: Props<Item>) {
  const reached = useUnhurried(entriesReached(items, tick));
  const count = items.length;
  const [shown, setShown] = useState(() => withLatest(0, reached, count));
  /** The entry with the focus, and whether it was the keyboard that went to it. */
  const [focused, setFocused] = useState<{ entry: number; byKeyboard: boolean } | null>(null);
  // Playback going on brings the latest entry back, wherever the player had gone, unless the keyboard is on a row.
  if (shown.reached !== reached)
    setShown(focused?.byKeyboard ? { ...shown, reached, turnedFrom: null } : withLatest(shown.from, reached, count));
  const { from, turnedFrom, bring } = shown;
  const to = Math.min(count, from + MOST_SHOWN);
  const wanted = focused?.entry ?? turnedFrom ?? reached - 1;
  const stop = Math.max(from, Math.min(to - 1, wanted));

  const scrolled = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  /** The Earlier or Later button, while it has the focus, and whether it was the keyboard that went to it. */
  const onButton = useRef<{ button: Element; byKeyboard: boolean } | null>(null);
  /** Whether the keyboard has held the list where it is since the latest entry was last brought back. */
  const wasHeld = useRef(false);

  // Once for each: while the keyboard holds the list, playback goes on without bringing it there again.
  useLayoutEffect(() => {
    const row = bring && list.current!.children[bring.entry - from];
    if (row) {
      if (bring.focus) tickOf(row).focus({ preventScroll: true });
      row.scrollIntoView({ block: bring.block });
    } else if (bring) scrolled.current!.scrollTop = 0;
  }, [bring, from]);

  // A button goes when there is no more that way, and would take the focus with it.
  useLayoutEffect(() => {
    const gone = onButton.current;
    if (!gone || gone.button.isConnected) return;
    onButton.current = null;
    if (document.activeElement !== document.body) return;
    setFocused({ entry: stop, byKeyboard: gone.byKeyboard });
    wasHeld.current ||= gone.byKeyboard;
    tickOf(list.current!.children[stop - from]!).focus({ preventScroll: true });
  }, [from, stop]);

  // Not only on each frame or after it: a key may be pressed again at once.
  useLayoutEffect(() => {
    const all = scrolled.current!;
    const rowsOf = list.current!;
    const entryOf = (tick: Element) => from + Array.from(rowsOf.children).indexOf(tick.closest("li")!);

    const onFocusIn = ({ target }: FocusEvent) => {
      // A click beside the rows' ticks. What to do about it waits until the mouse button is let go of.
      if (target === all) return;
      const element = target as HTMLElement;
      const byKeyboard = element.matches(":focus-visible");
      if (!rowsOf.contains(element)) {
        onButton.current = { button: element, byKeyboard };
        setFocused(null);
        return;
      }
      onButton.current = null;
      const entry = entryOf(element);
      // The same row has the focus again when the player comes back to the window, and a browser may then show it.
      if (entry === focused?.entry) return;
      setFocused({ entry, byKeyboard });
      wasHeld.current ||= byKeyboard;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const active = document.activeElement;
      if (!active || active === rowsOf || !rowsOf.contains(active)) return;
      const entry = rowAfterKey(event, entryOf(active), count - 1);
      if (entry === null) return;
      // Nor does the key scroll anything, even where there is no further to go.
      event.preventDefault();
      const onPage = entry >= from && entry < to;
      const around = Math.max(0, Math.min(count - MOST_SHOWN, entry - MOST_SHOWN / 2));
      setFocused({ entry, byKeyboard: true });
      wasHeld.current = true;
      setShown((was) => ({
        ...was,
        from: onPage ? from : around,
        bring: { entry, block: "nearest", focus: true },
      }));
    };
    all.addEventListener("focusin", onFocusIn);
    all.addEventListener("keydown", onKeyDown);
    return () => {
      all.removeEventListener("focusin", onFocusIn);
      all.removeEventListener("keydown", onKeyDown);
    };
  }, [from, to, count, focused]);

  useEffect(() => {
    const all = scrolled.current!;
    let pressed = false;
    let waiting: ReturnType<typeof setTimeout> | undefined;

    /** Lets the list follow playback again once the focus has left its rows, and its buttons too. */
    const letGo = () => {
      // Rows that move under a mouse button held down would lose its click.
      const active = document.activeElement;
      if (pressed || list.current!.contains(active) || active === onButton.current?.button) return;
      onButton.current = null;
      setFocused(null);
      // Nor is the latest entry brought back for a click in the list: it may have been to select some text.
      if (!wasHeld.current || active === all) return;
      wasHeld.current = false;
      setShown((was) => withLatest(was.from, was.reached, count));
    };
    // Not at once: the focus is not yet where it is going, and the click that took it is still to come.
    const letGoSoon = () => {
      clearTimeout(waiting);
      waiting = setTimeout(letGo);
    };
    const onPress = () => {
      pressed = true;
    };
    const onRelease = () => {
      pressed = false;
      letGoSoon();
    };
    all.addEventListener("focusout", letGoSoon);
    all.addEventListener("mousedown", onPress);
    // A drag of selected text ends without the mouse button being let go of.
    window.addEventListener("mouseup", onRelease);
    window.addEventListener("dragend", onRelease);
    return () => {
      clearTimeout(waiting);
      all.removeEventListener("focusout", letGoSoon);
      all.removeEventListener("mousedown", onPress);
      window.removeEventListener("mouseup", onRelease);
      window.removeEventListener("dragend", onRelease);
    };
  }, [count]);

  const turnPage = (direction: 1 | -1) => {
    const entry = direction === -1 ? from : to - 1;
    const next = Math.max(0, Math.min(count - MOST_SHOWN, from + (direction * MOST_SHOWN) / 2));
    setShown({ from: next, reached, turnedFrom: entry, bring: { entry, block: direction === -1 ? "end" : "start" } });
  };

  const rows = useMemo(
    () =>
      items.slice(from, to).map((item, i) => {
        const at = from + i;
        return (
          <Row
            key={at}
            item={item}
            reached={at >= reached ? "future" : at === reached - 1 ? "latest" : "past"}
            tabStop={at === stop}
            look={look}
            onChoose={onChoose}
          />
        );
      }),
    [items, from, to, reached, stop, look, onChoose],
  );
  return (
    // Firefox makes a tab stop of whatever scrolls, unless told not to.
    <div ref={scrolled} tabIndex={-1} className={styles.scrolled}>
      {from > 0 && (
        <button type="button" className={styles.more} onClick={() => turnPage(-1)}>
          ▴ Earlier
        </button>
      )}
      <ol ref={list} className={`${styles.list} ${className}`} aria-label={label}>
        {rows}
      </ol>
      {to < count && (
        <button type="button" className={styles.more} onClick={() => turnPage(1)}>
          ▾ Later
        </button>
      )}
    </div>
  );
}
