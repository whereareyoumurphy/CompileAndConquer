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
  /** Least distance from a starting position to the boundary and to any wall. */
  startClearance: number;
  /** Work a program may do in one tick, in meter units (one unit is 10,000 QuickJS checkpoints). */
  tickBudget: number;
  /** Work a program may do in setup, before the first tick, in meter units. */
  setupBudget: number;
  /** Memory one robot's program may hold. */
  memoryCapBytes: number;
  /**
   * Stack one robot's program may use. Small on purpose: QuickJS must report a stack
   * overflow to the program before the WebAssembly stack underneath it runs out.
   */
  programStackBytes: number;
}

export const defaultRuleset: Ruleset = {
  robotRadius: 20,
  topSpeedForward: 6,
  topSpeedReverse: 3,
  acceleration: 0.5,
  braking: 1,
  bodyTurnRate: 6,
  startSeparation: 200,
  startClearance: 50,
  tickBudget: 5,
  setupBudget: 50,
  memoryCapBytes: 16 * 1024 * 1024,
  programStackBytes: 32 * 1024,
};
