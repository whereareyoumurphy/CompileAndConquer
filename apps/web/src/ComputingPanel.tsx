import styles from "./Playground.module.css";

interface Props {
  /** The tick the battle has been computed to, of the most it can have. */
  tick: number;
  timeLimit: number;
  onCancel: () => void;
}

/** A battle being computed: how far it is, and the way to give it up. */
export function ComputingPanel({ tick, timeLimit, onCancel }: Props) {
  return (
    <div className={styles.waiting}>
      <p>Computing the battle…</p>
      <progress className={styles.progress} max={timeLimit} value={tick} aria-label="Battle computed" />
      <button type="button" className={styles.button} onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}
