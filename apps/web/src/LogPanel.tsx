import type { LogEntry, Recording } from "@compile-and-conquer/engine";
import { useLayoutEffect, useMemo, useRef } from "react";
import { download } from "./download.ts";
import { entryText } from "./logView.ts";
import type { Playback } from "./playback.ts";
import styles from "./Playground.module.css";
import { logFileName, logText } from "./recordingFile.ts";
import { TimedRow } from "./TimedRow.tsx";
import { useTimedList } from "./useTimedList.ts";

/** One list for every robot without a log, so that nothing built from it is built again on each render. */
const NO_LOG: readonly LogEntry[] = [];

/** A robot's log, and why there is none to show or to download, or null when there is. */
export function logOf(recording: Recording, robot: number): { log: readonly LogEntry[]; none: string | null } {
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

/** What a row of the log says, after its tick. */
export function LogEntryText({ entry }: { entry: LogEntry }) {
  return (
    <>
      <span className={styles.entryText}>
        {"note" in entry ? "⚠ " : ""}
        {entryText(entry)}
      </span>
      {entry.line !== null && <span className={styles.entryLine}>line {entry.line}</span>}
    </>
  );
}

interface Props {
  recording: Recording;
  robot: number;
  playback: Playback;
  /** Shows a line of the robot's program, where that can be done: told when an entry that names one is clicked. */
  onLine: ((line: number) => void) | undefined;
}

/** One robot's log, in step with playback. A click on an entry goes to its moment, and to the line that wrote it if that can be shown. */
export function LogPanel({ recording, robot, playback, onLine }: Props) {
  const { log, none } = logOf(recording, robot);
  const list = useRef<HTMLOListElement>(null);
  useTimedList(list, log, playback);
  const latest = useRef(onLine);
  useLayoutEffect(() => {
    latest.current = onLine;
  });

  // Built once for each log, not on every tick.
  const entries = useMemo(
    () => (
      // A fresh list for each log, so marks made on one never carry over to another.
      // Firefox makes a tab stop of whatever scrolls, unless told not to.
      <ol key={robot} ref={list} tabIndex={-1} className={styles.log}>
        {log.map((entry, i) => (
          <TimedRow
            key={i}
            tick={entry.tick}
            className={"note" in entry ? styles.gameNote : styles.entry}
            onChoose={() => {
              playback.seek(entry.tick);
              if (entry.line !== null) latest.current?.(entry.line);
            }}
          >
            <LogEntryText entry={entry} />
          </TimedRow>
        ))}
      </ol>
    ),
    [log, robot, playback],
  );

  return (
    <>
      <div className={styles.panelHead}>
        <span>
          {recording.header.robots[robot]!.name} · click an entry to go to its tick{onLine && " and its line"}
        </span>
        <DownloadLog recording={recording} robot={robot} label="Download log" className={styles.smallButton} />
      </div>
      {none === null ? entries : <p className={styles.empty}>{none}</p>}
    </>
  );
}
