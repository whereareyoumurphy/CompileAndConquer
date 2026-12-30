import {
  angleBetween,
  distanceToObstacle,
  normaliseHeading,
  type Recording,
  type Wall,
  type Weapon,
} from "@compile-and-conquer/engine";

/** One robot as it should be drawn at a moment in time. */
export interface SceneRobot {
  name: string;
  x: number;
  y: number;
  /** Compass heading in degrees: 0 is up, increasing clockwise. */
  heading: number;
  /** The compass heading the turret points along. */
  turretHeading: number;
  health: number;
  /** A destroyed robot stays in the scene, where it fell. */
  destroyed: boolean;
  /** How strongly the robot shows it has just been hit: 1 at the moment, fading to 0. */
  flash: number;
  /** Whether this is the robot being watched. */
  selected: boolean;
}

/** A number floating over a robot, saying what a hit cost it. */
export interface SceneDamage {
  /** Where the robot was when it was hurt. */
  x: number;
  y: number;
  amount: number;
  weapon: Weapon;
  /** 0 as it appears, rising to 1 as it floats away and fades. */
  age: number;
}

/** Where a robot has lately been. */
export interface SceneTrail {
  robot: number;
  /** Its position at the end of each tick, oldest first, ending where it is at this moment. */
  points: { x: number; y: number }[];
}

/** A shot in flight. */
export interface SceneProjectile {
  weapon: Weapon;
  x: number;
  y: number;
  /** The compass heading it flies along. */
  heading: number;
}

/** A missile's blast, spreading and fading. */
export interface SceneBlast {
  x: number;
  y: number;
  /** How far the ring has spread. */
  radius: number;
  /** 1 as it begins, fading to 0. */
  strength: number;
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
  projectiles: SceneProjectile[];
  blasts: SceneBlast[];
  /** The latest first. */
  damages: SceneDamage[];
  trails: SceneTrail[];
}

/** What of a battle to show, beyond what is always shown. */
export interface SceneOptions {
  /** The robot being watched, by its place in the recording's list of robots. */
  selected?: number | null;
  /** Show every robot's radar arc, not only the selected robot's. */
  allScans?: boolean;
  /** Show where each robot has lately been. */
  trails?: boolean;
}

/** How long a robot's flash lasts after a hit, and how long a blast takes to spread and fade, in ticks. */
const FLASH_TICKS = 6;
const BLAST_TICKS = 6;
/** How long a damage number floats, and how far back a trail reaches, in ticks. */
const DAMAGE_TICKS = 24;
const TRAIL_TICKS = 60;
/** How near a robot's centre a point must be to pick it out: its circle and a little more. */
const PICK_WITHIN = 45;

/** The widest step, in degrees, between the rays that trace a radar arc's outline. */
const OUTLINE_STEP = 1;

/**
 * The scene at a moment of a recording. `time` is in ticks and may fall between two:
 * motion is interpolated, so scrubbing to a moment gives the same picture as playing to it.
 */
