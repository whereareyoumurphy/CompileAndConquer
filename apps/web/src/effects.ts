import { distanceToObstacle, type Frame, type Recording } from "@compile-and-conquer/engine";

// What a battle's damage and hits leave in the air: smoke, sparks and flashes. None of it is recorded. It is
// worked out from what is, and scattered by numbers made from ticks, robots and shots rather than drawn at random,
// so that a moment always has the same smoke in it.

/** How far the blast of a missile or a mine reaches, by what the recording calls it. */
export const reachOf = ({ type }: { type: "blast" | "mineBlast" }, ruleset: Recording["header"]["ruleset"]) =>
  type === "mineBlast" ? ruleset.mineBlastRadius : ruleset.blastRadius;

/** How worn a robot can look: scorched below 60% health, and with armour torn off below 30%, when it burns as well. */
export const WEARS = ["none", "scorched", "torn"] as const;
export type Wear = (typeof WEARS)[number];

/** What gave off some smoke, which decides how it looks. */
export type SmokeSource = "missile" | "scorched" | "burning" | "blast";

/** A puff of smoke. */
export interface SceneSmoke {
  source: SmokeSource;
  x: number;
  y: number;
  /** 0 as it is given off, rising to 1 as it clears. */
  age: number;
}

/** A spark in flight. */
export interface SceneSpark {
  x: number;
  y: number;
  /** The compass heading it flies along. */
  heading: number;
  /** 0 as it is struck, rising to 1 as it goes out. */
  age: number;
}

/** The flash where a gun shot strikes something, or where a robot is destroyed. */
export interface SceneImpact {
  x: number;
  y: number;
  /** How far the flash reaches. */
  radius: number;
  /** 1 as it begins, fading to 0. */
  strength: number;
}

export interface Effects {
  smoke: SceneSmoke[];
  sparks: SceneSpark[];
  impacts: SceneImpact[];
}

/** Below these parts of the health it started with, a robot looks scorched, then torn. */
const SCORCHED = 0.6;
const TORN = 0.3;

/** How long each kind of smoke takes to clear, in ticks. */
const SMOKE_TICKS: Record<SmokeSource, number> = { missile: 36, scorched: 30, burning: 30, blast: 36 };
/** How many ticks there are from one puff to the next from a damaged robot. */
const PUFF_EVERY = { scorched: 4, burning: 3 };
/** How far a robot's smoke, and a missile's, is scattered to either side of where it was given off. */
const ROBOT_SCATTER = 6;
const MISSILE_SCATTER = 2.5;
const BLAST_PUFFS = 8;

/** How long an impact's flash lasts, and how long sparks fly, in ticks. */
const IMPACT_TICKS = 5;
const SPARK_TICKS = 9;
const SHOT_IMPACT_RADIUS = 20;
const DESTROYED_RADIUS = 60;
/** How often, in ticks, a robot that has lost armour may throw sparks, and how likely it is to each time. */
const SPARKS_EVERY = 9;
const SPARKS_CHANCE = 0.55;

export function wearOf(health: number, startHealth: number): Wear {
  if (health < TORN * startHealth) return "torn";
  return health < SCORCHED * startHealth ? "scorched" : "none";
}

/**
 * Where a shot that is gone by the end of a frame ended, and how far that is from where it was: at whatever it
 * struck. `recorded` is false for a gun shot stopped by a wall or the boundary, which no happening tells of.
 */
export function shotEnd(arena: Recording["header"]["arena"], shot: Frame["projectiles"][number], gone: Frame) {
  for (const happening of gone.happened) {
    if (happening.type !== "hit" && happening.type !== "shieldHit" && happening.type !== "blast") continue;
    if (!("projectile" in happening) || happening.projectile !== shot.id) continue;
    const { x, y } = happening;
    return { x, y, reach: Math.hypot(x - shot.x, y - shot.y), recorded: true };
  }
  const reach = distanceToObstacle(arena, shot, shot.heading);
  return { ...towards(shot, shot.heading, reach), reach, recorded: false };
}

