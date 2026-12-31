import type { Recording } from "@compile-and-conquer/engine";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { resultHeadline, resultRows } from "./battleResult.ts";
import { createBattleView, type BattleView, type ViewOptions } from "./battleView.ts";
import { destructions } from "./commentary.ts";
import { CommentaryPanel } from "./CommentaryPanel.tsx";
import { DownloadLog, LogPanel } from "./LogPanel.tsx";
import { robotColour } from "./look/robotColour.ts";
import { COLOURS, healthColour, INTERFACE } from "./look/theme.ts";
import { SPEEDS, TICKS_PER_SECOND, type Playback } from "./playback.ts";
import styles from "./Playground.module.css";
import { chargeText, readingsAt, shieldText, type WeaponReadings } from "./readings.ts";
import { SegmentedBar } from "./SegmentedBar.tsx";
import { Tabs } from "./Tabs.tsx";
import type { ViewChoices } from "./ViewBar.tsx";
import { WinnerMoment } from "./WinnerMoment.tsx";
import { saidBy, type Said } from "./winnerMoment.ts";

function clockText(time: number, lastTick: number): string {
  const seconds = Math.floor(time / TICKS_PER_SECOND);
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return `tick ${Math.floor(time)} / ${lastTick} · ${clock}`;
}

/** Whether a key is pressed for itself: not to change another, and not for one of the browser's own shortcuts. */
const isPlainKey = ({ key, ctrlKey, altKey, metaKey }: KeyboardEvent) =>
  !ctrlKey && !altKey && !metaKey && !/^(Shift|Control|Alt|AltGraph|Meta|CapsLock|F\d+)$/.test(key);

const weaponText = ({ ammo, reloadTicks }: WeaponReadings) =>
  ammo === 0 ? "none" : `${ammo}, ${reloadTicks > 0 ? `reload ${reloadTicks}` : "ready"}`;

