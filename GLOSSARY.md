# Compile & Conquer

A game where players program robots that fight each other in bounded arenas. Players supply the program; the robots do the rest.

## Language

**Robot**:
The thing a player owns and names: a line of versions, one of which is entered into a battle.
_Avoid_: Bot, tank

**Program**:
The code a player writes that drives a robot.
_Avoid_: Command code, script, AI

**Version**:
One numbered state of a robot, with its own program; only the latest version can be edited.
_Avoid_: Fork, revision, copy

**Evolve**:
To freeze a robot's latest version and start the next one as a copy of any existing version.
_Avoid_: Fork, clone, duplicate

**Sample robot**:
A robot that ships with the game as an opponent and a worked example, with no abilities a player's robot lacks.
_Avoid_: AI, bot, NPC, built-in

**One-tactic robot**:
A test robot that is Hunter with one tactic added or taken away, used to check that no tactic is too strong; it never ships with the game.
_Avoid_: Single-tactic robot, variant

**Starter program**:
The short working program a new robot begins with.
_Avoid_: Template, boilerplate

**Battle**:
A single fight between robots in an arena, from drop-in to result.
_Avoid_: Match, game, fight

**Arena**:
The bounded space a battle takes place in, with its replenishment spots and optionally walls.
_Avoid_: Map, level

**Boundary**:
The outer edge of an arena, which nothing can cross.
_Avoid_: Border, outer wall

**Wall**:
A rectangular obstacle inside an arena that blocks robots, shots and radar.
_Avoid_: Obstacle, block, barrier

**Tick**:
The fixed step of battle time in which every rule is measured.
_Avoid_: Frame, turn, step

**Ruleset**:
The complete set of numbers and rules a battle is fought under, known by a number that goes up when a released change could make the same battle come out differently.
_Avoid_: Settings, config, battle options

**Seed**:
The value from which all of a battle's randomness is drawn, so the same seed gives the same battle.

**Turret**:
The part of a robot that carries its weapons and is aimed independently of the body.
_Avoid_: Gun (the gun is one of the weapons on the turret)

**Energy**:
A robot's store of power for its special abilities, which refills by itself; moving, aiming, scanning and firing never use it.
_Avoid_: Fuel, power, mana

**Shield**:
A half-circle of protection a robot raises along a chosen heading, which stops gun shots and missile blasts from that side, but neither mines nor ramming.
_Avoid_: Barrier, armour

**Charge**:
A short burst above top speed in a straight line, which cannot be steered once begun.
_Avoid_: Boost, dash, sprint

**Ramming**:
Running into another robot during a charge, which damages both; any other contact is a harmless collision.
_Avoid_: Crash, bump

**Slide**:
To move round another robot while touching it, without pushing it; walls and the boundary stop a robot instead.
_Avoid_: Push, bounce, glance

**Mine**:
A weapon left on the arena floor that explodes when any robot, its owner included, comes to it.
_Avoid_: Trap, bomb

**Replenishment**:
Something lying in an arena that restores part of the health or the ammunition of the robot that reaches it.
_Avoid_: Pickup, power-up, item

**Replenishment spot**:
One of the fixed places in an arena where a replenishment can appear.
_Avoid_: Spawn point, pad

**Drain**:
The steady loss of health every robot suffers when robots have done too little damage to each other for too long.
_Avoid_: Sudden death, inactivity rule

**Radar**:
The part of a robot that finds what is around it, and that turns independently of the body and the turret.
_Avoid_: Sensor, scanner

**Scan**:
One use of the radar: a look along the heading it has turned to, across a chosen arc, that reports what is there.
_Avoid_: Ping, sweep

**Recording**:
The complete record of a battle from which it can be watched again.
_Avoid_: Replay file, save

**Fingerprint**:
A short code worked out from a battle's recording, which changes if anything in the recording does. A few are kept so that no rule changes by accident.
_Avoid_: Snapshot, golden file, checksum

**Log**:
One robot's timeline of entries from a battle, written by its program and, for overruns and errors, by the game.
_Avoid_: Console, output, trace

**Commentary**:
The plain-language account of a battle's turning points, told for whoever is watching and covering every robot.
_Avoid_: Feed, battle log (a log belongs to one robot)

**Playground**:
The place where a player test-fights robots in battles that are not saved.
_Avoid_: Sandbox (reserved for code isolation)

**Sandbox**:
The isolation that restricts a program to its own robot's data and sensor input.
_Avoid_: Using this word for the Playground

**One-on-one**:
A battle between exactly two robots.

**Free-for-all**:
A battle of three or more robots in which every robot fights for itself.
_Avoid_: Single

**Tick handler**:
The part of a program the game runs once every tick.
_Avoid_: Main loop, update function

**Action**:
A request a program makes of its robot, such as a target speed, an aim or a shot.
_Avoid_: Command (the code a player types), order, intent

**Reading**:
A value a program reads about its own robot, fixed for the length of a tick.
_Avoid_: Property, sensor (the radar is the only sensor)

**Event**:
Something that happened to or because of a robot in the previous tick, which its program can react to.
_Avoid_: Callback, message

**Budget**:
The amount of work a program may do in one tick before its turn is cut short.
_Avoid_: Time limit, timeout, quota

**Overrun**:
A program exceeding its budget in a tick.

**Squad**:
One player's group of robots that cooperate in a battle.

**Team**:
Several players whose robots fight together as one squad.

**Armoury**:
A player's collection of robots, with their statistics, logs and past battles.

**Organiser**:
The player who sets up a battle against friends, invites the others, and whose browser computes it.
_Avoid_: Host (the company that runs the server), creator, owner, referee
