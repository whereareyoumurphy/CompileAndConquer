# Battle Arena

A game where players program robots that fight each other in bounded arenas. Players supply the program; the robots do the rest.

## Language

**Robot**:
The thing a player owns and enters into a battle.
_Avoid_: Bot, tank

**Program**:
The code a player writes that drives a robot.
_Avoid_: Command code, script, AI

**Version**:
A copy of a robot created by evolving it, leaving the original unchanged.
_Avoid_: Fork, revision

**Battle**:
A single fight between robots in an arena, from drop-in to result.
_Avoid_: Match, game, fight

**Arena**:
The bounded space a battle takes place in, optionally containing walls.
_Avoid_: Map, level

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

**Squad**:
One player's group of robots that cooperate in a battle.

**Team**:
Several players whose robots fight together as one squad.

**Armoury**:
A player's collection of robots, with their statistics, logs and past battles.
