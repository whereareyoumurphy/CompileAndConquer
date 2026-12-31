import type { Arena } from "@compile-and-conquer/engine";
import { useState } from "react";
import { latestVersion } from "./armoury.ts";
import { arenaThumbnail } from "./arenaThumbnail.ts";
import {
  MOST_ROBOTS,
  robotCount,
  TIME_LIMITS,
  versionToAdd,
  withOwn,
  withoutOwn,
  withSampleCount,
  type Setup,
} from "./battleSetup.ts";
import type { Robot } from "./robotStorage.ts";
import type { SampleRobot } from "./sampleRobots.ts";
import { canFight, type Refusals } from "./versionChecks.ts";
import styles from "./SetupPanel.module.css";

interface Props {
  setup: Setup;
  onChange: (setup: Setup) => void;
  arenas: readonly Arena[];
  /** The sample robots, in ladder order. */
  samples: readonly SampleRobot[];
  robots: readonly Robot[];
  /** Which versions of them cannot fight: those cannot be added. */
  refusals: Refusals;
  /** The robot in the editor, which always enters, as it is named there; null if the player has none. */
  edited: string | null;
}

/** A small picture of an arena, drawn from the arena data. */
function Thumbnail({ arena }: { arena: Arena }) {
  const { width, height, walls, spots } = arenaThumbnail(arena);
  return (
    <svg className={styles.thumbnail} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <rect className={styles.floor} width={width} height={height} />
      {walls.map((wall, i) => (
        <rect key={i} className={styles.wall} {...wall} />
      ))}
      {spots.map(({ x, y }, i) => (
        <circle key={i} className={styles.spot} cx={x} cy={y} r={26} />
      ))}
    </svg>
  );
}

/**
 * The setup of a battle: the arena, how many of each sample robot, more of the
 * player's own robots at any version, and the time limit, with the running total of robots.
 */
export function SetupPanel({ setup, onChange, arenas, samples, robots, refusals, edited }: Props) {
  const entered = edited !== null;
  const total = robotCount(setup, entered);
  const full = total >= MOST_ROBOTS;
  // The robot and version to add next: the first robot that can fight, at its latest version, until others are picked.
  const [adding, setAdding] = useState<{ robot: string | null; version: string | null }>({
    robot: null,
    version: null,
  });
  const able = robots.filter((robot) => canFight(robot, refusals));
  const toAdd = able.find((robot) => robot.id === adding.robot) ?? able[0] ?? null;
  const choice = toAdd && versionToAdd(toAdd, adding.version, refusals);
  /** What is said after the name of a robot or version that cannot fight. */
  const cannotFight = (barred: boolean) => (barred ? " (cannot fight)" : "");
  const nameOf = ({ robot: id, version }: { robot: string; version: string | null }) => {
    const robot = robots.find((candidate) => candidate.id === id);
    if (!robot) return "A deleted robot";
    const at = robot.versions.find((candidate) => candidate.id === version);
    const { id: entering, number } = at ?? latestVersion(robot);
    return `${robot.name} v${number}${at ? "" : " (latest)"}${cannotFight(refusals.has(entering))}`;
  };

  return (
    <div className={styles.setup} role="group" aria-label="Battle setup">
      <div>
        <h2 className={styles.head}>Arena</h2>
        <div className={styles.arenas}>
          {arenas.map((arena) => (
            <button
              key={arena.name}
              type="button"
              className={arena.name === setup.arena ? styles.pickedArena : styles.arena}
              aria-pressed={arena.name === setup.arena}
              onClick={() => onChange({ ...setup, arena: arena.name })}
            >
              <Thumbnail arena={arena} />
              {arena.name}
              <span className={styles.muted}>
                {arena.width} × {arena.height}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <h2 className={styles.head}>
          Robots · {total} of {MOST_ROBOTS}
        </h2>
        <ul className={styles.rows}>
          {edited !== null && (
            <li className={styles.row}>
              <span className={styles.who}>
                {edited} <span className={styles.muted}>in the editor</span>
              </span>
              <span className={styles.count}>1</span>
            </li>
          )}
          {samples.map((sample) => {
            const count = setup.samples[sample.name] ?? 0;
            return (
              <li key={sample.name} className={styles.row}>
                <span className={styles.who}>
                  <span className={styles.level}>Level {sample.level}</span> {sample.name}{" "}
                  <span className={styles.muted}>{sample.description}</span>
                </span>
                <span className={styles.count}>
                  <button
                    type="button"
                    className={styles.step}
                    aria-label={`One fewer ${sample.name}`}
                    disabled={count === 0}
                    onClick={() => onChange(withSampleCount(setup, sample.name, count - 1, entered))}
                  >
                    −
                  </button>
                  <span aria-label={`${sample.name}: ${count}`}>{count}</span>
                  <button
                    type="button"
                    className={styles.step}
                    aria-label={`One more ${sample.name}`}
                    disabled={full}
                    onClick={() => onChange(withSampleCount(setup, sample.name, count + 1, entered))}
                  >
                    +
                  </button>
                </span>
              </li>
            );
          })}
          {setup.own.map((choice, i) => (
            <li key={i} className={styles.row}>
              <span className={styles.who}>
                {nameOf(choice)} <span className={styles.muted}>yours</span>
              </span>
              <span className={styles.count}>
                <button
                  type="button"
                  className={styles.step}
                  aria-label={`Take out ${nameOf(choice)}`}
                  onClick={() => onChange(withoutOwn(setup, i))}
                >
                  −
                </button>
                <span>1</span>
              </span>
            </li>
          ))}
        </ul>
        {robots.length > 0 && !toAdd && (
          <p className={styles.muted}>None of your robots can fight: every version has an error.</p>
        )}
        {toAdd && choice && (
          <div className={styles.add}>
            <span>Add one of my robots</span>
            <select
              className={styles.select}
              aria-label="Robot to add"
              value={toAdd.id}
              onChange={(event) => setAdding({ robot: event.target.value, version: null })}
            >
              {robots.map((robot) => (
                <option key={robot.id} value={robot.id} disabled={!canFight(robot, refusals)}>
                  {robot.name}
                  {cannotFight(!canFight(robot, refusals))}
                </option>
              ))}
            </select>
            <select
              className={styles.select}
              aria-label="Version to add"
              value={choice.version ?? ""}
              onChange={(event) => setAdding({ robot: toAdd.id, version: event.target.value || null })}
            >
              <option value="" disabled={refusals.has(latestVersion(toAdd).id)}>
                latest (v{latestVersion(toAdd).number}){cannotFight(refusals.has(latestVersion(toAdd).id))}
              </option>
              {toAdd.versions.slice(0, -1).map((version) => (
                <option key={version.id} value={version.id} disabled={refusals.has(version.id)}>
                  v{version.number}
                  {cannotFight(refusals.has(version.id))}
                </option>
              ))}
            </select>
            <button
              type="button"
              className={styles.select}
              disabled={full}
              onClick={() => onChange(withOwn(setup, choice, entered))}
            >
              Add
            </button>
          </div>
        )}
      </div>

      <label className={styles.add}>
        <span>Time limit</span>
        <select
          className={styles.select}
          value={setup.minutes}
          onChange={(event) => onChange({ ...setup, minutes: Number(event.target.value) })}
        >
          {TIME_LIMITS.map((limit) => (
            <option key={limit} value={limit}>
              {limit} min
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
