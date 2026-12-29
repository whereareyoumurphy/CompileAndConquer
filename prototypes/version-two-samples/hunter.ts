// Hunter patrols the arena sweeping its radar until it finds a robot, then locks on with a narrow
// scan, closes in, circles its target and picks a weapon by distance. It aims ahead of a moving target.
// Its event handlers only record what happened; the tick handler decides what to do about it.

/** The distance it likes to circle its target at. */
const CIRCLE_AT = 200;
/** Stay this far from the boundary. */
const EDGE = 70;
/** Ticks between the two sightings that the target's movement is worked out from. */
const WATCH = 8;

/** The robot it is after, as the radar last reported it. */
let target: RobotContact | null = null;
/** Ticks since the target was last seen. */
let lostFor = 0;
/** Where the radar looks next while searching. */
let look = 0;
/** Whether it is looking ahead for mines rather than at its target. */
let glancing = false;
/** Where the target was a few ticks ago, to compare with where it is now. */
let before: { x: number; y: number; tick: number } | null = null;
/** How far the target seems to move each tick. */
let moving = { x: 0, y: 0 };
/** The point it is patrolling towards while searching, and the tick at which it gives up on reaching it. */
let patrol = { x: battle.arenaWidth / 2, y: battle.arenaHeight / 2, until: 300 };
/** Which way round it circles: 1 keeps the target on its left, -1 on its right. */
let side = 1;
let wasHit = false;
let bumped = false;
/** The name of a robot that was destroyed, until the tick handler has dealt with it. */
let gone = "";
/** When the next gun round is due, and the heading it should come from. */
let due = { tick: -100, bearing: 0 };
/** A repair it has seen and needs. */
let repair: { x: number; y: number } | null = null;
/** The last mine it saw. */
let mine: { x: number; y: number } | null = null;

/** One round has arrived, so the gun that fired it is reloading: expect the next when it is done. */
function expectNext(hit: { weapon: string; bearing: number }) {
  if (hit.weapon === "gun") due = { tick: battle.tick - 1 + rules.gunReload, bearing: hit.bearing };
}

onHit((hit) => {
  wasHit = true;
  expectNext(hit);
});

onShieldHit(expectNext);

onReplenished(() => {
  repair = null;
});

onCollide(() => {
  // A turn asked for here would be overwritten by the tick handler, so it is only remembered.
  bumped = true;
});

onRobotDestroyed((destroyed) => {
  gone = destroyed.name;
});

/** Picks somewhere new to patrol towards, anywhere clear of the boundary. */
function patrolElsewhere() {
  patrol = {
    x: EDGE + random() * (battle.arenaWidth - 2 * EDGE),
    y: EDGE + random() * (battle.arenaHeight - 2 * EDGE),
    until: battle.tick + 300,
  };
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
  // The radar follows the target, not the way it is driving, so glance ahead now and then for mines.
  // The radar takes time to turn, so a glance goes on until it gets there, and then it has to come back.
  if (target && battle.tick % 24 === 0) glancing = true;
  const glance = target !== null && glancing;
  const seen = glance ? scan(robot.heading, 45) : target ? scan(target.bearing, lostFor === 0 ? 8 : 45) : scan(look, 45);
  if (Math.abs(angleBetween(seen.heading, robot.heading)) < 5) glancing = false;
  /** Whether the radar is still on its way back to the target. */
  const turning = target !== null && Math.abs(angleBetween(seen.heading, target.bearing)) > 1;
  if (seen.mines.length > 0) mine = pointAt(seen.mines[0].bearing, seen.mines[0].distance);
  if (seen.robots.length > 0) {
    if (!target || target.name !== seen.robots[0].name) {
      // A new robot to go after: what was worked out about the last one's movement says nothing of this one's.
      log("after", seen.robots[0].name);
      before = null;
      moving = { x: 0, y: 0 };
    }
    target = seen.robots[0];
    lostFor = 0;
    // If it is lost behind a wall, that is the first place to look.
    patrol = { ...pointAt(target.bearing, target.distance), until: battle.tick + 300 };
  } else if (glance || turning) {
    // Looking elsewhere is not the same as losing sight of it.
  } else if (target) {
    // Give it a few ticks before going back to sweeping.
    lostFor = lostFor + 1;
    if (lostFor > 3) target = null;
  } else {
    look = seen.heading + 45;
  }

  const middle = headingTo(battle.arenaWidth / 2, battle.arenaHeight / 2);
  if (!target) {
    // Search on the move, starting with the middle of the arena: the radar does not reach everywhere
    // from any one place, and walls hide what is behind them. Somewhere it cannot get to, because
    // it ran into something on the way or the time ran out, is given up for somewhere else.
    if (bumped || battle.tick > patrol.until || distanceTo(patrol.x, patrol.y) < 50) patrolElsewhere();
    bumped = false;
    turnTo(headingTo(patrol.x, patrol.y));
    setSpeed(rules.topSpeedForward);
    return;
  }

  // Where the target is, and from that and where it was a few ticks ago, how it is moving.
  const { x, y } = pointAt(target.bearing, target.distance);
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
  // Now and then it does so for no reason, because steady circling is easy to aim ahead of.
  if (wasHit || bumped || random() < 0.02) side = -side;
  wasHit = false;
  bumped = false;
  const nearEdge = robot.x < EDGE || robot.y < EDGE || robot.x > battle.arenaWidth - EDGE || robot.y > battle.arenaHeight - EDGE;
  for (const found of seen.replenishments) if (found.kind === "repair" && robot.health <= 75) repair = pointAt(found.bearing, found.distance);
  if (repair && (battle.draining || distanceTo(repair.x, repair.y) < 15)) repair = null;
  if (nearEdge) turnTo(middle);
  else if (mine && distanceTo(mine.x, mine.y) < 120 && Math.abs(angleBetween(robot.heading, headingTo(mine.x, mine.y))) < 60) {
    const bearing = headingTo(mine.x, mine.y);
    turnTo(bearing + (angleBetween(bearing, robot.heading) >= 0 ? 70 : -70));
  }
  else if (repair) turnTo(headingTo(repair.x, repair.y));
  else if (target.distance > CIRCLE_AT + 40) turnTo(target.bearing + side * 40);
  else if (target.distance < CIRCLE_AT - 40) turnTo(target.bearing + side * 130);
  else turnTo(target.bearing + side * 90);
  setSpeed(rules.topSpeedForward);

  // Raise the shield just before something lands, and lower it straight after.
  const missile = seen.missiles[0];
  if (missile && missile.distance < 80) raiseShield(missile.bearing);
  else if (Math.abs(battle.tick - due.tick) <= 1) raiseShield(due.bearing);
  else if (robot.shield.up) lowerShield();

  // A missile does the most damage, but its blast would catch the Hunter too if the target is very
  // close, and it is too slow to catch anything far away.
  const useMissile = robot.missile.ready && target.distance > 100 && target.distance < 250;
  const aim = aimAhead(x, y, useMissile ? rules.missileSpeed : rules.gunSpeed);
  aimTo(aim);
  if (lostFor === 0 && aimedAt(aim, Math.max(2, 800 / target.distance))) fire(useMissile ? "missile" : "gun");
});
