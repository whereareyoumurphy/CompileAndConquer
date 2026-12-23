import type { RobotEntry } from "@battle-arena/engine";

/**
 * Stand-in robots, each a small program run in the sandbox like any player's.
 * They go once the sample robots and the Playground arrive.
 */

/** Drives flat out and, when the boundary stops it, turns away by a fixed angle and sets off again. */
const bouncer = (turn: number) => `
let moving = false;

onTick(() => {
  if (moving && robot.speed === 0) turnBy(${turn});
  moving = robot.speed !== 0;
  setSpeed(rules.topSpeedForward);
});
`;

const circler = `
onTick(() => {
  setSpeed(4);
  turnBy(5);
});
`;

const pacer = `
onTick(() => {
  setSpeed(battle.tick % 240 < 150 ? 6 : -3);
});
`;

/** Wanders, changing course at random and whenever it is stopped. */
const drifter = `
let moving = false;

onTick(() => {
  if (moving && robot.speed === 0) turnBy(90 + random() * 180);
  else if (random() < 0.02) turnBy(random() * 120 - 60);
  moving = robot.speed !== 0;
  setSpeed(5);
});
`;

/** Heads for the middle of the arena, pauses, then sets off for the edge again. */
const homer = `
onTick(() => {
  const dx = battle.arenaWidth / 2 - robot.x;
  const dy = battle.arenaHeight / 2 - robot.y;
  const away = battle.tick % 600 >= 300;
  turnTo(Math.atan2(dx, dy) * 180 / Math.PI + (away ? 180 : 0));
  setSpeed(!away && Math.hypot(dx, dy) < 40 ? 0 : 5);
});
`;

/** Shows the budget at work: it loops for ever, yet the speed it asked for first still counts. */
const overrunner = `
onTick(() => {
  setSpeed(2);
  turnBy(3);
  while (true) {}
});
`;

export const walkers: RobotEntry[] = [
  { name: "Bouncer", program: bouncer(137) },
  { name: "Circler", program: circler },
  { name: "Pacer", program: pacer },
  { name: "Drifter", program: drifter },
  { name: "Homer", program: homer },
  { name: "Overrunner", program: overrunner },
];
