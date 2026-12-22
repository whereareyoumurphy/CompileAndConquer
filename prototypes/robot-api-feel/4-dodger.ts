// Dodger: wanders, watches for missiles, and reacts to being hit.
// Shows the event handlers doing real work.
export {};

let course = random() * 360;
let look = 0;
let hurryUntil = 0;

onHit((hit) => {
  // Move at right angles to wherever the shot came from.
  course = (hit.bearing + 90) % 360;
  hurryUntil = battle.tick + 45;
  log("hit by", hit.weapon, "from", hit.bearing, "health", robot.health);
});

onCollide((bump) => {
  // Head roughly away from whatever we ran into.
  course = (bump.bearing + 150 + random() * 60) % 360;
});

onTick(() => {
  const seen = scan(look, 45);
  look = (look + 45) % 360;

  if (seen.missiles.length > 0 && seen.missiles[0].distance < 200) {
    course = (seen.missiles[0].bearing + 90) % 360; // sidestep
    hurryUntil = battle.tick + 30;
  }

  if (seen.robots.length > 0) {
    aimTo(seen.robots[0].bearing);
    const off = Math.abs(angleBetween(robot.turretHeading, seen.robots[0].bearing));
    if (off < 5) fire("gun");
  }

  turnTo(course);
  setSpeed(battle.tick < hurryUntil ? rules.topSpeed : 3);
});