/** The place some way from another along a compass heading. */
export function towards({ x, y }: { x: number; y: number }, heading: number, distance: number) {
  const turn = (heading * Math.PI) / 180;
  return { x: x + Math.sin(turn) * distance, y: y + Math.cos(turn) * distance };
}

/** A number from 0 up to 1 that is always the same for the same whole numbers, and looks random from one to the next. */
function scatter(...of: number[]) {
  let mixed = 0x9e3779b9;
  for (const part of of) {
    mixed = Math.imul(mixed ^ part, 0x85ebca6b);
    mixed = Math.imul(mixed ^ (mixed >>> 13), 0xc2b2ae35);
    mixed ^= mixed >>> 16;
  }
  return (mixed >>> 0) / 2 ** 32;
}

/** Fast at first, then slowing to a stop: how far along something thrown is, at an age from 0 to 1. */
const thrown = (age: number) => 1 - (1 - age) ** 2;

/**
 * The smoke, sparks and flashes in the air at a moment of a recording, or past its end. `time` is in ticks, and not
 * before the start. What happens in the very last tick leaves nothing while that tick is held: a flash would never
 * fade, and would hide the wreck it was over. It is seen only past the end, as time goes on.
 */
export function effectsAt({ header, frames }: Recording, time: number): Effects {
  const { arena, ruleset } = header;
  const smoke: SceneSmoke[] = [];
  const sparks: SceneSpark[] = [];
  const impacts: SceneImpact[] = [];

  /** Goes through the frames of the last `ticks` ticks, oldest first, so that what is newer is drawn over what is older. */
  const last = frames.length - 1;
  const lately = (ticks: number, see: (frame: Frame, since: number) => void) => {
    const tick = Math.floor(time);
    for (let i = Math.max(0, tick - ticks + 1); i <= tick && (i < last || (i === last && time > last)); i++) {
      const since = time - i;
      if (since < ticks) see(frames[i]!, since);
    }
  };
  /** The same for what a robot gives off by itself, which goes on past the end, from where the last tick left it. */
  const robotsLately = (ticks: number, see: (robots: Frame["robots"], tick: number, since: number) => void) => {
    const now = Math.floor(time);
    for (let tick = Math.max(0, now - ticks + 1); tick <= now; tick++) {
      if (time === last && tick === last) continue;
      const since = time - tick;
      if (since < ticks) see(frames[Math.min(last, tick)]!.robots, tick, since);
    }
  };
  /** Sparks thrown from a place along a heading, up to `spread` degrees either side of it. */
  const spray = (
    from: { x: number; y: number },
    { heading, spread, reach, count }: { heading: number; spread: number; reach: number; count: number },
    age: number,
    seed: readonly number[],
  ) => {
    for (let i = 0; i < count; i++) {
      const way = heading + (2 * scatter(...seed, i, 0) - 1) * spread;
      const far = reach * (0.35 + 0.65 * scatter(...seed, i, 1)) * thrown(age);
      sparks.push({ ...towards(from, way, far), heading: way, age });
    }
  };

  lately(SMOKE_TICKS.blast, (frame, since) => {
    const age = since / SMOKE_TICKS.blast;
    frame.happened.forEach((happening, which) => {
      if (happening.type !== "blast" && happening.type !== "mineBlast" && happening.type !== "destroyed") return;
      const [middle, reach] =
        happening.type === "destroyed"
          ? [frame.robots[happening.robot]!, ruleset.blastRadius]
          : [happening, reachOf(happening, ruleset)];
      for (let i = 0; i < BLAST_PUFFS; i++) {
        const far = reach * 0.7 * scatter(frame.tick, which, i, 0) * (0.3 + 0.7 * thrown(age));
        smoke.push({ source: "blast", ...towards(middle, 360 * scatter(frame.tick, which, i, 1), far), age });
      }
    });
  });
  lately(SMOKE_TICKS.missile, (frame, since) => {
    for (const { id, weapon, x, y } of frame.projectiles) {
      if (weapon !== "missile") continue;
      const aside = (part: number) => (2 * scatter(id, frame.tick, part) - 1) * MISSILE_SCATTER;
      smoke.push({ source: "missile", x: x + aside(0), y: y + aside(1), age: since / SMOKE_TICKS.missile });
    }
  });
  robotsLately(Math.max(SMOKE_TICKS.scorched, SMOKE_TICKS.burning), (robots, tick, since) => {
    robots.forEach(({ x, y, health }, robot) => {
      const wear = wearOf(health, ruleset.startHealth);
      if (health === 0 || wear === "none") return;
      const source = wear === "torn" ? "burning" : "scorched";
      // Robots hurt alike do not all puff at once.
      if ((tick + robot) % PUFF_EVERY[source] !== 0 || since >= SMOKE_TICKS[source]) return;
      const aside = (part: number) => (2 * scatter(robot, tick, part) - 1) * ROBOT_SCATTER;
      smoke.push({ source, x: x + aside(0), y: y + aside(1), age: since / SMOKE_TICKS[source] });
    });
  });

  const shotStrikes = (at: { x: number; y: number }, back: number, since: number, seed: readonly number[]) => {
    if (since < IMPACT_TICKS)
      impacts.push({ x: at.x, y: at.y, radius: SHOT_IMPACT_RADIUS, strength: 1 - since / IMPACT_TICKS });
    spray(at, { heading: back, spread: 60, reach: 34, count: 5 }, since / SPARK_TICKS, seed);
  };
  lately(SPARK_TICKS, (frame, since) => {
    const age = since / SPARK_TICKS;
    for (const happening of frame.happened) {
      if ((happening.type === "hit" || happening.type === "shieldHit") && happening.weapon === "gun")
        shotStrikes(happening, happening.bearing, since, [frame.tick, happening.projectile]);
      else if (happening.type === "blast" || happening.type === "mineBlast")
        spray(happening, { heading: 0, spread: 180, reach: 1.3 * reachOf(happening, ruleset), count: 12 }, age, [
          frame.tick,
          happening.type === "blast" ? happening.projectile : -happening.mine,
        ]);
      else if (happening.type === "destroyed") {
        const { x, y } = frame.robots[happening.robot]!;
        if (since < IMPACT_TICKS) impacts.push({ x, y, radius: DESTROYED_RADIUS, strength: 1 - since / IMPACT_TICKS });
        spray({ x, y }, { heading: 0, spread: 180, reach: 70, count: 16 }, age, [frame.tick, happening.robot]);
      }
    }
    // A gun shot that is gone without having hit a robot or a shield has struck a wall or the boundary.
    const fired = frame.happened
      .filter((happening) => happening.type === "shot")
      .map(({ robot, weapon, projectile }) => {
        const { x, y, turretHeading } = frame.robots[robot]!;
        return { id: projectile, weapon, owner: robot, x, y, heading: turretHeading };
      });
    for (const shot of [...(frames[frame.tick - 1]?.projectiles ?? []), ...fired]) {
      if (shot.weapon !== "gun" || frame.projectiles.some(({ id }) => id === shot.id)) continue;
      const end = shotEnd(arena, shot, frame);
      if (!end.recorded) shotStrikes(end, shot.heading + 180, since, [frame.tick, shot.id]);
    }
  });
  robotsLately(SPARK_TICKS, (robots, tick, since) => {
    robots.forEach(({ x, y, health }, robot) => {
      if (health === 0 || wearOf(health, ruleset.startHealth) !== "torn") return;
      if ((tick + 4 * robot) % SPARKS_EVERY !== 0 || scatter(tick, robot) > SPARKS_CHANCE) return;
      spray({ x, y }, { heading: 0, spread: 180, reach: 30, count: 5 }, since / SPARK_TICKS, [tick, robot]);
    });
  });

  return { smoke, sparks, impacts };
}
