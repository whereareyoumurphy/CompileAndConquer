---
status: accepted
---

# Programs run in QuickJS compiled to WebAssembly

A battle must replay identically from the same programs, arena and seed, and a program must not be able to stall a battle or reach anything beyond its own robot. Nothing built into the browser can cap CPU use deterministically (workers and iframes only offer a wall-clock kill), so programs run in the QuickJS interpreter compiled to WebAssembly, via `quickjs-emscripten`, with one runtime per robot. The CPU budget is a count of work done, never a measure of time.

## Considered Options

- **SES Compartments plus counters injected into the program's source.** Native speed, but its former maintainers called the meter "not airtight", memory is unbounded, and the gaps need a wall-clock backstop that breaks determinism. This is the named fallback if the QuickJS benchmark fails.
- **Web Worker or sandboxed iframe alone.** No deterministic meter, and no equivalent on a server.
- **JS-Interpreter.** Exact step count, but ES5 only and about 200 times slower than native.

## Consequences

- Programs run slower than native JavaScript. A benchmark (2026-12-22, branch `prototype/quickjs-benchmark`) ran an eight-robot, 5400-tick battle's worth of a representative program in about one second in Chrome, Edge, Firefox and Node, with identical meter counts in all four, so the fallback was not needed.
- The tick budget is 5 meter units, the setup budget 50, and each robot's memory cap 16 MB. The stock meter is too coarse to act as a gauge (a typical tick uses about 1% of a unit); it is a guard against runaway programs.
- The robot API is synchronous: no `await`, no callbacks.
- Programs have no dates, timers or built-in random function; the seeded `random` is their only source of randomness.
- The QuickJS version is part of the ruleset. It is pinned and recorded with every battle, and a recording must be watchable without re-running the programs, because a different version may count work differently.
- The stock build's meter is coarse (it checks once per 10,000 internal checkpoints). A custom build with a finer meter is taken on only if the benchmark shows a need.
- The whole battle engine, including every robot's runtime, runs in one Web Worker. Cancelling a battle abandons it; wall-clock time never changes a result.
- The same binary runs in Node, so battles can later be computed on a server with the same outcome.

Research: `docs/research/sandboxing-player-programs.md` on branch `research/sandboxing-player-programs`.
