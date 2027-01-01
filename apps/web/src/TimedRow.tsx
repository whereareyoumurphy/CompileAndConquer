import styles from "./Playground.module.css";

interface Props {
  tick: number;
  /** What the tick is shown as, where that is not its number. */
  shownAs?: string;
  /** Whether it has been reached, where no `useTimeMarks` is to mark it. */
  reached?: "past" | "latest" | "future";
  className: string | undefined;
  style?: React.CSSProperties | undefined;
  /** Told when the row is clicked, or its tick is pressed from the keyboard. */
  onChoose: () => void;
  children: React.ReactNode;
}

/**
 * A row of the log or the commentary. `reached` says how it is marked, or else `useTimeMarks` marks it later: it is
 * not yet reached, to begin with. The tick is a button so that the keyboard can do what a click on the row does. The
 * row itself is not one, because a button's text cannot be selected to copy.
 */
export function TimedRow({ tick, shownAs, reached = "future", className, style, onChoose, children }: Props) {
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <li
      className={`${className} ${reached === "past" ? "" : styles[reached]}`}
      aria-current={reached === "latest" || undefined}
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
      <button type="button" className={styles.entryTick} aria-label={`Go to ${shownAs ?? `tick ${tick}`}`}>
        {shownAs ?? tick}
      </button>
      {children}
    </li>
  );
}
