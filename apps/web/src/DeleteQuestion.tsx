import { useEffect, useRef } from "react";
import styles from "./DeleteQuestion.module.css";
import type { Robot } from "./robotStorage.ts";

interface Props {
  robot: Robot;
  busy: boolean;
  onDelete: () => void;
  onKeep: () => void;
}

/** Asks whether a robot is really to be deleted. */
export function DeleteQuestion({ robot, busy, onDelete, onKeep }: Props) {
  const question = useRef<HTMLDivElement>(null);
  // In a list that scrolls it may open below what is in sight.
  useEffect(() => {
    // In braces, so that nothing is given back: in some browsers it is a promise, which is no way to clean up.
    question.current!.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <div ref={question} className={styles.question} role="alertdialog" aria-label="Delete robot">
      <span>
        Delete {robot.name} and{" "}
        {robot.versions.length === 1 ? "its one version" : `all ${robot.versions.length} of its versions`}? This cannot
        be undone.
      </span>
      <button type="button" className={styles.danger} disabled={busy} onClick={onDelete}>
        Delete {robot.name}
      </button>
      <button type="button" className={styles.button} onClick={onKeep}>
        Keep it
      </button>
    </div>
  );
}
