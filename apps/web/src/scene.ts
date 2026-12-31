import {
  angleBetween,
  distanceToObstacle,
  normaliseHeading,
  type Harm,
  type Arena,
  type Frame,
  type Recording,
  type Replenishment,
  type Weapon,
} from "@compile-and-conquer/engine";
import { effectsAt, reachOf, shotEnd, towards, wearOf, type Effects, type Wear } from "./effects.ts";
import { ROBOT_SCALE } from "./look/theme.ts";
import type { RadarChoice } from "./radar.ts";

/** A shield as it should be drawn: half a dome round its robot. */
export interface SceneShield {
  /** The compass heading of the middle of the half it covers. */
  heading: number;
  /** 1 while it is up, fading to 0 once it has dropped. */
  strength: number;
}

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
  energy: number;
  /** Null when it has none up and none still fading. */
  shield: SceneShield | null;
  /** Whether it is in the middle of a charge. */
  charging: boolean;
  /** A destroyed robot stays in the scene, where it fell. */
  destroyed: boolean;
  /** How strongly the robot shows it has just been hit: 1 at the moment, fading to 0. */
  flash: number;
  /** How much damage there is to see on it. A destroyed robot looks as worn as one can. */
  wear: Wear;
  /** Whether this is the robot being watched. */
  selected: boolean;
}

