// Scavenger outlasts the others: it goes for any replenishment it has a use for, and leaves mines
// in the path of whoever follows it. It remembers the mines it has seen and steers round them.

/** Stay this far from the boundary. */
const EDGE = 80;
/** Ticks between the two sightings that the target's movement is worked out from. */
const WATCH = 9;

/** The robot it is fighting, as the radar last reported it, and the tick of that report. */
let target: RobotContact | null = null;
let seenAt = 0;
/** Where the radar looks next when it looks round. */
let look = 0;
/** How much of a look round is left, in degrees. */
let toTurn = 0;
/** Where the target was a few ticks ago, and how far it seems to move each tick. */
let before: { x: number; y: number; tick: number } | null = null;
let moving = { x: 0, y: 0 };
/** The replenishment it is going for. */
let stock: { x: number; y: number } | null = null;
/** The mines it knows of. */
let mines: { x: number; y: number }[] = [];
let side = 1;
/** Where it goes when it has no target: where it last saw one, and after that anywhere. */
let search = { x: battle.arenaWidth / 2, y: battle.arenaHeight / 2 };
/** Whether it ran into something, until the tick handler has dealt with it. */
let bumped = false;

onReplenished((taken) => {
  log("took", taken.kind);
  stock = null;
});

onCollide(() => {
  side = -side;
  bumped = true;
});

/** Whether a replenishment of this kind would do it much good. */
function wanted(kind: string) {
  return kind === "repair" ? robot.health <= 85 : robot.gun.ammo < 80 || robot.mine.ammo < rules.mineAmmo;
}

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

/** Bends a course round any mine that lies close ahead on it. */
function roundMines(course: number) {
  for (const mine of mines) {
    const off = angleBetween(headingTo(mine.x, mine.y), course);
    if (distanceTo(mine.x, mine.y) < 110 && Math.abs(off) < 45) return headingTo(mine.x, mine.y) + (off >= 0 ? 55 : -55);
  }
  return course;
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
  // One scan a tick has to do for everything: two in three on the target, the third looking round.
  // The radar takes time to turn, so looking round is one full turn, now and then, that ends back at the target.
  if (target && battle.tick % 48 === 0) toTurn = 360;
  const lookingRound = !target || toTurn > 0;
  const seen = lookingRound ? scan(look, 45) : scan(target!.bearing, 25);
  if (lookingRound) {
    toTurn -= Math.min(45, rules.radarTurnRate);
    look = seen.heading + 45;
  }
  if (seen.robots.length > 0) {
    target = seen.robots[0];
    search = pointAt(target.bearing, target.distance);
    seenAt = battle.tick;
    watch(target);
  } else if (battle.tick - seenAt > 5 + 360 / rules.radarTurnRate) target = null;

  for (const found of seen.replenishments) if (wanted(found.kind)) stock = pointAt(found.bearing, found.distance);
  for (const found of seen.mines) {
    const at = pointAt(found.bearing, found.distance);
    if (!mines.some((mine) => Math.abs(mine.x - at.x) + Math.abs(mine.y - at.y) < 40)) mines.push(at);
  }
  // Mines are set off sooner or later, so forget the oldest.
  if (mines.length > 6) mines.shift();
  // Reached it, or somebody else did, or the drain took it away.
  if (stock && (battle.draining || distanceTo(stock.x, stock.y) < 15)) stock = null;

  const middle = headingTo(battle.arenaWidth / 2, battle.arenaHeight / 2);
  // Going round steadily is easy to aim ahead of, so change direction when nobody expects it.
  if (random() < 0.02) side = -side;
  const nearEdge = robot.x < EDGE || robot.y < EDGE || robot.x > battle.arenaWidth - EDGE || robot.y > battle.arenaHeight - EDGE;
  let course = middle;
  if (stock) course = headingTo(stock.x, stock.y);
  else if (!target) course = searchHeading();
  else if (!nearEdge) course = target.bearing + side * (target.distance > 260 ? 60 : 110);
  turnTo(roundMines(course));
  setSpeed(rules.topSpeedForward);

  if (!target) return;
  // Somebody close and behind is likely to drive over this very spot.
  const behind = Math.abs(angleBetween(robot.heading + 180, target.bearing)) < 75;
  if (behind && target.distance < 200 && layMine().ok) mines.push({ x: robot.x, y: robot.y });

  const aim = aimAhead(target);
  aimTo(aim);
  if (seenAt === battle.tick && aimedAt(aim, Math.max(2, 800 / target.distance))) fire("gun");
});
