import type { Arena } from "@compile-and-conquer/engine";
import { useEffect, useRef, useState } from "react";
import { latestVersion } from "./armoury.ts";
import { ArenaPicker } from "./ArenaPicker.tsx";
import { MOST_ROBOTS, TIME_LIMITS, versionToAdd } from "./battleSetup.ts";
import { robotColour } from "./look/robotColour.ts";
import { phoneRefusal, withoutPlace, withPlace, type PhoneSetup, type PlaceChoice } from "./phoneSetup.ts";
import styles from "./PhoneSetupScreen.module.css";
import type { Robot } from "./robotStorage.ts";
import type { SampleRobot } from "./sampleRobots.ts";
import type { Refusals } from "./versionChecks.ts";

interface Props {
  setup: PhoneSetup;
  onChange: (setup: PhoneSetup) => void;
  arenas: readonly Arena[];
  /** The sample robots, in ladder order. */
  samples: readonly SampleRobot[];
  robots: readonly Robot[];
  /** Which versions of them cannot fight: those are not offered. */
  refusals: Refusals;
  onRun: () => void;
}

/** The setup of a battle by touch: eight places to fill, the arena and the time limit, with Run always in reach. */
export function PhoneSetupScreen({ setup, onChange, arenas, samples, robots, refusals, onRun }: Props) {
  /** The place whose robot is being chosen, if one is. */
  const [choosing, setChoosing] = useState<number | null>(null);
  const refusal = phoneRefusal(setup);
  const nameOf = (choice: PlaceChoice) => {
    if ("sample" in choice) return choice.sample;
    const robot = robots.find(({ id }) => id === choice.robot);
    if (!robot) return "A deleted robot";
    return `${robot.name} v${(robot.versions.find(({ id }) => id === choice.version) ?? latestVersion(robot)).number}`;
  };
  const minutes = (step: 1 | -1) => {
    const next = TIME_LIMITS[TIME_LIMITS.indexOf(setup.minutes) + step];
    return { disabled: next === undefined, onClick: () => next !== undefined && onChange({ ...setup, minutes: next }) };
  };

  return (
    <>
      <header className={styles.top}>
        <h1>Compile &amp; Conquer</h1>
      </header>
      <div className={styles.setup}>
        <div className={styles.places} role="group" aria-label="Places">
          {Array.from({ length: MOST_ROBOTS }, (_, i) => {
            const choice = setup.places[i];
            return (
              <button
                key={i}
                type="button"
                className={choice ? styles.place : styles.emptyPlace}
                style={choice && robotColour(i)}
                aria-label={choice ? `Place ${i + 1}: ${nameOf(choice)}` : `Place ${i + 1}, empty`}
                onClick={() => setChoosing(i)}
              >
                {choice ? (
                  <>
                    <span className={styles.badge}>{i + 1}</span>
                    <span className={styles.placeName}>{nameOf(choice)}</span>
                  </>
                ) : (
                  "+"
                )}
              </button>
            );
          })}
        </div>
        <div className={styles.rest}>
          <ArenaPicker arenas={arenas} chosen={setup.arena} onChoose={(arena) => onChange({ ...setup, arena })} />
          <div className={styles.time} role="group" aria-label="Time limit">
            <span className={styles.timeName}>Time limit</span>
            <button type="button" className={styles.step} aria-label="Shorter" {...minutes(-1)}>
              −
            </button>
            <output>{setup.minutes} min</output>
            <button type="button" className={styles.step} aria-label="Longer" {...minutes(1)}>
              +
            </button>
          </div>
          <p className={styles.note}>Robots are written on a computer. Import brings yours here.</p>
        </div>
      </div>
      <footer className={styles.foot}>
        <span className={styles.note}>{refusal ?? "Tap a place to change its robot."}</span>
        <button type="button" className={styles.run} aria-label="Run" disabled={refusal !== null} onClick={onRun}>
          ▶ Run
        </button>
      </footer>
      {choosing !== null && (
        <RobotPicker
          place={choosing}
          filled={choosing < setup.places.length}
          samples={samples}
          robots={robots}
          refusals={refusals}
          onClose={() => setChoosing(null)}
          onChoose={(choice) => {
            onChange(choice ? withPlace(setup, choosing, choice) : withoutPlace(setup, choosing));
            setChoosing(null);
          }}
        />
      )}
    </>
  );
}

interface PickerProps {
  /** The place, counted from 0, and whether a robot is in it. */
  place: number;
  filled: boolean;
  samples: readonly SampleRobot[];
  robots: readonly Robot[];
  refusals: Refusals;
  onClose: () => void;
  /** Told the robot chosen for the place, or null to empty it. */
  onChoose: (choice: PlaceChoice | null) => void;
}

/** The robots there are to put in a place, each with a line on what it does: the player's own, then the sample robots. */
function RobotPicker({ place, filled, samples, robots, refusals, onClose, onChoose }: PickerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const opened = dialog.current!;
    opened.showModal();
    return () => opened.close();
  }, []);
  const row = (key: string, name: string, line: string, choice: PlaceChoice | null) => (
    <li key={key}>
      <button type="button" className={styles.robot} disabled={!choice} onClick={() => onChoose(choice)}>
        <strong>{name}</strong>
        <span className={styles.note}>{line}</span>
      </button>
    </li>
  );
  return (
    <dialog
      ref={dialog}
      className={styles.picker}
      aria-labelledby="picked-place"
      onCancel={(event) => {
        // Escape, or a phone's own way back. The dialog goes when the screen takes it away.
        event.preventDefault();
        onClose();
      }}
    >
      <header className={styles.top}>
        <h1 id="picked-place">Place {place + 1}</h1>
        {filled && (
          <button type="button" className={styles.button} onClick={() => onChoose(null)}>
            Empty it
          </button>
        )}
        <button type="button" className={styles.step} aria-label="Close" onClick={onClose}>
          ✕
        </button>
      </header>
      <ul className={styles.robots}>
        {robots.map((robot) => {
          const choice = versionToAdd(robot, null, refusals);
          const entering = robot.versions.find(({ id }) => id === choice?.version) ?? latestVersion(robot);
          return row(
            robot.id,
            robot.name,
            choice ? `Yours, version ${entering.number}.` : "Yours. Cannot fight.",
            choice,
          );
        })}
        {samples.map(({ name, description }) => row(name, name, description, { sample: name }))}
      </ul>
    </dialog>
  );
}
