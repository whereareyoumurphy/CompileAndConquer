import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { ImportAnswer, ImportMatch } from "./armoury.ts";
import styles from "./ImportQuestion.module.css";
import { whenEdited } from "./whenEdited.ts";

interface Props {
  fileName: string;
  /** The robots of the file that are already here and differ. */
  matches: readonly ImportMatch[];
  /** Told what the player chose for all of them, or null to import nothing. */
  onAnswer: (choice: ImportAnswer["choice"] | null) => void;
}

/** Asks what to do with the robots of a file that are already here: once for the whole file. */
export function ImportQuestion({ fileName, matches, onAnswer }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const opened = dialog.current!;
    opened.showModal();
    return () => opened.close();
  }, []);
  const one = matches.length === 1;

  // On the page itself: inside a screen that is put out of sight, it would hold up the page unseen.
  return createPortal(
    <dialog
      ref={dialog}
      className={styles.question}
      aria-labelledby="import-question"
      onCancel={(event) => {
        // Escape. The dialog goes when whoever asked takes it away.
        event.preventDefault();
        onAnswer(null);
      }}
    >
      <h2 id="import-question">
        {one ? "A robot" : `${matches.length} robots`} in {fileName} {one ? "is" : "are"} already here
      </h2>
      <ul className={styles.matches}>
        {matches.map(({ id, here, file, older }) => (
          <li key={id}>
            <strong>{here.name}</strong>
            <span>Here: last edited {whenEdited(here.edited)}</span>
            <span>
              In the file{file.name === here.name ? "" : `, as ${file.name}`}: last edited {whenEdited(file.edited)}
            </span>
            {older && <span className={styles.older}>The one in the file is older than yours.</span>}
          </li>
        ))}
      </ul>
      <p>
        Replace puts the file's {one ? "robot" : "robots"} in place of {one ? "yours" : "these"}, and changes made here
        will be lost. Keep both adds {one ? "a copy" : "copies"} under {one ? "a name" : "names"} with a number.
      </p>
      <div className={styles.answers}>
        <button type="button" className={styles.button} onClick={() => onAnswer("keep both")}>
          Keep both
        </button>
        <button type="button" className={styles.button} onClick={() => onAnswer("replace")}>
          Replace
        </button>
        <button type="button" className={styles.button} onClick={() => onAnswer(null)}>
          Cancel the import
        </button>
      </div>
    </dialog>,
    document.body,
  );
}
