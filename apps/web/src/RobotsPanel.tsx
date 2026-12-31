import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  ArmouryRefusal,
  latestVersion,
  type Armoury,
  type ImportAnswer,
  type ImportChoice,
  type ImportMatch,
} from "./armoury.ts";
import { download } from "./download.ts";
import { EditorBoundary } from "./EditorBoundary.tsx";
import { ImportQuestion } from "./ImportQuestion.tsx";
import { importMessages } from "./importMessages.ts";
import type { ProgramHandle } from "./ProgramEditor.tsx";
import { backupFileName, openRobotFile, robotFileName } from "./robotFile.ts";
import type { Robot } from "./robotStorage.ts";
import type { SampleRobot } from "./sampleRobots.ts";
import { canFight, type Refusals, type VersionChecks } from "./versionChecks.ts";
import { whenEdited } from "./whenEdited.ts";
import styles from "./RobotsPanel.module.css";

/**
 * Which robot the panel is showing, and which of its versions: null is its latest. Or, in
 * their place, the sample robot whose program is on show, by name.
 */
export interface Selection {
  robot: string | null;
  version: string | null;
  sample?: string | null;
}

interface Props {
  armoury: Armoury;
  /** The sample robots, in ladder order: each can be read, and copied as a robot of the player's. */
  samples: readonly SampleRobot[];
  selection: Selection;
  onSelect: (selection: Selection) => void;
  /** The way to check which versions of robots just imported cannot fight. */
  checkVersions: VersionChecks;
  /** Which versions of the player's robots are known to be unable to fight. */
  refusals: Refusals;
  /** Told of robots just imported, and which of their versions cannot fight. */
  onChecked: (robots: readonly Robot[], found: Refusals) => void;
  /** Told the robots whenever they are read or change. */
  onRobots?: (robots: Robot[]) => void;
  /** Told what the player should know, such as why something asked for was refused, in words for them. */
  onMessage: (message: string) => void;
  /** Told why the program in the editor may not be run, or null when it may or when no editor is open. */
  onRefusal?: (refusal: string | null) => void;
  /** Held while an editor is open: the way to ask it for the program as it stands. */
  program?: { current: ProgramHandle | null };
  /** A line of the program on show to highlight. */
  highlight?: { line: number } | null;
}

/** A file whose robots the player has to be asked about. */
interface Asking {
  fileName: string;
  text: string;
  matches: ImportMatch[];
}

/**
 * The robot and version that are on show for a selection: the first robot and the latest
 * version, unless others are picked. None of the player's is on show while a sample robot is.
 */
export function shown(robots: readonly Robot[], selection: Selection) {
  const robot = selection.sample
    ? null
    : (robots.find((candidate) => candidate.id === selection.robot) ?? robots[0] ?? null);
  const latest = robot && latestVersion(robot);
  const version = robot && (robot.versions.find((candidate) => candidate.id === selection.version) ?? latest);
  return { robot, latest, version };
}

const fetchEditor = () => lazy(() => import("./ProgramEditor.tsx"));

/**
 * The player's robots, as two columns of the screen: the list, then the versions of the robot
 * picked with the code editor on the version picked. Every edit is saved as it is made; there is nothing to save by hand.
 */
