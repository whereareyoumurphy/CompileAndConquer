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
import styles from "./Playground.module.css";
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
import { theSandbox } from "./fetchSandbox.ts";
import { logBesideCode } from "./logView.ts";
import { LogPanel } from "./LogPanel.tsx";
import { Messages } from "./Messages.tsx";
import { createPlayback, TICKS_PER_SECOND, type Playback } from "./playback.ts";
import { entryRefusal, runRefusal } from "./problems.ts";
import type { ProgramHandle } from "./ProgramEditor.tsx";
import { rememberedRadar, type RadarChoice } from "./radar.ts";
import { openRecording, packRecording, recordingFileName } from "./recordingFile.ts";
import { ReferencePanel } from "./ReferencePanel.tsx";
import { RobotsPanel, shown, type Selection } from "./RobotsPanel.tsx";
import type { Robot, RobotStorage } from "./robotStorage.ts";
import { sampleRobots } from "./sampleRobots.ts";
import { SetupPanel } from "./SetupPanel.tsx";
import { createVersionChecks, type Refusals } from "./versionChecks.ts";
import { Tabs } from "./Tabs.tsx";
import { ViewBar, type ViewChoices } from "./ViewBar.tsx";

type Phase =
  | { is: "idle"; note?: string }
  | { is: "computing"; tick: number; timeLimit: number }
  /** `sources` says which robot and version of the player's each robot in the battle is, where it is one. */
  | {
      is: "watching";
      recording: Recording;
      playback: Playback;
      sources: Entrant["source"][];
      fromFile?: string;
    };

interface Props {
  armoury: Armoury;
  /** Where the battle setup and the choice of radar are remembered from one visit to the next. */
  remembered: Pick<RobotStorage, "readSetup" | "writeSetup" | "readRadar" | "writeRadar">;
}

const known = (robots: readonly Robot[], edited: boolean): Known => ({
  arenas: systemArenas.map((arena) => arena.name),
  samples: sampleRobots.map((sample) => sample.name),
  robots,
  edited,
});

/** Checks which versions of the player's robots can fight. It needs no editor, so it does not fetch one. */
const checkVersions = createVersionChecks(async () => {
  const [{ checkProgram }, sandbox] = await Promise.all([import("./programCheck.ts"), theSandbox()]);
  return (program) => checkProgram(sandbox, program).refusal;
});

/** How long after the robots last changed they are checked, in milliseconds: every keystroke in the editor changes one. */
const CHECK_DELAY = 250;

/** A seed no battle has had: starting positions are new every battle unless the same start is asked for. */
const newSeed = () => Math.floor(Math.random() * 0x1_0000_0000);

/**
 * The Playground, as two screens. The code screen has the player's robots, the code editor, the setup of the
 * next battle, and the last battle's log or the reference. The battle screen has the battle. Both are always
 * on the page and one is out of sight, so nothing is lost in going from one to the other. Battles here are
 * not saved: the latest stays in memory until the next is run or loaded.
 */
