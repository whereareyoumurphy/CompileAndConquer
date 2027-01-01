import styles from "./Playground.module.css";

interface Props {
  tick: number;
  /** What the tick is shown as, where that is not its number. */
  shownAs?: string;
  /** Whether it has been reached, where no `useTimedList` is to mark it. */
  reached?: "past" | "latest" | "future";
  /** Whether it is the one tab stop of its list, where no `useTimedList` is to say so. */
  tabStop?: boolean;
  className: string | undefined;
  style?: React.CSSProperties | undefined;
  /** Told when the row is clicked, or its tick is pressed from the keyboard. */
  onChoose: () => void;
  children: React.ReactNode;
}

/**
 * A row of the log or the commentary. `reached` says how it is marked, or else `useTimedList` marks it later: it is
 * not yet reached, to begin with. The tick acts as a button so that the keyboard can do what a click on the row does.
 * Neither it nor the row is a real one, because a button's text cannot be selected to copy: in Safari, not even by a
 * drag that only starts on it.
 */
export function TimedRow({ tick, shownAs, reached, tabStop = false, className, style, onChoose, children }: Props) {
  const mark = reached ?? "future";
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <li
      className={`${className} ${mark === "past" ? "" : styles[mark]}`}
      aria-current={mark === "latest" || undefined}
      style={style}
      onClick={(event) => {
        // Letting go of the mouse after selecting some of the row's text is a click too, but not one meant as a choice.
        // A press of a key has a detail of 0.
        const selection = getSelection();
        if (event.detail > 0 && selection?.isCollapsed === false && selection.containsNode(event.currentTarget, true))
          return;
        onChoose();
      }}
    >
      <span
        role="button"
        tabIndex={tabStop ? 0 : -1}
        className={styles.entryTick}
        aria-label={`Go to ${shownAs ?? `tick ${tick}`}`}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          // Space would scroll the list.
          event.preventDefault();
          if (!event.repeat) event.currentTarget.click();
        }}
      >
        {shownAs ?? tick}
      </span>
      {children}
    </li>
  );
}
