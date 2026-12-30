import styles from "./Playground.module.css";

interface Props {
  tick: number;
  className: string | undefined;
  style?: React.CSSProperties | undefined;
  /** Told when the row is clicked, or its tick is pressed from the keyboard. */
  onChoose: () => void;
  children: React.ReactNode;
}

/**
 * A row of the log or the commentary, to be marked by `useTimeMarks`: not yet reached, to begin with. The tick
 * is a button so that the keyboard can do what a click on the row does. The row itself is not one, because a
 * button's text cannot be selected to copy.
 */
export function TimedRow({ tick, className, style, onChoose, children }: Props) {
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <li
      className={`${className} ${styles.future}`}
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
      <button type="button" className={styles.entryTick} aria-label={`Go to tick ${tick}`}>
        {tick}
      </button>
      {children}
    </li>
  );
}
