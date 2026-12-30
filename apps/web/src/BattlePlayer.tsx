import type { Recording } from "@compile-and-conquer/engine";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { resultHeadline, resultRows } from "./battleResult.ts";
import { createBattleView, type BattleView, type ViewOptions } from "./battleView.ts";
import { destructions } from "./commentary.ts";
import { CommentaryPanel } from "./CommentaryPanel.tsx";
import { DownloadLog, LogPanel } from "./LogPanel.tsx";
import { robotColour } from "./look/robotColour.ts";
import { SPEEDS, TICKS_PER_SECOND, type Playback } from "./playback.ts";
import styles from "./Playground.module.css";
import { readingsAt, type WeaponReadings } from "./readings.ts";
import { Tabs } from "./Tabs.tsx";
import type { ViewChoices } from "./ViewBar.tsx";

function clockText(time: number, lastTick: number): string {
  const seconds = Math.floor(time / TICKS_PER_SECOND);
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return `tick ${Math.floor(time)} / ${lastTick} · ${clock}`;
}

const weaponText = ({ ammo, reloadTicks }: WeaponReadings) =>
  `${ammo} ammo, ${reloadTicks > 0 ? `reload ${reloadTicks}` : ammo > 0 ? "ready" : "empty"}`;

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
  );
}

interface Props {
  recording: Recording;
  /** The moving "now" of the recording: held by the Playground, since the log beside the code moves with it too. */
  playback: Playback;
  /** Whether the battle screen is the one open. A battle starts to play when it is first seen. */
  inSight: boolean;
  view: ViewChoices;
  /** The robot being watched: its readings and log are shown, and the closer view follows it. With none, that follows the action. */
  selected: number | null;
  onSelect: (robot: number | null) => void;
  /** The choices offered with the result, before watching again. */
  resultChoices: React.ReactNode;
  /** Shows a line of the selected robot's program, where that can be done. */
  onLogLine: ((line: number) => void) | undefined;
}

/**
 * Plays a recording back. The arena has the most room, with the playback controls under it. Beside it are all
 * the robots, over the commentary and the chosen robot's log, and along the bottom that robot's readings.
 * When playback ends, or when asked, the result opens as a card over the arena.
 */
