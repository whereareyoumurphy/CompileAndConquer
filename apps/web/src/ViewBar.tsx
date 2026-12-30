import type { ViewOptions } from "./battleView.ts";
import styles from "./Playground.module.css";
import { RADARS, type Radar } from "./radar.ts";

/** What the player chooses to see of a battle. Which robot is watched is chosen elsewhere. */
export type ViewChoices = Required<Omit<ViewOptions, "selected">>;

const RADAR_NAMES: Record<Radar, string> = { chosen: "Chosen", all: "All", off: "Off" };

interface Props {
  view: ViewChoices;
  onChange: (view: ViewChoices) => void;
}

/** The choices of what to see, all in sight at once. */
export function ViewBar({ view, onChange }: Props) {
  const button = (label: string, pressed: boolean, choose: () => void, title: string) => (
    <button
      key={label}
      type="button"
      className={`${styles.button} ${pressed ? styles.pressed : ""}`}
      aria-pressed={pressed}
      title={title}
      onClick={choose}
    >
      {label}
    </button>
  );
  const option = (name: "nameTags" | "closer" | "grid" | "trails", label: string, title: string) =>
    button(label, view[name], () => onChange({ ...view, [name]: !view[name] }), title);
  const radarTitles: Record<Radar, string> = {
    chosen: "Show only the chosen robot's radar",
    all: "Show every robot's radar",
    off: "Show no radar",
  };

  return (
    <div className={styles.view} role="group" aria-label="View">
      <span className={styles.radar} role="group" aria-label="Radar">
        <span aria-hidden="true">Radar</span>
        {RADARS.map((radar) =>
          button(RADAR_NAMES[radar], view.radar === radar, () => onChange({ ...view, radar }), radarTitles[radar]),
        )}
      </span>
      {option("nameTags", "Name tags", "Show each robot's number, name and health over it")}
      {option("closer", "Closer view", "Follow the chosen robot from nearby, or the action when none is chosen")}
      {option("grid", "Grid", "Show a numbered grid on the arena's floor")}
      {option("trails", "Trails", "Show where each robot has lately been")}
    </div>
  );
}
