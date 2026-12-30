import {
  systemArenas,
  type ConvertedProgram,
  type Recording,
  type RecordingRead,
  type RobotEntry,
} from "@compile-and-conquer/engine";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Armoury } from "./armoury.ts";
import { BattlePlayer } from "./BattlePlayer.tsx";
import styles from "./BattleScreen.module.css";
import {
  firstSetup,
  lineUp,
  setupRefusal,
  setupSummary,
  tidySetup,
  type Entrant,
  type Known,
  type Setup,
} from "./battleSetup.ts";
import { computeBattle, type BattleComputation } from "./computeBattle.ts";
import { download } from "./download.ts";
import { TICKS_PER_SECOND } from "./playback.ts";
import { runRefusal } from "./problems.ts";
import type { ProgramHandle } from "./ProgramEditor.tsx";
import { openRecording, packRecording, recordingFileName } from "./recordingFile.ts";
import { ReferencePanel } from "./ReferencePanel.tsx";
import { RobotsPanel, shown, type Selection } from "./RobotsPanel.tsx";
import type { Robot, RobotStorage } from "./robotStorage.ts";
import { sampleRobots } from "./sampleRobots.ts";
import { SetupPanel } from "./SetupPanel.tsx";

type Phase =
  | { is: "idle"; note?: string }
  | { is: "computing"; tick: number; timeLimit: number }
  /** `sources` says which robot and version of the player's each robot in the battle is, where it is one. */
  | { is: "watching"; recording: Recording; sources: Entrant["source"][]; fromFile?: string }
  | { is: "failed"; message: string };

interface Props {
  armoury: Armoury;
  /** Where the battle setup is remembered from one visit to the next. */
  remembered: Pick<RobotStorage, "readSetup" | "writeSetup">;
}

const known = (robots: readonly Robot[], edited: boolean): Known => ({
  arenas: systemArenas.map((arena) => arena.name),
  samples: sampleRobots.map((sample) => sample.name),
  robots,
  edited,
});

/** A seed no battle has had: starting positions are new every battle unless the same start is asked for. */
const newSeed = () => Math.floor(Math.random() * 0x1_0000_0000);

/**
 * The Playground: one screen with the player's robots, the code editor and the battle side
 * by side, for the loop of edit, run, watch, read the log and tweak. Battles here are not
 * saved: the latest stays in memory until the next is run or loaded.
 */
