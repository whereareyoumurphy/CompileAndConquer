// Dodger wanders about, sidesteps the missiles it sees coming and changes course when it is hit.
// It aims ahead of a moving target: a shot takes time to arrive, and by then the target has moved on.
// Its event handlers only record what happened; the tick handler decides what to do about it.

/** Stay this far from the boundary. */
const EDGE = 100;
/** Ticks between the two sightings that the target's movement is worked out from. */
const WATCH = 8;
/** Ticks it backs off for when it runs into something: time to turn round and get clear. */
const BACK_OFF = 45;

/** The compass heading it is wandering along. */
let course = random() * 360;
/** Where the radar looks next while nothing is in sight. */
let look = 0;
/** Where a robot was last seen, if one was seen in the last tick. */
let target: RobotContact | null = null;
/** Where the target was a few ticks ago, to compare with where it is now. */
let before: { x: number; y: number; tick: number } | null = null;
/** How far the target seems to move each tick. */
let moving = { x: 0, y: 0 };
/** The tick until which it is hurrying out of the way. */
let hurryUntil = 0;
/** Where the last hit came from, until the tick handler has dealt with it. */
let hitFrom: number | null = null;
/** The way clear of the last thing it ran into, and the tick until which it goes that way. */
let clear = { heading: 0, until: 0 };

onHit((hit) => {
  hitFrom = hit.bearing;
});

onCollide((bump) => {
  // A wall holds it for as long as it keeps driving at it, and this is told only once.
  clear = { heading: bump.bearing + 150 + random() * 60, until: battle.tick + BACK_OFF };
});

/** Sets off at right angles to a threat, whichever way keeps nearer the middle of the arena. */
function sidestep(bearing: number, ticks: number) {
  const middle = headingTo(battle.arenaWidth / 2, battle.arenaHeight / 2);
  const left = bearing - 90;
  const right = bearing + 90;
  course = Math.abs(angleBetween(left, middle)) < Math.abs(angleBetween(right, middle)) ? left : right;
  hurryUntil = battle.tick + ticks;
}

/** Works out how the target is moving from where it was a few ticks ago. */
function watch(found: Contact) {
  const now = pointAt(found.bearing, found.distance);
  const ticks = before ? battle.tick - before.tick : 0;
  if (before && ticks < WATCH) return;
  if (before) moving = { x: (now.x - before.x) / ticks, y: (now.y - before.y) / ticks };
  before = { ...now, tick: battle.tick };
}

/** The compass heading to aim along so that a gun round meets the target where it is going. */
function aimAhead(found: Contact): number {
  const now = pointAt(found.bearing, found.distance);
  const flight = found.distance / rules.gunSpeed;
  return headingTo(now.x + moving.x * flight, now.y + moving.y * flight);
}

onTick(() => {
  const seen = target ? scan(target.bearing, 20) : scan(look, 45);
  target = seen.robots.length > 0 ? seen.robots[0] : null;
  if (!target) {
    // The radar may not have got as far as it was asked to, so the search steps on from where it really looked.
    look = seen.heading + 45;
    // The next robot it finds may be another one, or this one going another way.
    before = null;
    moving = { x: 0, y: 0 };
  }

  // Decide where to go: the most pressing thing last.
  const nearEdge =
    robot.x < EDGE || robot.y < EDGE || robot.x > battle.arenaWidth - EDGE || robot.y > battle.arenaHeight - EDGE;
  if (target) {
    // Keep moving across the line of fire: a shot aimed at where it is now arrives too late.
    const left = target.bearing - 90;
    const right = target.bearing + 90;
    course = Math.abs(angleBetween(robot.heading, left)) < Math.abs(angleBetween(robot.heading, right)) ? left : right;
  } else if (random() < 0.02) course = course + random() * 120 - 60;
  if (hitFrom !== null) sidestep(hitFrom, 45);
  if (seen.missiles.length > 0 && seen.missiles[0].distance < 250) sidestep(seen.missiles[0].bearing, 30);
  if (nearEdge) course = headingTo(battle.arenaWidth / 2, battle.arenaHeight / 2) + random() * 90 - 45;
  if (battle.tick < clear.until) course = clear.heading;
  hitFrom = null;
  turnTo(course);
  setSpeed(battle.tick < hurryUntil ? rules.topSpeedForward : 4);

  if (target) {
    watch(target);
    const aim = aimAhead(target);
    aimTo(aim);
    // The nearer a target is, the wider it looks, and the less exact the aim has to be.
    if (aimedAt(aim, Math.max(2, 800 / target.distance))) fire("gun");
  }
});
