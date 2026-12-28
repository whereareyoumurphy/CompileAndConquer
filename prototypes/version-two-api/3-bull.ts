// Bull closes in, lines up and charges, then backs away to win its energy back.
// It shows spending energy: a charge costs two fifths of a full store.

const EDGE = 80;
/** A charge needs a run-up to do damage, and beyond this it is easily sidestepped. */
const NEAREST = 70;
const FURTHEST = 170;

let target: RobotContact | null = null;
let look = 0;
let lostFor = 0;
/** The tick until which it is making room for another run-up. */
let backingUntil = 0;
/** Where the target was a few ticks ago, and how far it seems to move each tick. */
let before: { x: number; y: number; tick: number } | null = null;
let moving = { x: 0, y: 0 };

/** The heading to charge along to meet the target where it is going, not where it is. */
function interceptHeading(found: Contact) {
  const radians = (found.bearing * Math.PI) / 180;
  const x = robot.x + Math.sin(radians) * found.distance;
  const y = robot.y + Math.cos(radians) * found.distance;
  if (!before || battle.tick - before.tick > 12) before = { x, y, tick: battle.tick };
  else if (battle.tick - before.tick >= 6) {
    const ticks = battle.tick - before.tick;
    moving = { x: (x - before.x) / ticks, y: (y - before.y) / ticks };
    before = { x, y, tick: battle.tick };
  }
  // A charge averages about 10 units a tick.
  const ticks = found.distance / 10;
  return headingTo(x + moving.x * ticks, y + moving.y * ticks);
}

onHit((hit) => {
  if (hit.weapon === "ramming") backingUntil = battle.tick + 30;
});

onShotLanded((shot) => {
  if (shot.weapon === "ramming") log("rammed", shot.target, "for", shot.damage);
});

onTick(() => {
  const seen = target ? scan(target.bearing, 30) : scan(look, 45);
  if (seen.robots.length > 0) {
    target = seen.robots[0];
    lostFor = 0;
  } else if (!target || ++lostFor > 3) {
    target = null;
    look = (look + 45) % 360;
  }

  const middle = headingTo(battle.arenaWidth / 2, battle.arenaHeight / 2);
  const nearEdge = robot.x < EDGE || robot.y < EDGE || robot.x > battle.arenaWidth - EDGE || robot.y > battle.arenaHeight - EDGE;
  if (!target) {
    turnTo(middle);
    setSpeed(robot.energy < rules.chargeCost ? 3 : rules.topSpeedForward);
    return;
  }

  const intercept = interceptHeading(target);
  const canCharge = robot.energy >= rules.chargeCost;
  if (battle.tick < backingUntil) {
    turnTo(target.bearing);
    setSpeed(-rules.topSpeedReverse);
  } else if (canCharge) {
    turnTo(intercept);
    setSpeed(rules.topSpeedForward);
    const linedUp = Math.abs(angleBetween(robot.heading, intercept)) < 6;
    if (linedUp && target.distance > NEAREST && target.distance < FURTHEST) charge();
  } else {
    // Circle and shoot until there is energy for the next one.
    turnTo(nearEdge ? middle : target.bearing + 90);
    setSpeed(rules.topSpeedForward);
  }

  aimTo(target.bearing);
  if (aimedAt(target.bearing, 4)) fire("gun");
});
