# Sandboxing and metering player programs

Research for [issue #3](https://github.com/whereareyoumurphy/BattleBots/issues/3). Researched 2026-12-22.

This file reports facts and trade-offs. It does not make the choice; a later ticket does.

## The question

How can a player's JavaScript/TypeScript program run in the browser so that it:

- **(a) Isolation**: cannot reach the DOM, network, storage or other robots' data;
- **(b) Metering**: has its CPU use capped per tick, so an infinite loop cannot stall a battle;
- **(c) Determinism**: sees no wall-clock time and no unseeded randomness;

with acceptable performance at about 10 robots per tick, and ideally the same approach running server-side in Node later?

## How to read this

- Every sourced claim has its URL beside it.
- **Reasoning** marks a conclusion drawn from the sources, not stated by them.
- **Unverified** marks something that could not be confirmed from a primary source.
- No option was benchmarked for this ticket. Performance statements are the sources' own or reasoning.

## Summary

| Option | Isolation | Metering | Deterministic meter? | Performance | Node |
|---|---|---|---|---|---|
| Web Worker alone | Weak: no DOM, but network and origin storage are open unless CSP applies | Main-thread watchdog plus `terminate()` | No, wall-clock | Native JIT speed; async message round trip per robot per tick | `worker_threads`, which is not a sandbox |
| Sandboxed iframe alone | Good for origin and storage; network needs CSP | None; a loop may freeze the page | n/a | Native JIT speed; async messages | No equivalent |
| Sandboxed iframe + CSP + worker | Strongest browser-native combination | Watchdog plus `terminate()` | No, wall-clock | Native JIT speed; two async hops per tick | No equivalent |
| QuickJS compiled to WebAssembly | Strong: guest sees only what the host exposes | Interrupt handler; can count instead of timing; memory and stack limits | Yes with a count, but coarse | Interpreter, no JIT; synchronous calls | Yes, same code |
| JS-Interpreter (JS in JS) | Strong, ES5 only | Exact `step()` count | Yes, exact | "about 200 times slower than native" | Yes |
| SES `Compartment` | Strong for authority; none for availability or memory | None | n/a (clock and RNG removed by default) | Native JIT speed; synchronous | Yes |
| Source instrumentation | None by itself | Injected counters at loops and function entries | Yes, but "not airtight" | Native JIT speed plus a check per loop iteration or call | Yes |
| ShadowRealm | Integrity only | None | n/a | n/a | Not shipped anywhere |

Three findings cut across the options:

1. **No browser-native mechanism meters CPU deterministically.** Workers, iframes, SES and ShadowRealm offer at most a wall-clock kill, and the same program can pass on a fast machine and be killed on a slow one (reasoning). That conflicts with "same programs, arena and seed always give the same battle".
2. **The only deterministic meters found are counts**: an interpreter's step or interrupt count, injected source counters, or an engine with built-in metering.
3. **Two first-party teams moved away from the lighter approaches.** Figma replaced a same-realm shim with QuickJS in WebAssembly for security; Agoric replaced source-transform metering with engine-level metering. Details below.

## Option 1: Web Workers

### Isolation

- A worker has no DOM: "you can't directly manipulate the DOM from inside a worker". https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers
- It still has `fetch`, XMLHttpRequest, WebSocket, EventSource, IndexedDB, BroadcastChannel, Web Crypto, `performance`, timers, `importScripts` and nested workers. https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Functions_and_classes_available_to_workers
- `WorkerGlobalScope` also exposes `caches`, `indexedDB`, `navigator` and `location`. https://developer.mozilla.org/en-US/docs/Web/API/WorkerGlobalScope
- So a same-origin worker shares the game's origin storage and network access by default (reasoning from the lists above).
- Network can be blocked with CSP. A worker takes its CSP from its own script response, except that `blob:` and `data:` workers inherit their creator's policy. https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy
- `connect-src` governs `fetch`, XHR, EventSource and WebSocket. https://w3c.github.io/webappsec-csp/
- Deleting globals is not a boundary:
  - `import()` is syntax, "not a function", so it cannot be deleted; only CSP stops it. https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/import
  - The `Function` constructor "creates functions which execute in the global scope only", so `(function(){}).constructor("return this")()` reaches the real global unless CSP omits `unsafe-eval`. https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Function/Function
- Reasoning: one worker per robot isolates robots from each other; one shared worker does not, because the robots share a global.

### Metering

- `terminate()` "immediately terminates the Worker... it is stopped at once". https://developer.mozilla.org/en-US/docs/Web/API/Worker/terminate
- The spec's terminate steps include "Abort the script currently running in the worker", so it does stop an infinite loop. https://html.spec.whatwg.org/multipage/workers.html
- No source consulted describes a way to preempt a worker from inside. The available pattern is a main-thread timer, then `terminate()`, then re-create the worker, which loses the robot's state (reasoning).
- Re-creation is not cheap: workers are "relatively heavy-weight", with "a high start-up performance cost, and a high per-instance memory cost". https://html.spec.whatwg.org/multipage/workers.html
- Memory use is not capped by any worker API found.

### Determinism

- The watchdog is wall-clock, so whether a slow program is killed depends on the machine (reasoning).
- `performance.now()`, `Date`, `Math.random` and `crypto` are present. They can be overwritten before player code loads, but the override is only as strong as the global-hiding caveats above (reasoning).
- "Each `WorkerGlobalScope` has its own event loop" (https://developer.mozilla.org/en-US/docs/Web/API/WorkerGlobalScope), so replies arrive in scheduling order. The host must apply them in a fixed robot order (reasoning).

### Performance

- Player code runs at native JIT speed.
- `postMessage` data "is copied, not shared". https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers
- Figma measured "overhead on the order of 0.1ms per round-trip". https://www.figma.com/blog/how-we-built-the-figma-plugin-system/
- Every tick becomes asynchronous. A synchronous wait needs `Atomics.wait` on a `SharedArrayBuffer`, which:
  - "cannot be used in the main thread" (https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Atomics/wait);
  - requires cross-origin isolation (https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer), meaning COOP and COEP response headers (https://web.dev/articles/coop-coep). A static host must allow custom headers.

### Node

- `worker_threads` exists but is not a sandbox: "Most Node.js APIs are available inside of it". https://nodejs.org/api/worker_threads.html
- Its `resourceLimits` cover heap, code range and stack only; there is no CPU limit. Same URL.
- So the browser design does not carry over; the server would need a different isolation layer (see "Node-only options").

## Option 2: Sandboxed iframes

### Isolation

- `sandbox="allow-scripts"` without `allow-same-origin` gives the frame "a special origin that always fails the same-origin policy". https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe
- The framed document "has no access to data stored in any origin's cookies or any other storage mechanisms". https://web.dev/articles/sandboxed-iframes
- The sandbox does not block network. That needs CSP on the framed document; a `srcdoc` document inherits the parent's policy. https://html.spec.whatwg.org/multipage/browsers.html
- The iframe `csp` attribute is experimental and not Baseline. https://developer.mozilla.org/en-US/docs/Web/API/HTMLIFrameElement/csp

### Metering

- None. An iframe has no `terminate()`.
- No spec guarantees a separate thread or process, so a loop in the frame may freeze the page.
- Desktop Chromium since 127 moves sandboxed documents "into a separate process from their parent or opener", but Android applies this only partially and Android WebView and Chrome for iOS not at all. https://chromium.googlesource.com/chromium/src/+/main/docs/process_model_and_site_isolation.md
- `Origin-Agent-Cluster` "should not be viewed as a security feature". https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Origin-Agent-Cluster
- Unverified: Firefox and Safari behaviour for sandboxed frames.

### Combination: worker inside a sandboxed, CSP-locked iframe

- Reasoning from the inheritance rules above: a `blob:` worker created inside the frame inherits the frame's opaque origin and CSP. That gives no storage, no network, its own thread and `terminate()`.
- This is the strongest browser-native isolation, but metering is still the wall-clock watchdog, and each tick is two async hops (parent to iframe to worker).

### Node

- Iframes are an HTML construct; there is no Node equivalent (reasoning).

## Option 3: QuickJS compiled to WebAssembly

The main package is `quickjs-emscripten`. https://github.com/justjake/quickjs-emscripten

### Isolation

- "By default, no host functionality is exposed to code running inside QuickJS." https://github.com/justjake/quickjs-emscripten/blob/main/README.md
- The guest lives in the WebAssembly module's memory. The host adds each API function explicitly.
- Each robot can have its own runtime: "You should create separate runtime instances for untrusted code from different sources for isolation", with separate WebAssembly modules available as a stronger option. https://github.com/justjake/quickjs-emscripten/blob/main/packages/quickjs-emscripten-core/src/runtime.ts
- Values cross through handles that must be disposed manually. (README)
- Caveat from the README: the library "has not been audited. Please use with care in production settings."

### Metering

- `runtime.setInterruptHandler(fn)`: returning `true` stops the guest. (runtime.ts, URL above)
- The bundled `shouldInterruptAfterDeadline` helper compares `Date.now()` to a deadline, so it is wall-clock. https://github.com/justjake/quickjs-emscripten/blob/main/packages/quickjs-emscripten-core/src/interrupt-helpers.ts
- A count works instead; the README's own example is `runtime.setInterruptHandler(() => ++interruptCycles > 1024)`.
- What the count measures, from `quickjs.c` (https://github.com/bellard/quickjs/blob/master/quickjs.c):
  - QuickJS polls at jumps, conditional branches, function calls, and some built-in loops, not at every instruction.
  - It calls the handler once per `JS_INTERRUPT_COUNTER_INIT` polls, which is 10000.
  - No exact instruction or gas counter was found.
- So a count-based budget is coarse: steps of 10,000 polls, unless the constant is patched and the WebAssembly rebuilt. Reasoning: it should be the same on every machine for the same binary and inputs, because only guest execution drives the counter. This was not tested.
- The interrupt exception is uncatchable by guest `try/catch`, and the context stays usable afterwards; the project's test "interrupts infinite loop execution" reads a global after interrupting. https://github.com/justjake/quickjs-emscripten/blob/main/packages/quickjs-emscripten/src/quickjs.test.ts
- `setMemoryLimit` and `setMaxStackSize` cap memory and stack per runtime. (README)
- The browser's own `WebAssembly` API has no fuel or gas feature (checked against MDN's member list, not the spec text). https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface
- Standalone runtimes do: Wasmtime's fuel "should be used when deterministic yielding or trapping is needed". https://docs.wasmtime.dev/api/wasmtime/struct.Config.html That is server-only and would count differently from any in-browser meter.

### Determinism

- The guest has `Date` and `Math.random` by default, both backed by `gettimeofday` in `quickjs.c`; `Math.random` is seeded from the clock.
- `Date` can be omitted through the context's `intrinsics` option. https://github.com/justjake/quickjs-emscripten/blob/main/packages/quickjs-emscripten-core/src/types.ts
- Reasoning: the host would replace `Math.random` on the guest global with a seeded one. The README does not document this.
- WebAssembly has "limited, local, nondeterminism": NaN bit patterns, threads, relaxed SIMD and resource exhaustion. https://github.com/WebAssembly/design/blob/main/Nondeterminism.md
- Unverified: whether NaN bit patterns can become visible to guest JavaScript.

### Performance

- QuickJS is an interpreter with no JIT. Its site describes a "Fast interpreter with very low startup time" and a runtime lifecycle of "less than 300 microseconds". https://bellard.org/quickjs/
- No first-party speed comparison against JIT engines was found. Figma says only that the approach is "somewhat slower for certain plugins". https://www.figma.com/blog/an-update-on-plugin-security/
- Host-to-guest calls are synchronous in the sync build, so a tick can stay a plain loop over robots (reasoning). The cost per call is undocumented.
- The asyncify build is "2x the size of sync" and "40% the speed of sync"; it is only needed if guest code must await host promises. https://github.com/justjake/quickjs-emscripten/blob/main/doc/quickjs-emscripten-core/README.md
- Download size: about 650 KB unpacked for the release sync variant. https://registry.npmjs.org/@jitl/quickjs-wasmfile-release-sync/latest
- The guest runs JavaScript only. TypeScript must be transpiled first (for example TypeScript's `transpileModule`, sucrase or esbuild-wasm; not investigated).

### Node

- "Supports browsers, NodeJS, Deno, Bun, Cloudflare Workers". (README) The same engine binary would run on both sides.

### Maintenance and prior use

- Latest release 0.32.0 on 2026-02-16; the previous one was 2024-09-07. https://registry.npmjs.org/quickjs-emscripten
- It vendors QuickJS 2025-09-13 and quickjs-ng v0.12.1; upstream is ahead of both. https://github.com/justjake/quickjs-emscripten/blob/main/CHANGELOG.md
- Figma runs plugins this way with its own build: "We now use QuickJS, a JavaScript VM written in C and cross-compiled to WebAssembly", described as "intrinsically more secure" than the same-realm shim it replaced. https://www.figma.com/blog/an-update-on-plugin-security/

## Option 4: JS-Interpreter (an interpreter written in JavaScript)

Source: https://neil.fraser.name/software/JS-Interpreter/docs.html

- **Isolation**: "secure by default... no external APIs except as provided by the developer".
- **Metering**: exact. "Infinite loops are handled by calling the `step` function a maximum number of times."
- **Determinism**: a step count is machine-independent (reasoning). Its handling of `Date` and `Math.random` is unverified.
- **Performance**: "about 200 times slower than native JavaScript."
- **Language**: ES5 only; "`let` or `Set` aren't implemented". Players would not get modern JavaScript, and TypeScript would need down-levelling.
- **State**: serializable, which would allow snapshots of a robot between ticks.
- **Risk**: "Pathological regular expressions can execute in geometric time".
- **Node**: runs server-side.
- **Maintenance**: active (last commit 2026-12-11). https://github.com/NeilFraser/JS-Interpreter. The npm package `js-interpreter` is a third-party fork. https://registry.npmjs.org/js-interpreter

## Option 5: SES / Hardened JavaScript (Compartments)

Source: https://github.com/endojs/endo/blob/master/packages/ses/README.md

### Isolation

- A `Compartment` is "an evaluation and execution environment with its own `globalThis`", "created without host-provided APIs". The guest gets only what the host endows.
- `lockdown()` freezes the built-ins to prevent prototype pollution; `harden()` is "a deep form of Object.freeze". https://docs.agoric.com/guides/js-programming/hardened-js
- `eval` and `Function` inside a compartment evaluate in that compartment's global, so they are not an escape.
- Caveats:
  - Compartments need `unsafe-eval` in the page's CSP. https://github.com/endojs/endo/issues/903
  - `lockdown()` affects the whole realm. Libraries that modify built-ins break. https://github.com/endojs/endo/blob/master/packages/ses/docs/guide.md Reasoning: the game's UI framework would run on frozen built-ins unless SES is confined to a worker or iframe.
  - Figma's earlier same-realm approach (the Realms shim, SES's predecessor) had "a class of issues" confusing objects across the boundary, and Figma left it. https://www.figma.com/blog/an-update-on-plugin-security/

### Metering

- None. "Hardened JavaScript does not protect the availability of a program." "Any party in the same agent, regardless of compartment isolation, can drop into an infinite loop". https://hardenedjs.org/
- No memory protection either: a compartment cannot protect "against an out-of-memory (OOM) attack". https://github.com/endojs/endo/blob/master/docs/lockdown.md#limitations
- Agoric, SES's main developer, meters in the engine instead: its contracts run in Moddable's XS engine, where "Metering is provided by low-level code in the JavaScript engine". https://github.com/Agoric/agoric-sdk/blob/master/packages/SwingSet/docs/metering.md

### Determinism

- Handled by default: "`Math.random`, `Date.now`, and the `new Date()` are disabled within compartments." https://github.com/endojs/endo/blob/master/docs/lockdown.md
- The host can endow a seeded random function.
- Error stacks are hidden on V8 and SpiderMonkey but "cannot" be on JavaScriptCore (README), so Safari may behave differently.

### Performance and Node

- Guest code runs as native JavaScript in the page's engine, synchronously (reasoning; not benchmarked).
- Runs in browsers and Node. Latest release `ses@2.4.1`, December 2026. https://github.com/endojs/endo/releases
- The TC39 Compartments proposal is Stage 1, so SES remains a shim. https://github.com/tc39/proposal-compartments

## Option 6: Source instrumentation

The player's code is rewritten before it runs, injecting a counter check that throws when a budget is spent. It provides metering only, so it must be paired with an isolation layer such as SES, a worker or an iframe.

### Existing examples

- React's `transform-prevent-infinite-loops` counts iterations of `while`, `for` and `do-while` loops and throws a `RangeError`. It does not cover `for...of`, `for...in` or recursion. https://github.com/facebook/react/blob/main/scripts/babel/transform-prevent-infinite-loops.js
- JS Bin's loop-protect is time-based (`Date.now()`, 100 ms), so not deterministic, and "does *not* protect against recursive loops". https://github.com/jsbin/loop-protect
- Agoric's `@agoric/transform-metering` was the most complete: counters in function bodies, loops, `catch` and `finally`, plus a replacement `RegExp`. Its README calls it "a loose, but deterministic way to interrupt Javascript code" and concedes "This technique is not airtight". https://cdn.jsdelivr.net/npm/@agoric/transform-metering/README.md
- That package is no longer in the Agoric SDK, which meters in the engine instead. https://github.com/Agoric/agoric-sdk/tree/master/packages

### Trade-offs

- **Determinism**: an injected count is the same on every machine.
- **Performance**: native JIT speed plus one check per loop iteration or call (reasoning; not benchmarked).
- **Node**: the transform is plain JavaScript and works identically.
- **Gaps** (reasoning, apart from Agoric's admission above):
  - A single built-in call can run unbounded with no check inside it: `"x".repeat(1e9)`, sorting a huge array, catastrophic regex backtracking.
  - `eval` and the `Function` constructor create unchecked code unless the isolation layer removes them.
  - Guest `try/catch/finally` can swallow the budget error unless every later check re-throws.
  - Getters, Proxy traps, generators and async functions all need covering.
  - Stack overflow depth varies by engine, so recursion needs its own depth counter.
  - Memory is not bounded at all.

## Option 7: ShadowRealm

- TC39 Stage 2.7 and not shipped by default in any browser verified. https://github.com/tc39/proposal-shadowrealm
- It "does not aim to provide availability protection as it is designed to share the same thread". https://github.com/tc39/proposal-shadowrealm/blob/main/explainer.md
- Not usable today, and it would not solve metering if it were.

## Node-only options for a later server move

These cannot run in the browser, so they matter only if the server is allowed a different sandbox from the browser.

- **`isolated-vm`**: separate V8 isolates with `memoryLimit` and a wall-clock `timeout`. It is "currently in *maintenance mode*", and its memory limit is "more of a guideline". https://github.com/laverdet/isolated-vm
- **Node `vm`**: "The `node:vm` module is not a security mechanism. Do not use it to run untrusted code." https://nodejs.org/api/vm.html
- **`vm2`**: "Project Discontinued", with "critical security issues". https://github.com/patriksimek/vm2
- **Node Permission Model**: "does not provide security guarantees in the presence of malicious code." https://nodejs.org/api/permissions.html

Reasoning: a different sandbox on the server would meter differently from the browser, so a battle replayed on the server could diverge from the same battle in the browser whenever a robot hits its limit.

## Prior art in programming games

- **Screeps** (server-side): CPU is "a duration of time in milliseconds during which your game script is allowed to run within one tick". https://docs.screeps.com/cpu-limit.html It uses `isolated-vm` (https://screeps.com/forum/post/9318). Time-based limits suit a persistent world; they are not deterministic.
- **Bitburner** (browser): no CPU cap. "If your game is frozen or stuck in any way, then the most likely culprit is an infinite loop in your script." https://github.com/bitburner-official/bitburner-src/blob/stable/src/Documentation/doc/en/programming/game_frozen.md
- **Elevator Saga** (browser): `eval(code)` in the page, with no sandbox. https://github.com/magwo/elevatorsaga/blob/master/base.js
- **Figma plugins** (browser, not a game): same-realm shim, then QuickJS in WebAssembly. https://www.figma.com/blog/how-we-built-the-figma-plugin-system/

## Relevance to a later custom robot language

Reasoning, not sourced. The map keeps a BASIC-like robot language possible later.

- An interpreter the game writes itself in TypeScript controls its own dispatch loop, so it can count every statement exactly, expose only the robot API, and behave identically in the browser and Node. Isolation, metering and determinism come by construction.
- The sandbox choice in this ticket therefore applies to the JavaScript/TypeScript path only. A custom language would not need any of the options above.
- If the per-tick budget is defined in abstract units set by the game, not in engine-specific counts, a later language could share the same budget concept.

## Which options look strongest, and why

Not a decision; the later ticket chooses.

- **QuickJS in WebAssembly** is the only surveyed option that covers all three requirements in one mechanism and runs unchanged in Node. Its costs are interpreter speed, a coarse meter (10,000-poll steps unless rebuilt), manual handle management, and a library that is unaudited and slowly released.
- **SES plus source instrumentation, in a worker** keeps native speed and modern JavaScript, and also runs in Node. Its costs are that the meter is "not airtight" by its former maintainers' own account, memory is unbounded, and a worker watchdog is still needed as a backstop, which reintroduces a non-deterministic kill for the cases the counter misses.
- **Worker or iframe alone** cannot give deterministic metering and has no Node equivalent, so it fits only as an outer layer around another option.
- **JS-Interpreter** has the best meter (exact) but the worst speed and ES5 only.

## Open questions for the decision ticket

- How much CPU does a robot need per tick? Whether an interpreter is fast enough depends on this, and nothing here measured it. A prototype with 10 robots would answer it.
- Is a meter granularity of 10,000 QuickJS polls fine enough, or is a rebuilt binary with a smaller constant acceptable?
- Is the count from QuickJS's interrupt handler really identical across browsers and Node for the same binary? Expected, but untested.
- Must a server replay reproduce a browser battle exactly? If so, the server needs the same sandbox and meter as the browser.
- What happens to a robot that exceeds its budget: skip the tick, or be destroyed? With QuickJS the context survives an interrupt; with a terminated worker the robot's state is lost.
