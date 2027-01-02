import type { Ruleset } from "@compile-and-conquer/engine";
import { Children, createContext, isValidElement, useContext, type ReactElement, type ReactNode } from "react";
import { TICKS_PER_SECOND } from "./playback.ts";
import styles from "./ReferencePanel.module.css";
import { starterProgram } from "./starterProgram.ts";

/** A section of the reference that explains the rules in words. */
export interface GuideSection {
  title: string;
  /** Its paragraphs, tables and lists, one after another. */
  blocks: ReactNode[];
}

/** Opens a sample robot's program, by the robot's name. */
export const OpenSample = createContext<(name: string) => void>(() => {});

/** A sample robot's name, as a link to its program. */
function Sample({ children: name }: { children: string }) {
  const open = useContext(OpenSample);
  return (
    <a
      className={styles.sample}
      href={`#sample-${name}`}
      title={`Read ${name}'s program`}
      onClick={(event) => {
        event.preventDefault();
        open(name);
      }}
    >
      {name}
    </a>
  );
}

/** A fraction as a percentage. */
const percent = (fraction: number) => `${Math.round(fraction * 100)}%`;
const megabytes = (bytes: number) => `${bytes / (1024 * 1024)} MB`;

/** What is read in a piece of the reference. */
function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  return isValidElement<{ children?: ReactNode }>(node) ? textOf(node.props.children) : "";
}

/** Whether a text has all these words, which are in lower case. */
export function hasWords(text: string, words: readonly string[]): boolean {
  const all = text.toLowerCase();
  return words.every((word) => all.includes(word));
}

/**
 * The parts of the guide that have all these words, in lower case: whole paragraphs, tables and lists, each under
 * its section's title, which counts as part of every one of them.
 */
export function findInGuide(sections: readonly GuideSection[], words: readonly string[]): GuideSection[] {
  return sections
    .map(({ title, blocks }) => ({
      title,
      blocks: blocks.filter((block) => hasWords(`${title} ${textOf(block)}`, words)),
    }))
    .filter(({ blocks }) => blocks.length > 0);
}

const section = (title: string, body: ReactElement<{ children: ReactNode }>): GuideSection => ({
  title,
  blocks: Children.toArray(body.props.children),
});

/**
 * How a program works and what the rules are, in words. Every number of the rules is the ruleset's own, so none
 * can fall out of step with the game.
 */
