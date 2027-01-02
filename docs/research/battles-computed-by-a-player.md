# A battle computed by a player's browser instead of the server

Research for [issue #220](https://github.com/whereareyoumurphy/CompileAndConquer/issues/220), part of the map in [issue #203](https://github.com/whereareyoumurphy/CompileAndConquer/issues/203).

Researched on 2027-01-02. This document reports facts and trade-offs. It does not make the choice; [issue #221](https://github.com/whereareyoumurphy/CompileAndConquer/issues/221) does. It builds on [`hosting-with-a-server.md`](https://github.com/whereareyoumurphy/CompileAndConquer/blob/research/hosting-with-a-server/docs/research/hosting-with-a-server.md) and [`sandboxing-player-programs.md`](https://github.com/whereareyoumurphy/CompileAndConquer/blob/research/sandboxing-player-programs/docs/research/sandboxing-player-programs.md), and does not repeat them.

The map keeps "host" for the company that runs the server. This document calls the player whose browser computes a battle **the computing player**. That is a description, not a proposed name.

## Summary

**A player's browser can compute a battle against friends and save it, and the server then runs no player's program at all. The price is that the computing player is sent every entered program and cannot be kept from reading them, and that what the browser saves is only a claim until something computes the battle again. Because the engine gives the same recording everywhere, a second computation settles any claim exactly. Battles that should run while nobody is there still need a computer that is always there.**

| | The server computes | A player's browser computes, and is believed | A player's browser computes, and other players' browsers check | A player's browser computes, and the server checks sometimes or when disputed | Each browser runs only its own program |
|---|---|---|---|---|---|
| Who is sent the programs | Nobody | The computing player, all of them | Every player who checks, all of them | The computing player, all of them | Nobody |
| Can the saved result be altered | No | Yes, all of it | Only if everyone who checks agrees to | Yes, until it is checked | Yes, by any player, and nothing can check it |
| Strangers' programs run on the server | Yes, every battle | Never | Never | Yes, but rarely and not while a player waits | Never |
| What the server needs | About 200 MB and a worker for each battle, and barriers round programs | Accounts, storage, and a check of the shape of what is saved | The same, and keeping each check's fingerprint | All that the first column needs, less often | A relay between browsers for every tick |
| Who has to be there | Nobody | The computing player, with the game open | The computing player, then each checker | The computing player | Every player, for the whole battle |
| A battle while nobody is there | Yes | No | No | Only if the server computes it | No |
| Leagues and cups later | Ready | Not fit: results are claims | Weak against players who agree among themselves | Fit, if checks are common enough or the server computes those battles | Not fit |
| Who does it this way | Screeps, per the earlier sandboxing research; others are for [#206](https://github.com/whereareyoumurphy/CompileAndConquer/issues/206) | RoboRumble; CodeCombat's ladder | BOINC; lockstep games | BOINC's "adaptive replication"; CodeCombat's tournament ranking, nearly | Robocode Tank Royale; Battlesnake |

Eight findings matter most:

1. **A program cannot be run by a browser that does not have it.** Whatever is sent to a browser can be read by the person using it. Hiding it in the page, as the phone layout does today, is a courtesy and not a barrier.
2. **Today nothing checks that a recording happened.** The engine's own reader says so: "that it did happen is taken on trust". A fingerprint proves nothing alone, because whoever alters a recording can work out the fingerprint of the altered one.
3. **The engine's sameness makes an exact check possible.** The same programs, arena, seed and time limit give the same recording in Node, Chromium, Firefox and WebKit, compared by the checks. Most other systems that take results from players' computers cannot compare exactly, and fall back on statistics.
4. **A check by computing again needs the inputs fixed by the server first.** If the computing player chooses the seed, they can try seeds until they win, and every check would agree with them. The same goes for changing their own entry after reading the others.
5. **Any check by the server brings back the whole question of running strangers' programs there.** Only a design in which the server never computes removes it.
6. **With no battles to compute, the server is small.** The 200 MB a battle, the minutes a hard-working program can take, and the need for workers all leave the server. Cloudflare Workers' limits, which ruled it out for battles, would no longer matter for that reason.
7. **The computing player has to be there, and a phone is the weak place.** An ordinary battle takes about a second on a desktop. Phone times have never been measured, and a phone's browser stops the page when the screen locks.
8. **Two programming games have taken results from players' computers, and neither checked them.** RoboRumble still does, and its history is of honest mistakes that spoiled rankings. CodeCombat's ladder did, and when a tournament's result mattered it computed the final ranking on its own cluster.

## How to read this

- **From the code** means read in this repository today, at commit `be08dcb` on `main`. Nothing was run for this ticket.
- **From a source** means read today on the page or in the source file linked. Each claim links to where it came from.
- **Reasoning** marks what follows from those facts but is this document's own inference. It is labelled each time.
- **Quotations from web pages** were taken through a tool that reads a page and reports passages from it. They were not each checked against the page by eye. Source files from LiteRumble, Fishtest and CodeCombat were downloaded and read directly.
- [Issue #206](https://github.com/whereareyoumurphy/CompileAndConquer/issues/206), on running players' programs safely on a server, was still open when this was written. Nothing here depends on its findings. Where the danger on a server comes up, this document points to that ticket and to the earlier browser research.
- Other systems have their own words. "Bot", "match", "replay" and "client" appear only when describing them.

## How a battle is computed today

From the code:

- **A battle is one function call.** `runBattle(setup, sandbox)` in `packages/engine/src/battle.ts` takes an arena, a list of robots with their programs, a seed and a time limit, and returns the whole recording. Its comment reads: "The same programs, arena, seed and ruleset always give the same recording; wall-clock time never changes the result."
- **The battle is computed whole, then watched.** It is not played out live. The page starts a Web Worker, which is a separate thread of the page, hands it the setup and waits for the recording (`apps/web/src/computeBattle.ts`). Closing the page ends the worker, and the battle with it.
- **Each entry carries the program twice.** `RobotEntry` has `program`, as the player wrote it, and `converted`, the JavaScript that Sucrase made from it. The engine runs `converted.javascript` when it is given, and otherwise `program`.
- **The recording keeps the program as written, not what ran.** Its private part for each robot holds `program`, the log and the budget used in each tick. The header holds the ruleset, the QuickJS version, the arena, the seed, the time limit and each robot's name and start. It does not hold the version of Sucrase or of the game.
- **The seed is chosen in the browser.** `newSeed` in `apps/web/src/useBattle.ts` draws one of about four thousand million values with `Math.random`.
- **A fingerprint is the SHA-256 of the recording's text.** `scripts/fingerprints.ts` hashes what `writeRecording` gives, which is the whole recording as JSON, private parts included.
- **A recording that is loaded is checked for shape only.** `readRecording` in `packages/engine/src/recordingFile.ts` refuses a file unless it has everything a battle view needs. Its comment reads: "that it did happen is taken on trust." No program is run when a recording is loaded.
- **Sameness is tested, in part.** Every pull request computes a three-minute, eight-robot battle in each of the three arenas in a Chromium Web Worker and in Node, and compares length and SHA-256 (`apps/web/src/determinism.browser.test.ts`). The nightly checks do the same in Playwright's Firefox and WebKit. Both passed in the run of 2027-01-02. Six fingerprints are kept in `scripts/fingerprints.json` and compared by the unit tests, which run on Linux in the checks and on Windows on the owner's computer.

From the ADRs:

- The same QuickJS binary runs in Node, "so battles can later be computed on a server with the same outcome" ([ADR 0001](../adr/0001-programs-run-in-quickjs-webassembly.md)).
- "The QuickJS version is part of the ruleset. It is pinned and recorded with every battle, and a recording must be watchable without re-running the programs, because a different version may count work differently" (ADR 0001).
- "A change of converter, or of its version, could therefore change a battle, so the version is pinned" ([ADR 0003](../adr/0003-sucrase-converts-every-program.md)).
- A program can still take about 2 GB of memory between two checks of its cap (ADR 0001).

## What the computing player's browser has to be sent

From the code: `runBattle` needs every robot's program. There is no form of a program that the engine can run but a person cannot read.

- **Everything a battle needs:** the arena, the seed, the time limit, and for each robot its name and its program as written. The browser can convert each program itself, as it does now for imported robots (`apps/web/src/battleEntries.ts`).
- **Nothing more secret than that is possible.** Reasoning: a browser is the player's own program on the player's own computer. What the server sends can be read in the browser's developer tools, or by a script that asks the server the same question the page asks. Scrambling the text, or sending QuickJS's compiled form of it, slows a reader down and does not stop one. Encrypting it fails too, because the browser must hold the key to run it.
- **The game already hides programs without protecting them.** On a phone, imported robots' "programs cannot be read" (`README.md`), but the file the player imported holds them. That is the same kind of hiding.
- **The recording carries the programs too.** Its private part holds each robot's program. `readRecording` accepts a recording with private parts left out, so what is shown to other players afterwards is a separate choice ([#210](https://github.com/whereareyoumurphy/CompileAndConquer/issues/210)). What the computing player's browser held during the computation is not.
- **Photon, which sells a deterministic engine for games, names the same limit.** "Each client has access to all the information it needs to simulate the game locally", so secrets a player's own program must use "are easily hackable" ([Photon Quantum, cheat protection](https://doc.photonengine.com/quantum/current/manual/cheat-protection)).

Reasoning, on what follows for the players:

- In a one-on-one, the computing player reads their opponent's program. In a free-for-all of eight, they read seven.
- They keep what they read. They can tune a later robot against it, or enter it as their own.
- If other players' browsers check the result, they are sent every program too, and then every player has every program.
- The first ideas had the creating player run the battle ([Initial Ideas](https://github.com/whereareyoumurphy/CompileAndConquer/issues/1)), and also a public armoury where players publish robots for others to use. A published robot's program is not secret in any design. The question is only about robots whose players have not published them.

The one way to keep a program from every other player, without the server computing, is for each player's browser to run only its own program. That is the last of the [middle ways](#the-middle-ways) below, and it gives up the engine's sameness.

## How a result computed in a browser can be trusted

### What a player could alter before saving

Reasoning from the code: the recording is built in the page and sent by the page, so the computing player controls all of it.

- **The whole recording.** It is JSON. A player can change the ranking, the statistics, the frames or another robot's log, or write one from nothing and send it straight to the server without the game. A check of its shape passes.
- **The fingerprint.** Whoever alters a recording works out the new fingerprint the same way the game does. A fingerprint sent along with a recording says only that the two go together.
- **What ran.** The engine runs `converted.javascript` and records `program`. A browser could run other JavaScript than the program shown, for its own robot or an opponent's, and the recording would look honest.
- **The seed.** If the browser chooses it, the player can compute the battle in private with one seed after another and save the one they like. An ordinary eight-robot battle takes about a second on a desktop ([#205](https://github.com/whereareyoumurphy/CompileAndConquer/issues/205)), so thousands of seeds an hour is no trouble. Such a recording is genuine, and every later check would agree with it.
- **Their own entry.** If the programs arrive before the player's own entry is final, they can write against what they have just read.
- **Whether to save at all.** A player can compute the battle, see that they lost, and close the tab. The server cannot tell that from a lost connection.

### The checks the engine's sameness allows

Reasoning: a recording is fixed by its inputs. If the server holds the inputs, anyone who computes the battle again gets the same recording and the same fingerprint, or the first one was wrong. Nothing has to be judged or estimated.

Every such check needs the same four things:

1. **The server fixes the inputs before any browser is sent a program.** Each entry is locked to one version of one robot. The server chooses the seed, after entries close. The arena and the time limit are already chosen. This is what stops seed-picking and late entries, and no amount of computing again does.
2. **The checker starts from the program as written** and converts it itself. What a browser says it converted a program to is not evidence.
3. **The checker runs the same build:** the same ruleset, QuickJS version and Sucrase version with its patch. A browser tab left open since before a release computes with the old build, and would disagree honestly. The recording's header does not yet say which Sucrase or which build of the game made it.
4. **Somewhere to record a disagreement,** and a rule for what happens next.

The checks differ in who computes again and how often:

| Check | What it needs | What it leaves open |
|---|---|---|
| **None.** The server keeps what it is sent. | A check of shape and a limit on size. | Everything above. Among friends, a false result is soon noticed and costs only the friendship. |
| **Another player's browser computes again**, when that player watches, and the fingerprints are compared. | That player is sent every program. Their device must manage the computation. They must turn up. | Two that disagree show that one is wrong, not which. A third computation settles it. Players who agree among themselves can save anything. |
| **Every entered player's browser computes its own copy** and nothing is believed until all agree. | Every player is sent every program, and each waits for the computation on their own device. | Only agreement among all the players. The battle is not settled until the last of them has opened it. |
| **The server computes again when a result is disputed.** | Everything [#212](https://github.com/whereareyoumurphy/CompileAndConquer/issues/212) must settle: barriers round programs, limits, a worker. It is used rarely, and no player waits on it. A way for a player to dispute. | A false result that nobody disputes stands. A player who was not sent the recording in full cannot tell that it is false. |
| **The server computes some battles again, chosen by chance**, and more of a player's when one of theirs has failed. | The same as the row above, used more often. A rule for what a failure costs the player. | A false result is caught only by chance, so the check deters more than it prevents, unless failures are punished. |
| **The server computes every battle again.** | All of #212, for every battle. | Nothing. But then the server computes every battle, and the browser's computation only saves the player a wait. |

Two more facts bear on these:

- **How far sameness has been tested.** Chromium and Node have been compared on Linux and on Windows, and Playwright's Firefox and WebKit with Node on Linux. No real phone has been compared, nor Safari on an iPhone or a Mac. [ADR 0002](../adr/0002-the-engine-does-its-own-trigonometry.md) says of Firefox and Safari that "the arithmetic relied on is required of them too", and Playwright's builds of both now pass. If sameness failed on some device, an honest player's result would be marked false.
- **Checking a recording against itself is not possible today.** Reasoning: nothing in a recording lets the server confirm it without running the programs. The server either computes the battle or takes someone's word.

## How others do it

### Robocode's RoboRumble: players' computers compute, the server believes them

RoboRumble ranks Robocode robots. "It uses the power of available Robocoders' computers to distribute the effort of running battles and building the rankings" ([RoboWiki, RoboRumble](https://robowiki.net/wiki/RoboRumble)). A volunteer installs Robocode, and its client downloads robots, runs battles and uploads the scores ([Contributing to RoboRumble](https://robowiki.net/wiki/RoboRumble/Contributing_to_RoboRumble)). The server in use is LiteRumble, "designed to run on the free tier of the Google App Engine" ([RoboWiki, LiteRumble](https://robowiki.net/wiki/LiteRumble)).

From LiteRumble's source, read directly ([`UploadedResults.py`](https://github.com/jkflying/literumble/blob/master/UploadedResults.py) and [`structures.py`](https://github.com/jkflying/literumble/blob/master/structures.py), last changed 2026-12-29):

- A result is accepted if it names an allowed version of the client (`allowed_clients = ["1.12.0", "1.13.0"]`), carries a time within the last 24 hours, has no unsafe characters, and the queue is not full. Otherwise the reply is, for example, "OK. CLIENT NOT SUPPORTED."
- The client's version, the uploader's name and the scores are all fields the client sends. No password, key or signature was found in the upload handler. The name is one the volunteer types into a settings file.
- The server does not compute any battle. It averages each new result into the scores for that pair of robots, and discards exact duplicates ([`HandleQueuedResults.py`](https://github.com/jkflying/literumble/blob/master/HandleQueuedResults.py)).
- Uploads are limited by address: "it is rate limiting by IP" (Skilgannon, 19 August 2026, [Talk:LiteRumble](https://robowiki.net/wiki/Talk:LiteRumble)).

What went wrong, from the wiki's discussion pages. Every case found was an honest mistake:

- **A slowed client spoiled scores for three days.** "Results uploaded by FnH from 26 December until 28 December 14:23 UTC are affected", after a fault left the client "upload[ing] distorted scores". One robot "scored 4.0 ± 0.45 points lower there than in other people's clients" (FnH, 28 December 2026, Talk:LiteRumble).
- **A faulty version of Robocode spoiled a whole ranking.** "Robocode version 1.9.3.8 through 1.9.4.1 had entirely broken getTeammates/isTeammate" (Rednaxela, 13 June 2021). The maintainer's answer: "I will wipe the Team / TwinDuel, unfortunately they aren't stored by upload version" (Skilgannon, same day).
- **A faulty version was accepted and then withdrawn.** "1.9.3.4 has -cp option set to wrong value, causing codesize not to work" (Xor, 18 January 2019). "I've rolled back" (Skilgannon, same day).
- **A bug uploaded unfinished battles.** A bug in Robocode 1.10.1 "can lead to battles being uploaded without all the rounds being run" (Skilgannon, 17 May 2026).
- **A test went to the real server.** "While testing a custom client I screwed up while uploading results to LiteRumble" (MN, 31 May 2013). The maintainer "quickly scripted something to remove them".
- **An earlier server was written because of this.** Its author was "getting frustrated with the weird results appearing on the regular server", where "a single misconfiguration will corrupt everyone's results". Its design goals included the "ability to 'roll back' bad data, based on user id, ip address, timestamp or client version" ([Darkcanuck/RRServer](https://robowiki.net/wiki/Darkcanuck/RRServer)).

No case of a deliberately false upload was found in what was read. Reasoning: RoboRumble cannot compare two computations exactly, because a battle there depends on the speed and load of the machine, as the FnH case shows. Its defences are therefore the allowed versions, averaging over many battles, and a maintainer who removes bad results by hand. Compile & Conquer could compare exactly. Robots in RoboRumble are also published files that every client downloads, so keeping a program secret is not attempted.

### CodeCombat's ladder: players' browsers compute other players' battles

CodeCombat is a programming game in the browser. Its ladder's simulations are "distributed, run by players themselves if they so choose" (Scott Erickson, [CodeCombat blog](https://blog.codecombat.com/introducing-competitive-multiplayer-programming), 17 March 2014). This is the nearest thing found to the design in question.

From its source, read directly:

- The browser asks the server for two players' entries, computes the battle in a worker and sends the ranks back ([`Simulator.coffee`](https://github.com/codecombat/codecombat/blob/master/app/lib/simulator/Simulator.coffee): it fetches from `/queue/scoring/getTwoGames` and sends to `/queue/scoring/recordTwoGames`).
- **The computing browser is sent both players' code.** `generateSpellsObject` in that file unpacks each entry's `submittedCode`.
- **The server checked the client's version and nothing else that was found.** The server's code left the public repository on 2018-07-27. In its last public form ([`recordTwoGames.coffee`](https://github.com/codecombat/codecombat/blob/c3e5416166df10cd5c985d6b3d8db2a25e0e5cc0/server/queues/scoring/recordTwoGames.coffee), 2016), it refused an "Old simulator version" and then updated both players' scores from the ranks in the request. No check of the result was found in that file or in `scoringUtils.coffee` beside it. What the server does today cannot be seen.

When results mattered, CodeCombat did not use the players' browsers:

- For its 2014 tournament, "the final ranking was performed with a 673-core computer cluster, which simulated 153,439 games in under one hour for just $5.74" (Nick Winter, [CodeCombat blog](https://blog.codecombat.com/a-31-trillion-390-billion-statement-programming-war-between-545-wizards), 13 June 2014). The post does not say why.
- A public repository describes itself as "a version of the set of scripts that we use to verify CodeCombat tournaments", which "managed to correctly simulate over 150,000 CodeCombat games in less than 45 minutes" ([coco-verify](https://github.com/schmatz/coco-verify)). It does not say what the results were checked against.

### Fishtest: volunteers' computers play chess games, and statistics catch the bad ones

Fishtest tests changes to the Stockfish chess engine. A volunteer's computer "will then play some chess games in the background to help the developers" ([Fishtest FAQ](https://github.com/official-stockfish/fishtest/wiki/Fishtest-FAQ)).

From its source, read directly (`master`, last changed 2026-12-30):

- **A worker signs in** with a username and password on every request ([`api.py`](https://github.com/official-stockfish/fishtest/blob/master/server/fishtest/api.py), `validate_username_password`).
- **A worker checks that it built the same engine.** It runs a fixed test and compares the count with the one the test's author gave: "Wrong bench in …, user expected: … but worker got: …" ([`games.py`](https://github.com/official-stockfish/fishtest/blob/master/worker/games.py), `verify_signature`). This is the same idea as a fingerprint of a known battle.
- **A worker reports whether its own files were changed** (`"modified": not unmodified` in [`worker.py`](https://github.com/official-stockfish/fishtest/blob/master/worker/worker.py)). Reasoning: a worker that was changed on purpose could report otherwise.
- **The server can block a worker** ("This worker has been blocked!" in [`rundb.py`](https://github.com/official-stockfish/fishtest/blob/master/server/fishtest/rundb.py)).
- **After a test, the server can throw out a worker's games.** `purge_run` marks a worker's games bad if it had more than 3 crashes, or lost more than 10% of over 20 games on time, or its results stand too far from everyone else's by a statistical test. It then works the result out again without them.

The FAQ explains the last: "for each worker, a 'residual' is shown on the overview page of every test. It is a measure of how far the worker deviates from the average." A large one "may be some cause for concern".

Reasoning: chess games played on different machines are not the same games, so Fishtest cannot compare exactly. It accepts that some bad results get through and relies on there being a great many games. A battle against friends is a single result with nothing to average it into.

### BOINC: compute twice and compare, then trust by record

BOINC is the software behind volunteer computing projects such as SETI@home. Its documentation states the problem and the standard answers.

- **Why not to believe one computer.** "Some hosts have consistent or sporadic hardware problems", and "some volunteers may maliciously return wrong results; they may even reverse-engineer your application" ([Job replication](https://github.com/BOINC/boinc/wiki/Job-replication)). ("Host" there means a volunteer's computer.)
- **Compute twice.** "Each job gets done on at least 2 different hosts, and a result is considered valid if 2 hosts return results that agree" (same page).
- **The cost.** With that, "at least 50% of total CPU time is spent checking result validity" ([Adaptive replication](https://github.com/BOINC/boinc/wiki/Adaptive-Replication)).
- **Trust by record.** A computer with fewer than 10 valid results in a row is always checked. After that it is trusted "randomly with probability 1 - 1/CV", where CV is its run of valid results, and one invalid result sets the run back to zero. The aim is checks that cost "perhaps only 5% or 10% of total CPU time" (same page).
- **Sameness is their hard part.** Because "two different results may be equally correct" when arithmetic differs between computers, projects either compare loosely or send a job only to computers of the same kind, so that they can "use strict equality to compare replicated results" ([Homogeneous redundancy](https://github.com/BOINC/boinc/wiki/Homogeneous-Redundancy)).

Reasoning: the engine's own trigonometry ([ADR 0002](../adr/0002-the-engine-does-its-own-trigonometry.md)) already gives Compile & Conquer what BOINC projects work hardest for. Strict equality across every kind of computer is what makes "compute twice and compare" simple here.

### Lockstep games: every computer computes, and differences are detected

In a lockstep game every player's computer computes the whole game from the same commands, and only the commands are sent.

- **Age of Empires.** The plan was to "run the exact same simulation on each machine, passing each an identical set of commands". Parts of the state were check-summed, and "any simulation that ran differently was tagged as 'out of sync' and the game stopped". The authors found that "it was extremely difficult to hack a client (or client communication stream) and cheat". They also found sameness hard to keep: "very subtle differences would multiply over time", and "there was always one more thing that slipped just under the radar" ([Bettner and Terrano, "1500 Archers on a 28.8"](https://www.gamedeveloper.com/programming/1500-archers-on-a-28-8-network-programming-in-age-of-empires-and-beyond), 2001).
- **OpenTTD.** The server sends "some checksums every now and then", and a client that differs "disconnects with a Desync error". The causes listed are bugs in the game itself, such as "the gamestate does not behave deterministic". Detection can come late: "There was once a desync which was only noticed by the checksum after 20 game years" ([OpenTTD, desync.md](https://github.com/OpenTTD/OpenTTD/blob/master/docs/desync.md)).
- **Photon Quantum.** A cheating player "will not affect other players", because each computes for itself. For a result the game's maker can trust, its documentation lists players each reporting their result, all players reporting through the game server at once, computing the battle again from the recorded input ("the session can be resimulated using the captured input stream"), and computing it on the server, which it calls "the most secure". It advises against its own checksum comparison in a live game, because it "stops the simulation for every client in the game session immediately" ([Cheat protection](https://doc.photonengine.com/quantum/current/manual/cheat-protection)). A replay there needs "an application build with the same version of game and Quantum libraries" ([Replay](https://doc.photonengine.com/quantum/current/manual/replay)).
- **Trackmania's records.** Players "submit a Replay file of their record", which holds their inputs, and the game's check "replays inputs of a player from start to finish". Cheats passed that check for years, because the inputs were made with the game slowed down and the check "does not detect slowing down the game" ([donadigo and Wirtual, "TMX Replay Investigation"](https://donadigo.com/tmx1)). No statement from the game's maker on how it checks records was found.

Reasoning, on what these say for Compile & Conquer:

- Computing again catches a recording that does not follow from its inputs. It does not catch inputs that were unfairly chosen. Trackmania's inputs were a person's steering. Here they are the entries and the seed, which is why the server has to fix them.
- A battle here has no commands from players once it starts, so it is simpler than any lockstep game. There is nothing to keep in step tick by tick. Two computations are compared once, at the end.
- Every one of these games found that sameness breaks by accident from time to time. A check that marks a player as dishonest needs a second look before anything is done about it.

### Programs that stay with their players

Two programming games keep each program on its player's own computer, with the server running the rules.

- **Robocode Tank Royale.** "Each bot is running in a process somewhere else besides the server", which "could also be running within a browser session, a cloud server, or another user's machine or device". The server is "used for running games and enforcing the rules". Each turn has a time allowed, and a bot that is late gets "a skipped turn" ([Tank Royale](https://robocode.dev/articles/tank-royale.html)).
- **Battlesnake.** "Developers build a web server that receives and responds to HTTP requests", and the game "is played by responding to simple webhooks sent to your server by the game engine". The time allowed for an answer is 500 ms "in most games", and after a late one the engine repeats the previous move ([Battlesnake API](https://docs.battlesnake.com/api/introduction)).

Reasoning: both keep programs secret, and both pay for it with a limit measured in time. A result then depends on each player's computer and connection, so the same battle cannot be computed twice. Every player's computer must also be reachable for the whole battle.

### Also read

- **Lichess's fishnet** hands chess analysis to volunteers' computers. Each needs a personal key, which "allows us to trace provided analysis back to your Lichess account". Its README does not say whether results are checked ([fishnet](https://github.com/lichess-org/fishnet/blob/master/README.md)).
- **Games whose servers compute**, such as Screeps, belong to [#206](https://github.com/whereareyoumurphy/CompileAndConquer/issues/206) and were not looked at here.

## What the server is left doing

Reasoning, from the ticket and from [#205](https://github.com/whereareyoumurphy/CompileAndConquer/issues/205)'s measurements. If a player's browser computes and the server never does, the server:

- keeps accounts, robots and their versions, and battles with their entries, as before
- locks entries, chooses the seed, and sends the programs to the computing player's browser
- takes in the recording, checks its shape and size, and stores it
- serves the recording to the other players, with whatever private parts they may see

It no longer loads QuickJS, runs a program, or needs workers. What that changes:

- **The danger of strangers' programs leaves the server.** No program runs there, so no escape from the sandbox can reach other players' data. [#212](https://github.com/whereareyoumurphy/CompileAndConquer/issues/212) falls away, as [#221](https://github.com/whereareyoumurphy/CompileAndConquer/issues/221) says. Any check computed by the server brings it back, in full if the check runs inside the server, though a check that runs apart from the database is easier to fence in than a battle a player is waiting for.
- **The danger moves to the computing player's browser.** Strangers' programs run there, in the sandbox, as imported robots do today. Two known gaps then land on that player: a program can take about 2 GB of memory before it is shut down (ADR 0001), and a program that uses its whole budget makes a battle take far longer. An escape from the sandbox, if one were found, would reach that player's signed-in page, not the database.
- **Memory and processor.** Computing a battle took about 200 MB in Node, and a battle of eight robots that overrun could take minutes ([#205](https://github.com/whereareyoumurphy/CompileAndConquer/issues/205)). Node itself took 67 MB. Without battles, the smallest instances priced in that research, such as 256 MB on Fly.io, are no longer ruled out by memory. Whether the rest of the server fits in them was not measured.
- **Cloudflare Workers.** #205 found it "the one option where a battle may not fit", through its 128 MB and its processor limits. Those two objections go. Its being "not Node" and the hardest to leave stay.
- **Bills by use.** #205's estimate of $20 to $90 a month at a few thousand players was for battles' processor time. That part goes. Storage and requests remain.
- **Uploads replace downloads.** A recording was 8.6 MB as JSON and 0.45 MB compressed, and the longest measured was 7 MB ([#205](https://github.com/whereareyoumurphy/CompileAndConquer/issues/205)). The computing player's browser now sends that to the server, so the host's limit on the size of a request matters, as well as the limits #205 found on replies and on database rows. Reading 8.6 MB of JSON to check its shape also holds up a Node server for a moment. Neither was measured.
- **The server cannot trust the upload's size or shape.** The browser's own reader refuses a recording that unpacks to more than 200 MB (`apps/web/src/recordingFile.ts`). The server would need limits of its own, far lower.
- **While unpublished, nothing changes.** The server runs on the owner's computer and every player is the owner ([map](https://github.com/whereareyoumurphy/CompileAndConquer/issues/203)). There are no strangers' programs until the game is published.

A smaller variant is possible. Reasoning: because a recording follows from its inputs, the server could keep only the inputs, the result and the fingerprint, and each browser could compute the frames when its player watches. That saves the storage that fills the database. It requires every watcher to be sent every program, and it runs against ADR 0001, which says a recording "must be watchable without re-running the programs", because a later QuickJS may count work differently.

## What it asks of the player who computes

- **Being there.** The battle is computed when that player has the game open after entries close, not before. With the server computing, it can be computed the moment the last entry arrives. Reasoning: how long the others wait is set by one person's habits.
- **Time.** An ordinary eight-robot battle took about a second on a desktop. Eight robots that overrun every tick took 17 to 20 seconds for about a minute of battle, which scaled up is one to three minutes for a ten-minute battle ([#205](https://github.com/whereareyoumurphy/CompileAndConquer/issues/205)). The player cannot know in advance which kind they have been sent.
- **Staying connected.** The computation needs no connection once the programs have arrived. Saving needs one, for an upload of about 0.4 MB and sometimes several.
- **A closed tab partway through.** The worker ends with the page and nothing is kept (`computeBattle.ts`). Nothing is lost for good if the server holds the inputs: "the same programs, arena and seed give the same battle, so one that was lost can be computed again, if the setup and seed were saved" ([phone research](https://github.com/whereareyoumurphy/CompileAndConquer/blob/research/phone-browsers/docs/research/phone-browsers.md)). Reasoning: it also means the battle need not belong to one player. Whichever entered player opens it first could compute it, and the server keeps the first recording it is sent.
- **On a phone.** The map lets a player enter a robot and watch on a phone. From the phone research: an iPhone suspends the page "shortly after" the screen locks or the player changes app, and Chrome on Android freezes a background page and its workers after about a minute. No memory limit is published for either, and the system may end the page. "Phone times are unknown": how long a battle takes to compute on a phone has never been measured. The phone layout already computes Playground battles in the phone's browser, with sample robots and the player's own. A battle against friends adds programs written by others, which may work much harder.
- **Other people's programs on the player's device.** A program that takes 2 GB, or that makes the battle take minutes, now spends the computing player's memory and battery and not the server's. Reasoning: an entrant could use that on purpose, so that one player's browser never finishes the battle.

## What it makes harder later

The map says not to foreclose leagues, cups, the public armoury and the hall of fame.

- **Results that matter.** Reasoning: among friends, a false result has little to gain. In a league or a cup there is something to win, the players are strangers, and players may agree among themselves. A result believed on one player's word, or on the word of the players in the battle, is not fit for that. RoboRumble and CodeCombat both show players' computers feeding a ranking, and both show what it took: RoboRumble a maintainer removing bad results by hand, CodeCombat its own cluster for the tournament.
- **Battles while nobody is there.** A league round at a set time, or a cup that moves on overnight, needs a computer that is always there. That is the server, or the browsers of other players who happen to have the game open, as in CodeCombat's ladder. The second needs enough players online, and sends them programs that are not theirs.
- **Players who are not in the battle.** In a league, a battle between two players could be computed by a third with no stake in it. That removes the motive to alter it, and spreads programs further.
- **Secrecy, once given up, stays given up.** Reasoning: if version three sends programs to the computing player, players will have each other's programs from then on. A later league cannot make those secret again.
- **The public armoury** is unaffected. Published robots are public in any design.
- **Changing later.** Reasoning: the engine is one package that runs the same in the browser and in Node, and a battle is fixed by inputs the server holds. If the server fixes the inputs from the start, moving the computation from a browser to the server later changes where `runBattle` is called and little else. What is saved stays the same. Moving the other way is as easy. What cannot be changed later is who has already been sent whose program.

## The middle ways

Each is described with what it costs. None was built or tried.

1. **A player's browser computes and is believed.** The simplest server. Every entered program goes to one player. Fit for friends who trust each other, and for the unpublished game, where every player is the owner. Not fit for results that matter.
2. **A player's browser computes, and the other players' browsers check when they watch.** The server still runs no program. Every player ends up with every program. Each player waits for a computation on their own device, phones included. A disagreement needs a third computation to say who is right, and players who agree can still save anything.
3. **A player's browser computes, and the server computes again when a result is disputed.** The player sees the battle at once and the server's computation is rare. The server still needs the barriers and limits of [#212](https://github.com/whereareyoumurphy/CompileAndConquer/issues/212), though for a job that can wait in a queue, run one at a time, and run apart from the part that answers players. A dispute needs a player who suspects something, and a player shown only part of a recording has little to go on.
4. **A player's browser computes, and the server checks some battles by chance.** As the last, with the server choosing what to check, and checking a player more after a failure, as BOINC does. Costs more computing than checking on dispute and less than every battle. Needs a rule for what a failed check costs a player, and care that a failure was not the game's own fault.
5. **The server computes, and the browser computes as well so that nobody waits.** The server's recording is the one that counts. Nothing is saved on the server, and programs still go to a browser.
6. **The server computes only the battles that matter.** Battles against friends are computed by a browser and believed. League and cup battles, when they exist, are computed by the server. Version three's server stays small, and #212's questions are put off until leagues, not avoided. Programs entered against friends are seen by a friend. Two ways of computing must then be kept working.
7. **The owner's computer checks.** Reasoning: while the game is small, disputed battles could be computed again on a computer that is not the public server, such as the owner's. No strangers' program ever runs on the server. It does not scale, and it depends on the owner.
8. **Players outside the battle compute it.** As RoboRumble and CodeCombat's ladder do. No entered player can alter their own result. It needs other players online, sends programs to people who were not even invited, and makes no sense for a battle among friends. It is a way leagues could avoid the server later.
9. **Each browser runs only its own program.** One place runs the rules, and every tick each player's browser is sent its robot's readings and answers with its actions. No program leaves its author. The costs are the largest of any: every player must be there for the whole battle; a three-minute battle is 4,320 ticks and a ten-minute one 14,400, each a trip across the network; the budget cannot be enforced on someone else's computer, so a limit in time replaces it; the battle can never be computed again, so nothing can check it; and a player could answer with anything at all. It is a different engine from the one ADR 0001 describes.

## Trade-offs

These are the facts arranged by what matters most. They are not a choice.

- **If no player should ever see another's program,** only the server computing, or each browser running its own program, does that. The second gives up the engine's sameness and needs everyone present.
- **If the server should be as simple and as safe as possible,** a browser computes and the server never does. Programs go to one player, and results are claims.
- **If a battle against friends needs no more trust than friends have,** believing the computing player is enough. RoboRumble has ranked robots on uploaded results since at least 2009. Its recorded mistakes came from wrong versions and slowed machines. Reasoning: the server can check a version, and a slow machine cannot change a result here.
- **If results must be beyond argument,** something other than the players in the battle has to compute it: the server, or a player with no stake.
- **If battles should run while nobody is there,** the server computes them.
- **If the choice should be easy to change,** have the server lock the entries and choose the seed whichever way is chosen. Then who calls `runBattle` can change later. Who has seen whose program cannot.
- **If phones matter,** the computing player being on a phone is the least tested path in any of this.
- **Whatever is chosen,** a fingerprint is only evidence when it comes from a second computation, and a second computation is only evidence when the server fixed the inputs first.

## What this adds to other tickets

- **[#221](https://github.com/whereareyoumurphy/CompileAndConquer/issues/221), who computes:** the choice is less between two ways than among the nine above. Locking entries and having the server choose the seed is needed in all of them but the first column of the table, and harmless there.
- **[#212](https://github.com/whereareyoumurphy/CompileAndConquer/issues/212), how programs run on the server:** it falls away only if the server never computes. A check on dispute or by chance keeps it, as a queued job and not a request.
- **[#213](https://github.com/whereareyoumurphy/CompileAndConquer/issues/213), the host:** without battles on the server, memory and processor stop deciding the host, and the limit on the size of an upload starts to matter.
- **[#210](https://github.com/whereareyoumurphy/CompileAndConquer/issues/210), what players see of each other:** if a browser computes, "a program is never shown to anyone but its author" cannot be promised, only "never shown on screen".
- **[#208](https://github.com/whereareyoumurphy/CompileAndConquer/issues/208), how a battle goes:** someone must have the game open for the battle to be computed. Entries have to close before programs are sent. Whether the computing player is the creator, or whoever opens the battle first, is open.
- **[#215](https://github.com/whereareyoumurphy/CompileAndConquer/issues/215), what is saved:** a recording's header would need the version of Sucrase and of the game for any later check. Keeping the entered programs and the seed, as well as the recording, is what lets a battle be checked at all. They are personal content like the rest.

## Not verified

- **Nothing was built, run or measured for this ticket.** Every timing and size is from [#205](https://github.com/whereareyoumurphy/CompileAndConquer/issues/205) or the phone research.
- **[#206](https://github.com/whereareyoumurphy/CompileAndConquer/issues/206) was still open.** What it finds about escapes from QuickJS and WebAssembly, and about barriers on a server, may change how costly a check by the server is.
- **That an altered recording is accepted** was read from `readRecording` and its comment, not tried.
- **How long a battle takes to compute on a phone,** and whether a heavy one fits in a phone's memory. Never measured.
- **Sameness on a real phone, and in Safari.** Only Playwright's WebKit on Linux has been compared with Node.
- **Quotations from web pages** came through a tool that reads the page and reports passages. They were not each checked by eye. RoboWiki's discussion page is long and was read in three parts; a case of deliberate false uploads may have been missed.
- **Whether a Robocode battle can be computed twice with the same result.** The FnH case shows scores moving with a machine's load, but no page stating it either way was read.
- **LiteRumble's whole source.** Three files were read. A check elsewhere, or in Google's settings for the service, would not have been seen.
- **What CodeCombat's server does today.** Its code has been private since 2018. Why the 2014 tournament was ranked on a cluster was not stated.
- **Whether Fishtest asks a person to approve a new account.** The pages read did not say.
- **How Trackmania's maker checks records.** Only the investigators' own report was read.
- **Battlesnake, Tank Royale and fishnet** were each read on one page.
- **Each host's limit on the size of a request.** #205 recorded limits on replies and on database rows; limits on uploads were not looked up for every host.
- **How much memory and processor the server needs without battles.** Reasoned from #205's figures for Node alone, not measured.
- **What UK law makes of sending one player's program to another.** Not looked at. [#207](https://github.com/whereareyoumurphy/CompileAndConquer/issues/207) treats what one player made and another can see as that player's content.
- **Clash of Clans, StarCraft and other commercial games** that are often said to compute battles again on a server. No account by their makers was found in the time given, so they are left out.

## Sources

All read on 2027-01-02.

This repository, at `be08dcb`:

- `packages/engine/src/battle.ts`, `recordingFile.ts`, `sandbox.ts`
- `apps/web/src/computeBattle.ts`, `battleService.ts`, `battleEntries.ts`, `useBattle.ts`, `recordingFile.ts`, `determinism.browser.test.ts`
- `scripts/fingerprints.ts`, `.github/workflows/checks.yml`, `.github/workflows/nightly.yml`, `README.md`
- `docs/adr/0001` to `0003`, `GLOSSARY.md`
- Issues [#1](https://github.com/whereareyoumurphy/CompileAndConquer/issues/1), [#203](https://github.com/whereareyoumurphy/CompileAndConquer/issues/203), [#205](https://github.com/whereareyoumurphy/CompileAndConquer/issues/205), [#206](https://github.com/whereareyoumurphy/CompileAndConquer/issues/206), [#221](https://github.com/whereareyoumurphy/CompileAndConquer/issues/221)
- Branches `research/hosting-with-a-server`, `research/sandboxing-player-programs`, `research/phone-browsers`

Robocode:

- RoboWiki: [RoboRumble](https://robowiki.net/wiki/RoboRumble), [Contributing to RoboRumble](https://robowiki.net/wiki/RoboRumble/Contributing_to_RoboRumble), [LiteRumble](https://robowiki.net/wiki/LiteRumble), [Talk:LiteRumble](https://robowiki.net/wiki/Talk:LiteRumble), [Darkcanuck/RRServer](https://robowiki.net/wiki/Darkcanuck/RRServer)
- LiteRumble source: [`UploadedResults.py`](https://github.com/jkflying/literumble/blob/master/UploadedResults.py), [`HandleQueuedResults.py`](https://github.com/jkflying/literumble/blob/master/HandleQueuedResults.py), [`structures.py`](https://github.com/jkflying/literumble/blob/master/structures.py)
- [Robocode Tank Royale](https://robocode.dev/articles/tank-royale.html)

CodeCombat:

- Blog: [Introducing Competitive Multiplayer Programming](https://blog.codecombat.com/introducing-competitive-multiplayer-programming), [A $31 Trillion, 390 Billion Statement Programming War Between 545 Wizards](https://blog.codecombat.com/a-31-trillion-390-billion-statement-programming-war-between-545-wizards)
- Source: [`Simulator.coffee`](https://github.com/codecombat/codecombat/blob/master/app/lib/simulator/Simulator.coffee), [`recordTwoGames.coffee`](https://github.com/codecombat/codecombat/blob/c3e5416166df10cd5c985d6b3d8db2a25e0e5cc0/server/queues/scoring/recordTwoGames.coffee) and [`scoringUtils.coffee`](https://github.com/codecombat/codecombat/blob/c3e5416166df10cd5c985d6b3d8db2a25e0e5cc0/server/queues/scoring/scoringUtils.coffee) as of 2016, [coco-verify](https://github.com/schmatz/coco-verify)

Fishtest and fishnet:

- [Fishtest FAQ](https://github.com/official-stockfish/fishtest/wiki/Fishtest-FAQ), [Running the worker](https://github.com/official-stockfish/fishtest/wiki/Running-the-worker)
- Source: [`api.py`](https://github.com/official-stockfish/fishtest/blob/master/server/fishtest/api.py), [`rundb.py`](https://github.com/official-stockfish/fishtest/blob/master/server/fishtest/rundb.py), [`util.py`](https://github.com/official-stockfish/fishtest/blob/master/server/fishtest/util.py), [`worker.py`](https://github.com/official-stockfish/fishtest/blob/master/worker/worker.py), [`games.py`](https://github.com/official-stockfish/fishtest/blob/master/worker/games.py)
- [fishnet README](https://github.com/lichess-org/fishnet/blob/master/README.md)

BOINC:

- [Job replication](https://github.com/BOINC/boinc/wiki/Job-replication), [Adaptive replication](https://github.com/BOINC/boinc/wiki/Adaptive-Replication), [Homogeneous redundancy](https://github.com/BOINC/boinc/wiki/Homogeneous-Redundancy)

Lockstep games and replays:

- Bettner and Terrano, ["1500 Archers on a 28.8: Network Programming in Age of Empires and Beyond"](https://www.gamedeveloper.com/programming/1500-archers-on-a-28-8-network-programming-in-age-of-empires-and-beyond), 2001
- [OpenTTD, desync.md](https://github.com/OpenTTD/OpenTTD/blob/master/docs/desync.md)
- Photon Quantum: [Cheat protection](https://doc.photonengine.com/quantum/current/manual/cheat-protection), [Replay](https://doc.photonengine.com/quantum/current/manual/replay)
- donadigo and Wirtual, ["TMX Replay Investigation"](https://donadigo.com/tmx1)

Other:

- [Battlesnake API](https://docs.battlesnake.com/api/introduction)
