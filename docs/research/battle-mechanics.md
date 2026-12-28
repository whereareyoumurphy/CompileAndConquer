# How other games handle energy, shields, mines and pickups

Research for [issue #56](https://github.com/whereareyoumurphy/BattleBots/issues/56), part of the map in [issue #53](https://github.com/whereareyoumurphy/BattleBots/issues/53).

**Question.** How do comparable games design energy, fuel, shields, mines, replenishments, ramming and wrecks, and what goes wrong with them?

**Scope and method.** Robot-programming games came first: RoboWar, AT-Robots 2, Robot Battle, Robocode and Tank Royale, Grobots and Gladiabots. Other arena games were read only where they teach something extra. Sources are manuals, source code, change logs and designers' own notes. Community sources and my own inferences are marked. This builds on `docs/research/prior-art-robot-games.md` (branch `research/prior-art-robot-games`) and does not repeat it. It reports trade-offs, not a choice.

## Summary

- **One shared resource is the common pattern in robot-programming games**, but it takes three different forms: a pool that refills by itself (RoboWar), a pool that is also health (Robocode, Robot Battle), and heat that builds up instead of running down (AT-Robots). The form decides which stalemates appear.
- **None of the robot-programming games read here has a shield that is aimed.** Theirs cover the whole robot. What limits them is cost: energy, trapped heat, or losing the ability to fire.
- **Shields are the mechanic most often weakened later.** AT-Robots cut its shield "to restore game balance". Grobots calls its own "mostly obsolete". Overwatch cut three barriers in one patch.
- **Mines are either visible to the radar, or not detectable at all.** Robot Battle reports them in a scan. The RoboWar and AT-Robots manuals describe no way to sense them. Limits on number, cost, arming delay and lifetime do the balancing.
- **Fixed pickups with fixed timers give a place worth holding.** Random placement removes that, but adds luck. No source measured how much camping either causes.
- **Ramming usually hurts both robots.** Robocode raised ramming damage and gave it extra score, yet pure rammers still rank low.
- **Lasting wrecks that block the way are rare.** None was found in a robot-programming game.
- **Every shared-resource game needs an answer to "nobody is fighting".** Robocode's is the best documented: energy drains from everyone when too little has been lost for too long. Its first version was beaten by firing the smallest possible shot.

| Game | Resource | Shield | Mines | Pickups | Robot collision |
| --- | --- | --- | --- | --- | --- |
| RoboWar | Energy, refills 2 per chronon | Whole robot, bought with energy, decays | Bought with energy, arm after 5 chronons | None described | 1 damage per chronon to both |
| AT-Robots 2 | Heat, plus a fixed number of mines | Whole robot, stops cooling | 2 to 24 per battle | None described | 1 damage at high speed |
| Robot Battle | Energy is also health | None | In the arena, about -20 | "Cookies", +20 | 1 energy from each |
| Robocode, Tank Royale | Energy is also health; hits pay it back | None | None | None | 0.6 to each |
| Grobots | Energy from sunlight, food and theft | Whole robot, blocks firing | None described | Food, including dead robots | Harmless |
| Gladiabots | None described | Whole robot, refills when not hit | None described | Health packs, damage-reducing spots | Not documented |

## One shared resource or several

### Energy that refills

In RoboWar, moving, shielding and firing all draw on one pool that refills by 2 per chronon ([hardware][rw2], [registers][rw5]). Two rules stop careless spending:

- A shot may cost more than the robot has. Its energy then goes negative, and it cannot move or run its program until it recovers. The manual calls it "a sitting duck".
- Dropping below -200 destroys the robot ([tutorial][rw3]).

Players could tick "No Negative Energy" to avoid the freeze, at the price of shots that sometimes fail ([hardware][rw2]).

**Trade-off.** A refilling pool never runs dry, so a robot can always act again. For the same reason, energy alone never ends a battle.

### Energy that is also health

In Robocode, firing costs energy equal to the shot's power, and a hit pays back three times that power ([Tank Royale physics][tr-physics]). A robot that spends its last energy on a shot is disabled unless that shot hits. Robot Battle is similar: a missile costs 1 to 7 energy, which comes out of the same store that keeps the robot alive ([language help][rb-create], [damage summary][rb-win]).

**What it teaches.**

- Missing hurts and accuracy pays, so every shot is a decision.
- Leads grow. The Book of Robocode, a community-based guide, says a robot that hits often gains an advantage while one that misses falls behind ([energy as a resource][book]).
- **Showing energy leaks information.** Robocode scans reveal energy. Bullets are invisible, so players infer each shot, and its power, from the drop in the enemy's energy ([RoboWiki, community][drop]). A whole style of dodging rests on this.
- **It can be starved.** "Bullet shielding" robots shoot down incoming bullets with 0.1-power shots. The enemy spends far more, runs out, and then dies to the inactivity rule ([RoboWiki, community][shielding]).

### Heat

AT-Robots has unlimited ammunition, and limits firing with heat ([manual][atr]). A shot adds 20 heat, and 1 is lost per cycle by default. Rising heat slows the robot from 80, damages it from 300, shuts it down at 400 and destroys it at 500. "Overburn" gives more speed and damage for more heat and worse cooling.

**Trade-off.** Heat punishes bursts, not long battles. It has a gentle first stage (slower) before the harsh one (shutdown). It also says nothing about running out, so it does not force a battle to end.

### Separate resources

AT-Robots pairs heat with a counted stock of mines, so it is a mild mix. SubSpace also uses both: a mine costs energy, and there is a cap on how many a ship may have out ([ship settings][ss-ship]).

XPilot goes furthest. **Fuel** is one tank that pays for shots, mines, shields and absorbing hits, while mines, missiles and armour are separate counted items ([constants][xp-const], [options][xp-opt]). Fuel also has weight, so a full tank makes the ship heavier. When it runs out the shield drops ([collision code][xp-col]).

| | One shared resource | Several separate resources |
| --- | --- | --- |
| Program | One reading to check | One check per resource |
| Decisions | Each action competes with every other | Each stock is rationed alone |
| Balance | One price change affects everything | Each can be tuned alone |
| Failure | One empty pool stops everything | A robot can be stuck in one way (unable to move) and fine in others |
| Pickups | One kind suits everyone | Kinds can matter differently to each robot |

The table is my inference from the games above, not something a source states.

**For Battle Arena.** Ammunition is already a separate, non-refilling resource: 100 gun rounds and 8 missiles. Any energy or fuel added beside it makes a mixed system unless ammunition changes too.

## Shields

### How they are aimed

- **Not aimed.** RoboWar, AT-Robots, Grobots, Gladiabots and XPilot shields cover the whole robot. A program decides only *when*, and sometimes *how much*.
- **Aimed.** Starsector has two kinds. Front shields are fixed to the nose and open twice as fast. Omni shields turn slowly towards where the player points ([wiki, community][star]). Players there report that lowering and raising a shield again is often quicker than turning it.

An aimed shield adds a facing decision and a way to be beaten from the side. Its cost is more for a program to control. No robot-programming example was found to show how well players cope with that.

### How they are paid for

| Game | Price | Effect of a raised shield |
| --- | --- | --- |
| RoboWar | 1 energy per point | Each point absorbs 1 damage. Loses 0.5 per chronon, or 2 above the robot's rated maximum. Unused points can be turned back into energy. |
| AT-Robots | 3 to 5 of 12 build points, then heat | Lets through between a third and two thirds of damage. The robot cannot cool at all. |
| Grobots | Constant power while on | Reduces damage, never blocks it all. The robot cannot fire. Slow to raise and lower. |
| XPilot | Fuel while on, and more fuel per hit | The ship cannot fire, and by default cannot lay mines or collect items. |
| Gladiabots | Nothing | Takes damage before health. Refills in 3 seconds once the robot has gone 3 seconds without damage. |
| Starsector | Upkeep, plus "flux" for each hit | Too much flux overloads the ship. |

Sources: [RoboWar registers][rw5]; [AT-Robots manual][atr]; Grobots [hardware][gro-hw] and [notes for RoboWar users][gro-rw]; XPilot [firing code][xp-shot], [collision code][xp-col] and [options][xp-opt]; Gladiabots [basics][gl-basics] and [classes][gl-classes]; [Starsector wiki][star].

### How they are beaten

- **A special weapon.** RoboWar's hellbore sets a shield to zero and does no other damage. In Starsector, kinetic weapons do double damage to shields and explosive ones do half.
- **Leaking.** AT-Robots and Grobots shields always let some damage through, so steady fire still wins.
- **Waiting.** Decay, heat and fuel all punish a shield raised too early.
- **Keeping up the pressure.** Gladiabots shields refill only after a pause. Its community strategy page says to retreat while being attacked and to focus fire on enemies whose shield is low ([strategies][gl-strat]).

### What went wrong

- **AT-Robots** (2.07): "Shield has been severely castrated to restore game balance. This is supposed to be more of a sharp-shooting game, so the shield had to be weakened." An old mode, in which shields took no damage or heat, survives only as an option ([manual][atr]).
- **Grobots** lists its shield as "mostly obsolete" ([hardware][gro-hw]), and says it is "more useful for survival than combat" ([notes][gro-rw]). So a shield can also be made too weak to matter.
- **RoboWar** went the other way and halved shield decay from 1 to 0.5 per chronon ([registers][rw5]).
- **Overwatch** cut Orisa's barrier from 900 to 600, Sigma's from 1500 to 900 and Reinhardt's from 2000 to 1600 in December 2019. The stated aim was to reduce the time players spend damaging barriers ([patch notes][ow]).

The common risk is a shield that is cheap enough to keep up all the time. The usual guard is that a raised shield costs something the robot wants: its weapon, its cooling or its movement.

## Mines

### Detection

- **Visible to radar.** In Robot Battle, a scan reports the first obstacle it meets, including mines and pickups, with distance, bearing and energy ([language help][rb-create]). The program has separate events for *seeing* a mine and *hitting* one. Missiles can hit mines, but the help does not say whether that clears them.
- **Not detectable, as far as the manuals say.** RoboWar's `RADAR` covers bullets, missiles and TacNukes, and `RANGE` covers robots; neither mentions mines ([registers][rw5]). The AT-Robots manual describes no mine detection either ([manual][atr]).
- **A setting.** XPilot can show mines on radar, and does not by default. A nearby ship can see who owns a mine, and sensor items extend that range ([options][xp-opt], [display code][xp-frame]). SubSpace has a per-ship `SeeMines` setting ([ship settings][ss-ship]).
- **Audible.** Quake III's proximity mine makes a ticking sound once armed ([source][q3-missile]).

**Trade-off.** An undetectable mine cannot be avoided by better programming, only by luck or by keeping away from places an enemy has been. A mine that a scan reveals turns avoidance into a skill, but costs scans that would otherwise look for robots.

### Limits and safeguards

| Limit | Examples |
| --- | --- |
| Arming delay | RoboWar: 5 chronons. Quake III: 2 seconds. |
| Number | AT-Robots: 2 to 24 for the battle, by build points. SubSpace sample settings: 5 per ship, 12 per team. XPilot: carry 10 by default. |
| Price | RoboWar: damage is 2 × (energy - 5), so tiny mines are worthless. SubSpace sample: 270 of a starting 1000 energy. |
| Lifetime | Quake III: explodes after 20 seconds. SubSpace and XPilot also expire them. |
| Trigger | AT-Robots: the program picks the trigger radius. Wide triggers go off more often but further away, so do less damage. |
| Removal | Quake III: a mine has 1 health and can be shot. XPilot: an electronic pulse can take over enemy mines; shooting them is an option, off by default. |
| Walls | Quake III: a mine does not trigger on someone it could not damage, such as through a wall. |

Sources: [RoboWar hardware][rw2]; [AT-Robots manual][atr]; SubSpace [ship][ss-ship] and [general][ss-misc] settings; [Quake III mines][q3-missile] and [timeout][q3-main]; [XPilot options][xp-opt].

**The owner's own mines** need a clear rule. AT-Robots mines never trigger on their owner, but since 2.05 their blast does hurt the owner. RoboWar mines harm "any robot that wanders over one". XPilot lets the server choose.

## Pickups (replenishments)

### Where and when they appear

- **Fixed place, fixed timer.** Quake III returns armour after 25 seconds, health after 35, ammunition after 40 and powerups after 120 ([item code][q3-items]). Powerups are absent at the start and first appear after 30 to 60 seconds. A map maker can add randomness to a timer, or have a group of places take turns at random.
- **Random place and time.** Gladiabots health packs "spawn randomly on the map and along the match" and refill health completely ([special entities][gl-special]).
- **Random within a marked area.** XPilot items appear near visible "concentrators" if the map has them, otherwise anywhere ([options][xp-opt]).
- **Hidden, with a lifetime.** SubSpace adds prizes at intervals, scales the number to the players present, spreads them further from the centre as more join, and removes each after a random time ([setting descriptions][ss-help]). A few are harmful.
- **From destroyed robots.** XPilot ships may drop what they carried. Grobots corpses are worth half the robot's value as food, and decay ([physics][gro-phys]).

### Do they reward camping?

No source gives measurements. What designers and map makers say:

- Unreal's community mapping guide says to put powerful items in dangerous, exposed places, and to keep health and armour out of rooms that are easy to hold ([item placement, community][unreal]).
- A Call of Duty designer describes checking that players cannot arrive "at one strongpoint, camping out there, and then winning the game just sitting in one spot" ([Game Developer interview][gd]).

| Choice | For | Against |
| --- | --- | --- |
| Fixed place and time | Can be learned and planned for in a program | Gives a known spot to wait at or to mine |
| Random place | No spot is worth holding | Luck decides who is closest; a robot must scan to find it |
| Exposed place | Collecting carries a risk | Helps whoever is already winning |
| Dropped by the destroyed | Pulls robots towards the fighting | Feeds the leader |
| Few and large | Creates contests | Bigger swings |

The table is my inference. A fixed place also combines with mines: the pickup becomes bait. Because Battle Arena draws all randomness from the seed, random placement would still replay identically. It would not be equal for both robots unless positions were mirrored. Gladiabots uses symmetrical maps for fairness ([basics][gl-basics]), but its wiki does not say whether health packs are mirrored.

## Ramming

| Game | Rule |
| --- | --- |
| RoboWar | 1 damage per chronon to both while touching. Robots cannot pass through each other and may "end up locked together until one or the other perishes" ([tutorial][rw3]). |
| Robocode | 0.6 to each robot, each time one drives into the other. Two robots driving at each other take 1.2 each per turn ([physics][tr-physics]). |
| XPilot | Costs both ships fuel. If crashes are on, an unshielded, unarmoured ship is destroyed, so a shielded one can run it over ([collision code][xp-col]). |
| World of Tanks | Depends on weight, speed and armour thickness where they touch. Since update 9.4, ramming with thick front armour reduces the rammer's own damage ([article][wot-ram]). |
| Grobots | Harmless: "You just bounce off" ([notes][gro-rw]). |

**What happened in practice.**

- Robocode raised ramming damage from 0.4 to 0.6 in 2001, and scored it only when driving *towards* the enemy ([version history][rc-versions]). It pays 2 points per point of damage against 1 for bullets ([scoring][tr-score]).
- RoboWiki (community) says pure rammers still do not rank well overall, though even strong robots struggle to take more than 75% of the score from a good one. Ramming works best as a finishing move on a disabled robot ([ramming][ram]).
- With equal damage to both, ramming favours whoever has more health. Tank Royale's docs say so directly ([collisions][tr-col]).
- **Pinning.** Real robot combat limits it. SPARC rules allow 5 seconds for a still pin and 10 for an active one, and separate robots that stay stuck ([match rules v1.6][sparc]).

**Trade-off.** Damage *per tick of contact* rewards pinning and can lock robots together. Damage *per impact, by speed*, rewards a run-up, which is closer to a "charge". Battle Arena robots already stop dead on contact and take no damage. A robot that keeps pushing therefore has little speed left, so a speed-based rule would limit repeat damage without a pinning rule. That last point is inference.

## Wrecks

- **Robocode** ignores destroyed robots in collisions ([source][rc-peer]).
- **XPilot** throws out short-lived, moving pieces. Hitting them costs fuel. An option, off by default, lets them destroy unshielded ships ([ship code][xp-ship], [options][xp-opt]).
- **Grobots** leaves food, which rewards going to the body.
- **World of Tanks** added a "first version of moving wrecks of destroyed vehicles" in update 6.4 ([release notes][wot-64]). The notes give no reason, and how wrecks behaved before was not confirmed.

So the evidence for lasting wrecks that block the way is thin. Points to settle, all inference:

- A wreck that blocks shots and radar is new cover, which can protect a robot that is hiding.
- A wreck in a gap between walls can seal it. Movable wrecks, wrecks that can be shot away, or wrecks that fade each avoid that.
- In a one-on-one the battle ends with the first destruction, so wrecks matter only in a free-for-all.
- Programs need to tell a wreck from a robot in a scan, or they will fire at it.

## Dominant tactics, stalemates and fixes

| Problem | Where | Fix | How it went |
| --- | --- | --- | --- |
| Nobody fights | Robocode | After 450 turns without enough energy lost, every robot loses 0.1 energy per turn | First version was dodged by firing a 0.1 shot every 15 seconds. "Activity" was then redefined as 10 energy lost, not counting wall hits or the drain itself ([history][rc-versions], [source][rc-battle], [default][rc-props]). |
| Sitting in corners and along walls | Robocode free-for-alls | Optional "border sentry" robots that attack only near the edge (2014) | Hitting them pays no energy, so they cannot be used as "Energy Batteries" ([history][rc-versions]). |
| Hoarding energy to survive | Tank Royale | Score mostly counts damage, so the last robot standing "will not necessarily win" ([scoring][tr-score]) | Changes what "winning" means, which can confuse spectators (inference). |
| Shield too strong | AT-Robots | More damage and heat let through | "Using it effectively will now be more of a challenge." |
| Battles that never end | AT-Robots, Grobots | Time limit. AT-Robots changed its default from none to 100,000 cycles | Grobots: "a round could easily last forever" ([scoring][gro-score]). |
| Surviving scores like winning | RoboWar tournaments | None found: a point for "winning or surviving 1500 chronons" ([hardware][rw2]) | Appears to reward defence (inference). |
| Players avoid each other | PUBG | Shrinking safe area with damage outside it | The developers say it exists to restrict the area and encourage encounters. In 2026 they revised it after asking whether it still filled that role ([dev letter][pubg]). |
| Useless weapons | RoboWar | Lasers and drones removed as "almost useless" ([hardware][rw2]) | Old robots still ran with them. |
| Robots built on loopholes | Grobots | Repeated rule changes | The authors say an early player's robots were "the first of many user sides that exploited imbalances" ([history][gro-hist]). |

Corners deserve a note. A RoboWiki author recalls early free-for-alls where robots doing "stupid little patterns in the corners" beat cleverer ones, because fewer enemies are nearby there ([corner movement, community][corner]). Pickups and mines can change that balance either way.

## What this means for Battle Arena

Facts about the current rules, set against the findings. These are not recommendations.

1. **The ending rule interacts with every candidate.** At the time limit, survivors rank by remaining health. A robot that shields, heals or hides while ahead is therefore rewarded for not fighting. Ammunition does not refill, so two robots can also run out of ways to hurt each other. Ramming could still do damage with nothing left to fire, as could mines paid for from energy that refills.
2. **An inactivity rule needs a measure that is hard to fake.** Robocode's lesson is to count damage or energy lost, not actions taken.
3. **What a scan reveals is part of each mechanic.** Scans do not show health or ammunition today. Showing energy would let programs detect shots. Mines, pickups and wrecks would each be a new kind of thing for a scan to report, or to hide.
4. **Costs that take away an ability balance better than numbers alone.** The shields that lasted stop firing, stop cooling or drain the pool that pays for shots. This is inference from a small sample.
5. **Each addition is more for a first program to handle.** The Grobots authors describe their history as "a struggle to simplify", having begun with "many extraneous features" ([history][gro-hist]).

## Open questions this raises

- Should a battle have an inactivity rule as well as a time limit? If so, what counts as activity?
- If replenishments restore health or energy, does ranking survivors by remaining health still make sense?
- Does a scan report mines, pickups, wrecks, and an enemy's energy or raised shield?
- Does ammunition stay separate, or become part of any shared resource?
- Do robots respect or trigger their own mines, and does the blast hurt them?

## Limits of this research

- **No play data.** No source measured camping, win rates or stalemates. Claims about what dominates come from change logs, designers and community wikis.
- **Not verified in Robocode's successor:** Tank Royale documents a 450-turn inactivity limit, but describes it as punishing robots that "don't move or fire" ([setup][tr-setup]). Its code was not read, so it may not match classic Robocode. Its pages also disagree on wall damage: half the speed minus 1 on one, speed minus 1 on another.
- **RoboWar and AT-Robots mine detection:** the manuals are silent. Neither engine's code was checked.
- **Robot Battle:** the 1995 help was read. It does not say how many mines and cookies there are, or where and when they appear. Later versions may differ.
- **SubSpace:** the source is a modern community server, not the original. The figures are its sample settings. That damage is taken from the same energy used for firing is widely said, but was not confirmed here.
- **XPilot:** defaults come from a maintained fork of XPilot NG. Individual servers differed.
- **Starsector:** the developer's blog refused automated reading. The facts here come from its community wiki, and no designer reasoning was confirmed.
- **Gladiabots:** the wiki pages date from 2020 to 2023. Whether its health packs or damage-reducing spots cause camping was not found.
- **World of Tanks, Overwatch and PUBG** pages were read through a summarising tool, so only extracts were seen, not the full text.

[rw2]: https://discmaster.textfiles.com/file/14421/Info_Mac%20IV%20CD-ROM%20%28Pacific%20HiTech%20Inc.%29%28August%201994%29.iso/Games/General/RoboWar%203.1/RoboWar%203.1.rsrc/TEXT_2002_Help%202.txt
[rw3]: https://discmaster.textfiles.com/file/14421/Info_Mac%20IV%20CD-ROM%20%28Pacific%20HiTech%20Inc.%29%28August%201994%29.iso/Games/General/RoboWar%203.1/RoboWar%203.1.rsrc/TEXT_2003_Help%203.txt
[rw5]: https://discmaster.textfiles.com/file/14421/Info_Mac%20IV%20CD-ROM%20%28Pacific%20HiTech%20Inc.%29%28August%201994%29.iso/Games/General/RoboWar%203.1/RoboWar%203.1.rsrc/TEXT_2005_Help%205.txt
[atr]: https://discmaster.textfiles.com/view/34315/akcnihry1.iso/AT-Robots%202.10/ATR2.DOC
[rb-win]: https://discmaster.textfiles.com/file/24125/501%20Great%20Games%20-%20Volume%20One%20%282001%29%28Guildhall%20Leisure%20Services%29.iso/ROBOT%20BATTLE/WINROB.HLP/WINROB.pdf
[rb-create]: https://discmaster.textfiles.com/file/24125/501%20Great%20Games%20-%20Volume%20One%20%282001%29%28Guildhall%20Leisure%20Services%29.iso/ROBOT%20BATTLE/CREATE.HLP/CREATE.pdf
[tr-physics]: https://robocode.dev/articles/physics.html
[tr-score]: https://robocode.dev/articles/scoring.html
[tr-col]: https://robocode.dev/articles/collision-mechanics.html
[tr-setup]: https://robocode.dev/articles/custom-game-setup.html
[book]: https://book.robocode.dev/energy-and-scoring/energy-as-a-resource
[drop]: https://robowiki.net/wiki/Energy_Drop
[shielding]: https://robowiki.net/wiki/Bullet_Shielding
[ram]: https://robowiki.net/wiki/Ramming_Movement
[corner]: https://robowiki.net/wiki/Corner_Movement
[rc-versions]: https://github.com/robo-code/robocode/blob/67902c0426c710bed0767824408ed4bca8c3bca8/versions.md
[rc-battle]: https://github.com/robo-code/robocode/blob/67902c0426c710bed0767824408ed4bca8c3bca8/robocode.battle/src/main/java/net/sf/robocode/battle/Battle.java
[rc-peer]: https://github.com/robo-code/robocode/blob/67902c0426c710bed0767824408ed4bca8c3bca8/robocode.battle/src/main/java/net/sf/robocode/battle/peer/RobotPeer.java
[rc-props]: https://github.com/robo-code/robocode/blob/67902c0426c710bed0767824408ed4bca8c3bca8/robocode.core/src/main/java/net/sf/robocode/battle/BattleProperties.java
[gro-hw]: https://grobots.sourceforge.net/docs/hardware.html
[gro-rw]: https://grobots.sourceforge.net/docs/robowar.html
[gro-phys]: https://grobots.sourceforge.net/docs/physics.html
[gro-score]: https://grobots.sourceforge.net/docs/scoring.html
[gro-hist]: https://grobots.sourceforge.net/docs/history.html
[gl-basics]: https://wiki.gladiabots.com/index.php?title=Basics
[gl-classes]: https://wiki.gladiabots.com/index.php?title=Bot_classes
[gl-special]: https://wiki.gladiabots.com/index.php?title=Special_entities
[gl-strat]: https://wiki.gladiabots.com/index.php?title=Strategies_Basics
[xp-const]: https://github.com/kekyo/xpilot-infinity/blob/8f6b23ce8af4cce5f184adaa75f2c4f0bdbbeffd/src/server/serverconst.h
[xp-opt]: https://github.com/kekyo/xpilot-infinity/blob/8f6b23ce8af4cce5f184adaa75f2c4f0bdbbeffd/src/server/cmdline.c
[xp-col]: https://github.com/kekyo/xpilot-infinity/blob/8f6b23ce8af4cce5f184adaa75f2c4f0bdbbeffd/src/server/collision.c
[xp-shot]: https://github.com/kekyo/xpilot-infinity/blob/8f6b23ce8af4cce5f184adaa75f2c4f0bdbbeffd/src/server/shot.c
[xp-frame]: https://github.com/kekyo/xpilot-infinity/blob/8f6b23ce8af4cce5f184adaa75f2c4f0bdbbeffd/src/server/frame.c
[xp-ship]: https://github.com/kekyo/xpilot-infinity/blob/8f6b23ce8af4cce5f184adaa75f2c4f0bdbbeffd/src/server/ship.c
[ss-ship]: https://github.com/gigamon-dev/SubspaceServer/blob/5620ce88458c5cfd89235edc40ee4d775541613e/src/SubspaceServer/Zone/conf/svs/ship-shark
[ss-misc]: https://github.com/gigamon-dev/SubspaceServer/blob/5620ce88458c5cfd89235edc40ee4d775541613e/src/SubspaceServer/Zone/conf/svs/misc
[ss-help]: https://github.com/gigamon-dev/SubspaceServer/blob/5620ce88458c5cfd89235edc40ee4d775541613e/src/Core/ClientSettingsConfig.cs
[q3-items]: https://github.com/id-Software/Quake-III-Arena/blob/dbe4ddb10315479fc00086f08e25d968b4b43c49/code/game/g_items.c
[q3-missile]: https://github.com/id-Software/Quake-III-Arena/blob/dbe4ddb10315479fc00086f08e25d968b4b43c49/code/game/g_missile.c
[q3-main]: https://github.com/id-Software/Quake-III-Arena/blob/dbe4ddb10315479fc00086f08e25d968b4b43c49/code/game/g_main.c
[star]: https://starsector.wiki.gg/wiki/Shields
[ow]: https://overwatch.blizzard.com/en-us/news/patch-notes/live/2019/12/
[unreal]: https://unrealarchive.org/wikis/unreal-wiki/Legacy:Inventory_Item_Placement.html
[gd]: https://www.gamedeveloper.com/design/deathmatch-map-design-the-architecture-of-flow
[wot-ram]: https://worldoftanks.eu/en/news/general-news/update94-changes-ramming/
[wot-64]: https://worldoftanks.com/en/content/docs/release_notes/update-6-4-list-of-changes/
[sparc]: https://sparc.tools/SPARC_Match_Rules_v1.6.pdf
[pubg]: https://pubg.com/news/10280
