import { angleBetween, normaliseHeading, type Recording, type Wall } from "@battle-arena/engine";

/** One robot as it should be drawn at a moment in time. */
export interface SceneRobot {
  name: string;
  x: number;
  y: number;
  /** Compass heading in degrees: 0 is up, increasing clockwise. */
  heading: number;
}

/** Everything to draw at one moment of a recording, in arena units. */
export interface Scene {
  arena: { width: number; height: number; walls: Wall[] };
  robotRadius: number;
  robots: SceneRobot[];
}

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
      };
    }),
  };
}
