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
- The stock build cannot enforce the memory cap by itself. Its memory limit refuses any single allocation larger than the cap, but otherwise counts allocations rather than bytes (the build reports `malloc_usable_size unavailable`), so a program making many smaller allocations could take about 2 GB under a "16 MB" limit. Found on 2026-12-23 while building the sandbox; the benchmark's memory check had missed it. The engine therefore measures each program's real memory itself (QuickJS's memory usage report) at every meter unit a turn uses, after any turn that used one or ended in an error, and otherwise once every 30 ticks, and shuts the program down if it is over the cap. Until 2026-12-31 it did not measure during a turn, and a program could take 1 GB in setup. A program can still overshoot the cap between two units: usually by a few megabytes, but filling large arrays is one step that uses almost no budget, so a program that does only that can still take about 2 GB. A custom build would close that gap.
- A program's stack is limited to 32 KB, about 180 nested calls. With the default or a larger limit, deep recursion overflows the WebAssembly stack underneath before QuickJS notices, which crashes the host instead of giving the program an error. Tested in Node only.
- A program is also read with that limit when it is checked. Reading it without one crashed on several hundred lists inside each other, and let through programs that the engine then could not read. When QuickJS overflows while looking ahead, it blames something else, such as a missing parameter. So a program it refuses is read again with 1 KB less stack: a mistake stays in its place, and an overflow comes sooner. A mistake in a program that needs that last 1 KB is put down to its nesting too.
- The stock build cannot say which line a program had reached when its budget ran out. The error it raises names only where the running function last made a call, or where that function begins. Found on 2026-12-23 while building logs. An overrun's note in the log therefore carries a line in the function that was running, not the exact line; errors a program throws carry their exact line.
- The robot API is synchronous: no `await`, no callbacks.
- Programs have no dates, timers or built-in random function; the seeded `random` is their only source of randomness.
- The QuickJS version is part of the ruleset. It is pinned and recorded with every battle, and a recording must be watchable without re-running the programs, because a different version may count work differently.
- The stock build's meter is coarse (it checks once per 10,000 internal checkpoints). A custom build with a finer meter is taken on only if the benchmark shows a need.
- The whole battle engine, including every robot's runtime, runs in one Web Worker. Cancelling a battle abandons it; wall-clock time never changes a result.
- The same binary runs in Node, so battles can later be computed on a server with the same outcome.

Research: `docs/research/sandboxing-player-programs.md` on branch `research/sandboxing-player-programs`.
