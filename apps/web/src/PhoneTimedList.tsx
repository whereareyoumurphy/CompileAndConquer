import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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
  /** The entry the player had got to when they left the latest one behind, until playback reaches another. */
  leftAt: number | null;
  /** Whether the keyboard has held the list where it is since the latest entry was last brought back. */
  held: boolean;
  /** The entry to bring into sight, or null for the very top, and whether the keyboard goes to it. */
  bring: { entry: number | null; block: ScrollLogicalPosition; focus?: boolean };
}

/** The part with the latest entry, for a list that was shown starting with `from`. */
const withLatest = (from: number, reached: number, count: number): Shown => ({
  from: firstShown(from, reached, count),
  reached,
  leftAt: null,
  held: false,
  bring: { entry: reached > 0 ? reached - 1 : null, block: "nearest" },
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
  /** Whether the mouse button is held down on the list. Rows that moved under it would lose its click. */
  const [pressed, setPressed] = useState(false);
  // Playback going on brings the latest entry back, wherever the player had gone, unless the keyboard is on a row.
  if (shown.reached !== reached && !pressed)
    setShown(focused?.byKeyboard ? { ...shown, reached, leftAt: null } : withLatest(shown.from, reached, count));
  const { from, leftAt, bring } = shown;
  const to = Math.min(count, from + MOST_SHOWN);
  // A row that has left the page took the focus with it, and not every browser tells of that.
  if (focused && (focused.entry < from || focused.entry >= to)) setFocused(null);
  const wanted = focused?.entry ?? leftAt ?? reached - 1;
  const stop = Math.max(from, Math.min(to - 1, wanted));

  const scrolled = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  /** The Earlier or Later button, while it has the focus, and whether it was the keyboard that last used it. */
  const onButton = useRef<{ button: Element; byKeyboard: boolean } | null>(null);

  /** Takes in that a row has the focus. Only the keyboard holds the list where it is. */
  const onRow = useCallback((entry: number, byKeyboard: boolean) => {
    setFocused({ entry, byKeyboard });
    if (byKeyboard) setShown((was) => ({ ...was, held: true }));
  }, []);

  // Once for each: while the keyboard holds the list, playback goes on without bringing it there again.
  useLayoutEffect(() => {
    if (bring.entry === null) {
      scrolled.current!.scrollTop = 0;
      return;
    }
    const row = list.current!.children[bring.entry - from];
    if (!row) return;
    if (bring.focus) tickOf(row).focus({ preventScroll: true });
    row.scrollIntoView({ block: bring.block });
  }, [bring, from]);

  // Before the browser takes in another key: what it does depends on the rows on the page and the one with the focus.
  useLayoutEffect(() => {
    const box = scrolled.current!;
    const rowsOf = list.current!;
    const entryOf = (tick: Element) => from + Array.from(rowsOf.children).indexOf(tick.closest("li")!);

    const onFocusIn = ({ target }: FocusEvent) => {
      // A click beside the rows' ticks. What to do about it waits until the mouse button is let go of.
      if (target === box) return;
      const element = target as HTMLElement;
      // From a button that has gone, a browser may not say.
      const gone = onButton.current?.button.isConnected === false ? onButton.current : null;
      const byKeyboard = gone?.byKeyboard ?? element.matches(":focus-visible");
      if (!rowsOf.contains(element)) {
        onButton.current = { button: element, byKeyboard };
        // Going back to the rows goes to the latest, or to the row just left if the latest is not on the page.
        if (focused) {
          const latest = Math.max(0, reached - 1);
          const leftAt = latest >= from && latest < to ? null : focused.entry;
          setShown((was) => ({ ...was, leftAt }));
        }
        setFocused(null);
        return;
      }
      onButton.current = null;
      const entry = entryOf(element);
      // The same row has the focus again when the player comes back to the window, and a browser may then show it.
      if (entry === focused?.entry) return;
      onRow(entry, byKeyboard);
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
      onRow(entry, true);
      setShown((was) => ({
        ...was,
        from: onPage ? from : around,
        bring: { entry, block: "nearest", focus: true },
      }));
    };
    box.addEventListener("focusin", onFocusIn);
    box.addEventListener("keydown", onKeyDown);
    return () => {
      box.removeEventListener("focusin", onFocusIn);
      box.removeEventListener("keydown", onKeyDown);
    };
  }, [from, to, count, reached, focused, onRow]);

  // A button goes when there is no more that way, and would take the focus with it. After the listeners are in place:
  // they take in where it goes instead.
  useLayoutEffect(() => {
    if (!onButton.current || onButton.current.button.isConnected) return;
    if (document.activeElement === document.body)
      tickOf(list.current!.children[stop - from]!).focus({ preventScroll: true });
    onButton.current = null;
  }, [from, stop]);

  useEffect(() => {
    const box = scrolled.current!;
    let down = false;
    let waiting: ReturnType<typeof setTimeout> | undefined;

    /**
     * Lets the list go from the keyboard once the focus has left it, and brings the latest entry back. While the
     * focus is on Earlier or Later, that would scroll the button out of sight: then it waits for playback to go on.
     */
    const letGo = () => {
      if (down) return;
      setPressed(false);
      const active = document.activeElement;
      if (list.current!.contains(active) || active === onButton.current?.button) return;
      onButton.current = null;
      setFocused(null);
      // Nor is the latest entry brought back for a click in the list: it may have been to select some text.
      if (active !== box) setShown((was) => (was.held ? withLatest(was.from, was.reached, count) : was));
    };
    // Not at once: the focus is not yet where it is going, and the click that took it is still to come.
    const letGoSoon = () => {
      clearTimeout(waiting);
      waiting = setTimeout(letGo);
    };
    const onPress = ({ button, ctrlKey }: MouseEvent) => {
      // One that opens a menu may never be told of as let go of.
      if (button !== 0 || ctrlKey) return;
      down = true;
      setPressed(true);
    };
    const onRelease = () => {
      down = false;
      letGoSoon();
    };
    box.addEventListener("focusout", letGoSoon);
    box.addEventListener("mousedown", onPress);
    // A drag of selected text ends without the mouse button being let go of.
    window.addEventListener("mouseup", onRelease);
    window.addEventListener("dragend", onRelease);
    return () => {
      clearTimeout(waiting);
      box.removeEventListener("focusout", letGoSoon);
      box.removeEventListener("mousedown", onPress);
      window.removeEventListener("mouseup", onRelease);
      window.removeEventListener("dragend", onRelease);
    };
  }, [count]);

  const turnPage = (direction: 1 | -1, { detail }: React.MouseEvent) => {
    // A press of a key has a detail of 0. The button may have got the focus the other way.
    if (onButton.current) onButton.current.byKeyboard = detail === 0;
    const entry = direction === -1 ? from : to - 1;
    const next = Math.max(0, Math.min(count - MOST_SHOWN, from + (direction * MOST_SHOWN) / 2));
    setShown((was) => ({
      ...was,
      from: next,
      leftAt: entry,
      bring: { entry, block: direction === -1 ? "end" : "start" },
    }));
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
        <button type="button" className={styles.more} onClick={(event) => turnPage(-1, event)}>
          ▴ Earlier
        </button>
      )}
      <ol ref={list} className={`${styles.list} ${className}`} aria-label={label}>
        {rows}
      </ol>
      {to < count && (
        <button type="button" className={styles.more} onClick={(event) => turnPage(1, event)}>
          ▾ Later
        </button>
      )}
    </div>
  );
}
