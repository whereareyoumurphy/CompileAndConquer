// Guard shields itself, and only for as long as it must: a raised shield costs energy and stops its own weapons.
// It sees a missile coming. It cannot see a gun round, but a gun takes a known time to reload,
// so being hit once tells it when the next round is due.

/** The distance it likes to circle its target at. */
const KEEP_AT = 200;
/** Stay this far from the boundary. */
const EDGE = 90;
/** Ticks between the two sightings that the target's movement is worked out from. */
const WATCH = 8;

/** The robot it is fighting, as the radar last reported it. */
let target: RobotContact | null = null;
/** Ticks since the target was last seen. */
let lostFor = 0;
/** Where the radar looks next while searching. */
let look = 0;
/** Whether it is looking ahead for mines rather than at its target. */
let glancing = false;
/** Which way round it circles. */
let side = 1;
/** Where it goes when it has no target: where it last saw one, and after that anywhere. */
let search = { x: battle.arenaWidth / 2, y: battle.arenaHeight / 2 };
/** Whether it ran into something, until the tick handler has dealt with it. */
let bumped = false;
/** Where the target was a few ticks ago, and how far it seems to move each tick. */
let before: { x: number; y: number; tick: number } | null = null;
let moving = { x: 0, y: 0 };
/** When the next gun round is due, and the heading it should come from. */
let due = { tick: -100, bearing: 0 };
/** The last mine it saw, if it is worth steering round. */
let mine: { x: number; y: number } | null = null;

/** One round has arrived, so the gun that fired it is reloading: expect the next when it is done. */
function expectNext(hit: { weapon: string; bearing: number }) {
  if (hit.weapon === "gun") due = { tick: battle.tick - 1 + rules.gunReload, bearing: hit.bearing };
}

// Stopped or not, a round says the same about the next one.
onHit(expectNext);
onShieldHit(expectNext);

onCollide(() => {
  side = -side;
  bumped = true;
});

/** Works out how the target is moving from where it was a few ticks ago. */
function watch(found: Contact) {
  const now = pointAt(found.bearing, found.distance);
  const ticks = before ? battle.tick - before.tick : 0;
  if (before && ticks < WATCH) return;
  if (before && ticks < 2 * WATCH) moving = { x: (now.x - before.x) / ticks, y: (now.y - before.y) / ticks };
  before = { ...now, tick: battle.tick };
}

/** The heading to aim along so that a gun round meets the target where it is going. */
function aimAhead(found: Contact) {
  const now = pointAt(found.bearing, found.distance);
  const flight = found.distance / rules.gunSpeed;
  return headingTo(now.x + moving.x * flight, now.y + moving.y * flight);
}

/** The heading to search along. Walls hide robots, so standing still finds nobody. */
function searchHeading() {
  if (bumped || distanceTo(search.x, search.y) < 50 || random() < 0.005) {
    search = { x: EDGE + random() * (battle.arenaWidth - 2 * EDGE), y: EDGE + random() * (battle.arenaHeight - 2 * EDGE) };
  }
  bumped = false;
  return headingTo(search.x, search.y);
}

onTick(() => {
  // The radar follows the target, not the way it is driving, so glance ahead now and then for mines.
  // The radar takes time to turn, so a glance goes on until it gets there, and then it has to come back.
  if (target && battle.tick % 96 === 0) glancing = true;
  const glance = target !== null && glancing;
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
  } else if (glance || turning) {
    // Looking elsewhere is not the same as losing sight of it.
  } else if (!target || ++lostFor > 3) {
    target = null;
    look = seen.heading + 45;
  }

  // Raise the shield just before something lands, and lower it straight after.
  const missile = seen.missiles[0];
  if (missile && missile.distance < 80) raiseShield(missile.bearing);
  else if (Math.abs(battle.tick - due.tick) <= 1) raiseShield(due.bearing);
  else if (robot.shield.up) lowerShield();

  // Going round steadily is easy to aim ahead of, so change direction when nobody expects it.
  if (random() < 0.02) side = -side;
  const nearEdge = robot.x < EDGE || robot.y < EDGE || robot.x > battle.arenaWidth - EDGE || robot.y > battle.arenaHeight - EDGE;
  if (!target) turnTo(searchHeading());
  else if (nearEdge) turnTo(headingTo(battle.arenaWidth / 2, battle.arenaHeight / 2));
  // A shield does not stop a mine: go round it.
  else if (mine && distanceTo(mine.x, mine.y) < 120 && Math.abs(angleBetween(robot.heading, headingTo(mine.x, mine.y))) < 60) {
    const bearing = headingTo(mine.x, mine.y);
    turnTo(bearing + (angleBetween(bearing, robot.heading) >= 0 ? 70 : -70));
  }
  else turnTo(target.bearing + side * (target.distance > KEEP_AT ? 60 : 120));
  setSpeed(rules.topSpeedForward);

  if (!target) return;
  const aim = aimAhead(target);
  aimTo(aim);
  // While the shield is up this is refused, which does no harm.
  if (lostFor === 0 && aimedAt(aim, Math.max(2, 800 / target.distance))) fire("gun");
});
