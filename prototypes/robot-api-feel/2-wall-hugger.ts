// Wall-hugger: circles the arena clockwise near the edge, turret pointing inwards.
// Only one scan per tick, so it alternates: look ahead for walls, look inwards for robots.
export {};

const TURN_AT = 110; // start turning this far from a wall (a quarter turn takes 15 ticks)
let course = 0;      // the heading we are trying to hold
let lookAhead = true;

onTick(() => {
  setSpeed(4);
  turnTo(course);

  if (lookAhead) {
    const ahead = scan(course, 5);
    const settled = Math.abs(angleBetween(robot.heading, course)) < 1;
    if (settled && ahead.wallSeen && ahead.wallDistance < TURN_AT) {
      course = (course + 90) % 360;
      turnTo(course);
    }
  } else {
    const inwards = (course + 90) % 360;
    const seen = scan(inwards, 45);
    if (seen.robots.length > 0) {
      aimTo(seen.robots[0].bearing);
      fire("gun"); // fires wherever the turret points right now; refused while reloading
    } else {
      aimTo(inwards);
    }
  }

  lookAhead = !lookAhead;
});

onCollide((bump) => {
  log("bumped into a", bump.with, "at", robot.x, robot.y);
});
