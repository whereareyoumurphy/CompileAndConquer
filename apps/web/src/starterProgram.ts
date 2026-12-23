/**
 * The program the editor opens with until robots are kept (see the starter program in the
 * glossary): a tick handler that scans and fires. Type annotations are optional; one is
 * shown so a new player sees that they may be used.
 */
export const starterProgram = `// Your robot's program. The game runs the tick handler once every tick.
let look: number = 0;

onTick(() => {
  const seen = scan(look, 30);
  if (seen.robots.length === 0) {
    // Nothing there: look a little further round next tick.
    look = (look + 30) % 360;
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
