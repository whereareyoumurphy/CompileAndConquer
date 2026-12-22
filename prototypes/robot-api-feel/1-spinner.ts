// Spinner: stands still, sweeps the radar round in slices, shoots what it finds.
export {};

const SLICE = 30;
let look = 0; // where the radar looks next

onTick(() => {
  const seen = scan(look, SLICE);

  if (seen.robots.length === 0) {
    look = (look + SLICE) % 360; // nothing here: try the next slice
    return;
  }

  const target = seen.robots[0]; // nearest first
  look = target.bearing;         // keep watching where it was
  aimTo(target.bearing);

  const off = Math.abs(angleBetween(robot.turretHeading, target.bearing));
  if (off < 3) fire("gun");
});
