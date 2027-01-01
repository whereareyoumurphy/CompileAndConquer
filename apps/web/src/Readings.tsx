import type { Recording } from "@compile-and-conquer/engine";
import { COLOURS, healthColour, INTERFACE } from "./look/theme.ts";
import { chargeText, readingsAt, shieldText, type WeaponReadings } from "./readings.ts";
import styles from "./Readings.module.css";
import { SegmentedBar } from "./SegmentedBar.tsx";

const weaponText = ({ ammo, reloadTicks }: WeaponReadings) =>
  ammo === 0 ? "none" : `${ammo}, ${reloadTicks > 0 ? `reload ${reloadTicks}` : "ready"}`;

interface Props {
  recording: Recording;
  robot: number;
  tick: number;
  /** Two columns for a phone, with each bar under its number rather than beside it. */
  narrow?: boolean;
}

/** What the robot being watched would read about itself at a tick: bars for its health, energy, ammo and budget, and words for the rest. */
export function Readings({ recording, robot, tick, narrow = false }: Props) {
  const readings = readingsAt(recording, robot, tick);
  const { x, y, health, destroyed, energy, heading, turretHeading, speed, gun, missile, mine, budget } = readings;
  const { startHealth, startEnergy, shieldLeastEnergy, chargeCost, gunAmmo, missileAmmo, mineAmmo } =
    recording.header.ruleset;
  const reading = (
    name: string,
    value: string,
    bar?: React.ComponentProps<typeof SegmentedBar>,
    className = bar && styles.barred,
  ) => (
    <div className={className}>
      <dt>{name}</dt>
      <dd>
        {bar && <SegmentedBar {...bar} />}
        <span>{value}</span>
      </dd>
    </div>
  );
  return (
    <dl
      className={narrow ? styles.narrow : styles.readings}
      aria-label={`${recording.header.robots[robot]!.name}'s readings`}
    >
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
        ? reading("Budget", "not in this recording", undefined, styles.sentence)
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
      {reading("Shield", shieldText(readings, shieldLeastEnergy), undefined, styles.worded)}
      {reading("Charge", chargeText(readings, chargeCost), undefined, styles.worded)}
      {reading("Speed", speed.toFixed(1))}
      {reading("Heading", `${Math.round(heading)}°`)}
      {reading("Turret", `${Math.round(turretHeading)}°`)}
      {reading("Position", `${Math.round(x)}, ${Math.round(y)}`)}
    </dl>
  );
}
