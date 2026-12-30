import type { LogEntry, Recording } from "@compile-and-conquer/engine";
import { useLayoutEffect, useMemo, useRef } from "react";
import { download } from "./download.ts";
import { entryText } from "./logView.ts";
import type { Playback } from "./playback.ts";
import styles from "./Playground.module.css";
import { logFileName, logText } from "./recordingFile.ts";
import { useTimeMarks } from "./useTimeMarks.ts";

/** One list for every robot without a log, so that nothing built from it is built again on each render. */
const NO_LOG: readonly LogEntry[] = [];

/** A robot's log, and why there is none to show or to download, or null when there is. */
function logOf(recording: Recording, robot: number): { log: readonly LogEntry[]; none: string | null } {
  // A recording can come without a robot's private part, and so without its log.
  const log = recording.private[robot]?.log;
  if (!log) return { log: NO_LOG, none: "This recording does not include this robot's log." };
  return { log, none: log.length > 0 ? null : "Nothing was logged in this battle." };
}

interface DownloadProps {
  recording: Recording;
  robot: number;
  label: string;
  className: string | undefined;
}

/** Hands the player a robot's log as a file. An empty one would look like something gone wrong, so it is not offered. */
export function DownloadLog({ recording, robot, label, className }: DownloadProps) {
  const { log, none } = logOf(recording, robot);
  return (
    <button
      type="button"
      className={className}
      disabled={none !== null}
      title={none ?? undefined}
      onClick={() => download(logFileName(recording, robot), logText(log), "text/plain")}
    >
      {label}
    </button>
  );
}

interface Props {
  recording: Recording;
  robot: number;
  playback: Playback;
  /** Told when an entry that names a line of the robot's program is clicked. */
  onLine: (robot: number, line: number) => void;
}

/** One robot's log, in step with playback. A click on an entry goes to its moment, and to the line that wrote it. */
export function LogPanel({ recording, robot, playback, onLine }: Props) {
  const { log, none } = logOf(recording, robot);
  const list = useRef<HTMLOListElement>(null);
  useTimeMarks(list, log, playback);
  const latest = useRef(onLine);
  useLayoutEffect(() => {
    latest.current = onLine;
  });

  // Built once for each log, not on every tick. The tick is a button so that the keyboard can do what a
  // click on the row does. The row itself is not one, because a button's text cannot be selected to copy.
  const entries = useMemo(
    () => (
      // A fresh list for each log, so marks made on one never carry over to another.
      <ol key={robot} ref={list} className={styles.log}>
        {log.map((entry, i) => (
          // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
          <li
            key={i}
            className={`${"note" in entry ? styles.gameNote : styles.entry} ${styles.future}`}
            onClick={() => {
              playback.seek(entry.tick);
              if (entry.line !== null) latest.current(robot, entry.line);
            }}
          >
            <button type="button" className={styles.entryTick} aria-label={`Go to tick ${entry.tick}`}>
              {entry.tick}
            </button>
            <span className={styles.entryText}>
              {"note" in entry ? "⚠ " : ""}
              {entryText(entry)}
            </span>
            {entry.line !== null && <span className={styles.entryLine}>line {entry.line}</span>}
          </li>
        ))}
      </ol>
    ),
    [log, robot, playback],
  );

  return (
    <>
      <div className={styles.panelHead}>
        <span>{recording.header.robots[robot]!.name} · click an entry to go to its tick and line</span>
        <DownloadLog recording={recording} robot={robot} label="Download log" className={styles.smallButton} />
      </div>
      {none === null ? entries : <p className={styles.empty}>{none}</p>}
    </>
  );
}
