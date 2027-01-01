import type { Recording } from "@compile-and-conquer/engine";
import { useMemo, useRef } from "react";
import { commentary } from "./commentary.ts";
import { robotColour } from "./look/robotColour.ts";
import type { Playback } from "./playback.ts";
import styles from "./Playground.module.css";
import { TimedRow } from "./TimedRow.tsx";
import { useTimedList } from "./useTimedList.ts";

/** The commentary on the whole battle, in step with playback. A click on a line goes to its moment. */
export function CommentaryPanel({ recording, playback }: { recording: Recording; playback: Playback }) {
  const comments = useMemo(() => commentary(recording), [recording]);
  const list = useRef<HTMLOListElement>(null);
  useTimedList(list, comments, playback);

  // Built once for each battle, not on every tick.
  return useMemo(
    () => (
      // Firefox makes a tab stop of whatever scrolls, unless told not to.
      <ol ref={list} tabIndex={-1} className={styles.comments} aria-label="Commentary">
        {comments.map((comment, i) => (
          <TimedRow
            key={i}
            tick={comment.tick}
            className={styles.comment}
            style={comment.robot === null ? undefined : robotColour(comment.robot)}
            onChoose={() => playback.seek(comment.tick)}
          >
            <span className={styles.entryText}>{comment.text}</span>
          </TimedRow>
        ))}
      </ol>
    ),
    [comments, playback],
  );
}
