import type { Recording } from "@compile-and-conquer/engine";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { resultHeadline } from "./battleResult.ts";
import type { Entrant } from "./battleSetup.ts";
import { commentary, destructions } from "./commentary.ts";
import { entriesReached } from "./logView.ts";
import { robotColour } from "./look/robotColour.ts";
import { COLOURS, healthColour } from "./look/theme.ts";
import { ownRobot, phoneView, startingCamera, TOP_BAR, type CameraChoice } from "./phoneBattle.ts";
import styles from "./PhoneBattle.module.css";
import { PhoneSheet, type SheetTab } from "./PhoneSheet.tsx";
import { clockText, SPEEDS, type Playback } from "./playback.ts";
import { RADAR_CHOICES, RADAR_NAMES, type RadarChoice } from "./radar.ts";
import { ResultTable } from "./ResultTable.tsx";
import { SegmentedBar } from "./SegmentedBar.tsx";
import { useMedia } from "./useMedia.ts";
import { usePlayer } from "./usePlayer.ts";
import { useScreenAwake } from "./useScreenAwake.ts";
import { WinnerMoment } from "./WinnerMoment.tsx";

/** What the player chooses to see of a battle, beside the camera and the robot chosen. */
export interface PhoneViewChoices {
  radar: RadarChoice;
  nameTags: boolean;
}

interface Props {
  recording: Recording;
  playback: Playback;
  /** Which robot of the player's each robot in the battle is, where it is one. */
  sources: readonly Entrant["source"][];
  view: PhoneViewChoices;
  /** Told only what the player changed. */
  onView: (changed: Partial<PhoneViewChoices>) => void;
  onLeave: () => void;
  onRunAgain: () => void;
  /** Runs it again from the same start, where that can be done. */
  onSameStart: (() => void) | undefined;
  /** Hands the player the recording as a file. */
  onSave: () => void;
}

const CAMERAS: readonly [CameraChoice, string][] = [
  ["arena", "Arena"],
  ["action", "Action"],
  ["robot", "Robot"],
];

/**
 * A battle on a phone. The arena fills the screen, and the controls float over it: a tap on empty floor hides them,
 * and brings them back. The latest line of the commentary is always in sight. All there is to read is in a sheet,
 * which the arena makes way for.
 */
