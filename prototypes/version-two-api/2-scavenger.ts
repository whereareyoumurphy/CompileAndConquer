// Scavenger lives off replenishments. It mines the ground behind it when it is followed,
// and steers round any mine it sees. It shows mines, replenishments and looking after stocks.

const EDGE = 70;
let look = 0;
let target: RobotContact | null = null;
/** Where a replenishment was last seen. */
let stock: { x: number; y: number; kind: string } | null = null;
/** Where it is wandering to. */
let place = { x: battle.arenaWidth / 2, y: battle.arenaHeight / 2 };

onReplenished((taken) => {
  log("took", taken.kind);
  stock = null;
});

/** The point a contact stands at. */
function pointOf(contact: Contact) {
  const radians = (contact.bearing * Math.PI) / 180;
  return { x: robot.x + Math.sin(radians) * contact.distance, y: robot.y + Math.cos(radians) * contact.distance };
}

function wanted(kind: string) {
  return kind === "repair" ? robot.health <= rules.startHealth - 15 : robot.gun.ammo < 80 || robot.mine.ammo < 2;
}

onTick(() => {
  // One scan a tick has to do for everything: two ticks in three on the target, the third looking round.
  const tracking = target !== null && battle.tick % 3 !== 0;
  const ahead = battle.tick % 6 === 0;
  const seen = tracking ? scan(target!.bearing, 25) : scan(ahead ? robot.heading : look, 45);
  if (!tracking && !ahead) look = (look + 45) % 360;
  if (seen.robots.length > 0) target = seen.robots[0];
  else if (tracking) target = null;
  for (const found of seen.replenishments) if (wanted(found.kind)) stock = { ...pointOf(found), kind: found.kind };

  // Reached it, or somebody else did, or the drain took it away.
  if (stock && (battle.draining || distanceTo(stock.x, stock.y) < 15)) stock = null;
  if (distanceTo(place.x, place.y) < 60 || random() < 0.005) {
    place = { x: EDGE + random() * (battle.arenaWidth - 2 * EDGE), y: EDGE + random() * (battle.arenaHeight - 2 * EDGE) };
  }

  const goal = stock ?? place;
  let course = headingTo(goal.x, goal.y);
  const mine = seen.mines[0];
  if (mine && mine.distance < 150 && Math.abs(angleBetween(course, mine.bearing)) < 35) {
    course = mine.bearing + (angleBetween(mine.bearing, course) >= 0 ? 60 : -60);
  }
  turnTo(course);
  setSpeed(rules.topSpeedForward);

  if (!target) return;
  // Somebody close behind: leave them something.
  const behind = Math.abs(angleBetween(robot.heading + 180, target.bearing)) < 60;
  if (behind && target.distance < 220 && robot.mine.ready) layMine();
  aimTo(target.bearing);
  if (aimedAt(target.bearing, 3)) fire(robot.missile.ready && target.distance > 100 ? "missile" : "gun");
});