/** A number floating over a robot, saying what a hit cost it. */
export interface SceneDamage {
  /** Where the robot was when it was hurt. */
  x: number;
  y: number;
  amount: number;
  /** What did it. Where a gun and something else hurt it in the same tick, the something else. */
  weapon: Harm;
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

/** A mine lying on the floor. */
export interface SceneMine {
  /** The robot that laid it, which may have been destroyed since. */
  owner: number;
  x: number;
  y: number;
  /** Whether it can be set off yet. */
  live: boolean;
}

/** A missile's or a mine's blast, spreading and fading. */
export interface SceneBlast {
  x: number;
  y: number;
  /** How far the ring has spread. */
  radius: number;
  /** 1 as it begins, fading to 0. */
  strength: number;
}

/** A robot's radar arc as it should be drawn: sweeping with its scans, or fading where the last one left it. */
export interface SceneScan {
  /** Whose it is, by its place in the scene's list of robots. */
  robot: number;
  /** Where it fans out from. */
  x: number;
  y: number;
  heading: number;
  /** The arc in degrees, centred on the heading. */
  width: number;
  /** 1 while scans are being made. It rises to that over the tick of the first, and fades to 0 once there are none. */
  strength: number;
  /**
   * The shape the radar covers: where it fans out from, then points fanning across the arc,
   * each as far out as the radar reaches before a wall, the boundary or its range stops it.
   */
  outline: { x: number; y: number }[];
}

/** Everything to draw at one moment of a recording, in arena units. */
export interface Scene extends Effects {
  arena: Omit<Arena, "name">;
  /** The circle the rules use, and how much larger than it robots are drawn. */
  robotRadius: number;
  robotScale: number;
  robots: SceneRobot[];
  scans: SceneScan[];
  projectiles: SceneProjectile[];
  mines: SceneMine[];
  /** The one lying out, if one is. */
  replenishment: Replenishment | null;
  blasts: SceneBlast[];
  /** The latest first. */
  damages: SceneDamage[];
  trails: SceneTrail[];
}

/** What of a battle to show, beyond what is always shown. */
export interface SceneOptions {
  /** The robot being watched, by its place in the recording's list of robots. */
  selected?: number | null;
  /** Whose radar arcs to show: only the selected robot's unless told otherwise. */
  radar?: RadarChoice;
  /** Show where each robot has lately been. */
  trails?: boolean;
  /** How much larger than the rules' circle to draw robots: as on a computer unless told otherwise. */
  robotScale?: number;
}

/** How long a robot's flash lasts after a hit, and how long a blast takes to spread and fade, in ticks. */
const FLASH_TICKS = 6;
const BLAST_TICKS = 6;
/** How long a shield takes to fade once it drops, in ticks: many are up too briefly to be noticed otherwise. */
const SHIELD_FADE_TICKS = 8;
/** How long a radar arc takes to fade once no scan is made, in ticks: long enough that a robot which often skips a scan does not flicker. */
const RADAR_FADE_TICKS = 8;
/** How long a damage number floats, and how far back a trail reaches, in ticks. */
const DAMAGE_TICKS = 24;
const TRAIL_TICKS = 60;

/** The widest step, in degrees, between the rays that trace a radar arc's outline. */
const OUTLINE_STEP = 1;

/**
 * The scene at a moment of a recording. `time` is in ticks and may fall between two:
 * motion is interpolated, so scrubbing to a moment gives the same picture as playing to it.
 * Past the end the robots stay as the last tick left them, smoking if they were, while what hits left behind fades.
 */
export function sceneAt(recording: Recording, time: number, options: SceneOptions = {}): Scene {
  const selected = options.selected ?? null;
  const radar = options.radar ?? "chosen";
  const { header, frames } = recording;
  const last = frames.length - 1;
  const t = Math.min(last, Math.max(0, time));
  /** How far past the end it is. Only what fades, and smoke and sparks, know of it. */
  const past = Math.max(0, time - last);
  const tick = Math.floor(t);
  const part = t - tick;
  const from = frames[tick]!;
  const to = frames[Math.min(last, tick + 1)]!;
  const { ruleset } = header;
  /** The frames whose happenings may still show, most recent first: those of the last `ticks` ticks. */
  const recent = (ticks: number) => frames.slice(Math.max(0, tick + Math.floor(past) - ticks + 1), tick + 1).reverse();
  /** How long ago a frame was, in ticks. */
  const since = (frame: Frame) => t + past - frame.tick;

  const projectiles: SceneProjectile[] = [];
  if (past > 0) {
    // The battle is over: a shot still in flight has nowhere recorded to go.
  } else if (part === 0) {
    for (const { weapon, x, y, heading } of from.projectiles) projectiles.push({ weapon, x, y, heading });
  } else {
    const speed = (weapon: Weapon) => (weapon === "gun" ? ruleset.gunSpeed : ruleset.missileSpeed);
    const flown = (weapon: Weapon) => speed(weapon) * part;
    // A shot in flight at the end of this tick is on its way there: one fired this tick, from its robot's centre.
    for (const { weapon, x, y, heading } of to.projectiles) {
      projectiles.push({ weapon, ...towards({ x, y }, heading, flown(weapon) - speed(weapon)), heading });
    }
    // A shot that ends this tick flies until it reaches whatever it strikes: a robot, a blast point, a wall or the boundary.
    for (const shot of from.projectiles) {
      const { id, weapon, heading } = shot;
      if (to.projectiles.some((other) => other.id === id)) continue;
      if (flown(weapon) >= shotEnd(header.arena, shot, to).reach) continue;
      projectiles.push({ weapon, ...towards(shot, heading, flown(weapon)), heading });
    }
  }

  const blasts: SceneBlast[] = [];
  for (const frame of recent(BLAST_TICKS)) {
    for (const happening of frame.happened) {
      if (happening.type !== "blast" && happening.type !== "mineBlast") continue;
      const progress = since(frame) / BLAST_TICKS;
      const { x, y } = happening;
      blasts.push({ x, y, radius: reachOf(happening, ruleset) * progress, strength: 1 - progress });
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
        age: since(frame) / DAMAGE_TICKS,
      };
      sum.amount += happening.damage;
      if (happening.weapon !== "gun") sum.weapon = happening.weapon;
      lost.set(happening.robot, sum);
    }
    damages.push(...lost.values());
  }
  /** How long ago, in ticks, a robot was last hurt; undefined if not lately. */
  const sinceHurt = (robot: number) => {
    const frame = recent(FLASH_TICKS).find((f) =>
      f.happened.some((h) => h.type === "hit" && h.robot === robot && h.damage > 0),
    );
    return frame && since(frame);
  };

