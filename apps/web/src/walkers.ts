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

/** Stands still, sweeps its radar round in slices, and keeps its turret on the nearest robot it finds. */
const lookout = `
const SLICE = 30;
let look = 0;

onTick(() => {
  const seen = scan(look, SLICE);
  if (seen.robots.length === 0) {
    look = (look + SLICE) % 360;
    return;
  }
  look = seen.robots[0].bearing;
  aimTo(look);
});
`;

/** Drives about looking where it is going, and turns away when the radar shows a wall or the boundary close ahead. */
const scout = `
onTick(() => {
  const ahead = scan(robot.heading, 20);
  aimTo(robot.heading);
  if (ahead.wallSeen && ahead.wallDistance < 120) turnBy(100);
  setSpeed(4);
});
`;

export const walkers: RobotEntry[] = [
  { name: "Bouncer", program: bouncer(137) },
  { name: "Circler", program: circler },
  { name: "Pacer", program: pacer },
  { name: "Drifter", program: drifter },
  { name: "Homer", program: homer },
  { name: "Overrunner", program: overrunner },
  { name: "Lookout", program: lookout },
  { name: "Scout", program: scout },
];
