// Hunter: sweeps until it finds a robot, then locks on with a narrow scan,
// chases it, and picks a weapon by distance.
export {};

let target: RobotContact | null = null;
let lostFor = 0;      // ticks since the target was last seen
let look = 0;         // sweep position while searching
let backOffUntil = 0; // tick until which we are reversing after a bump

onCollide(() => {
  // Setting speed here would be overwritten by the tick handler below,
  // so remember the decision and let the tick handler act on it.
  backOffUntil = battle.tick + 20;
});

onRobotDestroyed((gone) => {
  if (target && target.name === gone.name) target = null;
});

onTick(() => {
  const seen = target ? scan(target.bearing, 10) : scan(look, 45);

  if (seen.robots.length > 0) {
    target = seen.robots[0];
    lostFor = 0;
  } else if (target) {
    lostFor = lostFor + 1;
    if (lostFor > 5) target = null; // gave it a few ticks; go back to sweeping
  } else {
    look = (look + 45) % 360;
  }

  if (battle.tick < backOffUntil) {
    setSpeed(-rules.reverseSpeed);
    return;
  }

  if (!target) {
    setSpeed(2); // amble while searching
    return;
  }

  turnTo(target.bearing);
  aimTo(target.bearing);
  setSpeed(target.distance > 200 ? rules.topSpeed : 0);

  const onTarget = Math.abs(angleBetween(robot.turretHeading, target.bearing)) < 2;
  if (!onTarget) return;

  // A missile's blast would catch us too if the target is very close.
  const missileRange = target.distance > 100 && target.distance < 350;
  if (missileRange && robot.missile.ready) {
    const shot = fire("missile");
    log("missile away at", target.name, target.distance, shot);
  } else {
    fire("gun");
  }
});

onShotLanded((shot) => {
  log("hit", shot.target, "for", shot.damage, "with", shot.weapon);
});
