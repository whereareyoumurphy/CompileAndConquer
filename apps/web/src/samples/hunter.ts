// Hunter patrols the arena sweeping its radar until it finds a robot, then locks on with a narrow
// scan, closes in, circles its target and picks a weapon by distance. It aims ahead of a moving target,
// shields itself for the moment something lands, steers round mines and fetches repairs when it is hurt.
// Its event handlers only record what happened; the tick handler decides what to do about it.

/** The distance it likes to circle its target at. */
const CIRCLE_AT = 230;
/** Stay this far from the boundary. */
const EDGE = 70;
/** Ticks between the two sightings that the target's movement is worked out from. */
const WATCH = 8;
/** Ticks from one glance ahead for mines to the next. */
const GLANCE_EVERY = 24;
/** Ticks it backs off for when it runs into a wall: time to turn round and get clear. */
const BACK_OFF = 45;
/** Raise the shield this many ticks before a missile would reach its middle. It explodes a little sooner, at its edge. */
const MISSILE_SOON = 6;
/** Keep the shield up this many ticks longer: driving away from a missile makes it late. */
const MISSILE_LATE = 2;
/** With no more health than this, it goes for a repair. */
const HURT = 75;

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
/** The point it is patrolling towards while searching, and the tick it set out for it. */
let patrol = { x: battle.arenaWidth / 2, y: battle.arenaHeight / 2, since: 0 };
/** Which way round it circles: 1 keeps the target on its left, -1 on its right. */
let side = 1;
let wasHit = false;
let bumped = false;
/** The way clear of the last wall it ran into, and the tick until which it goes that way. */
let clear = { heading: 0, until: 0 };
/** The name of a robot that was destroyed, until the tick handler has dealt with it. */
let gone = "";
/** When the next gun round is due, and the bearing it should come from. */
let due = { tick: -100, bearing: 0 };
/** When the last missile it saw should reach its middle, and the bearing it comes from. */
let missileDue = { tick: -100, bearing: 0 };
/** A repair it has seen and needs. */
let repair: { x: number; y: number } | null = null;
/** The last mine it saw. */
let mine: { x: number; y: number } | null = null;

