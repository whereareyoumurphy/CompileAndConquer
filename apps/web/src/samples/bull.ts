// Bull closes in, lines up and charges, then circles and shoots while its energy comes back.
// It shows how to spend energy: a charge costs two fifths of a full store, so a missed one is a waste.

/** Stay this far from the boundary. */
const EDGE = 80;
/** A charge needs a run-up to do damage. */
const NEAREST = 70;
/** From further off than this, a charge is easily sidestepped. */
const FURTHEST = 130;
/** About how far a charge goes each tick, counting the time it takes to speed up. */
const CHARGE_PACE = 8;
/** Ticks between the two sightings that the target's movement is worked out from. */
const WATCH = 6;

/** Ticks it backs off for when it runs into a wall: time to turn round and get clear. */
const BACK_OFF = 45;

/** The robot it is after, as the radar last reported it. */
let target: RobotContact | null = null;
/** Ticks since the target was last seen. */
let lostFor = 0;
/** Where the radar looks next while searching. */
let look = 0;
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

onCollide((bump) => {
  bumped = true;
  // It slides round a robot, but a wall holds it for as long as it keeps driving at it. This is told only once.
  if (bump.with !== "robot") {
    clear = { heading: bump.bearing + 150 + random() * 60, until: battle.tick + BACK_OFF };
  }
});

onShotLanded((shot) => {
  if (shot.weapon === "ramming") log("rammed", shot.target, "for", Math.round(shot.damage * 10) / 10);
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

/** The heading that meets the target where it is going, for something that covers this many units a tick. */
function headOff(found: Contact, speed: number): number {
  const now = pointAt(found.bearing, found.distance);
  const ticks = found.distance / speed;
  return headingTo(now.x + moving.x * ticks, now.y + moving.y * ticks);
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

onTick(() => {
  const seen = target ? scan(target.bearing, 30) : scan(look, 45);
  if (seen.robots.length > 0) {
    target = seen.robots[0];
    search = pointAt(target.bearing, target.distance);
    lostFor = 0;
    watch(target);
  } else {
    // Give a lost target a few ticks before going back to searching.
    lostFor = lostFor + 1;
    if (lostFor > 3) target = null;
    // The radar turns only so far in a tick, so the search steps on from where it really looked.
    if (!target) look = seen.heading + 45;
  }

  setSpeed(rules.topSpeedForward);
  if (!target) {
    const course = searchHeading();
    turnTo(battle.tick < clear.until ? clear.heading : course);
    bumped = false;
    return;
  }
  bumped = false;

  const nearEdge =
    robot.x < EDGE || robot.y < EDGE || robot.x > battle.arenaWidth - EDGE || robot.y > battle.arenaHeight - EDGE;
  if (battle.tick < clear.until) turnTo(clear.heading);
  else if (robot.energy >= rules.chargeCost && target.distance > NEAREST) {
    // A charge cannot be steered, so line up first with where the target will be.
    const course = headOff(target, CHARGE_PACE);
    turnTo(course);
    if (target.distance < FURTHEST && Math.abs(angleBetween(robot.heading, course)) < 6) charge();
  } else if (nearEdge) turnTo(headingTo(battle.arenaWidth / 2, battle.arenaHeight / 2));
  // Too close for a run-up, or waiting for energy: circle, drawing away if it is near.
  else turnTo(target.bearing + (target.distance < 120 ? 130 : 90));

  const aim = headOff(target, rules.gunSpeed);
  aimTo(aim);
  // The nearer a target is, the wider it looks, and the less exact the aim has to be.
  if (lostFor === 0 && aimedAt(aim, Math.max(2, 800 / target.distance))) fire("gun");
});
