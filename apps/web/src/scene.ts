import { angleBetween, distanceToObstacle, normaliseHeading, type Recording, type Wall } from "@battle-arena/engine";

/** One robot as it should be drawn at a moment in time. */
export interface SceneRobot {
  name: string;
  x: number;
  y: number;
  /** Compass heading in degrees: 0 is up, increasing clockwise. */
  heading: number;
  /** The compass heading the turret points along. */
  turretHeading: number;
}

/** A scan being made, as its radar arc should be drawn. */
export interface SceneScan {
  /** Which robot is looking, by its place in the scene's list of robots. */
  robot: number;
  /** Where the robot stood when it looked. */
  x: number;
  y: number;
  heading: number;
  /** The arc in degrees, centred on the heading. */
  width: number;
  /**
   * The shape the radar covers: the robot's position, then points fanning across the arc,
   * each as far out as the radar reaches before a wall, the boundary or its range stops it.
   */
  outline: { x: number; y: number }[];
}

/** Everything to draw at one moment of a recording, in arena units. */
export interface Scene {
  arena: { width: number; height: number; walls: Wall[] };
  robotRadius: number;
  robots: SceneRobot[];
  scans: SceneScan[];
}

/** The widest step, in degrees, between the rays that trace a radar arc's outline. */
const OUTLINE_STEP = 1;

/**
 * The scene at a moment of a recording. `time` is in ticks and may fall between two:
 * motion is interpolated, so scrubbing to a moment gives the same picture as playing to it.
 */
export function sceneAt(recording: Recording, time: number): Scene {
  const { header, frames } = recording;
  const last = frames.length - 1;
  const t = Math.min(last, Math.max(0, time));
  const tick = Math.floor(t);
  const part = t - tick;
  const from = frames[tick]!;
  const to = frames[Math.min(last, tick + 1)]!;

  return {
    arena: { width: header.arena.width, height: header.arena.height, walls: header.arena.walls },
    robotRadius: header.ruleset.robotRadius,
    robots: header.robots.map(({ name }, i) => {
      const a = from.robots[i]!;
      const b = to.robots[i]!;
      return {
        name,
        x: a.x + (b.x - a.x) * part,
        y: a.y + (b.y - a.y) * part,
        heading: normaliseHeading(a.heading + angleBetween(a.heading, b.heading) * part),
        turretHeading: normaliseHeading(a.turretHeading + angleBetween(a.turretHeading, b.turretHeading) * part),
      };
    }),
    // The scans of the tick now under way. Each was made from where its robot stood as the tick began.
    scans: (tick < last ? to.happened : [])
      .filter((happening) => happening.type === "scan")
      .map(({ robot, heading, width }) => {
        const { x, y } = from.robots[robot]!;
        const steps = Math.ceil(width / OUTLINE_STEP);
        const outline = [{ x, y }];
        for (let step = 0; step <= steps; step++) {
          const ray = heading - width / 2 + (width * step) / steps;
          const reach = Math.min(header.ruleset.radarRange, distanceToObstacle(header.arena, { x, y }, ray));
          outline.push({ x: x + Math.sin((ray * Math.PI) / 180) * reach, y: y + Math.cos((ray * Math.PI) / 180) * reach });
        }
        return { robot, x, y, heading, width, outline };
      }),
  };
}