export function Playground({ armoury, remembered }: Props) {
  /** The setup as the player last left it; null until what was remembered has been read. */
  const [setup, setSetup] = useState<Setup | null>(null);
  const [robots, setRobots] = useState<Robot[]>([]);
  /** Which versions of the robots cannot fight, as last checked. */
  const [refusals, setRefusals] = useState<Refusals>(new Map());
  const [selection, setSelection] = useState<Selection>({ robot: null, version: null });
  const [screen, setScreen] = useState<"code" | "battle">("code");
  /** What is open under the setup. The reference folds the setup away, to make room for reading. */
  const [beside, setBeside] = useState<"log" | "reference">("log");
  /** The robot being watched in the battle, or null for none. */
  const [watched, setWatched] = useState<number | null>(0);
  /** What the player chose to see of a battle, kept from one battle to the next. */
  const [view, setView] = useState<Omit<ViewChoices, "radar">>({
    nameTags: true,
    closer: false,
    grid: false,
    trails: false,
  });
  /** The choice of radar; null until the player chooses or the last choice has been read. */
  const [radar, setRadar] = useState<RadarChoice | null>(null);
  const [phase, setPhase] = useState<Phase>({ is: "idle" });
  const computation = useRef<BattleComputation | null>(null);
  /** True from Run being pressed until the battle is handed to the worker, so that it is not pressed twice. */
  const starting = useRef(false);
  /** The recording file being opened, until something asked for after it takes its place. */
  const opening = useRef<File | null>(null);
  /** What the player has been told and has not dismissed: battles not started, files refused, changes not saved. */
  const [messages, setMessages] = useState<string[]>([]);
  /** Tells the player something. Told again while it still shows, it is not shown twice. */
  const tell = (message: string) => setMessages((had) => (had.includes(message) ? had : [...had, message]));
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
      const lastRadar = rememberedRadar(await remembered.readRadar().catch(() => null));
      if (!current) return;
      setRadar((chosen) => chosen ?? lastRadar);
      setRobots(read);
      // The first robot opens in the editor, if there is one.
      setSetup(tidySetup(kept, known(read, read.length > 0)));
    })();
    return () => {
      current = false;
      computation.current?.cancel();
    };
  }, [armoury, remembered]);

  useEffect(() => {
    let current = true;
    const waiting = setTimeout(() => {
      // If they cannot be checked now, Run says what is wrong.
      void checkVersions(robots).then(
        (found) => current && setRefusals(found),
        () => {},
      );
    }, CHECK_DELAY);
    return () => {
      current = false;
      clearTimeout(waiting);
    };
  }, [robots]);

  /** Takes in what was found of some robots, in place of what was known of the same versions. */
  const noteChecked = (checked: readonly Robot[], found: Refusals) => {
    const ids = new Set(checked.flatMap(({ versions }) => versions.map(({ id }) => id)));
    setRefusals((had) => new Map([...[...had].filter(([id]) => !ids.has(id)), ...found]));
  };

  // What was chosen is kept as chosen; what is shown and run leaves out robots deleted since.
  // With a sample robot's program on show there is no robot in the editor: none of the player's enters unasked.
  const edited = shown(robots, selection);
  const entered = edited.robot !== null;
  const tidy = useMemo(() => setup && tidySetup(setup, known(robots, entered)), [setup, robots, entered]);
  const editedName = edited.robot && edited.version ? `${edited.robot.name} v${edited.version.number}` : null;

  const change = (next: Setup) => {
    setSetup(next);
    void remembered.writeSetup(next).catch(() => {});
  };

  /** Everything the player chose to see. Until the last choice of radar has been read, it is every robot's. */
  const seen: ViewChoices = { ...view, radar: radar ?? "all" };
  const changeView = ({ radar: chosen, ...rest }: Partial<ViewChoices>) => {
    setView({ ...view, ...rest });
    if (chosen === undefined) return;
    setRadar(chosen);
    void remembered.writeRadar(chosen).catch(() => {});
  };

  /** Puts a recording on the battle screen in place of whatever was there. */
  const watch = (recording: Recording, sources: Entrant["source"][], fromFile?: string) => {
    setWatched(0);
    setPhase({
      is: "watching",
      recording,
      playback: createPlayback(recording.frames.length - 1),
      sources,
      ...(fromFile !== undefined && { fromFile }),
    });
  };

  /** Computes a battle from the setup and the programs as they stand, and plays it. */
  const run = async (seed: number) => {
    if (starting.current || !setup) return;
    starting.current = true;
    try {
      const all = await armoury.robots();
      const { robot, version } = shown(all, selection);
      const inEditor = robot && version ? { robot: robot.id, version: version.id } : null;
      const chosen = tidySetup(setup, known(all, inEditor !== null));
      const refused = setupRefusal(chosen, inEditor !== null);
      if (refused) return tell(refused);

      // The program in the editor is taken from the editor itself, as it stands this moment.
      const examined = inEditor && program.current ? await program.current.examine() : null;
      if (examined && !examined.converted)
        return tell(runRefusal(examined.problems) ?? "The program in the editor cannot be run.");

      const entered = lineUp(chosen, inEditor, all, sampleRobots);
      // No program of the player's that cannot fight enters a battle, whether or not it is the
      // one in the editor. Each is checked as the editor's own is, which needs no editor.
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
            const [{ checkProgram }, sandbox] = await Promise.all([import("./programCheck.ts"), theSandbox()]);
            const other = checkProgram(sandbox, written);
            if (other.refusal) return tell(entryRefusal(name, other.refusal));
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
      setScreen("battle");
      setPhase({ is: "computing", tick: 0, timeLimit });
      const sources = entered.map((entrant) => entrant.source);
      battle.recording.then(
        // Straight into playback.
        (recording) => computation.current === battle && watch(recording, sources),
        (error: Error) => {
          if (computation.current !== battle) return;
          tell(`The battle could not be computed: ${error.message}`);
          abandon();
        },
      );
    } catch (error) {
      tell(
        error instanceof Error
          ? `The battle could not be started: ${error.message}`
          : "The battle could not be started.",
      );
    } finally {
      starting.current = false;
    }
  };

  /** Leaves the battle being computed. There is no battle to go back to then, so the code screen opens. */
  const abandon = (note?: string) => {
    computation.current?.cancel();
    computation.current = null;
    setPhase({ is: "idle", ...(note !== undefined && { note }) });
    setScreen("code");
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
    if (!read.ok) return tell(`${file.name}: ${read.problem}`);
    computation.current?.cancel();
    computation.current = null;
    watch(read.recording, [], file.name);
    setScreen("battle");
  };

  /** Hands the player the recording as a file. */
  const save = async (recording: Recording) => {
    try {
      download(recordingFileName(recording), await packRecording(recording), "application/gzip");
    } catch {
      tell("The recording could not be saved.");
    }
  };

  /** Opens the code screen. The battle is paused, and keeps its place. */
  const openCode = () => {
    if (phase.is === "watching") phase.playback.pause();
    setScreen("code");
  };

  /** Opens a sample robot's program in the editor, to be read. */
  const openSample = (sample: string) => {
    setSelection({ robot: null, version: null, sample });
    setHighlight(null);
  };

  /** The way to show a line of a robot's program in the editor, or undefined for a robot that is not, or is no longer, one of the player's. */
  const lineShower = (robot: number | null) => {
    const source = phase.is === "watching" && robot !== null ? phase.sources[robot] : null;
    if (
      !source ||
      !robots.some((mine) => mine.id === source.robot && mine.versions.some((version) => version.id === source.version))
    )
      return undefined;
    return (line: number) => {
      setSelection({ robot: source.robot, version: source.version });
      setHighlight({ line });
      openCode();
    };
  };

  const downloadRecording = phase.is === "watching" && (
    <button type="button" className={styles.button} onClick={() => void save(phase.recording)}>
      Download recording
    </button>
  );
  const ready = tidy !== null;
  const computing = phase.is === "computing";
  const logged = phase.is === "watching" ? logBesideCode(phase.sources, watched) : null;

  const lastLog =
    phase.is === "watching" && logged !== null ? (
      <LogPanel recording={phase.recording} robot={logged} playback={phase.playback} onLine={lineShower(logged)} />
    ) : (
      <p className={styles.empty}>
        {phase.is === "idle" && phase.note ? `${phase.note} ` : ""}Run a battle and what your robot logged shows here.
      </p>
    );

  return (
    <main className={styles.screen}>
      {screen === "code" ? (
        <header className={styles.top}>
          <h1 className={styles.title}>Compile &amp; Conquer</h1>
          <button type="button" className={styles.button} onClick={() => fileInput.current!.click()}>
            Load recording
          </button>
          <button
            type="button"
            className={styles.button}
            disabled={phase.is === "idle"}
            onClick={() => setScreen("battle")}
          >
            Back to the battle ▶
          </button>
        </header>
      ) : (
        <header className={styles.top}>
          <button type="button" className={styles.button} onClick={openCode}>
            ◀ Back to the code
          </button>
          <ViewBar view={seen} onChange={changeView} />
          <span className={styles.seed}>
            {phase.is === "watching" &&
              `${phase.fromFile ? `${phase.fromFile} · ` : ""}${phase.recording.header.arena.name} · seed ${phase.recording.header.seed}`}
          </span>
          {downloadRecording}
          <button
            type="button"
            className={styles.run}
            disabled={!ready || computing}
            onClick={() => void run(newSeed())}
          >
            ▶ Run again
          </button>
        </header>
      )}
      <Messages
        messages={messages}
        onDismiss={(message) => setMessages((had) => had.filter((kept) => kept !== message))}
      />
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

      <div className={styles.code} hidden={screen !== "code"}>
        {ready && (
          <RobotsPanel
            armoury={armoury}
            samples={sampleRobots}
            checkVersions={checkVersions}
            refusals={refusals}
            onChecked={noteChecked}
            selection={selection}
            onSelect={(next) => {
              setSelection(next);
              setHighlight(null);
            }}
            onMessage={tell}
            onRobots={setRobots}
            onRefusal={setEditorRefusal}
            program={program}
            highlight={highlight}
          />
        )}
        <div className={styles.side}>
          <section className={styles.next} aria-label="Next battle">
            <div className={styles.nextHead}>
              <h2>Next battle</h2>
              <button
                type="button"
                className={styles.run}
                disabled={!ready || computing || editorRefusal !== null}
                onClick={() => void run(newSeed())}
              >
                ▶ Run
              </button>
            </div>
            {editorRefusal && (
              <p role="alert" className={styles.refusal}>
                {editorRefusal}
              </p>
            )}
            {!tidy ? (
              <p className={styles.empty}>Reading your setup…</p>
            ) : beside === "reference" ? (
              <div className={styles.folded}>
                <span>{setupSummary(tidy, editedName !== null)}</span>
                <button
                  type="button"
                  className={styles.button}
                  title="Put the reference away and open the setup"
                  onClick={() => setBeside("log")}
                >
                  Change
                </button>
              </div>
            ) : (
              <SetupPanel
                setup={tidy}
                onChange={change}
                arenas={systemArenas}
                samples={sampleRobots}
                robots={robots}
                refusals={refusals}
                edited={editedName}
              />
            )}
          </section>
          <section className={styles.beside} aria-label="Log and reference">
            <Tabs
              label="Beside the code"
              open={beside}
              onOpen={setBeside}
              tabs={[
                { name: "log", title: "Last battle's log", content: lastLog },
                { name: "reference", title: "Reference", content: <ReferencePanel onSample={openSample} /> },
              ]}
            />
          </section>
        </div>
      </div>

      <section className={styles.battle} aria-label="Battle" hidden={screen !== "battle"}>
        {phase.is === "watching" && (
          <BattlePlayer
            recording={phase.recording}
            playback={phase.playback}
            inSight={screen === "battle"}
            view={seen}
            selected={watched}
            onSelect={setWatched}
            onLogLine={lineShower(watched)}
            resultChoices={
              <>
                <button type="button" className={styles.button} onClick={() => void run(newSeed())}>
                  ▶ Run again, new start
                </button>
                {/* The same start is the battle on screen's seed with the setup as it stands: a recording from a file was no battle of this setup's. */}
                {!phase.fromFile && (
                  <button type="button" className={styles.button} onClick={() => void run(phase.recording.header.seed)}>
                    ▶ Run again, same start
                  </button>
                )}
                {downloadRecording}
              </>
            }
          />
        )}
        {phase.is === "computing" && (
          <div className={styles.waiting}>
            <p>Computing the battle…</p>
            <progress
              className={styles.progress}
              max={phase.timeLimit}
              value={phase.tick}
              aria-label="Battle computed"
            />
            <button
              type="button"
              className={styles.button}
              onClick={() => abandon("Battle abandoned. Nothing was recorded.")}
            >
              Cancel
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
