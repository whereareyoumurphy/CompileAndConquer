/**
 * The engine's own trigonometry. JavaScript leaves the accuracy of Math.sin, Math.cos,
 * Math.atan2 and Math.hypot to each engine, and they do differ in the last digit: between
 * browsers, and between versions of one. A battle must come out the same wherever it is
 * computed, so the engine uses only what every engine must round identically: addition,
 * subtraction, multiplication, division and square root. See ADR 0002.
 */

const RADIANS_PER_DEGREE = Math.PI / 180;
const DEGREES_PER_RADIAN = 180 / Math.PI;

/** Sine of an angle no wider than 45°, given in radians: its Taylor series as far as x^19. */
function sineSeries(x: number): number {
  const xx = x * x;
  let sum = 1;
  for (let n = 19; n >= 3; n -= 2) sum = 1 - (xx / (n * (n - 1))) * sum;
  return x * sum;
}

/** Cosine of an angle no wider than 45°, given in radians: its Taylor series as far as x^20. */
function cosineSeries(x: number): number {
  const xx = x * x;
  let sum = 1;
  for (let n = 20; n >= 2; n -= 2) sum = 1 - (xx / (n * (n - 1))) * sum;
  return sum;
}

/** Sine and cosine of an angle from 0° to 90°, each from whichever series is working nearer to zero. */
const sineInQuarter = (degrees: number) =>
  degrees <= 45 ? sineSeries(degrees * RADIANS_PER_DEGREE) : cosineSeries((90 - degrees) * RADIANS_PER_DEGREE);
const cosineInQuarter = (degrees: number) =>
  degrees <= 45 ? cosineSeries(degrees * RADIANS_PER_DEGREE) : sineSeries((90 - degrees) * RADIANS_PER_DEGREE);

/** Splits an angle into the quarter turn it lies in (0 to 3) and how far into that quarter it is. */
function quarterOf(degrees: number): [quarter: number, within: number] {
  let turn = degrees % 360;
  if (turn < 0) turn += 360;
  // A tiny negative angle can round up to the full turn.
  if (turn >= 360) turn = 0;
  const quarter = Math.floor(turn / 90);
  return [quarter, turn - quarter * 90];
}

/** The sine of an angle in degrees. With a compass heading, this is how far east one unit of travel goes. */
export function sinDegrees(degrees: number): number {
  const [quarter, within] = quarterOf(degrees);
  if (quarter === 0) return sineInQuarter(within);
  if (quarter === 1) return cosineInQuarter(within);
  if (quarter === 2) return 0 - sineInQuarter(within);
  return 0 - cosineInQuarter(within);
}

/** The cosine of an angle in degrees. With a compass heading, this is how far north one unit of travel goes. */
export function cosDegrees(degrees: number): number {
  const [quarter, within] = quarterOf(degrees);
  if (quarter === 0) return cosineInQuarter(within);
  if (quarter === 1) return 0 - sineInQuarter(within);
  if (quarter === 2) return 0 - cosineInQuarter(within);
  return sineInQuarter(within);
}

const TAN_22_5 = Math.SQRT2 - 1;

/** The angle, in degrees from 0 to 45, whose tangent is the given slope from 0 to 1. */
function arctangentDegrees(slope: number): number {
  // Brought within 22.5° of zero by measuring back from 45°, then halved, so the series is short.
  const fromDiagonal = slope > TAN_22_5;
  const t = fromDiagonal ? (slope - 1) / (slope + 1) : slope;
  const half = t / (1 + Math.sqrt(1 + t * t));
  const hh = half * half;
  let sum = 1 / 27;
  for (let n = 25; n >= 1; n -= 2) sum = 1 / n - hh * sum;
  const degrees = 2 * half * sum * DEGREES_PER_RADIAN;
  return fromDiagonal ? 45 + degrees : degrees;
}

/**
 * The compass heading of a direction, in degrees in (-180, 180]: 0 is up (+y), 90 is +x.
 * No direction at all has heading 0.
 */
export function headingOf(dx: number, dy: number): number {
  const across = Math.abs(dx);
  const up = Math.abs(dy);
  if (across === 0 && up === 0) return 0;
  // Measured from the nearer axis, then counted round from up.
  let heading = across <= up ? arctangentDegrees(across / up) : 90 - arctangentDegrees(up / across);
  if (dy < 0) heading = 180 - heading;
  return dx < 0 ? 0 - heading : heading;
}

/** The length of a direction. */
export function distance(dx: number, dy: number): number {
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * An amount without what rounding leaves behind in its last places: so that, say, 50 refills of 0.2 energy come to the 10
 * that a program compares it with.
 */
export const tidy = (amount: number) => Math.round(amount * 1e6) / 1e6;
