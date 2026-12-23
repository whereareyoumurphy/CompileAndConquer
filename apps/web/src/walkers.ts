import type { RobotEntry } from "@battle-arena/engine";

/**
 * Stand-in robots for the walking battle, driven by hard-coded tick handlers.
 * They go once programs run in the sandbox. Each call makes fresh robots, so
 * no state carries over from one battle to the next.
 */
export function walkers(): RobotEntry[] {
  return [
    { name: "Bouncer", onTick: bouncer(137) },
    { name: "Circler", onTick: (c) => (c.setSpeed(4), c.turnBy(5)) },
    { name: "Pacer", onTick: (c) => c.setSpeed(c.battle.tick % 240 < 150 ? 6 : -3) },
    { name: "Sweeper", onTick: bouncer(95) },
    {
      name: "Homer",
      // Heads for the middle of the arena, pauses, then sets off again.
      onTick: (c) => {
        const dx = c.battle.arenaWidth / 2 - c.robot.x;
        const dy = c.battle.arenaHeight / 2 - c.robot.y;
        const away = c.battle.tick % 600 >= 300;
        c.turnTo((Math.atan2(dx, dy) * 180) / Math.PI + (away ? 180 : 0));
        c.setSpeed(!away && Math.hypot(dx, dy) < 40 ? 0 : 5);
      },
    },
  ];
}

/** Drives flat out and, when the boundary stops it, turns away by a fixed angle and sets off again. */
function bouncer(turn: number): RobotEntry["onTick"] {
  let moving = false;
  return (c) => {
    if (moving && c.robot.speed === 0) c.turnBy(turn);
    moving = c.robot.speed !== 0;
    c.setSpeed(6);
  };
}
