// Bull closes in, lines up and charges, then circles and shoots while its energy comes back.
// It shows spending energy: a charge costs two fifths of a full store, so a missed one is a waste.

const EDGE = 80;
/** A charge needs a run-up to do damage, and beyond this it is easily sidestepped. */
const NEAREST = 70;
const FURTHEST = 130;
/** Ticks between the two sightings that the target's movement is worked out from. */
const WATCH = 6;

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
/** Where the target was a few ticks ago, and how far it seems to move each tick. */
let before: { x: number; y: number; tick: number } | null = null;
let moving = { x: 0, y: 0 };

onCollide(() => {
  bumped = true;
});

onShotLanded((shot) => {
  if (shot.weapon === "ramming") log("rammed", shot.target, "for", shot.damage);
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

/** The heading that meets the target where it is going, for something covering this many units a tick. */
function headOff(found: Contact, speed: number) {
  const now = pointAt(found.bearing, found.distance);
  const ticks = found.distance / speed;
  return headingTo(now.x + moving.x * ticks, now.y + moving.y * ticks);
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
  const seen = target ? scan(target.bearing, 30) : scan(look, 45);
  if (seen.robots.length > 0) {
    target = seen.robots[0];
    search = pointAt(target.bearing, target.distance);
    lostFor = 0;
    watch(target);
  } else if (!target || ++lostFor > 3) {
    target = null;
    look = (look + 45) % 360;
  }

  const middle = headingTo(battle.arenaWidth / 2, battle.arenaHeight / 2);
  const nearEdge = robot.x < EDGE || robot.y < EDGE || robot.x > battle.arenaWidth - EDGE || robot.y > battle.arenaHeight - EDGE;
  setSpeed(rules.topSpeedForward);
  if (!target) {
    turnTo(searchHeading());
    return;
  }

  const canCharge = robot.energy >= rules.chargeCost;
  if (canCharge && target.distance > NEAREST) {
    // A charge covers about 8 units a tick, counting the time it takes to speed up, and cannot be steered: line up first.
    const course = headOff(target, 8);
    turnTo(course);
    if (target.distance < FURTHEST && Math.abs(angleBetween(robot.heading, course)) < 6) charge();
  } else if (nearEdge) turnTo(middle);
  // Too close for a run-up, or waiting for energy: circle, drawing away a little.
  else turnTo(target.bearing + (target.distance < 120 ? 130 : 90));

  const aim = headOff(target, rules.gunSpeed);
  aimTo(aim);
  if (lostFor === 0 && aimedAt(aim, Math.max(2, 800 / target.distance))) fire("gun");
});