export function sceneAt(recording: Recording, time: number, options: SceneOptions = {}): Scene {
  const selected = options.selected ?? null;
  const { header, frames } = recording;
  const last = frames.length - 1;
  const t = Math.min(last, Math.max(0, time));
  const tick = Math.floor(t);
  const part = t - tick;
  const from = frames[tick]!;
  const to = frames[Math.min(last, tick + 1)]!;
  const { ruleset } = header;
  /** The frames whose happenings may still show, most recent first: `ticks` of them, back from the current one. */
  const recent = (ticks: number) => frames.slice(Math.max(0, tick - ticks + 1), tick + 1).reverse();

  const projectiles: SceneProjectile[] = [];
  if (part === 0) {
    for (const { weapon, x, y, heading } of from.projectiles) projectiles.push({ weapon, x, y, heading });
  } else {
    const speed = (weapon: Weapon) => (weapon === "gun" ? ruleset.gunSpeed : ruleset.missileSpeed);
    const flown = (weapon: Weapon) => speed(weapon) * part;
    const along = (heading: number, distance: number) => ({
      x: Math.sin((heading * Math.PI) / 180) * distance,
      y: Math.cos((heading * Math.PI) / 180) * distance,
    });
    // A shot in flight at the end of this tick is on its way there: one fired this tick, from its robot's centre.
    for (const { weapon, x, y, heading } of to.projectiles) {
      const back = along(heading, speed(weapon) - flown(weapon));
      projectiles.push({ weapon, x: x - back.x, y: y - back.y, heading });
    }
    // A shot that ends this tick flies until it reaches whatever it strikes: a robot, a blast point, a wall or the boundary.
    for (const { id, weapon, x, y, heading } of from.projectiles) {
      if (to.projectiles.some((other) => other.id === id)) continue;
      const end = to.happened.find((h) => (h.type === "hit" || h.type === "blast") && h.projectile === id) as
        | { x: number; y: number }
        | undefined;
      const reach = end ? Math.hypot(end.x - x, end.y - y) : distanceToObstacle(header.arena, { x, y }, heading);
      if (flown(weapon) >= reach) continue;
      const on = along(heading, flown(weapon));
      projectiles.push({ weapon, x: x + on.x, y: y + on.y, heading });
    }
  }

  const blasts: SceneBlast[] = [];
  for (const frame of recent(BLAST_TICKS)) {
    for (const happening of frame.happened) {
      if (happening.type !== "blast") continue;
      const progress = (t - frame.tick) / BLAST_TICKS;
      blasts.push({ x: happening.x, y: happening.y, radius: ruleset.blastRadius * progress, strength: 1 - progress });
    }
  }
  const damages: SceneDamage[] = [];
  for (const frame of recent(DAMAGE_TICKS)) {
    // One number for all a robot lost in a tick: several drawn in one place could not be read.
    const lost = new Map<number, SceneDamage>();
    for (const happening of frame.happened) {
      if (happening.type !== "hit" || happening.damage === 0) continue;
      const { x, y } = frame.robots[happening.robot]!;
      const sum = lost.get(happening.robot) ?? {
        x,
        y,
        amount: 0,
        weapon: happening.weapon,
        age: (t - frame.tick) / DAMAGE_TICKS,
      };
      sum.amount += happening.damage;
      if (happening.weapon === "missile") sum.weapon = "missile";
      lost.set(happening.robot, sum);
    }
    damages.push(...lost.values());
  }
  /** How long ago, in ticks, a robot was last hurt; undefined if not lately. */
  const sinceHurt = (robot: number) => {
    const frame = recent(FLASH_TICKS).find((f) =>
      f.happened.some((h) => h.type === "hit" && h.robot === robot && h.damage > 0),
    );
    return frame && t - frame.tick;
  };

  const robots = header.robots.map(({ name }, i): SceneRobot => {
    const a = from.robots[i]!;
    const b = to.robots[i]!;
    return {
      name,
      x: a.x + (b.x - a.x) * part,
      y: a.y + (b.y - a.y) * part,
      heading: normaliseHeading(a.heading + angleBetween(a.heading, b.heading) * part),
      turretHeading: normaliseHeading(a.turretHeading + angleBetween(a.turretHeading, b.turretHeading) * part),
      health: a.health,
      destroyed: a.health === 0,
      flash: Math.max(0, 1 - (sinceHurt(i) ?? FLASH_TICKS) / FLASH_TICKS),
      selected: i === selected,
    };
  });
  const trails: SceneTrail[] = [];
  if (options.trails) {
    robots.forEach((robot, i) => {
      if (robot.destroyed) return;
      const points = frames
        .slice(Math.max(0, tick - TRAIL_TICKS + (part > 0 ? 1 : 0)), tick + 1)
        .map((frame) => ({ x: frame.robots[i]!.x, y: frame.robots[i]!.y }));
      if (part > 0) points.push({ x: robot.x, y: robot.y });
      trails.push({ robot: i, points });
    });
  }

  return {
    arena: { width: header.arena.width, height: header.arena.height, walls: header.arena.walls },
    robotRadius: header.ruleset.robotRadius,
    robots,
    // The scans of the tick now under way. Each was made from where its robot stood as the tick began.
    scans: (tick < last ? to.happened : [])
      .filter((happening) => happening.type === "scan")
      // Only the selected robot's radar arc, unless all are asked for.
      .filter((scan) => options.allScans || scan.robot === selected)
      .map(({ robot, heading, width }) => {
        const { x, y } = from.robots[robot]!;
        const steps = Math.ceil(width / OUTLINE_STEP);
        const outline = [{ x, y }];
        for (let step = 0; step <= steps; step++) {
          const ray = heading - width / 2 + (width * step) / steps;
          const reach = Math.min(header.ruleset.radarRange, distanceToObstacle(header.arena, { x, y }, ray));
          outline.push({
            x: x + Math.sin((ray * Math.PI) / 180) * reach,
            y: y + Math.cos((ray * Math.PI) / 180) * reach,
          });
        }
        return { robot, x, y, heading, width, outline };
      }),
    projectiles,
    blasts,
    damages,
    trails,
  };
}

/** The robot at a point of a scene, for picking one out with a click: the nearest whose circle the point is in or just outside. */
export function robotAt(scene: Scene, x: number, y: number): number | null {
  let nearest: number | null = null;
  let within = PICK_WITHIN;
  scene.robots.forEach((robot, i) => {
    const distance = Math.hypot(robot.x - x, robot.y - y);
    if (distance < within) {
      within = distance;
      nearest = i;
    }
  });
  return nearest;
}
