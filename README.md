# Compile & Conquer

A game where you program robots that fight each other in bounded arenas. You write the program; the robot does the rest.

This is the second version of the game, for a single player, which runs entirely in the browser. You write a program for a robot, enter it into a battle against sample robots, watch the battle in 3D, read your robot's log, change the program and try again. There is no backend and there are no accounts: your robots are kept in the browser's own storage.

A robot drives, aims its turret, and finds what is around it with a radar that has to turn. It fights with a gun, missiles and mines, and has energy to spend on a half-circle shield or on a charge that rams. Replenishments appear in the arena for whoever gets there first, and a drain ends a battle that nobody is fighting. Eight sample robots, each harder to beat than the last, show how all of it is used. The game's own reference explains every rule.

Robots and recordings made with the game's first version cannot be used in this one.

The words used here (robot, program, battle, arena, Playground and so on) are defined in [GLOSSARY.md](GLOSSARY.md).

## What you need

- **Node.js 24** or later.
- **pnpm 12**, the package manager this repo is pinned to. Either of these puts it on your PATH:

  ```sh
  corepack enable          # comes with Node; on Windows, run the terminal as administrator
  npm install -g pnpm@12   # the alternative
  ```

- **Microsoft Edge**, only for the browser tests.
- **Playwright's Chromium**, only for the journeys. Once `pnpm install` below is done, and again whenever Playwright is updated: `pnpm --filter @compile-and-conquer/web exec playwright install chromium`.

Then, once, from the repo root:

```sh
pnpm install
```

## Start the dev server

From the repo root:

```sh
pnpm dev
```

Vite prints the address when it is ready, normally <http://localhost:5173/>. Open it in a desktop browser. The page reloads by itself when you change the code.

If another program has port 5173, Vite uses the next free port and prints that one.

Only one dev server runs for this project at a time. Starting a second is refused with a message that says where the first is and its process id:

```text
Found another Vite dev process for this project at http://localhost:5173/ (PID 16284).
```

Use the one that is running, or stop it first.

## Stop the dev server

Press `Ctrl+C` in the terminal it is running in.

If it was started somewhere you can no longer reach (a closed terminal, a background task), stop whatever is listening on its port. In PowerShell, with the port the server is on:

```powershell
Get-NetTCPConnection -LocalPort 5173 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess }
```

On macOS or Linux:

```sh
kill $(lsof -ti tcp:5173)
```

Stopping the server loses nothing: robots live in the browser, not in the server.

## Play on a phone

The phone has to be on the same Wi-Fi as the computer. From the repo root:

```sh
pnpm serve:phone
```

This builds the game, serves it over `https` on the home network, and prints the address to open on the phone, such as `https://192.168.1.20:4443/`. It works while the command is running and the computer is awake. It serves the game as it was when the command started: after changing the code, stop it and start it again.

Anyone on the same Wi-Fi can open the game while it runs. They can reach the built game and nothing else on the computer.

If the phone cannot open the address, the command may have picked the wrong one, for example a VPN's. Give it the computer's address on the Wi-Fi: `pnpm serve:phone 192.168.1.20`.