/** A round has arrived. A gun fires again as soon as it has reloaded, so the next should be as long behind this one. */
function expectNext(hit: { weapon: string; bearing: number }) {
  // The round arrived in the previous tick, which is when events are from.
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

onCollide((bump) => {
  // A turn asked for here would be overwritten by the tick handler, so it is only remembered.
  bumped = true;
  // It slides round a robot, but a wall holds it for as long as it keeps driving at it. This is told only once.
  if (bump.with !== "robot") {
    clear = { heading: bump.bearing + 150 + random() * 60, until: battle.tick + BACK_OFF };
    repair = null;
  }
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

/** The compass heading to aim along so that a shot at this speed meets the target where it is going. */
function aimAhead(x: number, y: number, shotSpeed: number): number {
  const flight = distanceTo(x, y) / shotSpeed;
  return headingTo(x + moving.x * flight, y + moving.y * flight);
}

/** Whether the last mine it saw lies close ahead. */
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
  if (target && target.name === gone) target = null;
  gone = "";

  // The radar follows the target, not the way Hunter is driving, so it glances ahead now and then for mines.
  // The radar takes time to turn, so a glance lasts until it gets there, and then it has to come back.
  if (target && battle.tick % GLANCE_EVERY === 0) glancing = true;
  if (!target) glancing = false;
  const glance = glancing;
  // Locked on, a narrow scan gives a truer bearing. Searching, the widest covers most ground.
  const seen = glance
    ? scan(robot.heading, 45)
    : target
      ? scan(target.bearing, lostFor === 0 ? 8 : 45)
      : scan(look, 45);
  if (Math.abs(angleBetween(seen.heading, robot.heading)) < 5) glancing = false;
  /** Whether the radar is still on its way back to the target. */
  const turning = target !== null && Math.abs(angleBetween(seen.heading, target.bearing)) > 1;

  if (seen.mines.length > 0) mine = pointAt(seen.mines[0].bearing, seen.mines[0].distance);
  for (const found of seen.replenishments) {
    if (found.kind === "repair" && robot.health <= HURT) repair = pointAt(found.bearing, found.distance);
  }
  // Somebody else got there first, or the drain took it away.
  if (repair && (battle.draining || distanceTo(repair.x, repair.y) < 15)) repair = null;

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
    patrol = { ...pointAt(target.bearing, target.distance), since: battle.tick };
  } else if (!glance && !turning) {
    // It looked where the target should be, and it was not there. Give it a few ticks before searching again.
    lostFor = lostFor + 1;
    if (lostFor > 3) target = null;
    // The radar turns only so far in a tick, so the search steps on from where it really looked.
    if (!target) look = seen.heading + 45;
  }

  // The radar follows the target, not its missiles, and may see one only for the moment after it is fired.
  // So Hunter works out when the missile should arrive, and remembers that.
  if (seen.missiles.length > 0) {
    const { distance, bearing } = seen.missiles[0];
    missileDue = { tick: battle.tick + distance / rules.missileSpeed, bearing };
  }
  const arrivesIn = missileDue.tick - battle.tick;

  // Raise the shield just before something lands, and lower it soon after.
  if (arrivesIn < MISSILE_SOON && arrivesIn > -MISSILE_LATE) raiseShield(missileDue.bearing);
  else if (Math.abs(battle.tick - due.tick) <= 1) raiseShield(due.bearing);
  else if (robot.shield.up) lowerShield();

  if (!target) {
    // Search on the move, starting with the middle of the arena: the radar does not reach everywhere
    // from any one place, and walls hide what is behind them. Somewhere with something in the way, or
    // that takes too long to get to, is given up for somewhere else.
    if (bumped || battle.tick - patrol.since > 300 || distanceTo(patrol.x, patrol.y) < 50) patrolElsewhere();
    bumped = false;
    turnTo(battle.tick < clear.until ? clear.heading : headingTo(patrol.x, patrol.y));
    setSpeed(rules.topSpeedForward);
    return;
  }

  // Where the target is, and from that and where it was a few ticks ago, how it is moving.
  const { x, y } = pointAt(target.bearing, target.distance);
  // Only in a tick that saw it: a bearing from before a glance is out of date.
  if (seen.robots.length > 0) {
    if (!before) before = { x, y, tick: battle.tick };
    else if (battle.tick - before.tick >= WATCH) {
      const ticks = battle.tick - before.tick;
      moving = { x: (x - before.x) / ticks, y: (y - before.y) / ticks };
      before = { x, y, tick: battle.tick };
    }
  }

  // Close in on a slant and then circle, never driving straight down the target's line of fire.
  // Being hit or running into something is a reason to go round the other way. Now and then it does
  // so for no reason, because steady circling is easy to aim ahead of.
  if (wasHit || bumped || random() < 0.02) side = -side;
  wasHit = false;
  bumped = false;
  const nearEdge =
    robot.x < EDGE || robot.y < EDGE || robot.x > battle.arenaWidth - EDGE || robot.y > battle.arenaHeight - EDGE;
  if (battle.tick < clear.until) turnTo(clear.heading);
  else if (nearEdge) turnTo(headingTo(battle.arenaWidth / 2, battle.arenaHeight / 2));
  else if (mine && mineAhead()) turnTo(roundMine(mine));
  else if (repair) turnTo(headingTo(repair.x, repair.y));
  else if (target.distance > CIRCLE_AT + 40) turnTo(target.bearing + side * 40);
  else if (target.distance < CIRCLE_AT - 40) turnTo(target.bearing + side * 130);
  else turnTo(target.bearing + side * 90);
  setSpeed(rules.topSpeedForward);

  // A missile does the most damage, but its blast would catch the Hunter too if the target is very
  // close, and it is too slow to catch anything far away.
  const useMissile = robot.missile.ready && target.distance > 100 && target.distance < 250;
  const aim = aimAhead(x, y, useMissile ? rules.missileSpeed : rules.gunSpeed);
  aimTo(aim);
  // The nearer a target is, the wider it looks, and the less exact the aim has to be.
  // While the shield is up this is refused, which does no harm.
  if (lostFor === 0 && aimedAt(aim, Math.max(2, 800 / target.distance))) fire(useMissile ? "missile" : "gun");
});
