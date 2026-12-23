import { readRecording, systemArenas, writeRecording, type Recording } from "@battle-arena/engine";
import { useEffect, useRef, useState } from "react";
import { BattlePlayer } from "./BattlePlayer.tsx";
import styles from "./BattleScreen.module.css";
import { computeBattle, type BattleComputation } from "./computeBattle.ts";
import { download } from "./download.ts";
import { TICKS_PER_SECOND } from "./playback.ts";
import { recordingFileName } from "./recordingFile.ts";
import { walkers } from "./walkers.ts";

/** The time limits on offer, in minutes; three is the default. */
const TIME_LIMITS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const DEFAULT_MINUTES = 3;

type Phase =
  | { is: "computing"; tick: number }
  | { is: "watching"; recording: Recording; fromFile?: string }
  | { is: "cancelled" }
  | { is: "failed"; message: string };

export function BattleScreen() {
  const [seed, setSeed] = useState(1);
  const [arenaName, setArenaName] = useState(systemArenas[0]!.name);
  const [minutes, setMinutes] = useState(DEFAULT_MINUTES);
  const timeLimit = minutes * 60 * TICKS_PER_SECOND;
  const [phase, setPhase] = useState<Phase>({ is: "computing", tick: 0 });
  const computation = useRef<BattleComputation | null>(null);
  // The latest battle is held here in memory and nowhere else: the next one run or loaded takes its place.
  const [refusal, setRefusal] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // Each seed, arena or time limit is a new battle, computed in a worker; leaving one behind abandons it.
  useEffect(() => {
    let current = true;
    setPhase({ is: "computing", tick: 0 });
    const arena = systemArenas.find((a) => a.name === arenaName)!;
    const battle = computeBattle({ arena, robots: walkers, seed, timeLimit }, (tick) => {
      if (current) setPhase({ is: "computing", tick });
    });
    computation.current = battle;
    battle.recording.then(
      (recording) => current && setPhase({ is: "watching", recording }),
      (error: Error) => current && setPhase({ is: "failed", message: error.message }),
    );
    return () => {
      current = false;
      battle.cancel();
    };
  }, [seed, arenaName, timeLimit]);

  /** Watches a recording file in place of the battle on screen. Reading it runs no program. */
  const load = async (file: File) => {
    let read: ReturnType<typeof readRecording>;
    try {
      read = readRecording(await file.text());
    } catch {
      read = { ok: false, problem: "The file could not be read." };
    }
    // A refused file changes nothing: the battle on screen stays.
    if (!read.ok) return setRefusal(`${file.name}: ${read.problem}`);
    computation.current?.cancel();
    setRefusal(null);
    setPhase({ is: "watching", recording: read.recording, fromFile: file.name });
  };

  const cancel = () => {
    computation.current?.cancel();
    setPhase({ is: "cancelled" });
  };
  const newBattle = (
    <>
      <button
        type="button"
        className={styles.button}
        onClick={() => {
          setRefusal(null);
          setSeed((s) => s + 1);
        }}
      >
        New battle
      </button>
      <select
        className={styles.button}
        aria-label="Arena"
        value={arenaName}
        onChange={(event) => setArenaName(event.target.value)}
      >
        {systemArenas.map((arena) => (
          <option key={arena.name}>{arena.name}</option>
        ))}
      </select>
      <select
        className={styles.button}
        aria-label="Time limit"
        value={minutes}
        onChange={(event) => setMinutes(Number(event.target.value))}
      >
        {TIME_LIMITS.map((limit) => (
          <option key={limit} value={limit}>
            {limit} min
          </option>
        ))}
      </select>
      <button type="button" className={styles.button} onClick={() => fileInput.current!.click()}>
        Load recording
      </button>
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        hidden
        aria-label="Recording file"
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Cleared so that choosing the same file again is still a choice.
          event.target.value = "";
          if (file) void load(file);
        }}
      />
    </>
  );
  const refused = refusal && (
    <span role="alert" className={styles.refusal}>
      {refusal}
    </span>
  );

  if (phase.is === "watching") {
    return (
      <main className={styles.screen}>
        <BattlePlayer recording={phase.recording}>
          {newBattle}
          <button
            type="button"
            className={styles.button}
            onClick={() => download(recordingFileName(phase.recording), writeRecording(phase.recording), "application/json")}
          >
            Download recording
          </button>
          <span className={styles.seed}>
            {phase.fromFile ? `${phase.fromFile} · ` : ""}
            {phase.recording.header.arena.name} · seed {phase.recording.header.seed}
          </span>
          {refused}
        </BattlePlayer>
      </main>
    );
  }

  return (
    <main className={styles.screen}>
      <div className={styles.waiting}>
        {phase.is === "computing" && (
          <>
            <p>Computing the battle…</p>
            <progress className={styles.progress} max={timeLimit} value={phase.tick} aria-label="Battle computed" />
            <button type="button" className={styles.button} onClick={cancel}>
              Cancel
            </button>
          </>
        )}
        {phase.is === "cancelled" && (
          <>
            <p>Battle abandoned. Nothing was recorded.</p>
            <div className={styles.choices}>{newBattle}</div>
            {refused}
          </>
        )}
        {phase.is === "failed" && (
          <>
            <p role="alert">The battle could not be computed: {phase.message}</p>
            <div className={styles.choices}>{newBattle}</div>
            {refused}
          </>
        )}
      </div>
    </main>
  );
}
