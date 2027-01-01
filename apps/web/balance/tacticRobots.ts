import type { Sandbox } from "@compile-and-conquer/engine";
import { sampleNamed, trialist, without, type Trialist } from "../src/sampleTrials.ts";

// Robots that each lean on one tactic, for the nightly balance reports to fight against Hunter. They never ship
// with the game. Each is Hunter, the strongest sample robot, with a tactic added to its program or a part taken away.

/** What a weapon that it may not use answers. */
const NO_AMMO = `{ ok: false, reason: "no-ammo", clamped: false }`;

/** Drives to one of the arena's corners and stops there, backing off as Hunter does from a wall it runs into. */
const GO_TO_CORNER = `
function goToCorner(better) {
  const corners = [60, battle.arenaWidth - 60].flatMap((x) => [60, battle.arenaHeight - 60].map((y) => ({ x, y })));
  const corner = corners.reduce((best, other) => (better(other, best) ? other : best));
  if (distanceTo(corner.x, corner.y) < 30) return void setSpeed(0);
  turnTo(battle.tick < clear.until ? clear.heading : headingTo(corner.x, corner.y));
  setSpeed(rules.topSpeedForward);
}
const nearest = (a, b) => distanceTo(a.x, a.y) < distanceTo(b.x, b.y);
/** Where it last saw a robot; until it has, the middle of the arena. */
let danger = { x: battle.arenaWidth / 2, y: battle.arenaHeight / 2 };
const fromDanger = (at) => Math.hypot(at.x - danger.x, at.y - danger.y);
/** The corner furthest from there. */
function safest(a, b) {
  if (target && lostFor === 0) danger = pointAt(target.bearing, target.distance);
  return fromDanger(a) > fromDanger(b);
}
`;

/** Runs code after Hunter's own tick handler, whose actions it can then replace. */
const afterEachTick = (code: string) => `
function onTick(handler) {
  game.onTick(() => {
    handler();
    ${code}
  });
}`;

/**
 * What is added to Hunter's program for each tactic. It can use all that the program declares. A function here with
 * the name of one of the game's takes its place for Hunter too, and `game` holds the game's own.
 */
const ADDED = {
  "Shields whenever it can": `
const shielding = () => target !== null && target.distance < 400 && robot.energy > rules.shieldLeastEnergy;
function onTick(handler) {
  game.onTick(() => {
    // Before Hunter's own actions, since a shield is refused in a tick that has already fired.
    if (shielding()) raiseShield(target.bearing);
    handler();
  });
}
function lowerShield() {
  return shielding() ? raiseShield(target.bearing) : game.lowerShield();
}`,
  "Also lays mines": afterEachTick(`if (target && target.distance < 200) layMine();`),
  "Also charges": afterEachTick(`
    if (!target || lostFor > 0 || robot.energy < rules.chargeCost) return;
    if (target.distance < 70 || target.distance > 200) return;
    const at = pointAt(target.bearing, target.distance);
    // A charge averages about this speed over such a distance.
    const ahead = aimAhead(at.x, at.y, 8);
    turnTo(ahead);
    if (target.distance < 130 && Math.abs(angleBetween(robot.heading, ahead)) < 6) charge();`),
  "Hits, then hides while ahead": `${GO_TO_CORNER}
let dealt = 0;
let taken = 0;
onShotLanded((shot) => { dealt += shot.damage; });
function onHit(handler) {
  game.onHit((hit) => {
    taken += hit.damage;
    handler(hit);
  });
}
${afterEachTick(`if (dealt > taken) goToCorner(safest);`)}`,
  "Camps in a corner": GO_TO_CORNER + afterEachTick(`goToCorner(nearest);`),
  "Fires only missiles": `
function fire(weapon) {
  return weapon === "missile" ? game.fire(weapon) : ${NO_AMMO};
}`,
  "Only hides": `${GO_TO_CORNER}
function fire() {
  return ${NO_AMMO};
}
${afterEachTick(`goToCorner(safest);`)}`,
};

/** Every one-tactic robot, in the order of the results in "Proving the balance", issue 87. */
export function tacticRobots(sandbox: Sandbox): Trialist[] {
  const hunter = sampleNamed("Hunter");
  const adding = (name: keyof typeof ADDED) =>
    trialist(
      sandbox,
      name,
      `((game) => {\n${hunter.program}\n${ADDED[name]}\n})({ onTick, onHit, fire, lowerShield });`,
    );
  return [
    adding("Shields whenever it can"),
    adding("Also lays mines"),
    adding("Also charges"),
    { ...without("shielding", hunter, sandbox), name: "Never shields" },
    adding("Hits, then hides while ahead"),
    { ...without("missiles", hunter, sandbox), name: "Fires only its gun" },
    adding("Camps in a corner"),
    adding("Fires only missiles"),
    adding("Only hides"),
  ];
}