export function PhoneBattle({
  recording,
  playback,
  sources,
  view,
  onView,
  onLeave,
  onRunAgain,
  onSameStart,
  onSave,
}: Props) {
  const lastTick = recording.frames.length - 1;
  const { robots, ruleset } = recording.header;
  const upright = useMedia("(orientation: portrait)");
  /** The robot chosen: at first the player's own, if one is in the battle. */
  const [chosen, setChosen] = useState(() => ownRobot(sources));
  // Only the start goes by how the phone is held: turning it leaves the camera as it is.
  const [camera, setCamera] = useState(() => startingCamera(upright, ownRobot(sources)));
  /** Whether the controls are out of the way. */
  const [bare, setBare] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  /** What the sheet is open at, if it is. It hides and comes back with the controls. */
  const [sheet, setSheet] = useState<SheetTab | null>(null);

  const arenaRef = useRef<HTMLDivElement>(null);
  const playRef = useRef<HTMLButtonElement>(null);
  const momentRef = useRef<HTMLInputElement>(null);
  const commentRef = useRef<HTMLButtonElement>(null);
  const player = usePlayer({
    recording,
    playback,
    inSight: true,
    shown: phoneView(upright, sheet !== null && !bare, camera, chosen, view),
    arena: arenaRef,
    skipOnly: [arenaRef, playRef],
    onFrame() {
      momentRef.current!.value = String(Math.floor(playback.time));
    },
  });
  const { tick, playing, said } = player;
  useScreenAwake(playing);
  // When the player changes app or locks the phone. It is for them to press play when they are back.
  useEffect(() => {
    const pauseIfAway = () => {
      if (document.visibilityState === "hidden") playback.pause();
    };
    // They may have left while it was being computed. The player above has just set it playing, so this comes after that.
    pauseIfAway();
    document.addEventListener("visibilitychange", pauseIfAway);
    return () => document.removeEventListener("visibilitychange", pauseIfAway);
  }, [playback]);
  const frame = recording.frames[tick]!;
  const comments = useMemo(() => commentary(recording), [recording]);
  const latest = comments[entriesReached(comments, tick) - 1];
  const destroyed = useMemo(() => destructions(recording), [recording]);
  /** The winner moment has the screen to itself. */
  const ending = said !== "nothing";
  const hidden = bare || ending;
  // Nor is it behind the result, where the keyboard would go to it.
  const sheetOpen = sheet !== null && !hidden && !player.resultShown;

  /** Chooses a robot, and follows it unless the whole arena is on show. */
  const choose = (robot: number) => {
    setChosen(robot);
    if (camera !== "arena") setCamera("robot");
  };
  const goTo = useCallback((moment: number) => playback.seek(moment), [playback]);
  const openSheet = (at: SheetTab) => {
    setSheet(at);
    setBare(false);
    setOptionsOpen(false);
  };
  const look = (at: CameraChoice) => {
    setCamera(at);
    if (at !== "robot" || chosen !== null) return;
    // With none chosen there is none to follow: the first still fighting.
    const standing = frame.robots.findIndex(({ health }) => health > 0);
    setChosen(Math.max(0, standing));
  };

  const playButton = (ref?: typeof playRef) => (
    <button
      ref={ref}
      type="button"
      className={styles.square}
      aria-label={playing ? "Pause" : "Play"}
      onClick={player.toggle}
    >
      {playing ? "❚❚" : "▶"}
    </button>
  );

  return (
    <section
      className={styles.battle}
      aria-label="Battle"
      style={{ "--top-bar": `${TOP_BAR}px` } as React.CSSProperties}
    >
      <div className={`${styles.view} ${sheetOpen ? styles.besideSheet : ""}`}>
        {/* For the keyboard, the robots' buttons choose one as well. */}
        {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
        <div
          ref={arenaRef}
          className={styles.arena}
          onClick={(event) => {
            const { robot, onMap } = player.pick(event.clientX, event.clientY);
            if (robot !== null) choose(robot);
            else if (!onMap) setBare(!bare);
          }}
        >
          {player.undrawable && (
            <p role="alert" className={styles.undrawable}>
              This browser cannot draw in 3D, so the arena is not shown. The commentary, the robots and the result work
              as usual.
            </p>
          )}
        </div>

        <div className={styles.top} hidden={hidden}>
          <button type="button" className={styles.square} aria-label="Leave the battle" onClick={onLeave}>
            ✕
          </button>
          <span className={styles.now}>
            <span role="timer" aria-label="Clock" className={styles.clock}>
              {clockText(tick)}
            </span>
            {/* Always there, so that a screen reader tells of what comes into it. */}
            <span role="status" className={styles.drain}>
              {frame.draining && "Drain"}
            </span>
          </span>
          <div className={styles.choices} role="group" aria-label="Camera">
            {CAMERAS.map(([at, name]) => (
              <button
                key={at}
                type="button"
                className={styles.choice}
                aria-pressed={at === camera}
                onClick={() => look(at)}
              >
                {name}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={styles.square}
            aria-label="View options"
            aria-expanded={optionsOpen}
            onClick={() => setOptionsOpen(!optionsOpen)}
          >
            ⋯
          </button>
        </div>

        <div className={styles.bottom} hidden={ending}>
          <div
            className={styles.comment}
            style={latest && latest.robot !== null ? robotColour(latest.robot) : undefined}
          >
            <p role="status" aria-label="Commentary">
              {latest && <span className={styles.when}>{clockText(latest.tick)}</span>}
              {latest ? latest.text : "The battle begins"}
            </p>
            {/* Laid over the line, not round it: a screen reader does not tell of what changes inside a button. */}
            <button
              ref={commentRef}
              type="button"
              aria-label="Read the whole commentary"
              onClick={() => openSheet("commentary")}
            />
          </div>
          <div className={styles.robots} role="group" aria-label="Robots" hidden={bare}>
            {robots.map(({ name }, i) => {
              const { health, energy } = frame.robots[i]!;
              return (
                <button
                  key={i}
                  type="button"
                  className={`${styles.robot} ${health === 0 ? styles.fallen : ""}`}
                  style={robotColour(i)}
                  aria-label={health === 0 ? `${name}, destroyed` : name}
                  aria-pressed={i === chosen}
                  onClick={() => (i === chosen ? openSheet("readings") : choose(i))}
                >
                  <span>{i + 1}</span>
                  <span className={styles.bars}>
                    <SegmentedBar
                      full={health / ruleset.startHealth}
                      segments={5}
                      colour={healthColour(health / ruleset.startHealth)}
                    />
                    <span className={styles.energy}>
                      <SegmentedBar
                        full={health === 0 ? 0 : energy / ruleset.startEnergy}
                        segments={1}
                        colour={COLOURS.energy}
                      />
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <div className={styles.transport} hidden={bare || sheetOpen}>
            {playButton(playRef)}
            <span className={styles.scrub}>
              {destroyed.map(({ tick: at, robot }) => (
                <i
                  key={robot}
                  className={styles.mark}
                  style={{
                    ...robotColour(robot),
                    left: `calc(8px + (100% - 16px) * ${lastTick === 0 ? 0 : at / lastTick})`,
                  }}
                />
              ))}
              <input
                ref={momentRef}
                type="range"
                aria-label="Moment of the battle"
                min={0}
                max={lastTick}
                step={1}
                defaultValue={0}
                onInput={(event) => playback.seek(Number(event.currentTarget.value))}
              />
            </span>
          </div>
        </div>

        {optionsOpen && !hidden && (
          <>
            <button
              type="button"
              className={styles.shade}
              aria-label="Close the view options"
              onClick={() => setOptionsOpen(false)}
            />
            <div className={styles.options} role="group" aria-label="View options">
              <span id="phone-radar">Radar</span>
              <div className={styles.choices} role="group" aria-labelledby="phone-radar">
                {RADAR_CHOICES.map((radar) => (
                  <button
                    key={radar}
                    type="button"
                    className={styles.choice}
                    aria-pressed={radar === view.radar}
                    onClick={() => onView({ radar })}
                  >
                    {RADAR_NAMES[radar]}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className={styles.button}
                aria-pressed={view.nameTags}
                onClick={() => onView({ nameTags: !view.nameTags })}
              >
                Name tags
              </button>
              <span id="phone-speed">Speed</span>
              <div className={styles.choices} role="group" aria-labelledby="phone-speed">
                {SPEEDS.map((speed) => (
                  <button
                    key={speed}
                    type="button"
                    className={styles.choice}
                    aria-pressed={speed === player.speed}
                    onClick={() => player.chooseSpeed(speed)}
                  >
                    {speed}×
                  </button>
                ))}
              </div>
              <button
                type="button"
                className={styles.button}
                onClick={() => {
                  setOptionsOpen(false);
                  player.showResult();
                }}
              >
                Skip to result
              </button>
            </div>
          </>
        )}
      </div>

      {sheetOpen && (
        <PhoneSheet
          recording={recording}
          comments={comments}
          robot={chosen}
          tick={tick}
          tab={sheet}
          onTab={setSheet}
          onMoment={goTo}
          play={playButton()}
          onClose={() => {
            setSheet(null);
            commentRef.current!.focus({ preventScroll: true });
          }}
        />
      )}

      <WinnerMoment recording={recording} said={said} />

      {player.resultShown && (
        <section className={styles.result} aria-label="Result">
          <header className={styles.resultHead}>
            <h2>{resultHeadline(recording)}</h2>
            <button type="button" className={styles.square} aria-label="Close" onClick={player.closeResult}>
              ✕
            </button>
          </header>
          <div className={styles.table}>
            <ResultTable recording={recording} selected={chosen} onSelect={setChosen} narrow />
          </div>
          <footer className={styles.again}>
            <button type="button" className={styles.main} onClick={onRunAgain}>
              ▶ Run again, new start
            </button>
            {onSameStart && (
              <button type="button" className={styles.button} onClick={onSameStart}>
                Same start
              </button>
            )}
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
            <button type="button" className={styles.button} onClick={onLeave}>
              Change setup
            </button>
            <button type="button" className={styles.button} onClick={onSave}>
              Save recording
            </button>
          </footer>
        </section>
      )}
    </section>
  );
}
