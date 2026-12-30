import type { Recording } from "@compile-and-conquer/engine";
import { useMemo, useRef } from "react";
import { commentary } from "./commentary.ts";
import { robotColour } from "./look/robotColour.ts";
import type { Playback } from "./playback.ts";
import styles from "./Playground.module.css";
import { useTimeMarks } from "./useTimeMarks.ts";

/** The commentary on the whole battle, in step with playback. A click on a line goes to its moment. */
export function CommentaryPanel({ recording, playback }: { recording: Recording; playback: Playback }) {
  const comments = useMemo(() => commentary(recording), [recording]);
  const list = useRef<HTMLOListElement>(null);
  useTimeMarks(list, comments, playback);

  // Built once for each battle, not on every tick. The tick is a button so that the keyboard can do what a
  // click on the row does. The row itself is not one, because a button's text cannot be selected to copy.
  return useMemo(
    () => (
      <ol ref={list} className={styles.feed} aria-label="Commentary">
        {comments.map((comment, i) => (
          // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
          <li
            key={i}
            className={`${styles.comment} ${styles.future}`}
            style={comment.robot === null ? undefined : robotColour(comment.robot)}
            onClick={() => playback.seek(comment.tick)}
          >
            <button type="button" className={styles.entryTick} aria-label={`Go to tick ${comment.tick}`}>
              {comment.tick}
            </button>
            <span className={styles.entryText}>{comment.text}</span>
          </li>
        ))}
      </ol>
    ),
    [comments, playback],
  );
}
