import type { Arena } from "@compile-and-conquer/engine";
import { useEffect, useRef, useState } from "react";
import { ArenaPicker } from "./ArenaPicker.tsx";
import { MOST_ROBOTS, TIME_LIMITS, versionChosen, versionToAdd } from "./battleSetup.ts";
import { chooseFile } from "./chooseFile.ts";
import { DeleteQuestion } from "./DeleteQuestion.tsx";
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
  /** True while something is being done to the robots. */
  busy: boolean;
  onImport: (file: File) => void;
  onOpenRecording: (file: File) => void;
  /** Deletes a robot and empties its places. If it cannot be done, the player is told why. */
  onDelete: (robot: string) => Promise<void>;
  onRun: () => void;
}

/** The setup of a battle by touch: eight places to fill, the arena and the time limit, with Run always in reach. */
export function PhoneSetupScreen({
  setup,
  onChange,
  arenas,
  samples,
  robots,
  refusals,
  busy,
  onImport,
  onOpenRecording,
  onDelete,
  onRun,
}: Props) {
  /** The place whose robot is being chosen, if one is. */
  const [choosing, setChoosing] = useState<number | null>(null);
  const refusal = phoneRefusal(setup);
  const nameOf = (choice: PlaceChoice) => {
    if ("sample" in choice) return choice.sample;
    const robot = robots.find(({ id }) => id === choice.robot);
    if (!robot) return "A deleted robot";
    return `${robot.name} v${versionChosen(robot, choice.version).number}`;
  };
  const minutes = (step: 1 | -1) => {
    const next = TIME_LIMITS[TIME_LIMITS.indexOf(setup.minutes) + step];
    return { disabled: next === undefined, onClick: () => next !== undefined && onChange({ ...setup, minutes: next }) };
  };

  return (
    <>
      <header className={styles.top}>
        <h1>Compile &amp; Conquer</h1>
        <button type="button" className={styles.button} onClick={() => chooseFile(onOpenRecording)}>
          Open recording
        </button>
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
          <button type="button" className={styles.button} disabled={busy} onClick={() => chooseFile(onImport)}>
            Import
          </button>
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
          held={setup.places[choosing] ?? null}
          samples={samples}
          robots={robots}
          refusals={refusals}
          busy={busy}
          onClose={() => setChoosing(null)}
          onDelete={async (robot) => {
            await onDelete(robot);
            // The places after an emptied one move up, so the list's own may no longer be the one it was opened for.
            // If nothing was deleted, the list would be over the message that says why.
            setChoosing((now) => (now === choosing ? null : now));
          }}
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
  /** The place, counted from 0, and the robot in it. */
  place: number;
  held: PlaceChoice | null;
  samples: readonly SampleRobot[];
  robots: readonly Robot[];
  refusals: Refusals;
  busy: boolean;
  onClose: () => void;
  onDelete: (robot: string) => void;
  /** Told the robot chosen for the place, or null to empty it. */
  onChoose: (choice: PlaceChoice | null) => void;
}

/** The robots there are to put in a place, each with a line on what it does: the player's own, then the sample robots. */
function RobotPicker({ place, held, samples, robots, refusals, busy, onClose, onDelete, onChoose }: PickerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const opened = dialog.current!;
    opened.showModal();
    return () => opened.close();
  }, []);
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
        {held && (
          <button type="button" className={styles.button} onClick={() => onChoose(null)}>
            Empty it
          </button>
        )}
        <button type="button" className={styles.step} aria-label="Close" onClick={onClose}>
          ✕
        </button>
      </header>
      <ul className={styles.robots}>
        {robots.map((robot) => (
          <OwnRobot
            key={robot.id}
            robot={robot}
            refusals={refusals}
            held={held && "robot" in held && held.robot === robot.id ? held.version : null}
            busy={busy}
            onChoose={onChoose}
            onDelete={() => onDelete(robot.id)}
          />
        ))}
        {samples.map(({ name, description }) => (
          <li key={name}>
            <ChooseButton name={name} line={description} choice={{ sample: name }} onChoose={onChoose} />
          </li>
        ))}
      </ul>
    </dialog>
  );
}

interface ChooseProps {
  name: string;
  line: string;
  /** What is put in the place, or null for a robot that cannot be. */
  choice: PlaceChoice | null;
  onChoose: (choice: PlaceChoice | null) => void;
}

/** A robot in the list, to be tapped to put it in the place. */
const ChooseButton = ({ name, line, choice, onChoose }: ChooseProps) => (
  <button type="button" className={styles.robot} disabled={!choice} onClick={() => onChoose(choice)}>
    <strong>{name}</strong>
    <span className={styles.note}>{line}</span>
  </button>
);

interface OwnProps {
  robot: Robot;
  refusals: Refusals;
  /** The version of it in the place, if it is there: null is its latest. */
  held: string | null;
  busy: boolean;
  onChoose: (choice: PlaceChoice | null) => void;
  onDelete: () => void;
}

/** One of the player's robots in the list, with its versions to choose among and a way to delete it. */
function OwnRobot({ robot, refusals, held, busy, onChoose, onDelete }: OwnProps) {
  /** The version asked for; null is the latest. */
  const [asked, setAsked] = useState(held);
  const [confirming, setConfirming] = useState(false);
  const choice = versionToAdd(robot, asked, refusals);
  const entering = versionChosen(robot, choice?.version ?? null);
  return (
    <li>
      <div className={styles.own}>
        <ChooseButton
          name={robot.name}
          line={choice ? `Yours, version ${entering.number}.` : "Yours. Cannot fight."}
          choice={choice}
          onChoose={onChoose}
        />
        {choice && robot.versions.length > 1 && (
          <select
            className={styles.version}
            aria-label={`Version of ${robot.name}`}
            value={entering.id}
            onChange={(event) => setAsked(event.target.value)}
          >
            {robot.versions.map(({ id, number }) => (
              <option key={id} value={id} disabled={refusals.has(id)}>
                v{number}
                {refusals.has(id) && " (cannot fight)"}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          className={styles.button}
          aria-label={`Delete ${robot.name}`}
          aria-expanded={confirming}
          onClick={() => setConfirming(!confirming)}
        >
          Delete
        </button>
      </div>
      {confirming && (
        <DeleteQuestion robot={robot} busy={busy} onDelete={onDelete} onKeep={() => setConfirming(false)} />
      )}
    </li>
  );
}
