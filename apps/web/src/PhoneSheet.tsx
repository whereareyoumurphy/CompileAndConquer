import type { LogEntry, Recording } from "@compile-and-conquer/engine";
import { useEffect, useRef } from "react";
import type { Comment } from "./commentary.ts";
import { LogEntryText, logOf } from "./LogPanel.tsx";
import { robotColour } from "./look/robotColour.ts";
import styles from "./PhoneSheet.module.css";
import { PhoneTimedList, type RowLook } from "./PhoneTimedList.tsx";
import { Readings } from "./Readings.tsx";
import { Tabs } from "./Tabs.tsx";

export type SheetTab = "readings" | "log" | "commentary";

interface Props {
  recording: Recording;
  comments: readonly Comment[];
  /** The robot chosen, whose readings and log these are. */
  robot: number | null;
  tick: number;
  tab: SheetTab;
  onTab: (tab: SheetTab) => void;
  /** Goes to a moment of the battle. Has to stay the same from one render to the next. */
  onMoment: (tick: number) => void;
  /** The button that plays and pauses: the one under the arena has made way. */
  play: React.ReactNode;
  onClose: () => void;
}

const logRow = (entry: LogEntry): RowLook => ({
  className: "note" in entry ? styles.gameNote : styles.entry,
  text: <LogEntryText entry={entry} />,
});

const commentRow = ({ robot, text }: Comment): RowLook => ({
  className: styles.comment,
  ...(robot !== null && { style: robotColour(robot) }),
  text: <span>{text}</span>,
});

/** What is behind a battle on a phone, beside the arena: the chosen robot's readings and log, and the whole commentary. */
export function PhoneSheet({ recording, comments, robot, tick, tab, onTab, onMoment, play, onClose }: Props) {
  const sheet = useRef<HTMLElement>(null);
  // For the keyboard and a screen reader: what was pressed to open it may have made way for it.
  useEffect(() => sheet.current!.focus({ preventScroll: true }), []);

  const none = (what: string) => <p className={styles.none}>Tap a robot to see its {what}.</p>;
  const log = () => {
    if (robot === null) return none("log");
    const { log: entries, none: why } = logOf(recording, robot);
    if (why !== null) return <p className={styles.none}>{why}</p>;
    return (
      <PhoneTimedList
        key={robot}
        label="Log"
        className={styles.log}
        items={entries}
        tick={tick}
        look={logRow}
        onChoose={onMoment}
      />
    );
  };

  const ofRobot = tab !== "commentary" && robot !== null;
  return (
    <section ref={sheet} className={styles.sheet} aria-label="Readings, log and commentary" tabIndex={-1}>
      <header className={styles.head}>
        {ofRobot && (
          <span className={styles.badge} style={robotColour(robot)} aria-hidden="true">
            {robot + 1}
          </span>
        )}
        <h2>
          {ofRobot ? recording.header.robots[robot]!.name : tab === "commentary" ? "Commentary" : "No robot chosen"}
        </h2>
        {play}
        <button type="button" className={styles.square} aria-label="Close" onClick={onClose}>
          ✕
        </button>
      </header>
      <Tabs
        label="What to read"
        open={tab}
        onOpen={onTab}
        tabs={[
          {
            name: "readings",
            title: "Readings",
            content:
              robot === null ? none("readings") : <Readings recording={recording} robot={robot} tick={tick} narrow />,
          },
          { name: "log", title: "Log", content: log() },
          {
            name: "commentary",
            title: "Commentary",
            content: (
              <PhoneTimedList
                label="Commentary"
                className={styles.comments}
                items={comments}
                tick={tick}
                look={commentRow}
                onChoose={onMoment}
              />
            ),
          },
        ]}
      />
    </section>
  );
}
