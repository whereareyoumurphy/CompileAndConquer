# Prior art in robot-programming games

Research for [issue #4](https://github.com/whereareyoumurphy/BattleBots/issues/4), part of the map in [issue #2](https://github.com/whereareyoumurphy/BattleBots/issues/2).

**Question.** What do existing robot-programming games teach about robot API design: the program model, how actions take time, how scanning works, how CPU is limited, and what worked or did not?

**Scope and method.** Five games were read against their own manuals, official docs, wikis and source: CROBOTS, RoboWar, Robocode (plus its rewrite, Tank Royale), Screeps and Gladiabots. Every claim below carries its source. Where a source is community-maintained rather than first-party, or where a point is my inference rather than something a source states, it is marked. The aim is lessons, not a design to copy.

## Summary

| Game | Program model | How actions take time | Sensing | CPU limit |
| --- | --- | --- | --- | --- |
| CROBOTS (1985) | One `main()` that loops forever; polling only, no events | The program runs on a slow virtual CPU; the world moves once every 15 instructions | `scan(degree, resolution)` returns range to the closest robot, instantly | Instruction count: each robot gets one VM instruction per scheduler step |
| RoboWar (1990) | Main loop on a stack machine; interrupts added in 3.0 | Fixed instructions per chronon, bought with hardware points | Read a `RANGE` register along the turret aim; `RADAR` for projectiles | Instruction count per chronon (5 to 50) |
| Robocode (2001) | `run()` loop plus event handlers; blocking calls or queued setters committed with `execute()` | One committed set of actions per turn; body, gun and radar have turn-rate limits | Radar sweep between two turns, radius 1200, delivered as an event | Wall-clock time per turn, calibrated per machine; skipped turns on overrun |
| Screeps (2016) | A `main` module run from scratch every tick; no blocking | Calls queue commands that all apply at the end of the tick | Full visibility of rooms the player has presence in (no radar) | Wall-clock milliseconds per tick with a savings bucket |
| Gladiabots (2018) | No code: a priority tree of conditions and actions, re-evaluated each tick | One action per 0.25 s tick; aiming takes many turns | Filters and selectors over entities ("closest enemy at short range") | Node count cap (500 per robot) |

## CROBOTS

Sources: the manual [`crobots.doc`](https://github.com/tpoindex/crobots/blob/master/src/crobots.doc) and the engine constants in [`crobots.h`](https://github.com/tpoindex/crobots/blob/master/src/crobots.h) and [`main.c`](https://github.com/tpoindex/crobots/blob/master/src/main.c), all in the author's repository.

**Program model.** A robot is a program in a cut-down C with a `main()` that normally never returns. The whole robot API is a handful of intrinsic functions: `scan`, `cannon`, `drive`, `damage`, `speed`, `loc_x`, `loc_y`, plus arithmetic helpers. There are no events. To notice a hit, the program saves `damage()` and compares it later; the manual teaches exactly this pattern.

**How actions take time.** Intrinsics return immediately and set a goal rather than performing a step. `drive(degree, speed)` sets a desired heading and speed; the robot then accelerates over time, so `speed()` "may not always be the same as the last drive()". Direction can only change at 50% speed or less. `cannon(degree, range)` returns 1 if a missile was fired and 0 if the cannon is reloading. Time passes because the program itself is slow: the scheduler gives each robot one virtual-machine instruction per loop, and moves robots and missiles once every 15 instructions (`MOTION_CYCLES 15`). Reload is 15 motion cycles, with at most two missiles in flight per robot.

**Sensing.** `scan(degree, resolution)` looks along any heading, with a width of up to plus or minus 10 degrees, and returns the range to the closest robot or 0. It does not say who was seen or where it is heading. The manual's stated tactic is to sweep coarsely, then narrow the resolution to pinpoint. The scanner and cannon are independent of the direction of travel.

**CPU limit.** There is no time limit to enforce, because the instruction is the unit of game time. Every robot gets the same number of instructions per world step. Code space is 1,000 instructions and the stack is 500 words. A stack overflow restarts the robot at `main` with a zeroed stack.

**What worked and what did not.**
- The API is tiny and a complete robot fits on one page. Four sample robots ship in the manual.
- Instruction counting makes battles reproducible on any machine and makes efficient code a real skill.
- The language was cut hard: no arrays, structs, pointers, floating point, `for`, `switch` or `break`. The manual apologises for this.
- A robot at 99% damage performs exactly like an undamaged one; the manual states this as a deliberate simplification.
- Inference: because the only sensor result is a single range, robots cannot tell opponents apart, which limits tactics once there are more than two robots.

## RoboWar

Sources: the RoboWar 3.1 manual, as archived help text ([hardware and arena](https://discmaster.textfiles.com/file/14421/Info_Mac%20IV%20CD-ROM%20(Pacific%20HiTech%20Inc.)(August%201994).iso/Games/General/RoboWar%203.1/RoboWar%203.1.rsrc/TEXT_2002_Help%202.txt), [tutorial and limits](https://discmaster.textfiles.com/file/14421/Info_Mac%20IV%20CD-ROM%20(Pacific%20HiTech%20Inc.)(August%201994).iso/Games/General/RoboWar%203.1/RoboWar%203.1.rsrc/TEXT_2003_Help%203.txt), [operators](https://discmaster.textfiles.com/file/14421/Info_Mac%20IV%20CD-ROM%20(Pacific%20HiTech%20Inc.)(August%201994).iso/Games/General/RoboWar%203.1/RoboWar%203.1.rsrc/TEXT_2004_Help%204.txt), [registers](https://discmaster.textfiles.com/file/14421/Info_Mac%20IV%20CD-ROM%20(Pacific%20HiTech%20Inc.)(August%201994).iso/Games/General/RoboWar%203.1/RoboWar%203.1.rsrc/TEXT_2005_Help%205.txt), [interrupts](https://discmaster.textfiles.com/file/14421/Info_Mac%20IV%20CD-ROM%20(Pacific%20HiTech%20Inc.)(August%201994).iso/Games/General/RoboWar%203.1/RoboWar%203.1.rsrc/TEXT_2006_Help%206.txt)); the [Grobots comparison page](https://grobots.sourceforge.net/docs/robowar.html), written by the authors of a successor game; and [Wikipedia](https://en.wikipedia.org/wiki/RoboWar) for history only.

**Program model.** Robots are written in RoboTalk, a stack language, and run as a main loop. The robot's whole interface is a set of named registers. Reading `RANGE` senses; writing `AIM` turns the turret; writing `FIRE` shoots with that much energy; writing `SPEEDX` sets velocity. Version 3.0 added interrupts: `SETINT` attaches a handler label to an event (collision, wall, damage, near an edge, radar, range, team signal), and `SETPARAM` sets its threshold. Interrupts have a fixed priority order, at most one pending interrupt of each type is kept, and a handler runs with interrupts off until it returns with `RTI`. The manual tells beginners to ignore interrupts.

**How actions take time.** Time is counted in chronons. Each robot executes a fixed number of instructions per chronon and moves once per chronon. Most instructions cost one. Everything a robot does is paid for from one energy pool that refills by 2 per chronon: each point of speed change costs 2 energy, shields cost 1 per point and decay, and a bullet does damage equal to the energy put into it. A robot whose energy goes negative cannot move or run instructions until it recovers.

**Sensing.** `RANGE` returns the distance to the nearest robot along the turret's line of aim, or 0. `LOOK` offsets that line from the aim so the robot can scout without turning its gun. `RADAR` checks a 40-degree path for the nearest projectile. `DOPPLER` gives the target's speed across the line of aim. Sensing is a register read, so it costs one instruction and answers immediately.

**CPU limit.** Instructions per chronon is a hardware choice bought with points: 50 (4 points), 30 (3), 15 (2), 10 (1) or 5 (free), out of a standard budget of 9 points shared with energy, damage, shields and weapons. So thinking speed is traded against armour and firepower. Programs are capped at 5,000 instructions and the stack at 100 entries.

**What worked and what did not.**
- A single energy budget makes every action a trade-off and is easy to explain.
- Making CPU speed a purchasable part gives a design decision instead of a hidden limit.
- The manual shipped an integrated debugger and a slowest speed setting meant for debugging, and lists a crashed robot as "buggy" rather than hiding the failure.
- The Grobots authors, designing a successor, chose to move away from two RoboWar properties: hardware that acts instantly within a chronon, and exact control of position. Their stated reasoning is that with delayed hardware "a fast processor won't speed up your sensors", which shifts the reward from tight aiming loops to thinking. Read the other way round, this says RoboWar rewarded buying the fastest processor and running the tightest aim-and-fire loop. That reading is my inference from their page; they do not state it as a flaw.
- Numbers are limited to plus or minus 19,999, and exceeding that is a runtime error that kills the robot.

## Robocode and Tank Royale

Sources: the official API docs for [`Robot`](https://robocode.sourceforge.io/docs/robocode/robocode/Robot.html) and [`AdvancedRobot`](https://robocode.sourceforge.io/docs/robocode/robocode/AdvancedRobot.html); the RoboWiki pages on [game physics](https://robowiki.net/wiki/Robocode/Game_Physics), [FAQ](https://robowiki.net/wiki/Robocode/FAQ), [radar](https://robowiki.net/wiki/Radar) and the [CPU constant](https://robowiki.net/wiki/CPU_constant); and the Tank Royale docs on [design](https://robocode.dev/articles/tank-royale.html), [physics](https://robocode.dev/articles/physics.html) and [anatomy](https://robocode.dev/articles/anatomy.html).

**Program model.** Robocode has two levels built on the same engine.
- A basic `Robot` overrides `run()` and calls blocking methods. `ahead(100)` "does not return until it is complete". Events such as `onScannedRobot` and `onHitByBullet` arrive as handler calls.
- An `AdvancedRobot` calls setters (`setAhead`, `setTurnRight`, `setFire`) that only record what it wants, then `execute()` to commit them all for one turn. A later setter of the same kind replaces the earlier one. `execute()` returns once the actions have started, not when they finish.

Events are queued and delivered in priority order after the robot acts. Higher-priority events can interrupt lower-priority handlers, and the docs for the priority setting contradict themselves about whether a higher or lower number wins.

**How actions take time.** One turn is one tick. Within a tick the engine follows a published order: robots run until they commit an action, time advances, bullets move and are checked for hits, robots move (gun, radar, heading, acceleration, velocity, position), scans are performed, then events are delivered. Movement has inertia: acceleration 1 per turn, braking 2 per turn, top speed 8. The body turns at most `10 - 0.75 * abs(velocity)` degrees per turn, so fast robots turn slowly. The gun turns 20 degrees per turn and the radar 45, each added on top of whatever carries it. Firing heats the gun by `1 + power / 5` and it cools by 0.1 per turn; a hot gun cannot fire. Bullet power trades speed (`20 - 3 * power`) against damage.

**Sensing.** The radar does not have a fixed cone. Its scan area is the wedge swept between its direction last turn and its direction this turn, out to 1,200 units. A radar that is not turning sweeps nothing and sees nothing. Detections arrive as `onScannedRobot` events carrying bearing, distance, heading, velocity and energy.

**CPU limit.** Each robot gets a wall-clock time allowance per turn, the "CPU constant", calibrated per machine by timing maths functions and typically 4 to 8 ms. A robot that overruns skips the turn; after 30 skipped turns it is removed from the round. A second guard disables a robot that makes 10,000 getter calls without committing a turn, which the FAQ describes as a sign of an infinite loop.

**What worked and what did not.**
- The blocking API is the easy way in and the setter API is the ceiling, so one game serves beginners and experts.
- The published per-tick order lets players reason exactly about what happens when.
- The swept radar produced deep play. The wiki documents a ladder of techniques from a spinning radar to one-on-one locks that scan the target every turn.
- The FAQ lists what confuses players, and most of it is the API rather than the game: setters versus blocking calls; firing while the gun is hot "does nothing silently"; a bullet from `setFire` leaves at the gun's current heading, before this turn's gun rotation; a stationary radar sees nothing; `getDistanceRemaining()` can be negative.
- Handlers that can be interrupted and restarted (calling `scan()` inside `onScannedRobot` restarts the handler from the top) are a source of surprising control flow.
- The time-based CPU limit depends on the machine, so the same battle is not guaranteed to replay the same way on different hardware. The CPU constant exists to reduce this, not remove it. The non-determinism point is my inference; Tank Royale's docs support it by saying the rewrite makes turns deterministic because bots no longer compete for CPU as threads in one process.
- Tank Royale, the maintainers' rewrite, drops shared-process robots. Each turn the server sends the robot what its radar saw, and the robot replies with an **intent**: turn rates for body, gun and radar, target speed and firepower. Omitted fields keep their previous values. A late reply is a skipped turn. The docs note the cost of this design: the game can no longer limit a robot's CPU or memory, only its response time.

## Screeps

Sources: the official docs on the [game loop](https://docs.screeps.com/game-loop.html), [CPU limit](https://docs.screeps.com/cpu-limit.html), [simultaneous actions](https://docs.screeps.com/simultaneous-actions.html), [global objects](https://docs.screeps.com/global-objects.html) and [API reference](https://docs.screeps.com/api/); the developers' [optimisation roadmap post](https://blog.screeps.com/2017/06/optimizations/); and the community wiki's [intent page](https://wiki.screepspl.us/Intent) (community-maintained).

Screeps is a persistent strategy game rather than an arena fight, and has no radar. It is included because it is the main example of player-written JavaScript run under a CPU limit.

**Program model.** The player's `main` module is run once per tick, start to finish. There is no blocking and no long-lived loop. The `Game` object "is created from scratch and filled with data at each tick". Lasting state goes in `Memory`, which is JSON, limited to 2 MB, and parsed on first access each tick at the player's CPU expense. Live game objects cannot be stored, only their ids.

**How actions take time.** Within a tick the world is frozen. Calling `creep.move()` records a command and returns a status code; `creep.pos` does not change until next tick. At the end of the tick all players' commands are applied together. Conflicting commands on one unit are resolved by documented rules: the last call to the same method wins, and methods that depend on the same body part follow a fixed priority regardless of call order. A call that returns `OK` has only passed the checks available at call time; the community wiki notes it can still fail in end-of-tick processing, for example when two players move to the same tile.

**CPU limit.** The limit is milliseconds of script run time per tick. Unused time accumulates in a bucket of up to 10,000, and a tick may burst to 500 from the bucket. A script that exceeds its limit "is terminated even if it has not accomplished some work yet". `Game.cpu.getUsed()` lets a script measure itself. Per the community wiki, each successfully queued command also costs a fixed 0.2 CPU, added in 2015 to limit database load.

**What worked and what did not.**
- The frozen-state, commands-apply-at-end model removes any advantage from running first and makes simultaneous actions well defined.
- The bucket turns a hard cliff into a budget players can plan around.
- Rebuilding state every tick pushes the cost of remembering onto the player, and serialising `Memory` becomes a CPU cost players must manage.
- "Last call wins" and silent priority between dependent actions mean a call can return `OK` and still not happen.
- The developers reported that running player scripts in Node.js `vm` contexts was not real isolation: scripts "share heap memory, garbage collection, and event loop". They moved to one V8 isolate per player (`isolated-vm`) so that a player's memory and garbage-collection cost are their own.
- Time-based CPU makes results depend on server load and engine behaviour. `getUsed()` "always returns 0 in the Simulation mode", so the practice mode cannot teach CPU budgeting.

## Gladiabots

Sources: the official wiki pages on [programming basics](https://wiki.gladiabots.com/index.php?title=BotProgramming_Basics), [conditions and actions](https://wiki.gladiabots.com/index.php?title=Conditions_and_actions), [advanced mechanics](https://wiki.gladiabots.com/index.php?title=Advanced) and [basics](https://wiki.gladiabots.com/index.php?title=Basics).

**Program model.** There is no text code. A robot's program is a tree of condition nodes and action nodes. Each tick the robot searches the tree depth-first in a fixed order and performs the first valid action it finds; if none is valid, it idles. Trees can include other trees as sub-programs. The robot keeps no general memory, only a small set of tags and counters it can set on itself, on other robots and on its team.

**How actions take time.** The simulation runs at 40 turns per second. A tick is one program evaluation followed by 10 turns, so a robot decides 4 times a second. The chosen action becomes an instruction that runs for the whole tick against the same target, even if a better target appears mid-tick. Shooting needs aiming turns first; the wiki's sniper example fires roughly every 120 turns. Evaluation itself is free: it "is instant and is not wasting any time from the current tick".

**Sensing.** Every node uses the same pipeline: take all entities of a type (enemy, ally, resource, base), drop those failing the filters (range band, health band, class, what it is currently doing), pick one with a selector (closest, weakest), then test or act. Distance is expressed in named bands (short, medium, long, out of range), not numbers. Data is always one step stale: filters "always look at the information of the previous turn".

**CPU limit.** A robot may have at most 500 condition and action nodes in normal play. Because evaluation is a bounded tree walk, no time limit is needed.

**What worked and what did not.**
- The fixed "first valid action wins" rule is a complete program model that needs no syntax, and it is the closest of the five to the natural-language rule list the map wants to keep possible.
- The wiki states that two teams with the same setup and programs always draw, with identical actions and identical hits and misses. Ties between candidate targets are broken by fixed rules ending in creation order, which is what makes that hold.
- The wiki's main debugging advice is to build a program of conditions only, purely to display what the robot senses. Players need to see the robot's inputs before they can understand its choices.
- The wiki warns that because programs act on past data, correct behaviour can look like a bug.
- With no variables beyond tags and counters, anything that needs memory or arithmetic is awkward. This is my inference from the node vocabulary, not a statement on the wiki.

## Cross-cutting lessons

These are my synthesis from the sources above.

1. **Two ways to limit CPU, with opposite trade-offs.** CROBOTS, RoboWar and Gladiabots count work (instructions or nodes). Robocode and Screeps measure time. Counting is reproducible on any machine and can be part of the game. Measuring time lets players use an ordinary language at full speed but ties the result to the hardware and load. Battle Arena has settled that the same programs, arena and seed always give the same battle, so a time limit alone cannot decide what a robot does in a tick. Time can still serve as a safety stop for runaway code, provided hitting it ends the battle or is otherwise kept out of the recorded result.

2. **Calls should record intent, and the engine should apply it.** Robocode's setters with `execute()`, Tank Royale's intent message and Screeps' queued commands all converge here, and CROBOTS' `drive` and RoboWar's registers are the same idea in older form. The robot states what it wants; the engine applies every robot's wishes at one point in the tick, under physical limits. This is also the most portable shape: an intent is plain data, so it does not depend on JavaScript features and would suit a BASIC-like language equally.

3. **Blocking calls are the friendliest way in, but need an engine underneath that does not block.** Robocode's `ahead(100)` and CROBOTS' straight-line `main()` are what beginners write first. Robocode implements blocking calls on top of the per-turn commit. If Battle Arena wants `move(100)` to read as a blocking step, that is a layer over the intent model rather than a different model, and how to do it in a JavaScript sandbox is a question for the sandbox research.

4. **Publish the order of events inside a tick, and say how stale the data is.** Robocode publishes its order and players rely on it. Gladiabots and Screeps both state that programs see the previous step's state. In every game a robot acts on slightly old information; the games that say so cause less confusion.

5. **Silent no-ops are the most reported kind of confusion.** Robocode's hot gun does nothing silently. Screeps returns `OK` for a command that later loses a conflict. CROBOTS returns 0 from `cannon()` while reloading, which is the better pattern: every action call should say whether it was accepted and, if not, why.

6. **Scanning is where the depth comes from.** CROBOTS' adjustable scan width and Robocode's swept radar each make sensing a decision with a cost: a wide look is fast but vague, a narrow one precise but slow. Issue #1 already describes a directed radar with a limited arc and accuracy that falls with distance, which fits this pattern. What the result contains matters as much: CROBOTS returns one range and cannot tell robots apart; Robocode returns bearing, distance, heading, speed and energy, which enabled a far richer game.

7. **Inertia and rate limits are what make prediction possible.** Acceleration, a turn rate that falls with speed, gun heat and reload times appear in CROBOTS, RoboWar and Robocode. They are the reason aiming ahead and dodging are skills. Instant actions (RoboWar's within-chronon hardware) push play toward raw loop speed.

8. **One resource budget is easy to teach.** RoboWar pays for movement, shields and shots from a single energy pool. Issue #1 proposes separate fuel, ammunition, energy and health; that is richer but is four things to track from the first robot onward.

9. **Events are useful but their rules must be simple.** RoboWar added interrupts late and told beginners to skip them. Robocode's priorities and restartable handlers are a known source of surprise. CROBOTS shows polling alone is workable. If Battle Arena has events, the simplest reading of the prior art is: deliver them at one fixed point in the tick, in a fixed order, and never interrupt running code.

10. **Players need to see what the robot saw.** RoboWar shipped a stepping debugger; Robocode has a per-robot console and debug painting; Gladiabots players build sensing-only programs to inspect inputs. Issue #1 already makes logging part of the robot's program. A view of the robot's sensor results at each tick, alongside its own logs, is the consistent need.

11. **Failure of a robot's program must be a defined game event.** CROBOTS restarts the program on stack overflow. RoboWar marks the robot "buggy". Robocode skips turns, then removes the robot. Screeps cuts the script off mid-tick. Each game had to pick a rule; none could leave it undefined.

12. **Isolation is a correctness issue, not only a security one.** Robocode's shared process and Screeps' shared heap both let one program's resource use affect another's result. Both projects later moved to one isolated runtime per player.

## Open questions this leaves for the map

- Whether a JavaScript sandbox can count work (instructions or fuel) rather than time, which lesson 1 depends on. This belongs to the sandbox research.
- Whether the first version offers blocking calls, a per-tick function, or both. Lesson 3 says both can sit on one intent model, but the choice affects the editor and the sample robots.
- How much a radar result reveals (identity, heading, speed, certainty), which sets how deep targeting can go.

## Limits of this research

- Player and maintainer opinion is taken from manuals, FAQs, wikis and developer posts. Forum threads and reviews were not surveyed, so "what players report" here means what those projects chose to document as confusing or changed.
- The RoboWar manual read is version 3.1 (1994); later versions may differ.
- The Screeps 0.2 CPU intent cost and the detail of end-of-tick processing come from the community wiki, not the official docs.
- Robocode's exact CPU-constant formula was not read from source.
- Gladiabots' numeric range bands, match length and whether hit rolls are seeded were not found on the pages read.
