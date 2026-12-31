/**
 * The starter program: what a new robot begins with. It keeps moving, scans, aims and fires its gun, and uses
 * none of the special abilities: its closing comment names those, and the sample robot that shows each.
 * Type annotations are optional; one is shown so a new player sees that they may be used.
 */
export const starterProgram = `// Your robot's program. The game runs the tick handler once every tick.

/** Where the radar looks next. Types like ": number" are optional. */
let look: number = 0;
/** Whether the robot ran into something, until the tick handler has dealt with it. */
let bumped = false;

onCollide(() => {
  bumped = true;
});

onTick(() => {
  // Keep moving, and turn away from whatever is in the way.
  setSpeed(5);
  if (bumped) turnBy(120);
  bumped = false;

  const seen = scan(look, 30);
  if (seen.robots.length === 0) {
    // Nothing there: step on from where the radar really looked.
    look = seen.heading + 30;
    return;
  }

  // The nearest robot comes first. Keep watching it, aim at it and fire.
  const target = seen.robots[0];
  look = target.bearing;
  aimTo(look);
  if (aimedAt(look, 4) && robot.gun.ready) {
    fire("gun");
    log("fired at", target.name, "from", Math.round(target.distance));
  }
});

// Things to try next, all in the reference:
// - raiseShield(heading) stops shots from one side, but you cannot fire behind it. See Guard.
// - charge() rams whatever is ahead. See Bull.
// - layMine() leaves a mine where you stand. See Scavenger.
`;
