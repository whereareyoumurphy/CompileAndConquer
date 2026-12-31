import type { Recording } from "@compile-and-conquer/engine";
import { useMemo, useRef, useState } from "react";
import { resultHeadline } from "./battleResult.ts";
import { destructions } from "./commentary.ts";
import { CommentaryPanel } from "./CommentaryPanel.tsx";
import { DownloadLog, LogPanel } from "./LogPanel.tsx";
import { robotColour } from "./look/robotColour.ts";
import { COLOURS, healthColour, INTERFACE } from "./look/theme.ts";
import { SPEEDS, TICKS_PER_SECOND, type Playback } from "./playback.ts";
import styles from "./Playground.module.css";
import { chargeText, readingsAt, shieldText, type WeaponReadings } from "./readings.ts";
import { ResultTable } from "./ResultTable.tsx";
import { SegmentedBar } from "./SegmentedBar.tsx";
import { Tabs } from "./Tabs.tsx";
import { usePlayer } from "./usePlayer.ts";
import type { ViewChoices } from "./ViewBar.tsx";
import { WinnerMoment } from "./WinnerMoment.tsx";

function clockText(time: number, lastTick: number): string {
  const seconds = Math.floor(time / TICKS_PER_SECOND);
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return `tick ${Math.floor(time)} / ${lastTick} · ${clock}`;
}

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

  const [tab, setTab] = useState<"commentary" | "log">("commentary");
  const theatreRef = useRef<HTMLDivElement>(null);
  const playRef = useRef<HTMLButtonElement>(null);
  const arenaRef = useRef<HTMLDivElement>(null);
  const clockRef = useRef<HTMLSpanElement>(null);
  const scrubRef = useRef<HTMLInputElement>(null);
  const destroyed = useMemo(() => destructions(recording), [recording]);
  const player = usePlayer({
    recording,
    playback,
    inSight,
    shown: { ...view, selected },
    arena: arenaRef,
    skipOnly: [theatreRef, playRef],
    // The clock and the scrub bar move too often for React, as the marks on the log and the commentary do.
    onFrame() {
      clockRef.current!.textContent = clockText(playback.time, lastTick);
      scrubRef.current!.value = String(Math.floor(playback.time));
    },
  });
  const { tick, playing, speed } = player;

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
                const { robot } = player.pick(event.clientX, event.clientY);
                if (robot !== null) onSelect(robot);
              }}
            >
              {player.undrawable && (
                <p role="alert" className={styles.undrawable}>
                  This browser cannot draw in 3D, so the arena is not shown. Turning on hardware acceleration in its
                  settings may help. The commentary, readings, logs and result work as usual.
                </p>
              )}
            </div>
            <WinnerMoment recording={recording} said={player.said} />
            {player.resultShown && (
              <section className={styles.result} aria-label="Result">
                <div className={styles.resultHead}>
                  <h2>{resultHeadline(recording)}</h2>
                  <button type="button" className={styles.button} onClick={player.closeResult}>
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
                onClick={player.toggle}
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
                    onClick={() => player.chooseSpeed(choice)}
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
              <button type="button" className={styles.button} onClick={player.showResult}>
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
