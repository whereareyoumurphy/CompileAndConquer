# Compile & Conquer

A game where you program robots that fight each other in bounded arenas. You write the program; the robot does the rest.

This is the first playable version: a single-player game that runs entirely in the browser. You write a program for a robot, enter it into a battle against sample robots, watch the battle in 2D, read your robot's log, change the program and try again. There is no backend and there are no accounts: your robots are kept in the browser's own storage.

The words used here (robot, program, battle, arena, Playground and so on) are defined in [GLOSSARY.md](GLOSSARY.md).

## What you need

- **Node.js 24** or later.
- **pnpm 12**, the package manager this repo is pinned to. Either of these puts it on your PATH:

  ```sh
  corepack enable          # comes with Node; on Windows, run the terminal as administrator
  npm install -g pnpm@12   # the alternative
  ```

- **Microsoft Edge**, only for the browser tests.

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

## Other commands

All from the repo root.

| Command | What it does |
|---|---|
| `pnpm test` | Runs the tests of the engine and the web app in Node. The sample-robot ladder makes this take a little while. |
| `pnpm test:browser` | Runs the tests that need a real browser, in headless Edge: storage, the editor's language, determinism, and that the app mounts. |
| `pnpm typecheck` | Type-checks both packages. |
| `pnpm format` | Formats the code. |
| `pnpm check` | Checks the formatting and lints the code, and changes nothing. |
| `pnpm build` | Builds the web app into `apps/web/dist`. |

`pnpm test` does not start the app, so it cannot tell if the app fails to load. `pnpm test:browser` can.

To drive Chrome in place of Edge for the browser tests, change `channel` in [apps/web/vitest.browser.config.ts](apps/web/vitest.browser.config.ts).

## Checks on every pull request

GitHub runs these on every pull request, and again when it is merged to `main`. All of them must pass before a merge. To run one by hand, use its command from the repo root:

| Check | Command |
|---|---|
| Formatting and linting | `pnpm check` |
| Types | `pnpm typecheck` |
| Unit tests | `pnpm test` |
| Browser tests | `pnpm test:browser` |
| Build | `pnpm build` |

They are defined in [.github/workflows/checks.yml](.github/workflows/checks.yml).

## Using the game

One screen, the Playground, holds everything:

- **Left:** your robots, and under them the five sample robots. A new player is given a robot to begin with. Click a sample to read its program, and "Copy as a new robot" to start one of your own from it.
- **Middle:** the code editor. Programs are written in TypeScript; plain JavaScript is accepted. Every change is saved as you type. Problems are listed under the editor, and a syntax error keeps the program out of a battle.
- **Right:** the battle. The setup is one line (arena, number of robots, time limit); click it to change it. **Run** computes a battle and plays it straight away. When it ends you get the ranking and statistics, and can run again from the same start or a new one. Clicking a log entry jumps to its tick and highlights the line of your program that wrote it.

**Reference**, beside Run, opens the program reference next to the editor: a guide to how a program works and the rules a battle is fought under, then every handler, action, reading and helper a program can use. The search box filters the API. It closes when you run a battle and can be reopened while one plays.

Your robots are kept only in the browser you made them in. Use **Back up** in the robot list to save them to a file, and **Import** to bring them back.

## How the repo is laid out

```text
packages/engine/   the battle engine: rules, arenas, the sandbox programs run in, recordings
apps/web/          the game in the browser: React, the Monaco editor, the battle view
docs/adr/          decisions that are expensive to change, and why they were made
docs/agents/       how coding agents work in this repo: issue tracker, labels, domain docs
GLOSSARY.md        the project's vocabulary
```

The engine knows nothing of the browser: the same battle, from the same programs, arena and seed, gives the same recording in a browser worker and in Node. Players' programs run in QuickJS compiled to WebAssembly; see [docs/adr/0001-programs-run-in-quickjs-webassembly.md](docs/adr/0001-programs-run-in-quickjs-webassembly.md).

Issues and specs are tracked in [GitHub Issues](https://github.com/whereareyoumurphy/CompileAndConquer/issues).

## Contributions and licence

This is a personal project, and it does not take outside contributions. Pull requests from other people will not be merged.

There is no licence. You are welcome to read the code, but not to reuse it: no permission is given to copy, change or redistribute it, beyond what GitHub's terms allow for viewing and forking a public repo.
