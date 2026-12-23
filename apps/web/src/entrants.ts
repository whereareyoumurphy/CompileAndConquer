import type { RobotEntry } from "@battle-arena/engine";

/**
 * The robots that enter a battle: the player's robot, if they have run one, and stand-in
 * robots to fill the places left. A stand-in with the player's robot's name is left out, so
 * that no two robots in a battle share a name.
 */
export function entrants(players: RobotEntry | null, standIns: readonly RobotEntry[], most: number): RobotEntry[] {
  if (!players) return standIns.slice(0, most);
  const others = standIns.filter((standIn) => standIn.name.toLowerCase() !== players.name.toLowerCase());
  return [players, ...others.slice(0, most - 1)];
}