export const guide = (rules: Ruleset): GuideSection[] => [
  section(
    "How a program works",
    <>
      <p>
        A program is a <strong>tick handler</strong>, which the game runs once every tick, plus handlers for events if
        you want them. Nothing waits: every function answers at once, and a turn or a move asked for now is carried out
        over the ticks that follow.
      </p>
      <p>
        Code outside the handlers runs once before the first tick, as <strong>setup</strong>. Use it to set up variables
        and to say which handlers to run. Actions and scans are refused during setup.
      </p>
      <p>
        Your program's own variables last from tick to tick for the length of the battle. Nothing carries over to the
        next battle. Every robot has its own copy of its program, even two copies of one robot.
      </p>
      <p>
        Programs are written in TypeScript, and plain JavaScript is accepted: type annotations are optional. A syntax
        error keeps a program out of a battle; a type problem is only a warning. Three things TypeScript has are not
        accepted: <code>namespace</code>, <code>import x = ...</code> and <code>export = ...</code>. Nor are{" "}
        <code>async</code> functions and <code>await</code>, since nothing here needs waiting for. More than 100
        brackets inside each other are too many, and so are more than about 15 default values of arrow functions.
      </p>
      <p>The starter program, which every new robot begins with:</p>
      <pre className={styles.example}>{starterProgram}</pre>
      <p>
        The sample robots are ordinary programs written against this same API. A sample robot's name in this reference
        opens its program in the editor, to read or to copy as a robot of your own.
      </p>
    </>,
  ),
  section(
    "Order within a tick",
    <>
      <p>
        In each tick, everything happens in this order, for all robots at once. No robot gains from its program running
        first. Played back at normal speed, a battle shows {TICKS_PER_SECOND} ticks a second.
      </p>
      <ol className={styles.points}>
        <li>
          Every program runs, against the same picture of the battle: how things stood at the end of the tick before.
          The radar turns as a scan is made.
        </li>
        <li>
          Shields go up or down, and charges begin and are paid for. A shield raised this tick protects this tick.
        </li>
        <li>Bodies, turrets and shields turn. The body of a charging robot does not.</li>
        <li>Speeds change, robots move and slide round each other, and ramming does its damage.</li>
        <li>Weapons and mines reload, unless a shield is up. New mines are laid, and shots leave their turrets.</li>
        <li>
          Shots move. Then shots, blasts and mines do their damage. A mine is set off by where robots stand after
          moving.
        </li>
        <li>Energy refills, or pays for a raised shield. A shield with no energy left drops.</li>
        <li>Robots with no health left are destroyed, all at once.</li>
        <li>A robot still standing takes a replenishment it touches.</li>
        <li>The drain takes its health, if it is on.</li>
        <li>The game looks at whether the battle is over.</li>
      </ol>
    </>,
  ),
  section(
    "The arena and headings",
    <>
      <p>
        Positions are measured from the arena's bottom-left corner: <code>x</code> across, <code>y</code> upwards.{" "}
        <code>battle.arenaWidth</code> and <code>battle.arenaHeight</code> give its size. A program is not told where
        the walls are, nor where replenishments can appear: the radar finds them.
      </p>
      <p>
        Every angle is a compass heading in degrees: 0 is up, 90 is right, 180 is down, 270 is left. A robot is a circle
        of radius {rules.robotRadius} and starts with {rules.startHealth} health, at a random position facing a random
        way.
      </p>
    </>,
  ),
  section(
    "Moving and aiming",
    <>
      <p>
        <code>setSpeed</code>, <code>turnTo</code>, <code>turnBy</code>, <code>aimTo</code> and <code>aimBy</code> are
        standing orders: the last one asked for in a tick wins, and it stays in force on later ticks until you change
        it. <code>turnBy</code> and <code>aimBy</code> are worked out once, when asked for, into a heading to reach.
      </p>
      <table className={styles.numbers}>
        <tbody>
          <tr>
            <th>Top speed</th>
            <td>
              {rules.topSpeedForward} units a tick forward, {rules.topSpeedReverse} in reverse
            </td>
          </tr>
          <tr>
            <th>Speeding up and slowing down</th>
            <td>
              {rules.acceleration} a tick, each tick; braking {rules.braking}
            </td>
          </tr>
          <tr>
            <th>Body turns</th>
            <td>{rules.bodyTurnRate}° a tick, at any speed</td>
          </tr>
          <tr>
            <th>Turret turns</th>
            <td>{rules.turretTurnRate}° a tick, whichever way the body faces</td>
          </tr>
        </tbody>
      </table>
      <p>
        <Sample>Wall-hugger</Sample> finds its way by its own position. <Sample>Dodger</Sample> aims ahead of a moving
        target, and sidesteps missiles.
      </p>
    </>,
  ),
  section(
    "Collisions",
    <>
      <p>
        A robot that runs into a wall or the boundary stops dead. One that runs into another robot slides round it: it
        loses only the part of its movement that points into the other, and never moves the other. Two that meet exactly
        head-on both stop until one of them turns. None of this does any damage, unless a robot is charging when it runs
        into another.
      </p>
      <p>
        <code>robot.speed</code> is how fast the robot is really moving in the direction it faces, so it drops while the
        robot slides. Once clear, the robot speeds up again from there.
      </p>
      <p>
        <code>onCollide</code> tells a program that its robot ran into something: once, when contact begins, and again
        only after the two have separated and touched again. The starter program turns away when it does.
      </p>
    </>,
  ),
  section(
    "The radar",
    <>
      <p>
        The radar has a heading of its own, <code>robot.radarHeading</code>. It starts facing the way the body does, and
        keeps its heading while the body and the turret turn. Only a scan turns it.
      </p>
      <p>
        <code>scan(heading, width)</code> turns the radar towards a heading, the shorter way round and by up to{" "}
        {rules.radarTurnRate}°, looks from wherever it gets to, and answers at once. The arc is {rules.radarArcMin}° to{" "}
        {rules.radarArcMax}° wide and reaches {rules.radarRange} units. One scan a tick. Walls block it.
      </p>
      <p>
        A scan is never refused for being too far to turn: ask again next tick and the radar carries on turning. The
        answer's <code>heading</code> says where it really looked, so finding nothing says nothing of the heading you
        asked for unless the radar got there. A search must step on from that <code>heading</code>, as in{" "}
        <code>look = seen.heading + {rules.radarTurnRate}</code>. One that steps on from the heading it asked for can
        run ahead of the radar, which then turns back: that wastes ticks, and with big steps it may never look at part
        of the arena.
      </p>
      <p>
        <code>pointAt(bearing, distance)</code> turns what a scan reports of something into the point where it stands,
        to drive to or aim ahead of.
      </p>
      <p>
        A scan reports the robots and missiles in the arc, nearest first, each with a bearing and a distance, and robots
        with their names and whether their shields are up. It reports mines too, but only within {rules.mineRadarRange}{" "}
        units, and not whose they are or whether they are live. It reports a replenishment at any distance the radar
        reaches, and which kind it is. It also reports the distance to the nearest wall or boundary along its centre
        line. It does not tell a robot's heading, speed, health, energy or ammo, nor which way its shield points, and it
        does not show gun shots, or the missiles your own robot fired.
      </p>
      <p>
        What it reports is exact at point-blank and less so with distance. At full range, distance may be out by up to{" "}
        {percent(rules.radarDistanceError)}, and bearing by up to {percent(rules.radarBearingError)} of the arc's width:
        a narrow arc is a more accurate one.
      </p>
      <p>
        <Sample>Spinner</Sample> searches with its radar and does little else, so it is the one to read first.
      </p>
    </>,
  ),
  section(
    "Weapons",
    <>
      <p>
        Both weapons are on the turret, and a shot leaves along the way the turret points at that moment. Each weapon
        that is loaded can be fired once a tick.
      </p>
      <table className={styles.numbers}>
        <thead>
          <tr>
            <th aria-label="Number" />
            <th>Gun</th>
            <th>Missile</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>Speed</th>
            <td>{rules.gunSpeed} units a tick</td>
            <td>{rules.missileSpeed} units a tick</td>
          </tr>
          <tr>
            <th>Damage</th>
            <td>{rules.gunDamage}</td>
            <td>
              {rules.missileDamage} on a direct hit, falling to nothing at the edge of its blast, which reaches{" "}
              {rules.blastRadius} units
            </td>
          </tr>
          <tr>
            <th>Reload</th>
            <td>{rules.gunReload} ticks</td>
            <td>{rules.missileReload} ticks</td>
          </tr>
          <tr>
            <th>Ammo</th>
            <td>{rules.gunAmmo}</td>
            <td>{rules.missileAmmo}</td>
          </tr>
        </tbody>
      </table>
      <p>
        Shots fly straight and are stopped by robots, walls and the boundary; they pass through each other. A missile
        explodes on whatever it hits, and its blast reaches through walls and can catch several robots, the one that
        fired it included. Only a replenishment brings ammo back.
      </p>
      <p>
        <Sample>Spinner</Sample> aims and fires the gun. <Sample>Hunter</Sample> is the one that fires missiles too, and
        picks the weapon by distance.
      </p>
    </>,
  ),
  section(
    "Mines and replenishments",
    <>
      <h3>Mines</h3>
      <p>
        <code>layMine()</code> leaves a mine on the floor where the robot stands once it has moved that tick. It goes
        live a moment later, and stays until something sets it off, even if the robot that laid it is destroyed. Mines
        never block the way.
      </p>
      <table className={styles.numbers}>
        <tbody>
          <tr>
            <th>Mines carried</th>
            <td>
              {rules.mineAmmo}, and ammunition brings back {rules.ammunitionMine}
            </td>
          </tr>
          <tr>
            <th>Between laying two</th>
            <td>{rules.mineReload} ticks</td>
          </tr>
          <tr>
            <th>Live after</th>
            <td>{rules.mineDelay} ticks</td>
          </tr>
          <tr>
            <th>Set off by</th>
            <td>any robot whose edge comes within {rules.mineTrigger} units</td>
          </tr>
          <tr>
            <th>Damage</th>
            <td>
              {rules.mineDamage} to a robot right on it, falling to nothing at the edge of its blast, which reaches{" "}
              {rules.mineBlastRadius} units
            </td>
          </tr>
          <tr>
            <th>Radar finds it within</th>
            <td>{rules.mineRadarRange} units</td>
          </tr>
        </tbody>
      </table>
      <p>
        A robot sets off its own mines and is hurt by them, so be more than {rules.robotRadius + rules.mineTrigger}{" "}
        units from one, measured from your robot's centre, by the time it goes live.
      </p>
      <p>
        The blast reaches through walls, and no shield stops it. A missile's blast that reaches a live mine sets it off
        at once, and another mine's blast sets it off a tick later. Gun shots pass over mines. Nothing sets off a mine
        that is not live yet.
      </p>
      <p>
        What a mine does to other robots counts as damage dealt by the robot that laid it, even after that robot is
        destroyed. What it does to that robot itself counts as dealt by nobody.
      </p>
      <h3>Replenishments</h3>
      <p>
        A replenishment lies at one of a few fixed spots in the arena, for whichever robot gets there first. Only one is
        out at a time, and chance picks the spot and the kind. The spots are marked on the arena for whoever is
        watching, but a program is not told where they are: it has to find a replenishment by radar.
      </p>
      <table className={styles.numbers}>
        <tbody>
          <tr>
            <th>Repair</th>
            <td>restores {rules.repairHealth} health</td>
          </tr>
          <tr>
            <th>Ammunition</th>
            <td>
              restores {rules.ammunitionGun} gun rounds, {rules.ammunitionMissile} missiles and {rules.ammunitionMine}{" "}
              {rules.ammunitionMine === 1 ? "mine" : "mines"}
            </td>
          </tr>
          <tr>
            <th>The first appears</th>
            <td>after {rules.replenishmentDelay} ticks</td>
          </tr>
          <tr>
            <th>The next appears</th>
            <td>{rules.replenishmentDelay} ticks after one is taken, or after the drain stops</td>
          </tr>
        </tbody>
      </table>
      <p>
        A robot takes one by touching it: its centre has to come within {rules.robotRadius} units. Nothing goes above
        what a robot starts with, and a robot that could use none of it leaves it lying. If two robots reach it in the
        same tick, the nearer gets it, and two exactly as near both do. A mine can be laid on a spot.
      </p>
      <p>
        <Sample>Scavenger</Sample> lays mines, steers round them and fetches replenishments.
      </p>
    </>,
  ),
  section(
    "Energy, shield and charge",
    <>
      <p>
        A robot starts with {rules.startEnergy} energy, the most it can hold. Only shields and charges use it: moving,
        aiming, scanning and firing never do. It refills by itself whenever the shield is down.
      </p>
      <p>
        <code>raiseShield(heading)</code> raises a shield that covers exactly half the robot, centred on any compass
        heading, whichever way the body and the turret face. It protects from the tick it is raised in and stays up
        until <code>lowerShield()</code> or until its energy runs out. Raising it along another heading turns it there.
      </p>
      <table className={styles.numbers}>
        <tbody>
          <tr>
            <th>Energy refills</th>
            <td>{rules.energyRefill} a tick, while the shield is down, during a charge too</td>
          </tr>
          <tr>
            <th>A raised shield uses</th>
            <td>
              {rules.shieldUpkeep} energy a tick, and {rules.shieldHitCost} for each point of damage it stops
            </td>
          </tr>
          <tr>
            <th>Raising it needs</th>
            <td>at least {rules.shieldLeastEnergy} energy</td>
          </tr>
          <tr>
            <th>Shield turns</th>
            <td>{rules.shieldTurnRate}° a tick, once it is up</td>
          </tr>
          <tr>
            <th>Once down, it stays down</th>
            <td>{rules.shieldWait} ticks at least, whether it was lowered or ran out of energy</td>
          </tr>
        </tbody>
      </table>
      <p>
        A gun shot is stopped if it strikes the half of the body that is covered, and a missile's blast if its centre
        lies on that side. What is stopped does no damage at all, and counts as damage dealt by nobody. The hit that
        uses up the last of the energy is still stopped in full, as is every other from that side in the same tick.
      </p>
      <p>
        A raised shield stops its own robot too: until it is down, weapons neither fire nor reload, and no mine can be
        laid or reloads. A robot can lower its shield and fire in the same tick.
      </p>
      <p>
        <Sample>Guard</Sample> works out when the next shot is due, and shields itself for only that moment.
      </p>
      <p>
        <code>charge()</code> is a short burst in a straight line, the way the body faces. It cannot be steered or
        stopped: a speed or a turn asked for meanwhile waits until it ends, and the robot then brakes as usual. The
        turret still aims, weapons still fire and mines can be laid, but the shield is lowered and cannot be raised
        until the charge is over.
      </p>
      <table className={styles.numbers}>
        <tbody>
          <tr>
            <th>A charge uses</th>
            <td>{rules.chargeCost} energy, all of it as it begins</td>
          </tr>
          <tr>
            <th>It lasts</th>
            <td>{rules.chargeTicks} ticks</td>
          </tr>
          <tr>
            <th>Speed</th>
            <td>
              gains {rules.chargeAcceleration} a tick, up to {rules.chargeSpeed}
            </td>
          </tr>
          <tr>
            <th>Ramming does</th>
            <td>
              {rules.rammingDamage} damage for each unit a tick the two were closing at, and {rules.rammingDamageToSelf}{" "}
              to the robot that charged, each rounded to whole points
            </td>
          </tr>
        </tbody>
      </table>
      <p>
        Running into another robot during a charge rams it. A glancing blow counts too, but does less. That ends the
        charge, and the robot stops where they touch. Hitting a still robot at full speed does{" "}
        {rules.chargeSpeed * rules.rammingDamage} damage and costs {rules.chargeSpeed * rules.rammingDamageToSelf}. Two
        that charge into each other each do that first damage to the other, up to{" "}
        {2 * rules.chargeSpeed * rules.rammingDamage}. A shield does not stop ramming. What it costs a robot to ram one
        that is not charging counts as damage dealt by nobody.
      </p>
      <p>
        A wall or the boundary ends a charge as well, and the energy is lost. A charging robot that another runs into,
        without running into it itself, carries on. It is harmed only if the other was charging too.
      </p>
      <p>
        <Sample>Bull</Sample> lines up and charges, then circles while its energy comes back.
      </p>
    </>,
  ),
  section(
    "How a battle ends",
    <>
      <p>
        The last robot standing wins. If time runs out, or the drain ends the battle, the robots left are ranked by the
        damage they did to others, then by health. Robots level on both share a place.
      </p>
      <p>
        All the shots, blasts and mines that hit a robot in one tick are settled together. If they would do more damage
        than it has health left, each gets a share of that health, in proportion to the damage it would have done. So
        the damage an event tells of is not always a whole number. The <strong>kill</strong> goes to the robot with the
        largest share, or to each of them if several are level. A robot's own blasts and mines take their share too,
        credited to nobody, and if no other robot's share is larger, nobody gets the kill. Ramming comes earlier in the
        tick, and is settled in the same way.
      </p>
      <p>
        The <strong>drain</strong> stops a battle nobody is fighting from dragging on. While it is on, every robot
        steadily loses health, and <code>battle.draining</code> is true.
      </p>
      <table className={styles.numbers}>
        <tbody>
          <tr>
            <th>The drain is on when</th>
            <td>
              all robots together have done less than {rules.drainLeastDamage} damage to each other in the last{" "}
              {rules.drainWindow} ticks
            </td>
          </tr>
          <tr>
            <th>It takes</th>
            <td>
              {rules.drainHealth} health from every robot every {rules.drainInterval} ticks, but never the last point
            </td>
          </tr>
        </tbody>
      </table>
      <p>
        The opening counts, so the drain can start {rules.drainWindow} ticks into a battle. Damage that a shield stopped
        does not hold it off, and neither does damage a robot does to itself. It stops as soon as there has been enough
        fighting again.
      </p>
      <p>
        When the drain starts, a replenishment lying out vanishes, and no other comes until {rules.replenishmentDelay}{" "}
        ticks after it stops. Health lost to it is damage dealt by nobody, and there is no event for it. Once every
        robot left is down to its last point of health, the battle is over.
      </p>
    </>,
  ),
  section(
    "Events",
    <>
      <p>
        An event tells of something that happened in the tick before: your robot was hit, its shield stopped a hit, it
        ran into something, one of its shots or mines or its ramming landed, it took a replenishment, or a robot was
        destroyed. Event handlers run at the start of your program's turn, before the tick handler.
      </p>
      <p>
        They run in this order: collisions, ramming, shots and missile blasts, mines, robots destroyed, and a
        replenishment taken. For ramming, for shots and for mines, what your robot did to others comes before what was
        done to it. Collisions come in the order they happened. Where there is still more than one, they go by bearing
        from your robot, clockwise from north. The order robots are entered in makes no difference.
      </p>
      <p>
        An order given in an event handler is overwritten if the tick handler then sets the same thing. The pattern that
        works: event handlers only note what happened, in a variable, and the tick handler decides what to do about it.
        A destroyed robot's program stops at once: there is no event for it.
      </p>
    </>,
  ),
  section(
    "Replies and refusals",
    <>
      <p>
        Every action answers <code>{"{ ok, reason, clamped }"}</code>. A number beyond a limit is cut down to the limit
        and accepted, with <code>clamped</code> true. An action that cannot be done is refused, with <code>ok</code>{" "}
        false and the reason:
      </p>
      <table className={styles.numbers}>
        <tbody>
          <tr>
            <th>
              <code>"reloading"</code>
            </th>
            <td>The weapon is not loaded yet, or the next mine is not ready.</td>
          </tr>
          <tr>
            <th>
              <code>"no-ammo"</code>
            </th>
            <td>The weapon has no shots left, or there are no mines left.</td>
          </tr>
          <tr>
            <th>
              <code>"shield-up"</code>
            </th>
            <td>A weapon cannot fire, nor a mine be laid, while the shield is up.</td>
          </tr>
          <tr>
            <th>
              <code>"firing"</code>
            </th>
            <td>The shield cannot be raised in a tick that has already fired or laid a mine.</td>
          </tr>
          <tr>
            <th>
              <code>"shield-waiting"</code>
            </th>
            <td>The shield was up too recently to be raised again.</td>
          </tr>
          <tr>
            <th>
              <code>"no-energy"</code>
            </th>
            <td>There is too little energy to charge, or to raise the shield.</td>
          </tr>
          <tr>
            <th>
              <code>"charging"</code>
            </th>
            <td>The shield cannot be raised, nor another charge begun, during a charge.</td>
          </tr>
          <tr>
            <th>
              <code>"already-scanned"</code>
            </th>
            <td>The one scan of this tick has been made.</td>
          </tr>
          <tr>
            <th>
              <code>"bad-value"</code>
            </th>
            <td>The value means nothing, such as a speed that is not a number.</td>
          </tr>
          <tr>
            <th>
              <code>"in-setup"</code>
            </th>
            <td>An action or scan was made outside the handlers.</td>
          </tr>
        </tbody>
      </table>
      <p>A refused action is not written to the log. Check the reply, or log it yourself.</p>
    </>,
  ),
  section(
    "The budget, errors and the log",
    <>
      <p>
        A program may do only so much work in a tick: its <strong>budget</strong>, {rules.tickBudget} units, with{" "}
        {rules.setupBudget} for setup. It is a count of work, never of time, so a battle comes out the same on any
        computer. An ordinary program uses a small fraction of one unit a tick; the budget is there to stop a loop that
        never ends.
        <code> budgetLeft()</code> tells what is left.
      </p>
      <p>
        If a program runs out of budget in a tick, or throws an error, its turn ends there. What it had already asked
        for that tick still counts, the robot carries on as it was, the game writes a note in the log, and the program
        runs again next tick with its variables as they were. If that happens during setup, or the program holds more
        than {megabytes(rules.memoryCapBytes)} of memory, the robot sits idle, its shield down, for the rest of the
        battle.
      </p>
      <p>
        Nothing a program leaves for later is run, such as what is given to a promise's <code>then</code>. The game
        writes a note in the log the first time that happens in a battle.
      </p>
      <p>
        <code>log(...)</code> writes to your robot's log, which you can read beside the battle: each entry shows its
        tick and the line that wrote it. A program may write {rules.logEntriesPerTick} entries a tick, each up to{" "}
        {rules.logEntryCharacters.toLocaleString("en")} characters, and {rules.logEntriesPerBattle.toLocaleString("en")}{" "}
        in a battle. Anything over is dropped, with one note from the game.
      </p>
      <p>
        A program has the language itself and what is listed below, and nothing else: no page, no network, no timers, no{" "}
        <code>Date</code> and no <code>Math.random</code>. Use <code>battle.tick</code> to tell the time and{" "}
        <code>random()</code> for chance, which is drawn from the battle's seed.
      </p>
    </>,
  ),
  section(
    "What catches people out",
    <>
      <ul className={styles.points}>
        <li>
          <strong>A robot can be trapped in a corner.</strong> Walls and the boundary stop it dead, robots cannot push
          each other, and another robot can sit in front of it. Keep away from corners, and turn as soon as{" "}
          <code>onCollide</code> tells you of something in the way.
        </li>
        <li>
          <strong>A search must step on from where the radar really looked.</strong> Use the scan's own heading, as in{" "}
          <code>look = seen.heading + {rules.radarTurnRate}</code>. Stepping on from the heading you asked for can run
          ahead of the radar, which then turns back.
        </li>
        <li>
          <strong>A raised shield stops your own weapons.</strong> They neither fire nor reload until it is down, mines
          included. Raise it for the moment a hit is due, then lower it.
        </li>
        <li>
          <strong>A charge cannot be steered.</strong> Nor can it be stopped. Face your target before you call{" "}
          <code>charge()</code>, and see that no wall is in the way.
        </li>
        <li>
          <strong>A robot sets off its own mines.</strong> Drive on once you have laid one, and remember where it is.
        </li>
      </ul>
    </>,
  ),
];
