import type { LogEntry, Recording } from "@compile-and-conquer/engine";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { resultHeadline, resultRows } from "./battleResult.ts";
import styles from "./BattleScreen.module.css";
import { createBattleView, type BattleView, type ViewOptions } from "./battleView.ts";
import { commentary, destructions } from "./commentary.ts";
import { download } from "./download.ts";
import { entriesReached, entryText } from "./logView.ts";
import { colourOf } from "./look/theme.ts";
import { createPlayback, SPEEDS, TICKS_PER_SECOND } from "./playback.ts";
import { readingsAt, type WeaponReadings } from "./readings.ts";
import { logFileName, logText } from "./recordingFile.ts";

function clockText(time: number, lastTick: number): string {
  const seconds = Math.floor(time / TICKS_PER_SECOND);
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return `tick ${Math.floor(time)} / ${lastTick} · ${clock}`;
}

const robotColour = (robot: number) => ({ "--robot": colourOf(robot) }) as React.CSSProperties;
const weaponText = ({ ammo, reloadTicks }: WeaponReadings) =>
  `${ammo} ammo, ${reloadTicks > 0 ? `reload ${reloadTicks}` : ammo > 0 ? "ready" : "empty"}`;

/**
 * Keeps a list of timed rows in step with playback: rows not yet reached are dimmed and the
 * latest is highlighted and kept in sight. The rows are all on the page from the start, and
 * only those whose state changed are touched, so this is cheap enough to do on every animation frame.
 */
function createMarker(list: () => HTMLElement | null, items: () => readonly { tick: number }[]) {
  let marked: { rows: HTMLCollection | null; reached: number } = { rows: null, reached: -1 };
  return (time: number) => {
    const rows = list()?.children ?? null;
    const reached = entriesReached(items(), time);
    if (!rows || (rows === marked.rows && reached === marked.reached)) return;
    // Unless another list has taken this one's place, only the rows between the old mark and the new.
    const from = rows === marked.rows ? Math.min(reached, marked.reached) - 1 : 0;
    const to = rows === marked.rows ? Math.max(reached, marked.reached) : rows.length;
    for (let i = Math.max(0, from); i < to && i < rows.length; i++) {
      rows[i]!.classList.toggle(styles.future!, i >= reached);
      rows[i]!.classList.toggle(styles.latest!, i === reached - 1);
    }
    if (reached > 0) rows[reached - 1]?.scrollIntoView({ block: "nearest" });
    else list()!.scrollTop = 0;
    marked = { rows, reached };
  };
}

/** What the robot being watched would read about itself at a tick. */
function Readings({ recording, robot, tick }: { recording: Recording; robot: number; tick: number }) {
  const readings = readingsAt(recording, robot, tick);
  const { budget } = readings;
  const reading = (name: string, value: React.ReactNode) => (
    <div>
      <dt>{name}</dt>
      <dd>{value}</dd>
    </div>
  );
  return (
    <dl className={styles.readings} aria-label={`${recording.header.robots[robot]!.name}'s readings`}>
      {reading("position", `${Math.round(readings.x)}, ${Math.round(readings.y)}`)}
      {reading("health", readings.destroyed ? "0 (destroyed)" : Math.round(readings.health * 10) / 10)}
      {reading("heading", `${Math.round(readings.heading)}°`)}
      {reading("gun", weaponText(readings.gun))}
      {reading("turret", `${Math.round(readings.turretHeading)}°`)}
      {reading("missile", weaponText(readings.missile))}
      {reading("speed", readings.speed.toFixed(1))}
      {reading(
        "budget",
        budget === null ? (
          "not in this recording"
        ) : budget.of === "setup" ? (
          // Before the first tick the figure is setup's, which has a larger budget of its own.
          `setup used ${budget.used} of ${budget.allowed}`
        ) : (
          <>
            <span className={styles.pips} aria-hidden="true">
              {Array.from({ length: budget.allowed }, (_, unit) => (
                <i
                  key={unit}
                  className={
                    unit < budget.used ? (budget.used === budget.allowed ? styles.pipSpent : styles.pipUsed) : undefined
                  }
                />
              ))}
            </span>
            {budget.used} of {budget.allowed} used
          </>
        ),
      )}
    </dl>
  );
}