**To stop it,** press `Ctrl+C` in its terminal. If the terminal is gone, stop whatever is listening on port 4443, as under [Stop the dev server](#stop-the-dev-server).

### The certificate warning

The phone's browser warns that the connection is not private. Browsers trust a certificate only if a known authority vouches for it, and this one was made by your own computer. Check that the address is the one the command printed, then go on: in Chrome, **Advanced**, then **Proceed**; in Safari, **Show Details**, then **visit this website**.

The certificate and its key are made afresh at every start and are never written to a file, so expect the warning again after each start. If the game was open on the phone at the time, reload the page.

The game needs `https`: browsers refuse parts of what it uses over plain `http` from another computer.

### The firewall prompt

The first time, Windows may ask whether to let Node.js through the firewall. Allow it on **private networks**. If the address does not open on the phone:

- Check that Windows treats the Wi-Fi as a private network, in the Wi-Fi's properties in Settings.
- If the prompt was once refused, open **Allow an app through Windows Firewall** and tick **Private** for Node.js JavaScript Runtime.

On a Mac, allow incoming connections for `node` if it asks.

### Robots saved on the phone

The phone's browser keeps robots for the exact address, port included. They are apart from the ones on the computer, and stopping the command does not lose them. But if the router gives the computer another address, the game opens there as if for a new player. The robots are still kept under the old address, and come back when the computer has it again. To avoid this, reserve the computer's address in the router's settings.

## Other commands

All from the repo root.

| Command | What it does |
|---|---|
| `pnpm test` | Runs the tests of the engine, the web app and the scripts in Node. The sample-robot ladder makes this take a little while. |
| `pnpm test:browser` | Runs the tests that need a real browser, in headless Edge: storage, saving and opening recordings, the editor's language, determinism, and that the app mounts. |
| `pnpm test:journeys` | Builds the game and plays whole journeys through it, in headless Chromium: from writing a program to reading its log, going between the two screens, and saving a recording and opening it again. Also setting up and watching a battle by touch on a phone-sized screen, importing a robot there and fighting with it, that a battle runs in the game as it is served to a phone, and that everything can be reached by keyboard and all text can be read. |
| `pnpm typecheck` | Type-checks every package. |
| `pnpm format` | Formats the code. |
| `pnpm check` | Checks the formatting and lints the code, and changes nothing. |
| `pnpm check:dependencies` | Checks the packages the project uses for known vulnerabilities. |
| `pnpm update:fingerprints` | Keeps the battle fingerprints as they come out now, after a rule was meant to change. |
| `pnpm check:speed` | Times how long a few battles take to compute, against a stored baseline. |
| `pnpm report:size` | Builds the web app and reports its size. |
| `pnpm report:coverage` | Runs the unit tests of the engine and the web app and reports how much of the code they cover. |
| `pnpm report:balance` | Fights thousands of battles and reports on the balance of the game: see [The balance reports](#the-balance-reports). `tactics`, `freeForAlls` or `ladder` after it runs one report alone. |
| `pnpm serve:phone` | Builds the game and serves it to a phone: see [Play on a phone](#play-on-a-phone). |
| `pnpm build` | Builds the web app into `apps/web/dist`. |

`pnpm test` does not start the app, so it cannot tell if the app fails to load. `pnpm test:browser` can.

To drive Chrome in place of Edge for the browser tests, change `channel` in [apps/web/vitest.browser.config.ts](apps/web/vitest.browser.config.ts).

## Checks on every pull request

GitHub runs these on every pull request, and again when it is merged to `main`. All of them must pass before a merge. To run one by hand, use its command from the repo root:

| Check | Command |
|---|---|
| Formatting and linting | `pnpm check` |
| Dependencies | `pnpm check:dependencies` |
| Types | `pnpm typecheck` |
| Unit tests | `pnpm test` |
| Browser tests | `pnpm test:browser` |
| Journeys | `pnpm test:journeys` |
| Build | `pnpm build` |
| Speed | `pnpm check:speed` |
| Size (only reports) | `pnpm report:size` |
| Coverage (only reports) | `pnpm report:coverage` |

They are defined in [.github/workflows/checks.yml](.github/workflows/checks.yml). Speed, Size and Coverage put their figures on the summary page of the run: open any of the checks from the pull request, then Summary.

### When a battle fingerprint fails

The unit tests compute six battles and compare the fingerprint of each with the one kept in [scripts/fingerprints.json](scripts/fingerprints.json). One that differs means that a battle no longer comes out as it did.

- **If a rule was meant to change**, or what a recording holds, or one of the robots in these battles, run `pnpm update:fingerprints` and commit the file in the same pull request.
- **If not**, the change altered a rule by accident. Fix the change, and leave the fingerprints alone.

### When a journey fails

It leaves a report with a trace: every step of the journey, with the page as it stood. By hand, open it with `pnpm --filter @compile-and-conquer/web exec playwright show-report`. From a pull request, download `journeys-report` from the summary page of the run, unzip it, and give that command the folder's full path.

The journeys are in [apps/web/journeys](apps/web/journeys). They find things by what a player sees: a name, a label, a role. If a label or the layout was meant to change, change the journey to match.

### When the Speed check fails

It fails only when a battle takes over 3 times its baseline to compute, since GitHub's machines vary. Run it again first. If it still fails, find what became slow. If a battle is meant to take longer now, copy the figures that the check prints on GitHub into [scripts/speedBaseline.json](scripts/speedBaseline.json). Figures from your own computer will not do: the baseline is for GitHub's machines.

### When the Dependencies check fails

It fails on a high or critical vulnerability, or one whose severity is unknown, in any package the project uses. A new one can be made public at any time, so it can fail on a change that did not touch the packages. Update the package if a fixed version is out: `pnpm why -r <package>` says what brings it in.

If there is no fix to be had and it does no harm here, except it in [scripts/auditExceptions.json](scripts/auditExceptions.json), with GitHub's name for the vulnerability, the ways it comes in as the check prints them, the reason it does no harm, and the last day the exception holds. After that day the check fails until the package is updated or someone has looked at the reason again. Do not use `pnpm audit --ignore`, which has no reasons or dates: the check fails if it finds anything ignored that way.

Dependabot opens pull requests every week that bring the packages, and the actions the checks use, up to date. Its settings are in [.github/dependabot.yml](.github/dependabot.yml).

## Checks every night

GitHub runs these each night on `main`. The journeys and battles in other browsers are too slow for every pull request, and fresh seeds can fail by chance, so those never block a merge. The Dependencies check is the one that pull requests must pass, run again because a new vulnerability can be made public on any day. To run one by hand, use its command from the repo root:

| Check | Command |
|---|---|
| Journeys in Firefox, and in WebKit | `pnpm test:journeys --browser firefox`, or `webkit` |
| Same battle in Firefox, and in WebKit | `pnpm test:browser src/determinism.browser.test.ts`, with `TEST_BROWSER` set to `firefox` or `webkit` |
| Sample robots on fresh seeds | `pnpm --filter @compile-and-conquer/web test src/sampleRobots`, with `FIRST_SEED` set to the first seed |
| One-tactic robots against Hunter | `pnpm report:balance tactics`, with `FIRST_SEED` as above |
| One-tactic robots in eight-robot battles (only reports) | `pnpm report:balance freeForAlls`, likewise |
| Ladder in Pillars and Divide (only reports) | `pnpm report:balance ladder`, likewise |
| Dependencies | `pnpm check:dependencies` |

The first two need Playwright's own browsers: `pnpm --filter @compile-and-conquer/web exec playwright install firefox webkit`. To set a variable, put `FIRST_SEED=2000` before the command in a Unix shell, or run `$env:FIRST_SEED = "2000"` first in PowerShell, and `Remove-Item Env:FIRST_SEED` when you are done. On Linux without a screen, put `xvfb-run -a` (from the `xvfb` package) before the journeys in Firefox, or it cannot draw the arena.

A check that fails opens an issue labelled `needs-triage`, with the end of the job's log, or adds a comment to the one already open for it. Keep the title of the issue as it is, since that is how the next failure finds it. Fix or explain the failure, then close the issue.

They are defined in [.github/workflows/nightly.yml](.github/workflows/nightly.yml). To start them at any time, choose Run workflow on the Nightly page of the repo's Actions, or run `gh workflow run nightly.yml`. With `-f fail_on_purpose=true` it runs no checks and only fails, to show that an issue is opened.

### When the sample robots fail on fresh seeds

The message gives the seeds, and the `FIRST_SEED` that runs the same battles again. Each night has seeds of its own, so a check can fail by chance, about one night in 75 with the robots as they are now. Spinner and Scavenger each beat the robot below them in about 68% of battles, and will win no more than half of 50 about one night in 150. Run the check from a few other seeds. If it fails on those too, adjust the robot's program, not the test.

### The balance reports

They show whether a single tactic has become too strong, and put their figures on the summary page of the run. None of them blocks a merge. The one-tactic robots, in [apps/web/balance/tacticRobots.ts](apps/web/balance/tacticRobots.ts), are test programs and never ship with the game. Each is Hunter with one tactic added or taken away, such as camping in a corner or never raising its shield.

- **One-tactic robots against Hunter** fights each of them against Hunter 600 times, 200 in each arena. One that wins 339 or more (56.5%) opens an issue.
- **One-tactic robots in eight-robot battles** puts each in Hunter's place among the sample robots, 50 times in each arena, and never opens an issue.
- **Ladder in Pillars and Divide** fights each rung 100 times in each arena. The ladder promises its order in Open field only, so this never opens an issue either.

**Why 339.** A robot exactly as good as Hunter wins more than half on every other night, by chance. 339 is so many that it would get there on no more than one night in 1000. With nine robots that is at most one false alarm in about 110 nights, and fewer in practice, since most are weaker than Hunter. A robot that really wins 60% is caught on about 24 nights in 25, and one that wins 55% on about one in four. The sum is in [apps/web/balance/margin.ts](apps/web/balance/margin.ts).

**When it opens an issue,** run the report on a few other first seeds, such as 900000 and 901000. If the robot wins clearly more than half on those too, the tactic is too strong: decide whether the rules should change or Hunter should learn the tactic. Do not weaken the one-tactic robot.

## Using the game

The Playground has two screens, one for code and one for the battle.

**The code screen** is where the game opens:

- **Left:** your robots, and under them the eight sample robots. A new player is given a robot to begin with, whose starter program moves, scans and shoots, and a first battle against a Sitting Duck and a Spinner that it will probably win. Click a sample to read its program, and "Copy as a new robot" to start one of your own from it. In a window under 1200 pixels wide the list waits behind the **Robots** button over the editor.
- **Middle:** the code editor. Programs are written in TypeScript; plain JavaScript is accepted. Every change is saved as you type. Problems are listed under the editor, and a syntax error keeps the program out of a battle; so do `namespace`, `import x = ...`, `export = ...`, `async` functions and `await`, since nothing in the robot API needs waiting for; and so do more than 100 brackets inside each other, or more than about 15 default values of arrow functions. Tab indents; to leave the editor by keyboard, press Ctrl+M first (Ctrl+Shift+M on a Mac), and again to go back to indenting.
- **Right:** the setup of the next battle (arena, robots, time limit), with **Run**. Under it are two tabs: the last battle's log, and the **Reference**, a guide to how a program works and the rules a battle is fought under, then every handler, action, reading and helper a program can use. Its search box searches all of it. A sample robot's name in it opens the program of the robot that shows what is being explained. Opening it folds the setup down to one line; **Change** brings the setup back.
- **Top:** **Load recording** plays a recording from a file, and **Back to the battle** returns to the last battle.

**The battle screen** opens when you press Run, which computes a battle and plays it straight away:

- **Top:** **Back to the code**, which pauses the battle and keeps its place, and what to see: whose radar (the chosen robot's, all or none), name tags, grid and trails. **Closer view** follows the chosen robot from nearby, with a small map of the whole arena; click the robot in the list again to choose none, and it follows the action.
- **Middle:** the arena, with the playback controls under it. When the battle ends, the camera moves in on the winner for about five seconds; a click, a tap or a key skips that. Then a card opens over the arena with the ranking and statistics, and you can run again from the same start or a new one. Click a robot in it for its details. **Close** brings the arena back.
- **Right:** all the robots with their health and energy, over the commentary and the chosen robot's log. Clicking a log entry jumps to its tick and, for a robot of yours, opens the code screen at the line of the program that wrote it. From the keyboard, Tab goes to the latest line of either list, the up and down arrows, Home and End move between lines, and Enter does what a click does.
- **Bottom:** the chosen robot's readings: a bar and a number for its health, energy, gun, missiles, mines and budget, and numbers or words for the rest.

**On a phone**, and in any window narrower than 900 pixels or shorter than 500, the game is laid out for touch. Robots are not written there, so there is no editor. Nothing you have is changed by going from one layout to the other, and a battle on show stays where it was.

- **Setup** has eight places. Tap one to choose its robot, or to empty it. Below them, or beside them with the phone held sideways, are the arenas, the time limit and **Import**. The first visit offers one of every sample robot in Pillars, and after that you find it as you left it, apart from the setup on the code screen.
- **Your robots** come to the phone as files: **Export** or **Back up** on the computer, get the file to the phone, and **Import** it. They are then in the list for each place, where you can choose among the versions that can fight, or delete a robot. Their programs cannot be read on a phone.
- **Recordings** are saved with **Save recording**, on the result, and opened with **Open recording**, at the top of the setup.
- **In a battle** the arena fills the screen. The camera shows the whole **Arena**, follows the **Action**, or follows the chosen **Robot**: tap a robot, or its button, to choose it. Held upright, a battle starts by following your own robot, or the action if you have none in it; held sideways, it starts with the whole arena. Tap empty floor to hide the controls, and again to bring them back.
- **View options**, behind the **⋯** button, are the radar, name tags, playback speed and **Skip to result**.
- **To read more**, tap the chosen robot's button again, or the line of commentary. A sheet opens with the robot's readings, its log and the whole commentary, and the arena moves to the space left. Tap a line of the log or the commentary to go to its moment. From the keyboard, Tab goes to the latest line of either list, the up and down arrows, Home and End move between lines, and Enter does what a tap does.
- **The result** covers the screen. Tap a robot in it for the rest of its figures.
- **When you leave the game**, for another app or by locking the phone, the battle pauses, and waits for you to press play. While one plays the screen stays awake, where the browser allows it.

Messages, such as why a file was refused, appear under the top bar on either screen and stay until you dismiss them.

Your robots are kept only in the browser you made them in. Use **Back up** in the robot list to save them to a file, and **Import** to bring them back, or to bring them to another computer. A robot is recognised wherever it goes, even if it was renamed. One that is the same as yours is skipped; for any that differ you are asked once whether to **Replace** yours or **Keep both**. You are also told which versions cannot fight, and on which line: those cannot be added to a battle.

## How the game looks

The colours, the lettering and the shapes are kept in [apps/web/src/look](apps/web/src/look). A colour of the interface is added to `INTERFACE` in `theme.ts`, and the styles then know it as a variable. Red is only for danger and errors.

The lettering is Chakra Petch, and JetBrains Mono for code and logs. Both come with the game, under the SIL Open Font Licence, and their licences are in [apps/web/public/licences](apps/web/public/licences).

## How the repo is laid out

```text
packages/engine/   the battle engine: rules, arenas, the sandbox programs run in, recordings
apps/web/          the game in the browser: React, the Monaco editor, the battle view; the balance reports
scripts/           the dependency and speed checks, the battle fingerprints, the reports, the nightly issues
docs/adr/          decisions that are expensive to change, and why they were made
docs/agents/       how coding agents work in this repo: issue tracker, labels, domain docs
GLOSSARY.md        the project's vocabulary
```

The engine knows nothing of the browser: the same battle, from the same programs, arena and seed, gives the same recording in a browser worker and in Node. Players' programs run in QuickJS compiled to WebAssembly; see [docs/adr/0001-programs-run-in-quickjs-webassembly.md](docs/adr/0001-programs-run-in-quickjs-webassembly.md).

Issues and specs are tracked in [GitHub Issues](https://github.com/whereareyoumurphy/CompileAndConquer/issues).

## Contributions and licence

This is a personal project, and it does not take outside contributions. Pull requests from other people will not be merged.

There is no licence. You are welcome to read the code, but not to reuse it: no permission is given to copy, change or redistribute it, beyond what GitHub's terms allow for viewing and forking a public repo.