/** What the robot being watched would read about itself at a tick: bars for its health, energy, ammo and budget, and words for the rest. */
function Readings({ recording, robot, tick }: { recording: Recording; robot: number; tick: number }) {
  const readings = readingsAt(recording, robot, tick);
  const { x, y, health, destroyed, energy, heading, turretHeading, speed, gun, missile, mine, budget } = readings;
  const { startHealth, startEnergy, shieldLeastEnergy, chargeCost, gunAmmo, missileAmmo, mineAmmo } =
    recording.header.ruleset;
  const reading = (name: string, value: string, bar?: React.ComponentProps<typeof SegmentedBar>) => (
    <div className={bar ? styles.barred : undefined}>
      <dt>{name}</dt>
      <dd>
        {bar && <SegmentedBar {...bar} />}
        <span>{value}</span>
      </dd>
    </div>
  );
  return (
    <dl className={styles.readings} aria-label={`${recording.header.robots[robot]!.name}'s readings`}>
      {reading("Health", destroyed ? "0, destroyed" : String(Math.round(health * 10) / 10), {
        full: health / startHealth,
        segments: 10,
        colour: healthColour(health / startHealth),
      })}
      {/* Rounded down, so that it never seems enough for a shield or a charge when it is not. */}
      {reading("Energy", String(Math.floor(energy)), {
        full: energy / startEnergy,
        segments: 10,
        colour: COLOURS.energy,
      })}
      {reading("Gun", weaponText(gun), { full: gun.ammo / gunAmmo, segments: 10, colour: INTERFACE.text })}
      {reading("Missiles", weaponText(missile), {
        full: missile.ammo / missileAmmo,
        segments: missileAmmo,
        colour: INTERFACE.text,
      })}
      {reading("Mines", weaponText(mine), {
        full: mine.ammo / mineAmmo,
        segments: mineAmmo,
        colour: INTERFACE.text,
      })}
      {budget === null
        ? reading("Budget", "not in this recording")
        : reading(
            "Budget",
            // Before the first tick the figure is setup's, which has a larger budget of its own.
            `${budget.used} of ${budget.allowed}${budget.of === "setup" ? " in setup" : ""}`,
            {
              full: budget.used / budget.allowed,
              // In a tick, a segment for each unit.
              segments: Math.min(10, budget.allowed),
              colour: budget.used >= budget.allowed ? INTERFACE.warning : INTERFACE.dim,
            },
          )}
      {reading("Shield", shieldText(readings, shieldLeastEnergy))}
      {reading("Charge", chargeText(readings, chargeCost))}
      {reading("Speed", speed.toFixed(1))}
      {reading("Heading", `${Math.round(heading)}°`)}
      {reading("Turret", `${Math.round(turretHeading)}°`)}
      {reading("Position", `${Math.round(x)}, ${Math.round(y)}`)}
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
                      <p>
                        Shield: {row.shield.hits} {row.shield.hits === 1 ? "hit" : "hits"} stopped, {row.shield.damage}{" "}
                        damage stopped
                      </p>
                      <p>
                        Repairs taken: {row.replenishments.repairs}. Ammunition taken: {row.replenishments.ammunition}.
                      </p>
                      <p>
                        Health lost to itself: {row.damageToSelf}. Health lost to the drain: {row.lostToDrain}.
                      </p>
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
 * When playback ends, the winner is shown for a while, and then the result opens as a card over the arena.
 * When asked for, the result opens at once.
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
  /** How much the winner moment has said, if it is on. */
  const [said, setSaid] = useState<Said>("nothing");
  // The result is shown once the winner moment is over, or when asked for, until it is closed or the end is no longer what is showing.
  const [resultShown, setResultShown] = useState(false);
  const [tab, setTab] = useState<"commentary" | "log">("commentary");
  const theatreRef = useRef<HTMLDivElement>(null);
  const playRef = useRef<HTMLButtonElement>(null);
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
    setSaid("nothing");
    let previous = performance.now();
    let request = requestAnimationFrame(function loop(now) {
      // A tab left in the background must not leap ahead when it comes back. And the first
      // frame's time can be a moment before the clock read above: time never runs backwards.
      const over = playback.advance(Math.max(0, Math.min(100, now - previous)));
      previous = now;
      const { pastEnd } = playback;
      if (over) setResultShown(true);
      else if (playback.time < lastTick || pastEnd !== null) setResultShown(false);
      setSaid(saidBy(pastEnd));
      viewRef.current?.draw(recording, playback.time + (pastEnd ?? 0), showing.current);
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

  // Any click, tap or key skips the winner moment, before anything else on the page hears of it.
  useEffect(() => {
    const skip = () => {
      playback.skipPastEnd();
      setSaid("nothing");
      setResultShown(true);
    };
    const onClick = (event: MouseEvent) => {
      if (playback.pastEnd === null) return;
      skip();
      // On the arena it does nothing more, nor on Play, which was Pause until a moment ago. On any other button it is that button's click as well.
      const on = event.target as Node;
      if (theatreRef.current!.contains(on) || playRef.current!.contains(on)) event.stopPropagation();
    };
    /** The key that skipped it, until it is let go: a button can be pressed by the letting go of Space. */
    let skippedWith: string | null = null;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.repeat) {
        skippedWith = null;
        if (playback.pastEnd === null || !isPlainKey(event)) return;
        skip();
        skippedWith = event.code;
      } else if (event.code !== skippedWith) return;
      // Held down, it goes on doing nothing else.
      event.preventDefault();
      event.stopPropagation();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === skippedWith) event.preventDefault();
      skippedWith = null;
    };
    window.addEventListener("click", onClick, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    return () => {
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
    };
  }, [playback]);

  const { startHealth, startEnergy } = recording.header.ruleset;

  return (
    <>
      <div className={styles.field}>
        <div className={styles.stage}>
          <div ref={theatreRef} className={styles.theatre}>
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
            <WinnerMoment recording={recording} said={said} />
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
                ref={playRef}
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
                    className={styles.speed}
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
                  >
                    {robot + 1}
                  </button>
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
              {/* Always there, so that a screen reader tells of it and nothing moves when it comes. */}
              <span role="status" className={styles.drain}>
                {recording.frames[tick]!.draining && "Drain"}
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
              const { health, energy } = recording.frames[tick]!.robots[i]!;
              return (
                <button
                  key={i}
                  type="button"
                  aria-pressed={i === selected}
                  className={`${styles.card} ${health === 0 ? styles.fallen : ""}`}
                  style={robotColour(i)}
                  title={
                    i === selected
                      ? "Click again to watch no robot: the closer view then follows the action"
                      : undefined
                  }
                  onClick={() => onSelect(i === selected ? null : i)}
                >
                  <span className={styles.badge} aria-hidden="true">
                    {i + 1}
                  </span>
                  <span className={styles.cardName}>{robot.name}</span>
                  <span className={styles.cardHealth}>{health === 0 ? "out" : Math.ceil(health)}</span>
                  <span className={styles.cardBar}>
                    <SegmentedBar
                      full={health / startHealth}
                      segments={10}
                      colour={healthColour(health / startHealth)}
                    />
                    <span className={styles.energyBar}>
                      <SegmentedBar
                        full={health === 0 ? 0 : energy / startEnergy}
                        segments={10}
                        colour={COLOURS.energy}
                      />
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <div className={styles.happened}>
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
          </div>
        </aside>
      </div>
      <div className={styles.foot}>
        {selected === null ? (
          <p className={styles.empty}>Select a robot to see its readings.</p>
        ) : (
          <>
            <strong className={styles.whom} style={robotColour(selected)}>
              <span className={styles.badge} aria-hidden="true">
                {selected + 1}
              </span>
              {robots[selected]!.name}
            </strong>
            <Readings recording={recording} robot={selected} tick={tick} />
          </>
        )}
      </div>
    </>
  );
}
