// Guard shields itself, and only for as long as it must: a raised shield costs energy and stops its own weapons.
// It sees a missile coming. It cannot see a gun round, but a gun takes a known time to reload,
// so being hit once tells it when the next round is due.

/** The distance it likes to circle its target at. */
const KEEP_AT = 200;
/** A robot nearer than this may be about to ram it, which a shield does not stop. */
const TOO_NEAR = 170;
/** Stay this far from the boundary. */
const EDGE = 90;
/** Ticks between the two sightings that the target's movement is worked out from. */
const WATCH = 8;
/** Ticks from one glance ahead for mines to the next. */
const GLANCE_EVERY = 96;

/** Ticks it backs off for when it runs into a wall: time to turn round and get clear. */
const BACK_OFF = 45;
/** Raise the shield to a missile this near. */
const MISSILE_NEAR = 80;

/** The robot it is fighting, as the radar last reported it. */
let target: RobotContact | null = null;
/** Ticks since the target was last seen. */
let lostFor = 0;
/** Where the radar looks next while searching. */
let look = 0;
/** Whether it is looking ahead for mines rather than at its target. */
let glancing = false;
/** Which way round it circles: 1 keeps the target on its left, -1 on its right. */
let side = 1;
/** Where it goes when it has no target: where it last saw one, and after that anywhere. */
let search = { x: battle.arenaWidth / 2, y: battle.arenaHeight / 2 };
/** Whether it ran into something, until the tick handler has dealt with it. */
let bumped = false;
/** The way clear of the last wall it ran into, and the tick until which it goes that way. */
let clear = { heading: 0, until: 0 };
/** Where the target was a few ticks ago, to compare with where it is now. */
let before: { x: number; y: number; tick: number } | null = null;
/** How far the target seems to move each tick. */
let moving = { x: 0, y: 0 };
/** When the next gun round is due, and the bearing it should come from. */
let due = { tick: -100, bearing: 0 };
/** The last mine it saw. */
let mine: { x: number; y: number } | null = null;

/** A round has arrived. A gun fires again as soon as it has reloaded, so the next should be as long behind this one. */
function expectNext(hit: { weapon: string; bearing: number }) {
  // The round arrived in the previous tick, which is when events are from.
  if (hit.weapon === "gun") due = { tick: battle.tick - 1 + rules.gunReload, bearing: hit.bearing };
}

// Stopped or not, a round says the same about the next one.
onHit(expectNext);
onShieldHit(expectNext);

onCollide((bump) => {
  bumped = true;
  // It slides round a robot, but a wall holds it for as long as it keeps driving at it. This is told only once.
  if (bump.with !== "robot") {
    clear = { heading: bump.bearing + 150 + random() * 60, until: battle.tick + BACK_OFF };
  }
});

/** Works out how the target is moving from where it was a few ticks ago. */
function watch(found: Contact) {
  const now = pointAt(found.bearing, found.distance);
  const ticks = before ? battle.tick - before.tick : 0;
  if (before && ticks < WATCH) return;
  // A sighting from long ago says nothing about how it is moving now.
  if (before && ticks < 2 * WATCH) moving = { x: (now.x - before.x) / ticks, y: (now.y - before.y) / ticks };
  before = { ...now, tick: battle.tick };
}

/** The heading to aim along so that a gun round meets the target where it is going. */
function aimAhead(found: Contact): number {
  const now = pointAt(found.bearing, found.distance);
  const flight = found.distance / rules.gunSpeed;
  return headingTo(now.x + moving.x * flight, now.y + moving.y * flight);
}

/** The heading to search along. Walls hide robots, so standing still finds nobody. */
function searchHeading(): number {
  if (bumped || distanceTo(search.x, search.y) < 50 || random() < 0.005) {
    search = {
      x: EDGE + random() * (battle.arenaWidth - 2 * EDGE),
      y: EDGE + random() * (battle.arenaHeight - 2 * EDGE),
    };
  }
  return headingTo(search.x, search.y);
}

/** Whether the last mine it saw lies close ahead. A shield does not stop a mine, so it has to go round. */
function mineAhead(): boolean {
  if (!mine || distanceTo(mine.x, mine.y) > 120) return false;
  return Math.abs(angleBetween(robot.heading, headingTo(mine.x, mine.y))) < 60;
}

/** The heading that passes a mine on the side it is already nearer to passing. */
function roundMine(at: { x: number; y: number }): number {
  const bearing = headingTo(at.x, at.y);
  return bearing + (angleBetween(bearing, robot.heading) >= 0 ? 70 : -70);
}

onTick(() => {
  // The radar follows the target, not the way Guard is driving, so it glances ahead now and then for mines.
  // The radar takes time to turn, so a glance lasts until it gets there, and then it has to come back.
  if (target && battle.tick % GLANCE_EVERY === 0) glancing = true;
  if (!target) glancing = false;
  const glance = glancing;
  const seen = glance ? scan(robot.heading, 45) : target ? scan(target.bearing, 30) : scan(look, 45);
  if (Math.abs(angleBetween(seen.heading, robot.heading)) < 5) glancing = false;
  /** Whether the radar is still on its way back to the target. */
  const turning = target !== null && Math.abs(angleBetween(seen.heading, target.bearing)) > 1;

  if (seen.mines.length > 0) mine = pointAt(seen.mines[0].bearing, seen.mines[0].distance);
  if (seen.robots.length > 0) {
    target = seen.robots[0];
    search = pointAt(target.bearing, target.distance);
    lostFor = 0;
    watch(target);
  } else if (!glance && !turning) {
    // It looked where the target should be, and it was not there. Give it a few ticks before searching again.
    lostFor = lostFor + 1;
    if (lostFor > 3) target = null;
    if (!target) look = seen.heading + 45;
  }

  // Raise the shield just before something lands, and lower it straight after.
  if (seen.missiles.length > 0 && seen.missiles[0].distance < MISSILE_NEAR) raiseShield(seen.missiles[0].bearing);
  else if (Math.abs(battle.tick - due.tick) <= 1) raiseShield(due.bearing);
  else if (robot.shield.up) lowerShield();

  // Going round steadily is easy to aim ahead of, so change direction when nobody expects it.
  if (bumped || random() < 0.02) side = -side;
  const nearEdge =
    robot.x < EDGE || robot.y < EDGE || robot.x > battle.arenaWidth - EDGE || robot.y > battle.arenaHeight - EDGE;
  if (battle.tick < clear.until) turnTo(clear.heading);
  else if (!target) turnTo(searchHeading());
  else if (nearEdge) turnTo(headingTo(battle.arenaWidth / 2, battle.arenaHeight / 2));
  else if (mine && mineAhead()) turnTo(roundMine(mine));
  else if (target.distance > KEEP_AT) turnTo(target.bearing + side * 60);
  else if (target.distance > TOO_NEAR) turnTo(target.bearing + side * 120);
  else turnTo(target.bearing + side * 160);
  setSpeed(rules.topSpeedForward);
  bumped = false;

  if (!target) return;
  const aim = aimAhead(target);
  aimTo(aim);
  // While the shield is up this is refused, which does no harm.
  if (lostFor === 0 && aimedAt(aim, Math.max(2, 800 / target.distance))) fire("gun");
});