export function RobotsPanel({
  armoury,
  samples,
  checkVersions,
  refusals,
  onChecked,
  selection,
  onSelect,
  onMessage,
  onRobots,
  onRefusal,
  program,
  highlight,
}: Props) {
  /** Null until the robots have been read. */
  const [robots, setRobots] = useState<Robot[] | null>(null);
  /** True while the robots could not be read at all: that is not the same as having none. */
  const [unread, setUnread] = useState(false);
  /** True while something asked of the armoury is still being done, so that it is not asked twice. */
  const [busy, setBusy] = useState(false);
  const acting = useRef(false);
  /** The name being typed for the robot on show, while it differs from the name it has. */
  const [naming, setNaming] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [kept, setKept] = useState<boolean | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  /** The file whose robots the player is being asked about, while they are. */
  const [asking, setAsking] = useState<Asking | null>(null);
  /** True while an import is being done. What is typed then could be saved over what it brings in, so nothing can be. */
  const [importing, setImporting] = useState(false);
  /** How many imports have been done, for the editor to open afresh after each. */
  const [imports, setImports] = useState(0);
  /** Whether the list is open in a window too narrow for it to have a place of its own. In a wider one it always shows. */
  const [listOpen, setListOpen] = useState(false);
  const listButton = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLElement>(null);
  const openList = () => {
    // On the page before the keyboard is sent to it.
    flushSync(() => setListOpen(true));
    const chosen = list.current?.querySelector<HTMLElement>("[aria-current=true]");
    (chosen ?? list.current?.querySelector("button"))?.focus();
  };
  /** Puts the list away. The keyboard goes back to its button, unless it is already somewhere else. */
  const closeList = useCallback(() => {
    const at = document.activeElement;
    if (at === document.body || list.current?.contains(at)) listButton.current?.focus();
    setListOpen(false);
  }, []);
  // While the list is open, Escape and a press anywhere else put it away, wherever the keyboard is.
  useEffect(() => {
    if (!listOpen) return;
    const escaped = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeList();
    };
    const pressed = ({ target }: PointerEvent) => {
      if (target instanceof Node && !list.current?.contains(target) && !listButton.current?.contains(target))
        setListOpen(false);
    };
    document.addEventListener("keydown", escaped);
    document.addEventListener("pointerdown", pressed);
    return () => {
      document.removeEventListener("keydown", escaped);
      document.removeEventListener("pointerdown", pressed);
    };
  }, [listOpen, closeList]);
  // The code editor brings Monaco with it, so it is fetched only when a robot is first
  // shown. A fetch that failed is made again by counting up.
  const [{ editorFetch, ProgramEditor }, setEditor] = useState(() => ({
    editorFetch: 0,
    ProgramEditor: fetchEditor(),
  }));
  const retryEditor = () =>
    setEditor((failed) => ({ editorFetch: failed.editorFetch + 1, ProgramEditor: fetchEditor() }));

  const everRead = useRef(false);
  const reload = useCallback(async () => {
    try {
      setRobots(await armoury.robots());
      everRead.current = true;
      setUnread(false);
    } catch {
      // What was last read stays on show; if nothing ever was, the panel says so and no more. In a
      // narrow window it opens to say it.
      setUnread(true);
      if (!everRead.current) setListOpen(true);
    }
  }, [armoury]);

  const reported = useRef(onRobots);
  useLayoutEffect(() => {
    reported.current = onRobots;
  });
  useEffect(() => {
    if (robots) reported.current?.(robots);
  }, [robots]);

  useEffect(() => {
    // Nothing is set until the armoury has answered, so this is not a second render on the heels of the first.
    // oxlint-disable-next-line react/set-state-in-effect
    void reload();
    // The browser is asked not to clear the robots away when it runs short of space. It may refuse.
    void navigator.storage
      ?.persist?.()
      .then(setKept)
      .catch(() => setKept(false));
  }, [reload]);

  // Another tab may have changed the robots while this one was out of sight: coming back
  // to it reads them again, before anything stale can be typed into.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") void reload();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [reload]);

  /** Does something to the armoury, tells the player why if it is refused, and shows the robots as they then stand. */
  const act = async (work: () => Promise<unknown>) => {
    // One thing at a time: a second click while the first is being done is ignored.
    if (acting.current) return;
    acting.current = true;
    setBusy(true);
    try {
      await work();
    } catch (error) {
      onMessage(error instanceof ArmouryRefusal ? error.message : "That could not be saved to this browser's storage.");
    }
    await reload();
    acting.current = false;
    setBusy(false);
  };

  const { robot, latest, version } = shown(robots ?? [], selection);
  const frozen = version !== latest;
  const sample = samples.find((candidate) => candidate.name === selection.sample) ?? null;

  const select = (next: Selection) => {
    setNaming(null);
    setConfirmingDelete(false);
    closeList();
    onSelect(next);
  };

  const rename = () => {
    if (!robot || naming === null) return;
    if (naming.trim() === robot.name) return setNaming(null);
    // Whether or not the name is accepted, the box goes back to showing the name the robot has.
    void act(() => armoury.rename(robot.id, naming)).then(() => setNaming(null));
  };

  /** Brings in the robots of a file and tells the player what they should know, or gives what they have to be asked first. */
  const importText = async (fileName: string, text: string, answer?: ImportAnswer): Promise<Asking | null> => {
    const outcome = await armoury.importRobots(text, answer);
    if (outcome.is === "refused") {
      onMessage(`${fileName}: ${outcome.problem}`);
      return null;
    }
    if (outcome.is === "asking") return { fileName, text, matches: outcome.matches };
    let found: Refusals = new Map();
    try {
      found = await checkVersions(outcome.robots);
    } catch {
      onMessage(`${fileName}: The robots are here, but whether they can fight could not be checked. Run will check.`);
    }
    for (const message of importMessages(outcome, found)) onMessage(message);
    if (outcome.robots.length > 0) {
      const now = await armoury.robots();
      // Together, so that no version is offered that is known to be unable to fight, and the editor opens
      // afresh on what was brought in: a replaced version may have the id it had.
      onChecked(outcome.robots, found);
      setRobots(now);
      setImports((count) => count + 1);
      select({ robot: outcome.robots[0]!.id, version: null });
    }
    return null;
  };

  /** Does an import, and then asks what it has to ask: by then the panel is ready to act on the answer. */
  const actOnImport = async (work: () => Promise<Asking | null>) => {
    let next: Asking | null = null;
    setImporting(true);
    await act(async () => {
      next = await work();
    });
    setImporting(false);
    setAsking(next);
  };

  const importFile = (file: File) =>
    actOnImport(async () => {
      let opened: Awaited<ReturnType<typeof openRobotFile>>;
      try {
        opened = await openRobotFile(file);
      } catch {
        opened = { ok: false, problem: "The file could not be read." };
      }
      if (opened.ok) return importText(file.name, opened.text);
      onMessage(`${file.name}: ${opened.problem}`);
      return null;
    });

  const answerImport = (choice: ImportChoice | null) => {
    setAsking(null);
    if (!asking || !choice) return;
    const { fileName, text, matches } = asking;
    void actOnImport(() => importText(fileName, text, { choice, matches }));
  };

  return (
    <>
      {asking && <ImportQuestion fileName={asking.fileName} matches={asking.matches} onAnswer={answerImport} />}
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <section
        ref={list}
        className={`${styles.panel} ${listOpen ? styles.open : ""}`}
        aria-label="Robots"
        onBlur={({ currentTarget, relatedTarget }) => {
          // Tab has gone on past the list. With nothing taking its place, the keyboard has only left the page, as for choosing a file.
          if (relatedTarget && relatedTarget !== listButton.current && !currentTarget.contains(relatedTarget))
            setListOpen(false);
        }}
      >
        <h2 className={styles.panelHead}>My robots</h2>
        <div className={styles.notice}>
          <span>
            Your robots are kept only in this browser, on this computer.
            {kept === false ? " The browser may clear them if it runs short of space." : ""} Clearing this site's data
            deletes them.
          </span>
          <button
            type="button"
            className={styles.button}
            disabled={busy || robots === null}
            onClick={() =>
              void act(async () => download(backupFileName(new Date()), await armoury.exportAll(), "application/json"))
            }
          >
            Back up
          </button>
        </div>

        <div className={styles.bar}>
          <button
            type="button"
            className={styles.button}
            disabled={busy || robots === null}
            onClick={() => void act(async () => select({ robot: (await armoury.create()).id, version: null }))}
          >
            New robot
          </button>
          <button
            type="button"
            className={styles.button}
            disabled={busy || robots === null}
            onClick={() => fileInput.current!.click()}
          >
            Import
          </button>
          <input
            ref={fileInput}
            // Every type of file is offered: a file is judged by what is in it, not by its name.
            type="file"
            hidden
            aria-label="Robot file"
            onChange={(event) => {
              const file = event.target.files?.[0];
              // Cleared so that choosing the same file again is still a choice.
              event.target.value = "";
              if (file) void importFile(file);
            }}
          />
        </div>

        {unread && (
          <div className={styles.confirm} role="alert">
            <span>Your robots could not be read from this browser's storage. They have not been deleted.</span>
            <button type="button" className={styles.button} onClick={() => void reload()}>
              Try again
            </button>
          </div>
        )}
        {robots === null ? (
          !unread && <p className={styles.empty}>Reading your robots…</p>
        ) : robots.length === 0 ? (
          <p className={styles.empty}>You have no robots yet. Make one with New robot, or import a robot file.</p>
        ) : (
          <ul className={styles.list} aria-label="Your robots">
            {robots.map((listed) => (
              <li key={listed.id}>
                <button
                  type="button"
                  className={listed.id === robot?.id ? styles.picked : styles.row}
                  aria-current={listed.id === robot?.id}
                  onClick={() => select({ robot: listed.id, version: null })}
                >
                  <span className={styles.name}>{listed.name}</span>
                  <span className={styles.version}>v{latestVersion(listed).number}</span>
                  <span className={styles.edited}>
                    {!canFight(listed, refusals) && <span className={styles.unable}>Cannot fight · </span>}
                    {whenEdited(listed.edited)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <h2 className={styles.panelHead}>Sample robots</h2>
        <ul className={styles.samples} aria-label="Sample robots">
          {samples.map((listed) => (
            <li key={listed.name}>
              <button
                type="button"
                className={listed === sample ? styles.picked : styles.row}
                aria-current={listed === sample}
                title={listed.description}
                onClick={() => select({ robot: null, version: null, sample: listed.name })}
              >
                <span className={styles.name}>{listed.name}</span>
                <span className={styles.version}>level {listed.level}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className={styles.editing} aria-label="Editor">
        {/* One bar whatever is on show, so that its button is one button and keeps the keyboard. */}
        <div className={robot || sample ? styles.bar : styles.emptyBar}>
          <button
            ref={listButton}
            type="button"
            className={styles.showList}
            aria-expanded={listOpen}
            onClick={listOpen ? closeList : openList}
          >
            <span aria-hidden="true">☰</span> Robots
          </button>
          {sample && (
            <>
              <span className={styles.sampleName}>
                {sample.name} <span className={styles.version}>sample robot · level {sample.level}</span>
              </span>
              <button
                type="button"
                className={styles.button}
                disabled={busy || robots === null}
                title={`Make a robot of your own that starts as a copy of ${sample.name}`}
                onClick={() =>
                  void act(async () => select({ robot: (await armoury.createCopy(sample)).id, version: null }))
                }
              >
                Copy as a new robot
              </button>
            </>
          )}
          {robot && version && latest && (
            <>
              <input
                className={styles.nameInput}
                aria-label="Robot name"
                value={naming ?? robot.name}
                onChange={(event) => setNaming(event.target.value)}
                onBlur={rename}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                  if (event.key === "Escape") setNaming(null);
                }}
              />
              <select
                className={styles.button}
                aria-label="Version"
                value={version.id}
                onChange={(event) =>
                  select({ robot: robot.id, version: event.target.value === latest.id ? null : event.target.value })
                }
              >
                {robot.versions.map((listed) => (
                  <option key={listed.id} value={listed.id}>
                    v{listed.number}
                    {` (${listed === latest ? "latest" : "frozen"}${refusals.has(listed.id) ? ", cannot fight" : ""})`}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={styles.button}
                disabled={busy}
                title={
                  frozen
                    ? `Start version ${latest.number + 1} as a copy of version ${version.number}`
                    : `Freeze version ${version.number} and start version ${latest.number + 1} as a copy`
                }
                onClick={() =>
                  void act(async () => {
                    await armoury.evolve(robot.id, version.id);
                    select({ robot: robot.id, version: null });
                  })
                }
              >
                {frozen ? `Evolve from v${version.number}` : "Evolve"}
              </button>
              <button
                type="button"
                className={styles.button}
                disabled={busy}
                onClick={() =>
                  void act(async () =>
                    download(robotFileName(robot), await armoury.exportRobot(robot.id), "application/json"),
                  )
                }
              >
                Export
              </button>
              <button
                type="button"
                className={styles.button}
                onClick={() => {
                  setConfirmingDelete(true);
                }}
              >
                Delete
              </button>
            </>
          )}
        </div>
        {robots !== null && !robot && !sample && (
          <p className={styles.empty}>Make a robot and its program opens here.</p>
        )}
        {sample && (
          <>
            <p className={styles.frozen}>
              {sample.description} A sample robot's program can be read, but not changed: copy it to make a robot of
              your own that starts from it.
            </p>
            <EditorBoundary key={editorFetch} onRetry={retryEditor}>
              <Suspense fallback={<p className={styles.empty}>Loading the editor…</p>}>
                <ProgramEditor
                  // A fresh editor for each sample, as for each version.
                  key={`sample ${sample.name}`}
                  program={sample.program}
                  readOnly
                  onChange={() => {}}
                  highlight={highlight}
                />
              </Suspense>
            </EditorBoundary>
          </>
        )}
        {robot && version && latest && (
          <>
            {confirmingDelete && (
              <div className={styles.confirm} role="alertdialog" aria-label="Delete robot">
                <span>
                  Delete {robot.name} and{" "}
                  {robot.versions.length === 1 ? "its one version" : `all ${robot.versions.length} of its versions`}?
                  This cannot be undone.
                </span>
                <button
                  type="button"
                  className={styles.danger}
                  disabled={busy}
                  onClick={() =>
                    void act(async () => {
                      await armoury.remove(robot.id);
                      select({ robot: null, version: null });
                    })
                  }
                >
                  Delete {robot.name}
                </button>
                <button type="button" className={styles.button} onClick={() => setConfirmingDelete(false)}>
                  Keep it
                </button>
              </div>
            )}
            {frozen && (
              <p className={styles.frozen}>
                Version {version.number} is frozen: it can fight, but not be changed. Evolve from it to carry on from
                here.
              </p>
            )}
            {!frozen && <p className={styles.saved}>Every change is saved as you type.</p>}
            <EditorBoundary key={editorFetch} onRetry={retryEditor}>
              <Suspense fallback={<p className={styles.empty}>Loading the editor…</p>}>
                <ProgramEditor
                  // A fresh editor for each version, so one version's text and undo never reach another, and after an import.
                  key={`${imports} ${version.id}`}
                  program={version.program}
                  readOnly={frozen || importing}
                  onChange={(program) => {
                    void armoury.edit(robot.id, version.id, program).then(
                      // Saved: the list shows the new time without the robots being read again.
                      (saved) => setRobots((had) => had && had.map((kept) => (kept.id === saved.id ? saved : kept))),
                      (error: unknown) => {
                        // The editor stays as it is, on this version, so that nothing typed is lost:
                        // if the version has been frozen from another tab, it turns read-only here.
                        onSelect({ robot: robot.id, version: version.id });
                        onMessage(
                          error instanceof ArmouryRefusal
                            ? `${error.message} What you typed since is not saved, but is still in the editor to copy.`
                            : "Your last change could not be saved to this browser's storage.",
                        );
                        void reload();
                      },
                    );
                  }}
                  onRefusal={onRefusal}
                  handle={program}
                  highlight={highlight}
                />
              </Suspense>
            </EditorBoundary>
          </>
        )}
      </section>
    </>
  );
}