interface ResultTableProps {
  recording: Recording;
  selected: number | null;
  onSelect: (robot: number) => void;
}

/** How a battle came out: the short table first, with the details of the robot chosen in it unfolded under its row. */
function ResultTable({ recording, selected, onSelect }: ResultTableProps) {
  // A robot is selected from the start, but its details wait until they are asked for.
  const [unfolded, setUnfolded] = useState(false);
  return (
    <>
      <h2 className={styles.resultHead}>{resultHeadline(recording)}</h2>
      <div className={styles.resultTable}>
        <table>
          <thead>
            <tr>
              <th aria-label="Place" />
              <th>Robot</th>
              <th>Health</th>
              <th>Damage dealt</th>
              <th>Damage taken</th>
              <th>Kills</th>
              <th>Survived</th>
            </tr>
          </thead>
          <tbody>
            {resultRows(recording).map((row) => {
              const open = unfolded && row.robot === selected;
              return (
                <Fragment key={row.robot}>
                  <tr
                    className={row.robot === selected ? styles.resultSelected : undefined}
                    onClick={() => {
                      onSelect(row.robot);
                      setUnfolded(!open);
                    }}
                  >
                    <td>{row.place}</td>
                    <td>
                      {/* For the keyboard: pressing it is a click on the row. */}
                      <button type="button" className={styles.resultName} aria-expanded={open}>
                        <i className={styles.dot} style={robotColour(row.robot)} />
                        {row.name}
                      </button>
                    </td>
                    <td>{row.health}</td>
                    <td>{row.damageDealt}</td>
                    <td>{row.damageTaken}</td>
                    <td>{row.kills}</td>
                    <td>{row.survived}</td>
                  </tr>
                  {open && (
                    <tr className={styles.resultDetails}>
                      <td colSpan={7}>
                        <table aria-label={`${row.name}'s details`}>
                          <thead>
                            <tr>
                              <th>Weapon</th>
                              <th>Used</th>
                              <th>Hit another robot</th>
                              <th>Damage done</th>
                            </tr>
                          </thead>
                          <tbody>
                            {row.weapons.map((weapon) => (
                              <tr key={weapon.name}>
                                <td>{weapon.name}</td>
                                <td>{weapon.used}</td>
                                <td>{weapon.hit}</td>
                                <td>{weapon.damage}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        <p>Health lost to itself: {row.damageToSelf}</p>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** One list for every robot without a log, so that nothing built from it is built again on each render. */
const NO_LOG: readonly LogEntry[] = [];

interface Props {
  recording: Recording;
  /** Further choices, shown with the choices of what to draw. */
  children?: React.ReactNode;
  /** Further choices offered with the result, after watching again. */
  resultChoices?: React.ReactNode;
  /** Told when a log entry that names a line of its robot's program is clicked. */
  onLogLine?: (robot: number, line: number) => void;
}

/**
 * Plays a recording back. The arena and the commentary on the whole battle are on one side;
 * on the other are the roster of all robots and the selected robot's readings and log, if one is selected.
 * Under them are the playback controls and the choices of what to show. When playback ends,
 * or when asked, the result is shown over the arena.
 */
export function BattlePlayer({ recording, children, resultChoices, onLogLine }: Props) {
  const lastTick = recording.frames.length - 1;
  // Each recording is played by a playback of its own, even if it is as long as the last.
  // oxlint-disable-next-line react/exhaustive-deps
  const playback = useMemo(() => createPlayback(lastTick), [recording, lastTick]);
  const robots = recording.header.robots;

  // React knows which tick is showing, for the roster and the readings, and whether the battle
  // is playing, for the button. The moving picture, the clock, the scrub bar and the marks on
  // the log and the commentary are put straight on the page on every animation frame.
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  // Held within this recording, whatever was showing of the one before it.
  const tick = Math.max(0, Math.min(lastTick, time));
  const [speed, setSpeed] = useState(1);
  // The result is shown once playback has run to the end, or when asked for, and for as long as the end is what is showing.
  const [resultShown, setResultShown] = useState(false);
  const [options, setOptions] = useState<ViewOptions>({ grid: false, trails: false, allScans: false, closer: false });
  const arenaRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<BattleView | null>(null);
  // Without 3D there is no picture, but the battle can still be followed by everything round it.
  const [undrawable, setUndrawable] = useState(false);
  const clockRef = useRef<HTMLSpanElement>(null);
  const scrubRef = useRef<HTMLInputElement>(null);

  // The robot being watched: its radar arc is drawn, its readings and log are shown, and the closer view
  // follows it. With none, the closer view follows the action.
  const [chosen, setSelected] = useState<number | null>(0);
  const selected = chosen === null ? null : Math.min(chosen, robots.length - 1);
  // A recording can come without a robot's private part, and so without its log.
  const privatePart = selected === null ? null : (recording.private[selected] ?? null);
  const log = privatePart?.log ?? NO_LOG;
  const logRef = useRef<HTMLOListElement>(null);
  const feed = useMemo(() => commentary(recording), [recording]);
  const feedRef = useRef<HTMLOListElement>(null);
  const destroyed = useMemo(() => destructions(recording), [recording]);

  // What is drawn, and so what a click is on.
  const shown: ViewOptions = { ...options, selected };
  // What the drawing loop reads afresh on every frame.
  const showing = useRef({ log, feed, shown, onLogLine });
  useLayoutEffect(() => {
    showing.current = { log, feed, shown, onLogLine };
  });

  // One view serves every recording: a browser is slow to set up drawing in 3D. This comes before the loop that draws with it.
  useEffect(() => {
    let view: BattleView;
    try {
      view = createBattleView(arenaRef.current!);
    } catch (error) {
      console.error("The battle cannot be drawn.", error);
      // oxlint-disable-next-line react/set-state-in-effect
      setUndrawable(true);
      return;
    }
    viewRef.current = view;
    return () => {
      viewRef.current = null;
      view.dispose();
    };
  }, []);

  useEffect(() => {
    playback.setSpeed(speed);
    playback.play();
    // Put away before the new recording is painted, not a frame later when the loop first runs.
    // oxlint-disable-next-line react/set-state-in-effect
    setResultShown(false);
    const markLog = createMarker(
      () => logRef.current,
      () => showing.current.log,
    );
    const markFeed = createMarker(
      () => feedRef.current,
      () => showing.current.feed,
    );
    let previous = performance.now();
    let request = requestAnimationFrame(function loop(now) {
      // A tab left in the background must not leap ahead when it comes back. And the first
      // frame's time can be a moment before the clock read above: time never runs backwards.
      const ended = playback.advance(Math.max(0, Math.min(100, now - previous)));
      previous = now;
      if (ended) setResultShown(true);
      else if (playback.time < lastTick) setResultShown(false);
      viewRef.current?.draw(recording, playback.time, showing.current.shown);
      clockRef.current!.textContent = clockText(playback.time, lastTick);
      scrubRef.current!.value = String(Math.floor(playback.time));
      markLog(playback.time);
      markFeed(playback.time);
      setPlaying(playback.playing);
      setTime(Math.floor(playback.time));
      request = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(request);
    // The speed is passed on when it is chosen; here it only carries over to a new recording.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [recording, playback, lastTick]);

  const { startHealth } = recording.header.ruleset;

  // The lists are built once for each log and each battle, not on every tick. A click anywhere on a
  // row goes to its moment. The tick is a button so that the keyboard can do the same: pressing it is
  // a click on the row. The row itself is not one, because a button's text cannot be selected to copy.
  const logList = useMemo(
    () => (
      // A fresh list for each robot, so marks made on one log never carry over to another.
      <ol key={selected} ref={logRef} className={styles.log}>
        {log.map((entry, i) => (
          // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
          <li
            key={i}
            className={`${"note" in entry ? styles.gameNote : styles.entry} ${styles.future}`}
            onClick={() => {
              playback.seek(entry.tick);
              if (entry.line !== null && selected !== null) showing.current.onLogLine?.(selected, entry.line);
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
    [log, selected, playback],
  );
  const feedList = useMemo(
    () => (
      <ol ref={feedRef} className={styles.feed}>
        {feed.map((comment, i) => (
          // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
          <li
            key={i}
            className={`${styles.comment} ${styles.future}`}
            style={comment.robot === null ? undefined : robotColour(comment.robot)}
            onClick={() => playback.seek(comment.tick)}
          >
            <button type="button" className={styles.entryTick} aria-label={`Go to tick ${comment.tick}`}>
              {comment.tick}
            </button>
            <span className={styles.entryText}>{comment.text}</span>
          </li>
        ))}
      </ol>
    ),
    [feed, playback],
  );

  const option = (name: "grid" | "trails" | "allScans", label: string) => (
    <label className={styles.option}>
      <input
        type="checkbox"
        checked={options[name] ?? false}
        onChange={(event) => setOptions({ ...options, [name]: event.target.checked })}
      />
      {label}
    </label>
  );

  // Why the selected robot has no log to show or to download, or null when it has one.
  const noLog =
    log.length > 0
      ? null
      : privatePart
        ? "Nothing was logged in this battle."
        : "This recording does not include this robot's log.";
  // An empty log would download as an empty file, which looks like something gone wrong: the button is not offered.
  const downloadLog = (robot: number, label: string, className: string | undefined) => (
    <button
      type="button"
      className={className}
      disabled={noLog !== null}
      title={noLog ?? undefined}
      onClick={() => download(logFileName(recording, robot), logText(log), "text/plain")}
    >
      {label}
    </button>
  );

  return (
    <div className={styles.player}>
      <div className={styles.stage}>
        {/* A click on a robot chooses it. For the keyboard, the list of robots beside the arena does the same. */}
        {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
        <div
          ref={arenaRef}
          className={styles.arena}
          onClick={(event) => {
            const robot =
              viewRef.current?.robotAt(recording, playback.time, shown, event.clientX, event.clientY) ?? null;
            if (robot !== null) setSelected(robot);
          }}
        >
          {undrawable && (
            <p role="alert" className={styles.undrawable}>
              This browser cannot draw in 3D, so the arena is not shown. Turning on hardware acceleration in its
              settings may help. The commentary, readings, logs and result work as usual.
            </p>
          )}
        </div>
        <section className={styles.commentary} aria-label="Commentary">
          <div className={styles.panelHead}>Commentary · the whole battle</div>
          {feedList}
        </section>
        {resultShown && (
          <section className={styles.result} aria-label="Result">
            <ResultTable recording={recording} selected={selected} onSelect={setSelected} />
            <div className={styles.choices}>
              <button
                type="button"
                className={styles.button}
                onClick={() => {
                  playback.seek(0);
                  playback.play();
                }}
              >
                ↺ Watch again
              </button>
              {resultChoices}
              {selected !== null && downloadLog(selected, `Download ${robots[selected]!.name}'s log`, styles.button)}
            </div>
          </section>
        )}
      </div>
      <aside className={styles.panel}>
        <div className={styles.roster} role="group" aria-label="Robots">
          {robots.map((robot, i) => {
            const { health } = recording.frames[tick]!.robots[i]!;
            return (
              <button
                key={i}
                type="button"
                aria-pressed={i === selected}
                className={`${i === selected ? styles.selectedCard : styles.card} ${health === 0 ? styles.fallen : ""}`}
                style={robotColour(i)}
                title={
                  i === selected ? "Click again to watch no robot: the closer view then follows the action" : undefined
                }
                onClick={() => setSelected(i === selected ? null : i)}
              >
                <span className={styles.cardName}>{robot.name}</span>
                <span className={styles.cardHealth}>{health === 0 ? "destroyed" : Math.ceil(health)}</span>
                <span className={styles.cardBar}>
                  <i style={{ width: `${(health / startHealth) * 100}%` }} />
                </span>
              </button>
            );
          })}
        </div>
        {selected === null ? (
          <p className={styles.logEmpty}>Select a robot to see its readings and its log.</p>
        ) : (
          <>
            <Readings recording={recording} robot={selected} tick={tick} />
            <div className={styles.panelHead}>
              <span>Log · click an entry to jump to its tick and its line</span>
              {downloadLog(selected, "Download log", styles.smallButton)}
            </div>
            {noLog !== null ? <p className={styles.logEmpty}>{noLog}</p> : logList}
          </>
        )}
      </aside>
      <div className={styles.controls}>
        <div className={styles.transport}>
          <button
            type="button"
            className={styles.play}
            aria-label={playing ? "Pause" : "Play"}
            onClick={() => (playback.playing ? playback.pause() : playback.play())}
          >
            {playing ? "❚❚" : "▶"}
          </button>
          <button
            type="button"
            className={styles.play}
            aria-label="Back one tick"
            title="Back one tick"
            onClick={() => playback.step(-1)}
          >
            ◂
          </button>
          <button
            type="button"
            className={styles.play}
            aria-label="On one tick"
            title="On one tick"
            onClick={() => playback.step(1)}
          >
            ▸
          </button>
          <span role="group" aria-label="Speed">
            {SPEEDS.map((choice) => (
              <button
                key={choice}
                type="button"
                aria-pressed={choice === speed}
                className={choice === speed ? styles.selectedSpeed : styles.speed}
                onClick={() => {
                  playback.setSpeed(choice);
                  setSpeed(choice);
                }}
              >
                {choice}×
              </button>
            ))}
          </span>
          <span className={styles.scrub}>
            {destroyed.map(({ tick: at, robot }) => (
              <button
                key={robot}
                type="button"
                className={styles.mark}
                aria-label={`${robots[robot]!.name} destroyed at tick ${at}`}
                title={`${robots[robot]!.name} destroyed at tick ${at}`}
                style={{
                  ...robotColour(robot),
                  left: `calc(8px + (100% - 16px) * ${lastTick === 0 ? 0 : at / lastTick})`,
                }}
                onClick={() => playback.seek(at)}
              />
            ))}
            <input
              ref={scrubRef}
              type="range"
              aria-label="Moment of the battle"
              min={0}
              max={lastTick}
              step={1}
              defaultValue={0}
              onInput={(event) => playback.seek(Number(event.currentTarget.value))}
            />
          </span>
          <span ref={clockRef} className={styles.clock} />
          <button
            type="button"
            className={styles.button}
            onClick={() => {
              playback.seek(lastTick);
              setResultShown(true);
            }}
          >
            Skip to result
          </button>
        </div>
        <div className={styles.choices}>
          {children}
          <span className={styles.options}>
            <button
              type="button"
              className={`${styles.button} ${options.closer ? styles.pressed : ""}`}
              aria-pressed={options.closer ?? false}
              title="Follow the selected robot from nearby, or the action when none is selected"
              onClick={() => setOptions({ ...options, closer: !options.closer })}
            >
              Closer view
            </button>
            {option("allScans", "All radar arcs")}
            {option("grid", "Grid")}
            {option("trails", "Trails")}
          </span>
        </div>
      </div>
    </div>
  );
}
