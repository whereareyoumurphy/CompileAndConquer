import type { ViewOptions } from "./battleView.ts";
import styles from "./Playground.module.css";
import { RADAR_CHOICES, type RadarChoice } from "./radar.ts";

/** What the player chooses to see of a battle. Which robot is watched is chosen elsewhere. */
export type ViewChoices = Required<Omit<ViewOptions, "selected">>;

const RADAR: Record<RadarChoice, { name: string; title: string }> = {
  chosen: { name: "Chosen", title: "Show only the chosen robot's radar" },
  all: { name: "All", title: "Show every robot's radar" },
  off: { name: "Off", title: "Show no radar" },
};

interface Props {
  view: ViewChoices;
  /** Told only what the player changed. */
  onChange: (changed: Partial<ViewChoices>) => void;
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
    button(label, view[name], () => onChange({ [name]: !view[name] }), title);

  return (
    <div className={styles.view} role="group" aria-label="View">
      <span className={styles.radar} role="group" aria-label="Radar">
        <span aria-hidden="true">Radar</span>
        {RADAR_CHOICES.map((radar) =>
          button(RADAR[radar].name, view.radar === radar, () => onChange({ radar }), RADAR[radar].title),
        )}
      </span>
      {option("nameTags", "Name tags", "Show each robot's number, name and health over it")}
      {option("closer", "Closer view", "Follow the chosen robot from nearby, or the action when none is chosen")}
      {option("grid", "Grid", "Show a numbered grid on the arena's floor")}
      {option("trails", "Trails", "Show where each robot has lately been")}
    </div>
  );
}