export function BattlePlayer({
  recording,
  playback,
  inSight,
  view,
  selected,
  onSelect,
  resultChoices,
  onLogLine,
}: Props) {
  const lastTick = recording.frames.length - 1;
  const robots = recording.header.robots;

  // React knows which tick is showing, for the roster and the readings, and whether the battle
  // is playing, for the button. The moving picture, the clock, the scrub bar and the marks on
  // the log and the commentary are put straight on the page on every animation frame.
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  // Held within this recording, whatever was showing of the one before it.
  const tick = Math.max(0, Math.min(lastTick, time));
  const [speed, setSpeed] = useState(1);
  // The result is shown once playback has run to the end, or when asked for, until it is closed or the end is no longer what is showing.
  const [resultShown, setResultShown] = useState(false);
  const [tab, setTab] = useState<"commentary" | "log">("commentary");
  const arenaRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<BattleView | null>(null);
  // Without 3D there is no picture, but the battle can still be followed by everything round it.
  const [undrawable, setUndrawable] = useState(false);
  const clockRef = useRef<HTMLSpanElement>(null);
  const scrubRef = useRef<HTMLInputElement>(null);
  const destroyed = useMemo(() => destructions(recording), [recording]);

  // What is drawn, and so what a click is on.
  const shown: ViewOptions = { ...view, selected };
  // What the drawing loop reads afresh on every frame.
  const showing = useRef(shown);
  useLayoutEffect(() => {
    showing.current = shown;
  });

  // One view serves every recording: a browser is slow to set up drawing in 3D. This comes before the loop that draws with it.
  useEffect(() => {
    let made: BattleView;
    try {
      made = createBattleView(arenaRef.current!);
    } catch (error) {
      console.error("The battle cannot be drawn.", error);
      // oxlint-disable-next-line react/set-state-in-effect
      setUndrawable(true);
      return;
    }
    viewRef.current = made;
    return () => {
      viewRef.current = null;
      made.dispose();
    };
  }, []);

  const begun = useRef<Playback | null>(null);
  useEffect(() => {
    // Only the first time it is seen: after that it waits wherever it was left, the very beginning included.
    if (!inSight || begun.current === playback) return;
    begun.current = playback;
    // A log entry beside the code may have taken it somewhere already.
    if (playback.time === 0) playback.play();
  }, [playback, inSight]);

  useEffect(() => {
    playback.setSpeed(speed);
    // Put away before the new recording is painted, not a frame later when the loop first runs.
    // oxlint-disable-next-line react/set-state-in-effect
    setResultShown(false);
    let previous = performance.now();
    let request = requestAnimationFrame(function loop(now) {
      // A tab left in the background must not leap ahead when it comes back. And the first
      // frame's time can be a moment before the clock read above: time never runs backwards.
      const ended = playback.advance(Math.max(0, Math.min(100, now - previous)));
      previous = now;
      if (ended) setResultShown(true);
      else if (playback.time < lastTick) setResultShown(false);
      viewRef.current?.draw(recording, playback.time, showing.current);
      clockRef.current!.textContent = clockText(playback.time, lastTick);
      scrubRef.current!.value = String(Math.floor(playback.time));
      setPlaying(playback.playing);
      setTime(Math.floor(playback.time));
      request = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(request);
    // The speed is passed on when it is chosen; here it only carries over to a new recording.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [recording, playback, lastTick]);

  const { startHealth } = recording.header.ruleset;

  return (
    <>
      <div className={styles.field}>
        <div className={styles.stage}>
          <div className={styles.theatre}>
            {/* A click on a robot chooses it. For the keyboard, the list of robots beside the arena does the same. */}
            {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
            <div
              ref={arenaRef}
              className={styles.arena}
              onClick={(event) => {
                const robot =
                  viewRef.current?.robotAt(recording, playback.time, shown, event.clientX, event.clientY) ?? null;
                if (robot !== null) onSelect(robot);
              }}
            >
              {undrawable && (
                <p role="alert" className={styles.undrawable}>
                  This browser cannot draw in 3D, so the arena is not shown. Turning on hardware acceleration in its
                  settings may help. The commentary, readings, logs and result work as usual.
                </p>
              )}
            </div>
            {resultShown && (
              <section className={styles.result} aria-label="Result">
                <div className={styles.resultHead}>
                  <h2>{resultHeadline(recording)}</h2>
                  <button type="button" className={styles.button} onClick={() => setResultShown(false)}>
                    Close
                  </button>
                </div>
                <ResultTable recording={recording} selected={selected} onSelect={onSelect} />
                <div className={styles.choices}>
                  {resultChoices}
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
                  {selected !== null && (
                    <DownloadLog
                      recording={recording}
                      robot={selected}
                      label={`Download ${robots[selected]!.name}'s log`}
                      className={styles.button}
                    />
                  )}
                </div>
              </section>
            )}
          </div>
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
          </div>
        </div>
        <aside className={styles.drawer} aria-label="Robots and what happened">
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
                    i === selected
                      ? "Click again to watch no robot: the closer view then follows the action"
                      : undefined
                  }
                  onClick={() => onSelect(i === selected ? null : i)}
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
          <Tabs
            label="What happened"
            open={tab}
            onOpen={setTab}
            tabs={[
              {
                name: "commentary",
                title: "Commentary",
                content: <CommentaryPanel recording={recording} playback={playback} />,
              },
              {
                name: "log",
                title: "Log",
                content:
                  selected === null ? (
                    <p className={styles.empty}>Select a robot to see its log.</p>
                  ) : (
                    <LogPanel recording={recording} robot={selected} playback={playback} onLine={onLogLine} />
                  ),
              },
            ]}
          />
        </aside>
      </div>
      <div className={styles.foot}>
        {selected === null ? (
          <p className={styles.empty}>Select a robot to see its readings.</p>
        ) : (
          <>
            <strong className={styles.whom} style={robotColour(selected)}>
              <i className={styles.dot} />
              {robots[selected]!.name}
            </strong>
            <Readings recording={recording} robot={selected} tick={tick} />
          </>
        )}
      </div>
    </>
  );
}
