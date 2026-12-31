// Spinner stands still, sweeps its radar round in slices and shoots the gun at what it finds.

const SLICE = 30;
/** Where the radar looks next. */
let look = 0;

onTick(() => {
  const seen = scan(look, SLICE);
  if (seen.robots.length === 0) {
    // Nothing here: try the next slice, on from where the radar really looked.
    look = seen.heading + SLICE;
    return;
  }

  // The nearest robot comes first. Keep watching where it was.
  const target = seen.robots[0];
  look = target.bearing;
  aimTo(target.bearing);
  if (aimedAt(target.bearing, 3)) fire("gun");
});
