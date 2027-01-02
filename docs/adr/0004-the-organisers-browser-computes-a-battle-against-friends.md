---
status: accepted
---

# The Organiser's browser computes a battle against friends

Version three adds battles between players with accounts. A server that computed them would run strangers' programs, and research found that takes about 200 MB a battle, a separate confined process and limits the engine does not have. Among friends the result feeds nothing but the entered robots' own statistics. So the Organiser's browser computes a battle against friends and saves the recording, and the server runs no program. The server locks each entry to one version and chooses the seed before it sends any program to the Organiser, and it keeps both, so that the battle can be computed again from what it holds.

Decided on 2027-01-02, on [Choose who computes a battle against friends](https://github.com/whereareyoumurphy/CompileAndConquer/issues/221). Nothing is built. The research is on branches `research/battles-computed-by-a-player` and `research/programs-on-a-server`.

## Considered Options

- **The server computes every battle.** No player is sent another's program and no result can be altered. Rejected for version three because the server must then confine strangers' programs, which is the largest piece of work a server would add, for results that do not matter beyond the battle.
- **Any entered player's browser computes, whoever opens the battle first.** It does not wait on one player. Rejected because any of up to eight players, some of them friends of friends, might then be sent every program. With the Organiser only, a player entering a robot trusts one person they can name.
- **Other players' browsers compute the battle again to check it.** Rejected: every player would end up with every program.
- **The server computes again when a result is disputed, or sometimes by chance.** Rejected for version three: it brings back all the work of confining programs on the server.
- **Each browser runs only its own program.** No program leaves its author, but every player must be there for the whole battle, the budget cannot be enforced, and the battle can never be computed twice.

## Consequences

- The Organiser is sent every entered program and can read it with the browser's own tools, whatever the game shows on screen. A program once sent cannot be made secret again. The game says so where a player enters a robot. This is the part of the decision that cannot be undone.
- No other player is sent a program that is not theirs.
- A saved result is a claim. Nothing computes it a second time in version three, and a player has no way to dispute one.
- The server refuses, without running anything, a recording of the wrong shape or size, and one whose seed, entries, arena or ruleset are not those it locked. It keeps the first recording saved for a battle and refuses a replacement.
- Each saved battle says that its Organiser computed it, so that a claimed result is never taken for a checked one.
- The result of a battle against friends must never feed a league, a cup or the hall of fame.
- When leagues and cups come, the server computes their battles. Confining strangers' programs on a server is put off until then, not avoided, and the game will then compute battles in two ways. Because the server fixes the inputs either way, what is saved is the same.
- A battle is computed only when the Organiser has the game open after entries close. Closing the page partway loses nothing: the same inputs give the same battle next time.
- In version three a battle against friends is set up and computed on a computer, not a phone. A phone can sign in, enter a robot and watch.
- Other players' programs run on the Organiser's device. The gaps recorded in ADR 0001, that a program can take about 2 GB and that the budget does not limit time, now fall on someone who did not write the program. Version three therefore closes them in the engine, for every battle, and accepts a new ruleset for it. The limits are counted, never timed, so that a battle still comes out the same everywhere. The clock is used only to let the Organiser give up on a battle, and a battle given up is not saved. How the limits work is not yet chosen.
