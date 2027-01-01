import type { Recording } from "@compile-and-conquer/engine";
import { Fragment, useState } from "react";
import { resultRows } from "./battleResult.ts";
import { robotColour } from "./look/robotColour.ts";
import styles from "./ResultTable.module.css";

interface Props {
  recording: Recording;
  selected: number | null;
  onSelect: (robot: number) => void;
  /** For a phone: fewer figures in the table, with the others among the details, and rows large enough for a finger. */
  narrow?: boolean;
}

/** How a battle came out: the short table first, with the details of the robot chosen in it unfolded under its row. */
export function ResultTable({ recording, selected, onSelect, narrow = false }: Props) {
  // A robot is selected from the start, but its details wait until they are asked for.
  const [unfolded, setUnfolded] = useState(false);
  return (
    <div className={`${styles.results} ${narrow ? styles.narrow : ""}`}>
      <table>
        <thead>
          <tr>
            <th aria-label="Place" />
            <th>Robot</th>
            <th>Health</th>
            <th>Damage dealt</th>
            {!narrow && <th>Damage taken</th>}
            <th>Kills</th>
            {!narrow && <th>Survived</th>}
          </tr>
        </thead>
        <tbody>
          {resultRows(recording).map((row) => {
            const open = unfolded && row.robot === selected;
            return (
              <Fragment key={row.robot}>
                <tr
                  className={row.robot === selected ? styles.selected : undefined}
                  onClick={() => {
                    onSelect(row.robot);
                    setUnfolded(!open);
                  }}
                >
                  <td>{row.place}</td>
                  <td>
                    {/* For the keyboard: pressing it is a click on the row. */}
                    <button type="button" className={styles.name} aria-expanded={open}>
                      {narrow ? (
                        <span className={styles.badge} style={robotColour(row.robot)} aria-hidden="true">
                          {row.robot + 1}
                        </span>
                      ) : (
                        <i className={styles.dot} style={robotColour(row.robot)} />
                      )}
                      {row.name}
                    </button>
                  </td>
                  <td>{row.health}</td>
                  <td>{row.damageDealt}</td>
                  {!narrow && <td>{row.damageTaken}</td>}
                  <td>{row.kills}</td>
                  {!narrow && <td>{row.survived}</td>}
                </tr>
                {open && (
                  <tr className={styles.details}>
                    <td colSpan={narrow ? 5 : 7}>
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
                      {narrow && (
                        <p>
                          Damage taken: {row.damageTaken}. Survived: {row.survived}.
                        </p>
                      )}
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
