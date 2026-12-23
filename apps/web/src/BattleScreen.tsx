import { readRecording, systemArenas, writeRecording, type Recording, type RobotEntry } from "@battle-arena/engine";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { BattlePlayer } from "./BattlePlayer.tsx";
import styles from "./BattleScreen.module.css";
import { computeBattle, type BattleComputation } from "./computeBattle.ts";
import { download } from "./download.ts";
import { EditorBoundary } from "./EditorBoundary.tsx";
import { TICKS_PER_SECOND } from "./playback.ts";
import { recordingFileName } from "./recordingFile.ts";
import { starterProgram } from "./starterProgram.ts";
import { walkers } from "./walkers.ts";

/** The time limits on offer, in minutes; three is the default. */
const TIME_LIMITS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const DEFAULT_MINUTES = 3;

/** The player's robot goes by this name until robots can be named. */
const PLAYER_ROBOT = "My robot";
/** The most robots a battle holds. */
const MOST_ROBOTS = 8;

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
  // The player's program as it stands in the editor, and their robot as it was last run:
  // until it has been run, the battles are between the stand-in robots alone.
  const [editing, setEditing] = useState(false);
  // The code editor brings Monaco with it, so it is fetched only when the editor is first
  // opened. A fetch that failed is made again by counting up.
  const [editorFetch, setEditorFetch] = useState(0);
  const ProgramEditor = useMemo(() => lazy(() => import("./ProgramEditor.tsx")), [editorFetch]);
  const [program, setProgram] = useState(starterProgram);
  const [entered, setEntered] = useState<RobotEntry | null>(null);

  // Each seed, arena or time limit is a new battle, computed in a worker; leaving one behind abandons it.
  useEffect(() => {
    let current = true;
    setPhase({ is: "computing", tick: 0 });
    const arena = systemArenas.find((a) => a.name === arenaName)!;
    const robots = entered ? [entered, ...walkers.slice(0, MOST_ROBOTS - 1)] : walkers;
    const battle = computeBattle({ arena, robots, seed, timeLimit }, (tick) => {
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
  }, [seed, arenaName, timeLimit, entered]);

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
      {!editing && (
        <button type="button" className={styles.button} onClick={() => setEditing(true)}>
          Edit program
        </button>
      )}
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

  const screen = editing ? `${styles.screen} ${styles.withEditor}` : styles.screen;
  const editor = editing && (
    <EditorBoundary key={editorFetch} onRetry={() => setEditorFetch((n) => n + 1)} onClose={() => setEditing(false)}>
      <Suspense fallback={<p className={styles.editorLoading}>Loading the editor…</p>}>
        <ProgramEditor
          program={program}
          onChange={setProgram}
          onRun={(written, converted) => {
            // Every run is a new battle from a new start, with the program as it stands now.
            setRefusal(null);
            setEntered({ name: PLAYER_ROBOT, program: written, converted });
            setSeed((s) => s + 1);
          }}
          onClose={() => setEditing(false)}
        />
      </Suspense>
    </EditorBoundary>
  );

  if (phase.is === "watching") {
    return (
      <main className={screen}>
        {editor}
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
    <main className={screen}>
      {editor}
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
