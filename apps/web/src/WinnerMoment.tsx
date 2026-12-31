import type { Recording } from "@compile-and-conquer/engine";
import { useMemo } from "react";
import { robotColour } from "./look/robotColour.ts";
import { winnerWords } from "./winnerMoment.ts";
import styles from "./WinnerMoment.module.css";

interface Props {
  recording: Recording;
  /** How much of it is said so far: nothing, what leads up to the names, or the names too. */
  said: "nothing" | "lead" | "names";
}

/** What is said over the arena when a battle has played to its end: how it ended, and who won. */
export function WinnerMoment({ recording, said }: Props) {
  const { ending, lead, winners } = useMemo(() => winnerWords(recording), [recording]);
  return (
    // Always there, so that a screen reader tells of what comes into it.
    <div role="status" className={said === "nothing" ? undefined : styles.moment}>
      {said !== "nothing" && (
        <>
          {ending && <p className={styles.ending}>{ending}</p>}
          <p className={styles.lead}>{lead}</p>
          {/* Their room is kept from the start, so that nothing moves when they come. */}
          <ul className={winners.length > 1 ? styles.shared : styles.winners}>
            {winners.map(({ robot, name, figures }) => (
              <li key={robot} style={robotColour(robot)}>
                {said === "names" && (
                  <>
                    <strong className={styles.name}>{name}</strong>
                    <span className={styles.figures}>{figures}</span>
                  </>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
