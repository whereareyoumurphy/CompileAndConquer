import type { RobotEntry } from "@compile-and-conquer/engine";

/**
 * Stand-in robots, each a small program run in the sandbox like any player's. The battles on
 * screen are between the sample robots now; these remain for the tests that want eight robots
 * which between them log, make a mistake and overrun. The battles whose fingerprints are kept are
 * fought by these too, so a change to one changes those: see scripts/fingerprintedBattles.ts.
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
log("Circler ready in an arena", battle.arenaWidth, "by", battle.arenaHeight);

onTick(() => {
  if (battle.tick % 300 === 0) log("still circling at", { x: Math.round(robot.x), y: Math.round(robot.y) });
  setSpeed(4);
  turnBy(5);
});
`;

/** Wanders, changing course at random and whenever it is stopped, and leaves a mine behind now and then: sometimes too near where it turns back to. */
const drifter = `
let moving = false;

onTick(() => {
  if (moving && robot.speed === 0) turnBy(90 + random() * 180);
  else if (random() < 0.02) turnBy(random() * 120 - 60);
  moving = robot.speed !== 0;
  setSpeed(5);
  if (robot.mine.ready && random() < 0.01) layMine();
});
`;

/** Heads for the middle of the arena, pauses, then sets off for the edge again. Two seconds in it trips over a mistake, which costs it that turn. */
const homer = `
onTick(() => {
  if (battle.tick === 60) log("leaving for the edge again", route.length);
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

/** Stands still, sweeps its radar round in slices, keeps its turret on the nearest robot it finds and shoots at it. */
const lookout = `
const SLICE = 30;
let look = 0;
let watching = "";

onTick(() => {
  const seen = scan(look, SLICE);
  if (seen.robots.length === 0) {
    look = seen.heading + SLICE;
    return;
  }
  const target = seen.robots[0];
  if (target.name !== watching) log("watching", target.name, "at", Math.round(target.distance));
  watching = target.name;
  look = target.bearing;
  aimTo(look);
  if (aimedAt(look, 4)) fire(target.distance < 250 ? "missile" : "gun");
});
`;

/** Drives about looking where it is going, turns away from walls and from hits, shields the side it was last hit on for a while, and shoots at any robot ahead. */
const scout = `
let dodge = 0;
let guardUntil = 0;
const guard = (hit) => { raiseShield(hit.bearing); guardUntil = battle.tick + 80; };
onHit((hit) => { dodge = hit.bearing + 90; log("hit", hit); guard(hit); });
onShieldHit(guard);

onTick(() => {
  if (robot.shield.up && battle.tick >= guardUntil) lowerShield();
  const ahead = scan(robot.heading, 20);
  aimTo(robot.heading);
  if (ahead.robots.length > 0 && aimedAt(ahead.robots[0].bearing, 6)) fire("gun");
  if (dodge) { turnTo(dodge); dodge = 0; }
  else if (ahead.wallSeen && ahead.wallDistance < 120) turnBy(100);
  setSpeed(4);
});
`;

/** Chases the nearest robot it can find, charges it once lined up and fires missiles when close: careless of its own blast. */
const brawler = `
let look = 0;

onTick(() => {
  const seen = scan(look, 45);
  if (seen.robots.length === 0) {
    look = seen.heading + 45;
    setSpeed(2);
    return;
  }
  const target = seen.robots[0];
  look = target.bearing;
  turnTo(look);
  aimTo(look);
  setSpeed(target.distance > 80 ? 5 : 0);
  if (target.distance > 120 && target.distance < 220 && Math.abs(angleBetween(robot.heading, look)) < 4) charge();
  if (aimedAt(look, 5)) fire(target.distance < 200 ? "missile" : "gun");
});
`;

export const walkers: RobotEntry[] = [
  { name: "Bouncer", program: bouncer(137) },
  { name: "Circler", program: circler },
  { name: "Brawler", program: brawler },
  { name: "Drifter", program: drifter },
  { name: "Homer", program: homer },
  { name: "Overrunner", program: overrunner },
  { name: "Lookout", program: lookout },
  { name: "Scout", program: scout },
];
