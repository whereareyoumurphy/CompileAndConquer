// Wall-hugger circles the arena clockwise near its edge and fires the gun inwards.
// It never needs to look for the boundary: its own position says how near it is.

/** Turn the corner this far from the boundary ahead. */
const TURN_AT = 110;
const SLICE = 45;
/** The compass heading it is trying to hold: 0, 90, 180 or 270. */
let course = 0;
/** How far round the inward side the radar looks next. */
let sweep = 0;
/** Where a robot was last seen, if one was seen in the last tick. */
let target: RobotContact | null = null;
let bumped = false;

onCollide(() => {
  // Only remembered here: the tick handler decides what to do about it.
  bumped = true;
});

/** How far it is to the boundary straight ahead on the course. */
function roomAhead(): number {
  if (course === 0) return battle.arenaHeight - robot.y;
  if (course === 90) return battle.arenaWidth - robot.x;
  if (course === 180) return robot.y;
  return robot.x;
}

onTick(() => {
  // Something in the way is treated like a corner: turn in early and carry on round.
  if (bumped || roomAhead() < TURN_AT) course = (course + 90) % 360;
  bumped = false;
  turnTo(course);
  setSpeed(5);

  // Going clockwise, the middle of the arena is always to the right.
  const look = course + SLICE / 2 + sweep;
  const seen = target ? scan(target.bearing, 20) : scan(look, SLICE);
  if (seen.robots.length === 0) {
    // The radar takes time to turn: go on to the next slice only once it has got to this one.
    if (!target && Math.abs(angleBetween(seen.heading, look)) < 1) sweep = (sweep + SLICE) % 180;
    target = null;
    aimTo(course + 90);
    return;
  }

  target = seen.robots[0];
  aimTo(target.bearing);
  if (aimedAt(target.bearing, 3)) fire("gun");
});
