// Dodger wanders about, sidesteps the missiles it sees coming and changes course when it is hit.
// Its event handlers only record what happened; the tick handler decides what to do about it.

/** Stay this far from the boundary. */
const EDGE = 100;
/** The compass heading it is wandering along. */
let course = random() * 360;
/** Where the radar looks next while nothing is in sight. */
let look = 0;
/** Where a robot was last seen, if one was seen in the last tick. */
let target: RobotContact | null = null;
/** The tick until which it is hurrying out of the way. */
let hurryUntil = 0;
/** Where the last hit came from, until the tick handler has dealt with it. */
let hitFrom: number | null = null;
/** Where the thing last run into lies, until the tick handler has dealt with it. */
let bumpedAt: number | null = null;

onHit((hit) => {
  hitFrom = hit.bearing;
});

onCollide((bump) => {
  bumpedAt = bump.bearing;
});

/** Sets off at right angles to a threat, whichever way keeps nearer the middle of the arena. */
function sidestep(bearing: number, ticks: number) {
  const middle = headingTo(battle.arenaWidth / 2, battle.arenaHeight / 2);
  const left = bearing - 90;
  const right = bearing + 90;
  course = Math.abs(angleBetween(left, middle)) < Math.abs(angleBetween(right, middle)) ? left : right;
  hurryUntil = battle.tick + ticks;
}

onTick(() => {
  const seen = target ? scan(target.bearing, 20) : scan(look, 45);
  target = seen.robots.length > 0 ? seen.robots[0] : null;
  // The radar may not have got as far as it was asked to, so the search steps on from where it really looked.
  if (!target) look = seen.heading + 45;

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
  if (bumpedAt !== null) course = bumpedAt + 150 + random() * 60;
  if (nearEdge) course = headingTo(battle.arenaWidth / 2, battle.arenaHeight / 2) + random() * 90 - 45;
  hitFrom = null;
  bumpedAt = null;
  turnTo(course);
  setSpeed(battle.tick < hurryUntil ? rules.topSpeedForward : 4);

  if (target) {
    aimTo(target.bearing);
    if (aimedAt(target.bearing, 3)) fire("gun");
  }
});
