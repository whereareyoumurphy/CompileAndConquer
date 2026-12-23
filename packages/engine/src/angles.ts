/** Brings any angle into the compass range [0, 360). */
export function normaliseHeading(degrees: number): number {
  const h = degrees % 360;
  return h < 0 ? h + 360 : h;
}

/** The signed turn from one heading to another by the shortest way: clockwise positive, in (-180, 180]. */
export function angleBetween(from: number, to: number): number {
  const d = normaliseHeading(to - from);
  return d > 180 ? d - 360 : d;
}
