import { systemArenas, type Recording } from "@compile-and-conquer/engine";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Armoury } from "./armoury.ts";
import { battleEntries, checkVersions } from "./battleEntries.ts";
import { BattlePlayer } from "./BattlePlayer.tsx";
import styles from "./Playground.module.css";
import { firstSetup, lineUp, setupRefusal, setupSummary, tidySetup, type Known, type Setup } from "./battleSetup.ts";
import { ComputingPanel } from "./ComputingPanel.tsx";
import { logBesideCode } from "./logView.ts";
import { LogPanel } from "./LogPanel.tsx";
import { Messages } from "./Messages.tsx";
import { runRefusal } from "./problems.ts";
import type { ProgramHandle } from "./ProgramEditor.tsx";
import { rememberedRadar, type RadarChoice } from "./radar.ts";
import { ReferencePanel } from "./ReferencePanel.tsx";
import { RobotsPanel, shown, type Selection } from "./RobotsPanel.tsx";
import type { Robot, RobotStorage } from "./robotStorage.ts";
import { sampleRobots } from "./sampleRobots.ts";
import { SetupPanel } from "./SetupPanel.tsx";
import { Tabs } from "./Tabs.tsx";
import { newSeed, type Battle } from "./useBattle.ts";
import type { Refusals } from "./versionChecks.ts";
import { ViewBar, type ViewChoices } from "./ViewBar.tsx";

interface Props {
  battle: Battle;
  /** False while the window is laid out for a phone instead. */
  inSight: boolean;
  armoury: Armoury;
  /** Where the battle setup and the choice of radar are remembered from one visit to the next. */
  remembered: Pick<RobotStorage, "readSetup" | "writeSetup" | "readRadar" | "writeRadar">;
  /** Told the player's robots whenever they are read or changed here. */
  onRobots: (robots: Robot[]) => void;
}

const known = (robots: readonly Robot[], edited: boolean): Known => ({
  arenas: systemArenas.map((arena) => arena.name),
  samples: sampleRobots.map((sample) => sample.name),
  robots,
  edited,
});

/** How long after the robots last changed they are checked, in milliseconds: every keystroke in the editor changes one. */
const CHECK_DELAY = 250;

/**
 * The Playground, as two screens. The code screen has the player's robots, the code editor, the setup of the
 * next battle, and the last battle's log or the reference. The battle screen has the battle. Both are always
 * on the page and one is out of sight, so nothing is lost in going from one to the other.
 */
export function Playground({ battle, inSight, armoury, remembered, onRobots }: Props) {
  const { phase, screen, tell } = battle;
  /** The setup as the player last left it; null until what was remembered has been read. */
  const [setup, setSetup] = useState<Setup | null>(null);
  const [robots, setRobots] = useState<Robot[]>([]);
  /** Which versions of the robots cannot fight, as last checked. */
  const [refusals, setRefusals] = useState<Refusals>(new Map());
  const [selection, setSelection] = useState<Selection>({ robot: null, version: null });
  /** What is open under the setup. The reference folds the setup away, to make room for reading. */
  const [beside, setBeside] = useState<"log" | "reference">("log");
  /** The robot being watched in a battle, or null for none. In each battle it is the first until another is chosen. */
  const [chosen, setChosen] = useState<{ recording: Recording; robot: number | null } | null>(null);
  const watched = phase.is === "watching" && chosen?.recording === phase.recording ? chosen.robot : 0;
  /** What the player chose to see of a battle, kept from one battle to the next. */
  const [view, setView] = useState<Omit<ViewChoices, "radar">>({
    nameTags: true,
    closer: false,
    grid: false,
    trails: false,
  });
  /** The choice of radar; null until the player chooses or the last choice has been read. */
  const [radar, setRadar] = useState<RadarChoice | null>(null);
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

  /** Computes a battle from the setup and the programs as they stand, and plays it. */
  const run = (seed: number) =>
    battle.run(seed, "computer", async () => {
      const all = await armoury.robots();
      const { robot, version } = shown(all, selection);
      const inEditor = robot && version ? { robot: robot.id, version: version.id } : null;
      const chosen = tidySetup(setup, known(all, inEditor !== null));
      const refused = setupRefusal(chosen, inEditor !== null);
      if (refused) return { refused };

      // The program in the editor is taken from the editor itself, as it stands this moment.
      const examined = inEditor && program.current ? await program.current.examine() : null;
      if (examined && !examined.converted)
        return { refused: runRefusal(examined.problems) ?? "The program in the editor cannot be run." };

      const entrants = lineUp(chosen, inEditor, all, sampleRobots);
      const made = await battleEntries(
        entrants,
        inEditor && examined?.converted
          ? { version: inEditor.version, program: examined.program, converted: examined.converted }
          : null,
      );
      if ("refused" in made) return made;
      return { arena: chosen.arena, minutes: chosen.minutes, entrants, entries: made.entries };
    });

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
      battle.leave();
    };
  };

  const downloadRecording = phase.is === "watching" && (
    <button type="button" className={styles.button} onClick={() => void battle.save(phase.recording)}>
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
    <main className={styles.screen} hidden={!inSight}>
      {screen === "setup" ? (
        <header className={styles.top}>
          <h1 className={styles.title}>Compile &amp; Conquer</h1>
          <button type="button" className={styles.button} onClick={() => fileInput.current!.click()}>
            Load recording
          </button>
          <button type="button" className={styles.button} disabled={phase.is === "idle"} onClick={battle.goBack}>
            Back to the battle ▶
          </button>
        </header>
      ) : (
        <header className={styles.top}>
          <button type="button" className={styles.button} onClick={battle.leave}>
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
      <Messages messages={battle.messages} onDismiss={battle.dismiss} />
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
          if (file) void battle.load(file);
        }}
      />

      <div className={styles.code} hidden={screen !== "setup"}>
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
            onRobots={(read) => {
              setRobots(read);
              onRobots(read);
            }}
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
        {/* Only one player may move the battle on. */}
        {inSight && phase.is === "watching" && (
          <BattlePlayer
            recording={phase.recording}
            playback={phase.playback}
            inSight={screen === "battle"}
            view={seen}
            selected={watched}
            onSelect={(robot) => setChosen({ recording: phase.recording, robot })}
            onLogLine={lineShower(watched)}
            resultChoices={
              <>
                <button type="button" className={styles.button} onClick={() => void run(newSeed())}>
                  ▶ Run again, new start
                </button>
                {/* The same start is the battle on screen's seed with the setup as it stands: a recording from a file was no battle of this setup's. */}
                {phase.setUpOn === "computer" && (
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
          <ComputingPanel tick={phase.tick} timeLimit={phase.timeLimit} onCancel={battle.abandon} />
        )}
      </section>
    </main>
  );
}
