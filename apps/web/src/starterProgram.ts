/**
 * The starter program: what a new robot begins with. A tick handler that scans and fires.
 * Type annotations are optional; one is shown so a new player sees that they may be used.
 */
export const starterProgram = `// Your robot's program. The game runs the tick handler once every tick.
let look: number = 0;

onTick(() => {
  const seen = scan(look, 30);
  if (seen.robots.length === 0) {
    // Nothing there: look a little further round next tick, on from where the radar got to.
    look = seen.heading + 30;
    return;
  }

  const target = seen.robots[0];
  look = target.bearing;
  aimTo(look);
  if (aimedAt(look, 4) && robot.gun.ready) {
    fire("gun");
    log("fired at", target.name, "from", Math.round(target.distance));
  }
});
`;