  const shieldOf = (robot: number): SceneShield | null => {
    const { shieldHeading } = from.robots[robot]!;
    if (shieldHeading !== null) {
      const turn = angleBetween(shieldHeading, to.robots[robot]!.shieldHeading ?? shieldHeading);
      return { heading: normaliseHeading(shieldHeading + turn * part), strength: 1 };
    }
    for (const frame of recent(SHIELD_FADE_TICKS)) {
      // One that ran out of energy says where it pointed: it may have been raised in that same tick.
      const out = frame.happened.find((h) => h.type === "shieldOut" && h.robot === robot);
      const heading = out?.type === "shieldOut" ? out.heading : frames[frame.tick - 1]?.robots[robot]!.shieldHeading;
      if (heading == null) continue;
      // As with any effect, one that drops in the very last tick leaves nothing while that tick is held: it would never fade.
      if (frame.tick === last && past === 0) return null;
      return { heading, strength: 1 - since(frame) / SHIELD_FADE_TICKS };
    }
    return null;
  };

  /** A robot's radar arc as it stands at the end of a tick, or null if none is left to see. */
  const arcAfter = (robot: number, after: number) => {
    for (let ago = 0; ago < RADAR_FADE_TICKS && ago < after; ago++) {
      const frame = frames[after - ago]!;
      const scan = frame.happened.find((happening) => happening.type === "scan" && happening.robot === robot);
      if (scan?.type !== "scan") continue;
      const { x, y, radarHeading } = frame.robots[robot]!;
      return { x, y, heading: radarHeading, width: scan.width, strength: 1 - ago / RADAR_FADE_TICKS };
    }
    return null;
  };
  const scanOf = (robot: number): SceneScan | null => {
    // As with any effect, one that is left at the very end shows nothing: it would never fade.
    if (tick === last) return null;
    const [before, after] = [arcAfter(robot, tick), arcAfter(robot, tick + 1)];
    if (!before && !after) return null;
    // It comes up from nothing where its robot is, and goes to nothing where it was.
    const { x, y, radarHeading } = from.robots[robot]!;
    const a = before ?? { x, y, heading: radarHeading, width: after!.width, strength: 0 };
    const b = after ?? { ...a, strength: 0 };
    const between = (one: number, other: number) => one + (other - one) * part;
    const strength = between(a.strength, b.strength);
    if (strength === 0) return null;
    const centre = { x: between(a.x, b.x), y: between(a.y, b.y) };
    const heading = normaliseHeading(a.heading + angleBetween(a.heading, b.heading) * part);
    const width = between(a.width, b.width);
    const steps = Math.ceil(width / OUTLINE_STEP);
    const outline = [centre];
    for (let step = 0; step <= steps; step++) {
      const ray = heading - width / 2 + (width * step) / steps;
      const reach = Math.min(ruleset.radarRange, distanceToObstacle(header.arena, centre, ray));
      outline.push(towards(centre, ray, reach));
    }
    return { robot, ...centre, heading, width, strength, outline };
  };

  /** Part way through a tick, one that begins in that tick is already under way. */
  const isCharging = (robot: number) =>
    from.robots[robot]!.chargeTicks > 0 ||
    (part > 0 && to.happened.some((happening) => happening.type === "charge" && happening.robot === robot));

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
      energy: a.energy,
      shield: shieldOf(i),
      charging: isCharging(i),
      destroyed: a.health === 0,
      flash: Math.max(0, 1 - (sinceHurt(i) ?? FLASH_TICKS) / FLASH_TICKS),
      wear: wearOf(a.health, ruleset.startHealth),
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

  const { width, height, walls, replenishmentSpots } = header.arena;
  return {
    arena: { width, height, walls, replenishmentSpots },
    robotRadius: header.ruleset.robotRadius,
    robotScale: options.robotScale ?? ROBOT_SCALE,
    robots,
    scans: robots
      .map((_, i) => i)
      .filter((i) => radar === "all" || (radar === "chosen" && i === selected))
      .map(scanOf)
      .filter((scan) => scan !== null),
    projectiles,
    // Part way through the tick one is laid in, its robot is still on the way to where it will lie.
    mines: from.mines.map(({ owner, x, y, liveAt }) => ({ owner, x, y, live: from.tick >= liveAt })),
    replenishment: from.replenishment && { ...from.replenishment },
    blasts,
    ...effectsAt(recording, t + past),
    damages,
    trails,
  };
}
