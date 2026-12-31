// Hunter patrols the arena sweeping its radar until it finds a robot, then locks on with a narrow
// scan, closes in, circles its target and picks a weapon by distance. It aims ahead of a moving target.
// Its event handlers only record what happened; the tick handler decides what to do about it.

/** The distance it likes to circle its target at. */
const CIRCLE_AT = 160;
/** Stay this far from the boundary. */
const EDGE = 70;
/** Ticks between the two sightings that the target's movement is worked out from. */
const WATCH = 8;
/** Ticks it takes to turn to face the other way. */
const TURN_ROUND = 180 / rules.bodyTurnRate;

/** The robot it is after, as the radar last reported it. */
let target: RobotContact | null = null;
/** Ticks since the target was last seen. */
let lostFor = 0;
/** Where the radar looks next while searching. */
let look = 0;
/** Where the target was a few ticks ago, to compare with where it is now. */
let before: { x: number; y: number; tick: number } | null = null;
/** How far the target seems to move each tick. */
let moving = { x: 0, y: 0 };
/** The point it is patrolling towards while searching, and the tick it set out for it. */
let patrol = { x: battle.arenaWidth / 2, y: battle.arenaHeight / 2, since: 0 };
/** Which way round it circles: 1 keeps the target on its left, -1 on its right. */
let side = 1;
let wasHit = false;
let bumped = false;
/** The bearing of the last thing it ran into. */
let against = 0;
/** The name of a robot that was destroyed, until the tick handler has dealt with it. */
let gone = "";

onHit(() => {
  wasHit = true;
});

onCollide((bump) => {
  // A turn asked for here would be overwritten by the tick handler, so it is only remembered.
  bumped = true;
  against = bump.bearing;
});

onRobotDestroyed((destroyed) => {
  gone = destroyed.name;
});

/** Picks somewhere new to patrol towards, anywhere clear of the boundary. */
function patrolElsewhere() {
  patrol = {
    x: EDGE + random() * (battle.arenaWidth - 2 * EDGE),
    y: EDGE + random() * (battle.arenaHeight - 2 * EDGE),
    since: battle.tick,
  };
}

/** Sets off straight away from what it is up against: most other ways lead back into it. */
function backAway() {
  const away = ((against + 180) * Math.PI) / 180;
  patrol = { x: robot.x + Math.sin(away) * 100, y: robot.y + Math.cos(away) * 100, since: battle.tick };
}

/** The compass heading to aim along so that a shot at this speed meets the target where it is going. */
function aimAhead(x: number, y: number, shotSpeed: number): number {
  const flight = distanceTo(x, y) / shotSpeed;
  return headingTo(x + moving.x * flight, y + moving.y * flight);
}

onTick(() => {
  if (target && target.name === gone) target = null;
  gone = "";

  // Locked on, a narrow scan gives a truer bearing. Searching, the widest covers most ground.
  const seen = target ? scan(target.bearing, lostFor === 0 ? 8 : 45) : scan(look, 45);
  if (seen.robots.length > 0) {
    if (!target || target.name !== seen.robots[0].name) {
      // A new robot to go after: what was worked out about the last one's movement says nothing of this one's.
      log("after", seen.robots[0].name);
      before = null;
      moving = { x: 0, y: 0 };
    }
    target = seen.robots[0];
    lostFor = 0;
  } else if (target) {
    // Give it a few ticks before going back to sweeping.
    lostFor = lostFor + 1;
    if (lostFor > 3) target = null;
  } else {
    look = (look + 45) % 360;
  }

  const middle = headingTo(battle.arenaWidth / 2, battle.arenaHeight / 2);
  if (!target) {
    // Search on the move, starting with the middle of the arena: the radar does not reach everywhere
    // from any one place, and walls hide what is behind them. Somewhere that takes too long to get to
    // is given up for somewhere else, and so is one with something in the way that still holds it when
    // it has had time to turn.
    const tried = battle.tick - patrol.since;
    const stuck = robot.speed === 0 && tried > TURN_ROUND;
    if (stuck) backAway();
    else if (tried > 300 || distanceTo(patrol.x, patrol.y) < 50) patrolElsewhere();
    bumped = false;
    turnTo(headingTo(patrol.x, patrol.y));
    setSpeed(rules.topSpeedForward);
    return;
  }

  // Where the target is, and from that and where it was a few ticks ago, how it is moving.
  const radians = (target.bearing * Math.PI) / 180;
  const x = robot.x + Math.sin(radians) * target.distance;
  const y = robot.y + Math.cos(radians) * target.distance;
  if (lostFor === 0) {
    if (!before) before = { x, y, tick: battle.tick };
    else if (battle.tick - before.tick >= WATCH) {
      const ticks = battle.tick - before.tick;
      moving = { x: (x - before.x) / ticks, y: (y - before.y) / ticks };
      before = { x, y, tick: battle.tick };
    }
  }

  // Close in on a slant and then circle, never driving straight down the target's line of fire.
  // Being hit or running into something is a reason to go round the other way.
  if (wasHit || bumped) side = -side;
  wasHit = false;
  bumped = false;
  const nearEdge =
    robot.x < EDGE || robot.y < EDGE || robot.x > battle.arenaWidth - EDGE || robot.y > battle.arenaHeight - EDGE;
  if (nearEdge) turnTo(middle);
  else if (target.distance > CIRCLE_AT + 40) turnTo(target.bearing + side * 40);
  else if (target.distance < CIRCLE_AT - 40) turnTo(target.bearing + side * 130);
  else turnTo(target.bearing + side * 90);
  setSpeed(rules.topSpeedForward);

  // A missile does the most damage, but its blast would catch the Hunter too if the target is very
  // close, and it is too slow to catch anything far away.
  const useMissile = robot.missile.ready && target.distance > 100 && target.distance < 250;
  const aim = aimAhead(x, y, useMissile ? rules.missileSpeed : rules.gunSpeed);
  aimTo(aim);
  if (lostFor === 0 && aimedAt(aim, 2)) fire(useMissile ? "missile" : "gun");
});
