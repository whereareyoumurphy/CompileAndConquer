/** The complete set of numbers and rules a battle is fought under. */
export interface Ruleset {
  robotRadius: number;
  /** Units per tick. */
  topSpeedForward: number;
  topSpeedReverse: number;
  /** Change in speed per tick when speeding up. */
  acceleration: number;
  /** Change in speed per tick when slowing down. */
  braking: number;
  /** Degrees per tick. */
  bodyTurnRate: number;
  /** Least distance between two robots' starting positions. */
  startSeparation: number;
  /** Least distance from a starting position to the boundary. */
  startBoundaryClearance: number;
}

export const defaultRuleset: Ruleset = {
  robotRadius: 20,
  topSpeedForward: 6,
  topSpeedReverse: 3,
  acceleration: 0.5,
  braking: 1,
  bodyTurnRate: 6,
  startSeparation: 200,
  startBoundaryClearance: 50,
};
