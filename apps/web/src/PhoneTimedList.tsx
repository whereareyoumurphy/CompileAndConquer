import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { entriesReached, firstShown, MOST_SHOWN } from "./logView.ts";
import styles from "./PhoneTimedList.module.css";
import { clockText } from "./playback.ts";
import { TimedRow } from "./TimedRow.tsx";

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
  look: (item: Item) => RowLook;
  onChoose: (tick: number) => void;
}

// As playback goes on, only the rows it reaches are made again.
const Row = memo(function Row<Item extends { tick: number }>({ item, reached, look, onChoose }: RowProps<Item>) {
  const { text, ...looks } = look(item);
  return (
    <TimedRow
      tick={item.tick}
      shownAs={clockText(item.tick)}
      reached={reached}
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

/**
 * The log or the commentary on a phone, in step with playback. However long it is, only some of it is on the page:
 * the part with the latest entry, until the player asks for what is before or after. On a computer all of it is, and
 * `useTimedList` marks it. Another list needs another key.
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
  const [shown, setShown] = useState({ from: firstShown(0, reached, items.length), reached });
  // Playback going on brings the latest entry back, wherever the player had gone.
  if (shown.reached !== reached) setShown({ from: firstShown(shown.from, reached, items.length), reached });
  const { from } = shown;
  const to = Math.min(items.length, from + MOST_SHOWN);

  const scrolled = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  /** After the player asks for more: the entry they had got to, and which edge it goes to. */
  const keep = useRef<{ entry: number; block: "start" | "end" } | null>(null);
  useLayoutEffect(() => {
    if (keep.current) {
      const { entry, block } = keep.current;
      keep.current = null;
      list.current!.children[entry - from]?.scrollIntoView({ block });
    } else if (reached === 0) scrolled.current!.scrollTop = 0;
    else list.current!.children[reached - 1 - from]?.scrollIntoView({ block: "nearest" });
  }, [from, reached]);

  const turnPage = (direction: 1 | -1) => {
    keep.current = direction === -1 ? { entry: from, block: "end" } : { entry: to - 1, block: "start" };
    const next = Math.max(0, Math.min(items.length - MOST_SHOWN, from + (direction * MOST_SHOWN) / 2));
    setShown({ from: next, reached });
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
            look={look}
            onChoose={onChoose}
          />
        );
      }),
    [items, from, to, reached, look, onChoose],
  );
  return (
    <div ref={scrolled} className={styles.scrolled}>
      {from > 0 && (
        <button type="button" className={styles.more} onClick={() => turnPage(-1)}>
          ▴ Earlier
        </button>
      )}
      <ol ref={list} className={`${styles.list} ${className}`} aria-label={label}>
        {rows}
      </ol>
      {to < items.length && (
        <button type="button" className={styles.more} onClick={() => turnPage(1)}>
          ▾ Later
        </button>
      )}
    </div>
  );
}