export function Playground({ armoury, remembered }: Props) {
  /** The setup as the player last left it; null until what was remembered has been read. */
  const [setup, setSetup] = useState<Setup | null>(null);
  const [robots, setRobots] = useState<Robot[]>([]);
  const [selection, setSelection] = useState<Selection>({ robot: null, version: null });
  const [setupOpen, setSetupOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  /** Whether the program reference is laid over the battle, to be read beside the editor. */
  const [referenceOpen, setReferenceOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>({ is: "idle" });
  const computation = useRef<BattleComputation | null>(null);
  /** True from Run being pressed until the battle is handed to the worker, so that it is not pressed twice. */
  const starting = useRef(false);
  /** The recording file being opened, until something asked for after it takes its place. */
  const opening = useRef<File | null>(null);
  /** Why the last thing asked for was not done: a battle not started, or a recording file not loaded. */
  const [refusal, setRefusal] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  // The editor, while one is open: why its program may not be run, the way to ask it for
  // the program as it stands, and the line of it to highlight.
  const [editorRefusal, setEditorRefusal] = useState<string | null>(null);
  const program = useRef<ProgramHandle | null>(null);
  const [highlight, setHighlight] = useState<{ line: number } | null>(null);

  useEffect(() => {
    let current = true;
    void (async () => {
      // Storage that cannot be read is not the same as a new player: nothing is made, and the robots panel says what is wrong.
      const kept = await remembered.readSetup().catch(() => undefined);
      if (kept === null) {
        // A new player: a robot to begin with, and the first battle's setup from here on. The
        // setup is what marks the player as no longer new, so it is kept only once the robot
        // has been: if the robot could not be made, the next visit tries again.
        const made = await armoury.createFirst().then(
          () => true,
          () => false,
        );
        if (made) void remembered.writeSetup(firstSetup).catch(() => {});
      }
      const read = await armoury.robots().catch(() => []);
      if (!current) return;
      setRobots(read);
      // The first robot opens in the editor, if there is one.
      setSetup(tidySetup(kept, known(read, read.length > 0)));
    })();
    return () => {
      current = false;
      computation.current?.cancel();
    };
  }, [armoury, remembered]);

  // What was chosen is kept as chosen; what is shown and run leaves out robots deleted since.
  // With a sample robot's program on show there is no robot in the editor: none of the player's enters unasked.
  const edited = shown(robots, selection);
  const entered = edited.robot !== null;
  const tidy = useMemo(() => setup && tidySetup(setup, known(robots, entered)), [setup, robots, entered]);
  const editedName = edited.robot && edited.version ? `${edited.robot.name} v${edited.version.number}` : null;

  const change = (next: Setup) => {
    setRefusal(null);
    setSetup(next);
    void remembered.writeSetup(next).catch(() => {});
  };

  /** Computes a battle from the setup and the programs as they stand, and plays it. */
  const run = async (seed: number) => {
    if (starting.current || !setup) return;
    starting.current = true;
    setRefusal(null);
    try {
      const all = await armoury.robots();
      const { robot, version } = shown(all, selection);
      const inEditor = robot && version ? { robot: robot.id, version: version.id } : null;
      const chosen = tidySetup(setup, known(all, inEditor !== null));
      const refused = setupRefusal(chosen, inEditor !== null);
      if (refused) return setRefusal(refused);

      // The program in the editor is taken from the editor itself, as it stands this moment.
      const examined = inEditor && program.current ? await program.current.examine() : null;
      if (examined && !examined.converted)
        return setRefusal(runRefusal(examined.problems) ?? "The program in the editor cannot be run.");

      const entered = lineUp(chosen, inEditor, all, sampleRobots);
      // No program of the player's enters a battle with a syntax error, whether or not it is
      // the one in the editor: each is examined as the editor examines its own, one at a time.
      const conversions = new Map<string, ConvertedProgram>();
      const entries: RobotEntry[] = [];
      for (const { name, program: written, converted, source } of entered) {
        if (converted) {
          entries.push({ name, program: written, converted });
        } else if (examined?.converted && source?.robot === inEditor?.robot && source?.version === inEditor?.version) {
          entries.push({ name, program: examined.program, converted: examined.converted });
        } else {
          // Another of the player's robots, or the one in the editor while no editor is open.
          const key = source?.version ?? name;
          if (!conversions.has(key)) {
            const other = await (await import("./programLanguage.ts")).examineSource(written);
            if (!other.converted) {
              const broken = other.problems.find((problem) => problem.kind === "syntax");
              return setRefusal(
                `${name} cannot enter the battle: its program has a syntax error${broken ? ` on line ${broken.line}` : ""}.`,
              );
            }
            conversions.set(key, other.converted);
          }
          entries.push({ name, program: written, converted: conversions.get(key)! });
        }
      }

      const arena = systemArenas.find((candidate) => candidate.name === chosen.arena)!;
      const timeLimit = chosen.minutes * 60 * TICKS_PER_SECOND;
      computation.current?.cancel();
      opening.current = null;
      const battle = computeBattle({ arena, robots: entries, seed, timeLimit }, (tick) => {
        if (computation.current === battle) setPhase({ is: "computing", tick, timeLimit });
      });
      computation.current = battle;
      setSetupOpen(false);
      // The battle is what was asked for: the reference gets out of its way.
      setReferenceOpen(false);
      setPhase({ is: "computing", tick: 0, timeLimit });
      const sources = entered.map((entrant) => entrant.source);
      battle.recording.then(
        // Straight into playback.
        (recording) => computation.current === battle && setPhase({ is: "watching", recording, sources }),
        (error: Error) => computation.current === battle && setPhase({ is: "failed", message: error.message }),
      );
    } catch (error) {
      setRefusal(
        error instanceof Error
          ? `The battle could not be started: ${error.message}`
          : "The battle could not be started.",
      );
    } finally {
      starting.current = false;
    }
  };

  const cancel = () => {
    computation.current?.cancel();
    computation.current = null;
    setPhase({ is: "idle", note: "Battle abandoned. Nothing was recorded." });
  };

  /** Watches a recording file in place of the battle on screen. Reading it runs no program. */
  const load = async (file: File) => {
    opening.current = file;
    let read: RecordingRead;
    try {
      read = await openRecording(file);
    } catch {
      read = { ok: false, problem: "The file could not be read." };
    }
    // A large file takes a while to unpack: a battle run or a file chosen since is what the player wants now.
    if (opening.current !== file) return;
    opening.current = null;
    // A refused file changes nothing: the battle on screen stays.
    if (!read.ok) return setRefusal(`${file.name}: ${read.problem}`);
    computation.current?.cancel();
    computation.current = null;
    setRefusal(null);
    setPhase({ is: "watching", recording: read.recording, sources: [], fromFile: file.name });
  };

  /** Hands the player the recording as a file. */
  const save = async (recording: Recording) => {
    setRefusal(null);
    try {
      download(recordingFileName(recording), await packRecording(recording), "application/gzip");
    } catch {
      setRefusal("The recording could not be saved.");
    }
  };

  /** Shows the line of the program that wrote a log entry, in the editor, where the robot is one of the player's. */
  const showLine = (robot: number, line: number) => {
    if (phase.is !== "watching") return;
    const source = phase.sources[robot];
    if (
      !source ||
      !robots.some((mine) => mine.id === source.robot && mine.versions.some((version) => version.id === source.version))
    )
      return;
    setSelection({ robot: source.robot, version: source.version });
    setHighlight({ line });
    // The line is shown in the editor, so the editor must be in sight.
    setExpanded(false);
  };

  const loadRecording = (
    <button type="button" className={styles.button} onClick={() => fileInput.current!.click()}>
      Load recording
    </button>
  );
  const downloadRecording = phase.is === "watching" && (
    <button type="button" className={styles.button} onClick={() => void save(phase.recording)}>
      Download recording
    </button>
  );
  const ready = tidy !== null;
  const computing = phase.is === "computing";

  return (
    <main className={expanded ? `${styles.screen} ${styles.expanded}` : styles.screen}>
      {ready && (
        <RobotsPanel
          armoury={armoury}
          samples={sampleRobots}
          selection={selection}
          onSelect={(next) => {
            setSelection(next);
            setHighlight(null);
            setRefusal(null);
          }}
          // What was refused was refused of the program as it then stood.
          onEdit={() => setRefusal(null)}
          onRobots={setRobots}
          onRefusal={setEditorRefusal}
          program={program}
          highlight={highlight}
        />
      )}
      <section className={styles.battle} aria-label="Battle">
        <div className={styles.strip}>
          <button
            type="button"
            className={styles.button}
            aria-expanded={setupOpen}
            disabled={!ready}
            onClick={() => setSetupOpen(!setupOpen)}
          >
            {tidy ? setupSummary(tidy, editedName !== null) : "Reading your setup…"} {setupOpen ? "▴" : "▾"}
          </button>
          <button
            type="button"
            className={styles.run}
            disabled={!ready || computing || editorRefusal !== null}
            onClick={() => void run(newSeed())}
          >
            ▶ Run
          </button>
          {editorRefusal && (
            <span role="alert" className={styles.refusal}>
              {editorRefusal}
            </span>
          )}
          {refusal && (
            <span role="alert" className={styles.refusal}>
              {refusal}
            </span>
          )}
          <button
            type="button"
            className={`${styles.button} ${styles.expand}`}
            aria-pressed={referenceOpen}
            title="How a program works, and everything it can use"
            onClick={() => setReferenceOpen(!referenceOpen)}
          >
            Reference
          </button>
          <button
            type="button"
            className={styles.button}
            aria-pressed={expanded}
            title={expanded ? "Shrink the battle back beside the editor" : "Expand the battle to fill the window"}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "⤡ Shrink" : "⤢ Expand"}
          </button>
        </div>
        {setupOpen && tidy && (
          <SetupPanel
            setup={tidy}
            onChange={change}
            arenas={systemArenas}
            samples={sampleRobots}
            robots={robots}
            edited={editedName}
          />
        )}
        <input
          ref={fileInput}
          // Every type of file is offered: a file is judged by what is in it, not by its name.
          type="file"
          hidden
          aria-label="Recording file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            // Cleared so that choosing the same file again is still a choice.
            event.target.value = "";
            if (file) void load(file);
          }}
        />

        <div className={styles.under}>
          {referenceOpen && <ReferencePanel onClose={() => setReferenceOpen(false)} />}
          {phase.is === "watching" ? (
            <BattlePlayer
              recording={phase.recording}
              onLogLine={showLine}
              resultChoices={
                <>
                  {/* The same start is the battle on screen's seed with the setup as it stands: a recording from a file was no battle of this setup's. */}
                  {!phase.fromFile && (
                    <button
                      type="button"
                      className={styles.button}
                      disabled={computing}
                      onClick={() => void run(phase.recording.header.seed)}
                    >
                      ▶ Run again, same start
                    </button>
                  )}
                  <button
                    type="button"
                    className={styles.button}
                    disabled={computing}
                    onClick={() => void run(newSeed())}
                  >
                    ▶ Run again, new start
                  </button>
                  {downloadRecording}
                  {loadRecording}
                </>
              }
            >
              {downloadRecording}
              {loadRecording}
              <span className={styles.seed}>
                {phase.fromFile ? `${phase.fromFile} · ` : ""}
                {phase.recording.header.arena.name} · seed {phase.recording.header.seed}
              </span>
            </BattlePlayer>
          ) : (
            <div className={styles.waiting}>
              {phase.is === "idle" && (
                <>
                  <p>{phase.note ?? "Run a battle and it plays here, beside your code."}</p>
                  <div className={styles.choices}>{loadRecording}</div>
                </>
              )}
              {phase.is === "computing" && (
                <>
                  <p>Computing the battle…</p>
                  <progress
                    className={styles.progress}
                    max={phase.timeLimit}
                    value={phase.tick}
                    aria-label="Battle computed"
                  />
                  <button type="button" className={styles.button} onClick={cancel}>
                    Cancel
                  </button>
                </>
              )}
              {phase.is === "failed" && (
                <>
                  <p role="alert">The battle could not be computed: {phase.message}</p>
                  <div className={styles.choices}>{loadRecording}</div>
                </>
              )}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
