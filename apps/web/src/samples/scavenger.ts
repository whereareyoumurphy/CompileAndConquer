// Scavenger outlasts the others: it goes for any replenishment it has a use for, and leaves mines
// in the path of whoever follows it. It remembers the mines it has seen, its own too, and steers round them.

/** The distance it likes to circle its target at. */
const KEEP_AT = 300;
/** Stay this far from the boundary. */
const EDGE = 80;
/** Ticks between the two sightings that the target's movement is worked out from. */
const WATCH = 9;
/** Ticks from one look all the way round to the next. */
const LOOK_ROUND_EVERY = 48;
/** Ticks the target may go unseen: a look all the way round, and a few more. */
const LOST_AFTER = 5 + 360 / rules.radarTurnRate;

/** Ticks it backs off for when it runs into a wall: time to turn round and get clear. */
const BACK_OFF = 45;
/** With no more health than this, a repair does it much good. */
const HURT = 85;
/** With fewer gun rounds than this, so does ammunition. */
const LOW_ON_ROUNDS = 80;

/** The robot it is fighting, as the radar last reported it. */
let target: RobotContact | null = null;
/** The tick the target was last seen. */
let seenAt = 0;
/** Where the radar looks next when it looks round. */
let look = 0;
/** How much of a look round is left, in degrees; none at 0 or below. */
let toTurn = 0;
/** Where the target was a few ticks ago, to compare with where it is now. */
let before: { x: number; y: number; tick: number } | null = null;
/** How far the target seems to move each tick. */
let moving = { x: 0, y: 0 };
/** The replenishment it is going for. */
let replenishment: { x: number; y: number } | null = null;
/** The mines it knows of. */
let mines: { x: number; y: number }[] = [];
/** Which way round it circles: 1 keeps the target on its left, -1 on its right. */
let side = 1;
/** Where it goes when it has no target: where it last saw one, and after that anywhere. */
let search = { x: battle.arenaWidth / 2, y: battle.arenaHeight / 2 };
/** Whether it ran into something, until the tick handler has dealt with it. */
let bumped = false;
/** The way clear of the last wall it ran into, and the tick until which it goes that way. */
let clear = { heading: 0, until: 0 };

onReplenished((taken) => {
  log("took", taken.kind);
  replenishment = null;
});

onCollide((bump) => {
  bumped = true;
  // It slides round a robot, but a wall holds it for as long as it keeps driving at it. This is told only once.
  if (bump.with !== "robot") {
    clear = { heading: bump.bearing + 150 + random() * 60, until: battle.tick + BACK_OFF };
    replenishment = null;
  }
});

/** Whether a replenishment of this kind would do it much good. */
function wanted(kind: ReplenishmentKind): boolean {
  if (kind === "repair") return robot.health <= HURT;
  return robot.gun.ammo < LOW_ON_ROUNDS || robot.mine.ammo < rules.mineAmmo;
}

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

/** Adds a mine to those it knows of, unless it is one of them already: the radar is a little off each time. */
function remember(at: { x: number; y: number }) {
  if (mines.some((mine) => Math.abs(mine.x - at.x) + Math.abs(mine.y - at.y) < 40)) return;
  mines.push(at);
  // Mines are set off sooner or later, so forget the oldest.
  if (mines.length > 6) mines.shift();
}

/** Bends a course round any mine that lies close ahead on it. */
function roundMines(course: number): number {
  for (const mine of mines) {
    const bearing = headingTo(mine.x, mine.y);
    const off = angleBetween(bearing, course);
    if (distanceTo(mine.x, mine.y) < 110 && Math.abs(off) < 45) return bearing + (off >= 0 ? 55 : -55);
  }
  return course;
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
  // One scan a tick has to do for everything: mostly the target, and now and then a look all the way
  // round for replenishments and mines, which ends back at the target.
  if (target && battle.tick % LOOK_ROUND_EVERY === 0) {
    look = target.bearing;
    toTurn = 360;
  }
  let seen: ScanResult;
  if (target && toTurn <= 0) seen = scan(target.bearing, 25);
  else {
    seen = scan(look, 45);
    // The radar turns only so far in a tick, so the look round steps on from where it really looked.
    look = seen.heading + 45;
    toTurn = toTurn - rules.radarTurnRate;
  }

  if (seen.robots.length > 0) {
    target = seen.robots[0];
    search = pointAt(target.bearing, target.distance);
    seenAt = battle.tick;
    watch(target);
  } else if (battle.tick - seenAt > LOST_AFTER) target = null;
  for (const found of seen.replenishments)
    if (wanted(found.kind)) replenishment = pointAt(found.bearing, found.distance);
  for (const found of seen.mines) remember(pointAt(found.bearing, found.distance));
  // Somebody else got there first, or the drain took it away.
  if (replenishment && (battle.draining || distanceTo(replenishment.x, replenishment.y) < 15)) replenishment = null;

  // Going round steadily is easy to aim ahead of, so change direction when nobody expects it.
  if (bumped || random() < 0.02) side = -side;
  const nearEdge =
    robot.x < EDGE || robot.y < EDGE || robot.x > battle.arenaWidth - EDGE || robot.y > battle.arenaHeight - EDGE;
  let course: number;
  if (battle.tick < clear.until) course = clear.heading;
  else if (replenishment) course = headingTo(replenishment.x, replenishment.y);
  else if (!target) course = searchHeading();
  else if (nearEdge) course = headingTo(battle.arenaWidth / 2, battle.arenaHeight / 2);
  else course = target.bearing + side * (target.distance > KEEP_AT ? 60 : 120);
  turnTo(roundMines(course));
  setSpeed(rules.topSpeedForward);
  bumped = false;

  if (!target) return;
  // Somebody close and behind is likely to drive over this very spot.
  const behind = Math.abs(angleBetween(robot.heading + 180, target.bearing)) < 75;
  if (behind && target.distance < 200 && layMine().ok) remember({ x: robot.x, y: robot.y });

  const aim = aimAhead(target);
  aimTo(aim);
  // The nearer a target is, the wider it looks, and the less exact the aim has to be.
  if (seenAt === battle.tick && aimedAt(aim, Math.max(2, 800 / target.distance))) fire("gun");
});
