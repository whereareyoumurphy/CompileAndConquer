import styles from "./SegmentedBar.module.css";

interface Props {
  /** How much of the bar is filled, from 0 to 1. */
  full: number;
  segments: number;
  colour: string;
}

/** A segmented bar for anything that fills and runs down. It is only a picture: its number belongs beside it, in words. */
export function SegmentedBar({ full, segments, colour }: Props) {
  return (
    <span
      className={styles.bar}
      style={{ "--segments": segments, "--fill": colour } as React.CSSProperties}
      aria-hidden="true"
    >
      <i style={{ width: `${Math.min(1, Math.max(0, full)) * 100}%` }} />
    </span>
  );
}
