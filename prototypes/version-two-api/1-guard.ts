// Guard shields itself from missiles it sees coming, and from the gun when it is badly hurt.
// It shows when to raise a shield, which way, and when to put it down again.

/** Energy kept back so that there is always enough to stop one missile. */
const RESERVE = 30;
const KEEP_AT = 220;
const EDGE = 90;

let target: RobotContact | null = null;
let look = 0;
let side = 1;
/** The tick until which the shield is wanted, and the heading it is wanted along. */
let guardUntil = 0;
let guardAlong = 0;

function guard(bearing: number, ticks: number) {
  guardAlong = bearing;
  guardUntil = battle.tick + ticks;
}

onHit((hit) => {
  // Badly hurt: sit out some of the gun fire, but only with energy to spare.
  if (hit.weapon === "gun" && robot.health < 50 && robot.energy > RESERVE + 30) guard(hit.bearing, 40);
});

onCollide(() => {
  side = -side;
});

onTick(() => {
  const seen = target ? scan(target.bearing, 30) : scan(look, 45);
  target = seen.robots.length > 0 ? seen.robots[0] : null;
  if (!target) look = (look + 45) % 360;

  // A missile covers 8 units a tick: wait until it is close, so little energy is wasted.
  if (seen.missiles.length > 0 && seen.missiles[0].distance < 90) guard(seen.missiles[0].bearing, 6);

  if (battle.tick < guardUntil) raiseShield(guardAlong);
  else if (robot.shield.up) lowerShield();

  const nearEdge = robot.x < EDGE || robot.y < EDGE || robot.x > battle.arenaWidth - EDGE || robot.y > battle.arenaHeight - EDGE;
  if (nearEdge) turnTo(headingTo(battle.arenaWidth / 2, battle.arenaHeight / 2));
  else if (target) turnTo(target.bearing + side * (target.distance > KEEP_AT ? 50 : 120));
  setSpeed(5);

  // Shooting at a raised shield does no damage, but it does cost the other robot energy.
  if (target) {
    aimTo(target.bearing);
    if (aimedAt(target.bearing, 3)) fire(robot.missile.ready && !target.shieldUp && target.distance > 100 ? "missile" : "gun");
  }
});
