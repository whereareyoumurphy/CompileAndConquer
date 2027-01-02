# Running players' programs safely on a server

Research for [issue #206](https://github.com/whereareyoumurphy/CompileAndConquer/issues/206), part of the map in [issue #203](https://github.com/whereareyoumurphy/CompileAndConquer/issues/203).

Researched on 2027-01-02. This document reports facts and trade-offs. It does not make the choice; [issue #212](https://github.com/whereareyoumurphy/CompileAndConquer/issues/212) does. It builds on [`sandboxing-player-programs.md`](https://github.com/whereareyoumurphy/CompileAndConquer/blob/research/sandboxing-player-programs/docs/research/sandboxing-player-programs.md), which compared sandboxes for the browser, and on [`hosting-with-a-server.md`](https://github.com/whereareyoumurphy/CompileAndConquer/blob/research/hosting-with-a-server/docs/research/hosting-with-a-server.md), which compared hosts. Neither is repeated here.

## Summary

**The sandbox the game already has is a real barrier, and a program needs two separate bugs to get from it to other players' data. But two things it does in the browser do not carry over to a server as they stand. The budget limits counted work, not time: a program that stays inside every rule made one tick take over four minutes. And one program pushed the Node process to 2 GB of memory before the memory cap stopped it. Everyone who runs strangers' code and has published how puts at least a separate process round the sandbox, and a limit by the clock round that. The battle itself does come out the same in Node as in three browsers; the checks already prove it every night.**

| Barrier round the programs | What it adds | What it leaves open | Cost |
|---|---|---|---|
| The sandbox alone, inside the server's one process (the engine as it is) | A program sees only what the engine gives it | A stalled battle stops the whole server. A QuickJS bug reaches every robot that shares the WebAssembly module. Node's own policy counts nothing inside one process as a barrier | None |
| A fresh WebAssembly module for each battle | A QuickJS bug stays inside one battle. The memory a battle took is given back | The same stall. The robots of one battle still share | 2 to 3 ms and 16 MB a module (measured) |
| A worker thread for each battle | The server keeps answering. The battle can be stopped from outside in about 10 ms (measured) | Not a security barrier. Its memory limits do not cover WebAssembly (measured) | About 6 to 30 ms to start and 12 MB (measured) |
| A separate process for battles | Its own memory. Can be killed. Can be run without the database's password, as another user | Shares the operating system's kernel with the rest | About 130 ms to start and 67 MB (measured on Windows) |
| That process confined by Linux (systemd, control groups, nsjail, bubblewrap) | Real ceilings on memory and processor. No network. No writable files | A kernel bug. Does not exist on Windows, so it runs differently on the owner's computer | No money. Configuration to write and keep |
| A container (Docker) | The same Linux confinement, packaged. Runs on the owner's computer too | A kernel or container-runtime bug; escapes were published in 2024 and 2025 | No money. Start-up time not found |
| gVisor | A second, small kernel between the program and the real one | Needs Linux and a host that lets it be installed | No money. Slower system calls; plain computing is not slowed, by its own account |
| A small virtual machine (Firecracker) | A kernel of its own for each machine | Needs a host that exposes virtualisation; Hetzner's cloud servers do not | Starts in 125 ms with 5 MB of overhead, by its own figures |
| A platform that isolates for you (Fly Machines, Cloudflare Workers, Cloud Run, Lambda, sandbox services) | The platform's own barrier, kept up to date by them | Most bill by use, and several have no hard cap on the bill | From $2 to $5 a month upwards |

Eight findings matter most:

1. **The budget is not a limit on time.** Measured today: a program that loops on nothing uses its whole budget in about 1.5 ms. A program that loops on one heavy built-in function, such as searching a 7 MB string, uses the same budget in 275 seconds. That was one tick of one robot. Regular expressions are the exception: they are counted properly.
2. **One program took 2 GB before the memory cap caught it.** ADR 0001 predicted this; it was measured today in Node. WebAssembly memory never shrinks, so a module that is kept for the next battle keeps the 2 GB.
3. **A worker thread can be stopped in the middle of a tick.** Measured with the game's own engine: 6 to 18 ms. Stopping a battle by the clock puts its outcome outside the rules, because the same battle might finish on a faster machine.
4. **The QuickJS inside the game's build is about a year old, and fixes for memory bugs have landed since.** Seven such fixes are in QuickJS's own history after the copy the game uses. Whether each bug can be reached in the game's build was not tested. The package that wraps QuickJS has had one release in two years.
5. **A QuickJS bug does not reach the server by itself.** WebAssembly keeps it inside the module's memory. There it could still read and change the other robots in the same module, including their programs, and ignore the budget. Getting out needs a second bug, in Node's WebAssembly engine or in the engine's own functions.
6. **Node does not promise to contain the code it runs.** Its security policy says so in terms. A fix that Chrome ships for its JavaScript engine reaches Node on no stated timetable; one example took 11 weeks.
7. **Others lost at the seams, not in the sandbox's core.** Judge0, vm2, Screeps and Figma's first design were all broken through the code round the sandbox, through a sandbox built in JavaScript itself, or through output shown to other players unescaped.
8. **A small server computes one ordinary battle per processor at a time, in one to three seconds, with 200 to 300 MB of memory each.** Memory for the recording, not the programs, is what fills it.

## How to read this

- Every sourced claim has its link beside it. Pages were read on 2027-01-02, most through a tool that returns extracts, so some quotations are fragments of a sentence. Open the link before relying on exact wording.
- **Measured** means it was tried for this ticket, on `main` at commit `be08dcb`, with Node 24.22.1 on the owner's Windows computer (an Intel Core Ultra 9 285H). The scripts were throwaway and were not kept. Most figures are from one to five runs, so treat them as rough.
- **Reasoning** marks a conclusion drawn from the sources, not stated by them.
- **Not verified** marks something that could not be confirmed.
- The map keeps the word "host" for the company that runs the server. So this document says "Node's side" or "the engine's own code" for what surrounds the sandbox inside the server.
- **WebAssembly** is the compact code format that browsers and Node both run; QuickJS, the small JavaScript engine that runs programs, is compiled to it. **V8** is the JavaScript and WebAssembly engine inside Node, Chrome and Edge. A **CVE** is a numbered public record of one security bug. A **memory bug** is a mistake in a program written in C that lets it read or write memory it should not.

## What the engine does today

Read from `packages/engine/src/sandbox.ts`, `battle.ts` and `ruleset.ts`, and from ADRs 0001 to 0003.

- `loadSandbox()` loads QuickJS once, as one WebAssembly module. Every robot in every battle computed with that sandbox gets a runtime of its own inside that one module, and so inside one shared block of memory.
- Each runtime is given a memory cap of 16 MB, a stack of 32 KB and a budget of 5 units a tick (50 in setup). A unit is 10,000 of QuickJS's checkpoints. The engine also measures each program's memory itself, because QuickJS's own limit undercounts.
- A program is given the robot API and nothing else. `Date` and `Math.random` are removed.
- The engine sets no upper limit on a battle's length: `runBattle` runs for whatever `timeLimit` it is handed. No limit on the length of a program was found in the engine or in the program check, apart from those on nesting and on re-reading.
- The program check converts TypeScript with Sucrase before anything reaches the sandbox (ADR 0003). Sucrase runs in the browser's or Node's own JavaScript, outside the sandbox. On a server it would be reading strangers' text directly.
- The recording of a battle is built in ordinary memory as the battle runs: one full frame a tick.

What the WebAssembly module can reach outside itself was read from the published 0.32.0 package. It can call 19 functions and nothing else:

- five that the wrapper library uses to call back into the engine's functions, check the budget and load modules;
- one that writes to the console;
- the clock and the time zone;
- a timer;
- one that asks for more memory;
- a few that stop the module or report an error.

There is no file system (the build has `FILESYSTEM=0`), no network, and nothing that runs text as code on Node's side. Source: the package itself, [`@jitl/quickjs-wasmfile-release-sync` 0.32.0](https://registry.npmjs.org/@jitl/quickjs-wasmfile-release-sync/-/quickjs-wasmfile-release-sync-0.32.0.tgz), and the build settings in [`Variant.mk`](https://raw.githubusercontent.com/justjake/quickjs-emscripten/main/templates/Variant.mk). The function names are shortened in the package, so which is which was read from their bodies.

## 1. Escapes: what is known, and how quickly fixes arrive

There are three layers, and each has its own record.

### QuickJS

The game's package says which QuickJS it contains: "Version 2025-09-13+f1139494 vendored to quickjs-emscripten on 2026-02-15". That commit is dated 2025-12-22 ([commit](https://github.com/bellard/quickjs/commit/f1139494d18a2053630c5ed3384a42bb70db3c53)). QuickJS has had one release since, on 2026-06-04, and work continues past it ([changelog](https://bellard.org/quickjs/Changelog)).

QuickJS is written in C, and memory bugs in it are found regularly. Public records for it include:

| Record | Published | What |
|---|---|---|
| CVE-2025-62490 to CVE-2025-62496 | 2025-10-16 | Seven bugs reported by Google, among them writes outside a buffer in the regular-expression and big-number code, and one described as "potentially resulting in memory corruption and arbitrary code execution in the context of the QuickJS runtime" |
| CVE-2025-12745 | 2025-11-05 | Reading past the end of a buffer when slicing an array buffer |
| CVE-2025-69653, CVE-2025-69654 | 2026-03-06 | Crashes in release 2025-09-13 |
| CVE-2026-88378 | 2026-09-24 | A write outside a buffer in the reader of saved bytecode, which the game does not expose to programs |
| CVE-2026-160249 | 2026-12-27 | Memory freed twice in `Iterator.zip` |

Each is at `https://nvd.nist.gov/vuln/detail/` followed by its number. Every fix dated 2025-12-22 or earlier is in the game's copy.

These fixes for memory bugs landed after the game's copy, so are not in it ([history](https://github.com/bellard/quickjs/commits/master)):

- 2026-03-21: "Fixed buffer overflow when the array is resized (#477)"
- 2026-03-21: "fixed TypedArray constructor semantics which removes a buffer overflow (#478)"
- 2026-03-21: "fixed buffer overflow in TypedArray.prototype.with (#492)"
- 2026-03-21: "fixed buffer overflow in Atomics with resizable typed arrays" (this build leaves Atomics out)
- 2026-03-21: "fixed use-after-free via re-entrant GC in FinalizationRegistry weak reference cleanup (#494)"
- 2026-10-26: "fixed a use after free in build_backtrace() on out of memory (#529…)"
- 2026-11-23: "added overflow checks for most array allocations and reallocations (#536, #535)"

Reasoning: the features involved were already in QuickJS at the game's commit, so several of these bugs are probably in the game's build. Not verified: no attack was tried against it. The last pair needs an array of about 1 GB, which the memory cap would refuse.

How the two QuickJS projects handle reports:

- **QuickJS** has no security policy and no private way to report. Bugs are reported and fixed in public issues. It is tested continuously by Google's OSS-Fuzz ([project file](https://github.com/google/oss-fuzz/blob/master/projects/quickjs/project.yaml)).
- **quickjs-ng**, the other version the wrapper library offers, had ten advisories in mid-2026, at least one rated critical. Since 2026-10-11 its policy reads "We no longer accept private security reports nor issue CVEs" ([policy](https://github.com/quickjs-ng/quickjs/blob/master/SECURITY.md)). The copy of it in the wrapper library, v0.12.1, is inside the affected range of several.

How long a fix took, from the public issue to the fix:

| Project | Bug | Reported | Fixed | Gap |
|---|---|---|---|---|
| QuickJS | #450 and #451, use of freed memory and reading past a buffer | 2025-10-20 | 2025-11-03 | 14 days |
| QuickJS | #477 and #478, writes outside a buffer | 2026-01-05 | 2026-03-21 | 75 days |
| QuickJS | #492 and #494 | 2026-03-20 | 2026-03-21 | 1 day |
| QuickJS | #535 and #536, overflows on 32-bit builds | 2026-07-01 | 2026-11-23 | 145 days |
| QuickJS | #644, memory freed twice | 2026-12-03 | 2026-12-12 | 9 days |
| quickjs-ng | #1296 | 2026-01-05 | 2026-01-07 | 2 days, released 34 days later |
| quickjs-ng | #1368 | 2026-02-28 | 2026-02-28 | the same day, released 21 days later |

A fix in QuickJS reaches the game only when the wrapper library, `quickjs-emscripten`, takes a new copy and releases. Its releases: 0.31.0 on 2024-09-07, then 0.32.0 on 2026-02-16, and none since ([registry](https://registry.npmjs.org/quickjs-emscripten)). It has no published advisories and no security policy. Its README says: "This project makes every effort to be secure, but has not been audited. Please use with care in production settings." ([README](https://github.com/justjake/quickjs-emscripten/blob/main/README.md)). The alternative is the game building QuickJS itself, which ADR 0001 already names for other reasons. ADR 0001 also makes the QuickJS version part of the ruleset, so taking a fix can change how work is counted.

### What a QuickJS bug gives an attacker when QuickJS is inside WebAssembly

WebAssembly's own security description says a module "executes within a sandboxed environment separated from the host runtime", and that programs "can't escape the sandbox without going through appropriate APIs". It also says what is not protected: "Data stored in linear memory can overwrite adjacent objects". Code cannot be injected, but "it is possible to hijack the control flow of a module using code reuse attacks against indirect calls" ([WebAssembly security](https://webassembly.org/docs/security/)).

So a memory bug in QuickJS gives control of the module's memory, and no more. Reasoning, from the wrapper library's source and the list of 19 functions above: with that control a program could

- read and rewrite every other runtime in the same module. In the engine as it is, that is the other robots in its battle, with their programs, and any later battle computed with the same sandbox;
- call any function the engine gave to any robot in that module, with any arguments, so act for another robot;
- ignore the budget and the memory cap, which are kept inside the same memory, and grow the module to its 2 GB ceiling;
- write to the server's console and start timers.

It could not run new code of its own, open a file or reach the network. The wrapper library says the same of its own layers: "You should create separate runtime instances for untrusted code from different sources for isolation. However, stronger isolation is also available (at the cost of memory usage), by creating separate WebAssembly modules" ([runtime.ts](https://github.com/justjake/quickjs-emscripten/blob/main/packages/quickjs-emscripten-core/src/runtime.ts)).

Figma has run plugins this way since 2019 and calls it "intrinsically more secure" than what it replaced ([Figma](https://www.figma.com/blog/an-update-on-plugin-security/)). No report from Figma of an escape through QuickJS or WebAssembly was found. Figma runs it in each user's browser, not on a server. Shopify runs QuickJS in WebAssembly on its servers, in the Wasmtime engine and not V8: "The strong sandbox of Wasm lets us run untrusted code with confidence" ([Shopify](https://shopify.engineering/javascript-in-webassembly-for-shopify-functions)).

### WebAssembly in V8, and Node

Getting out of the module needs a bug in V8's handling of WebAssembly, or in the engine's own functions that the module calls.

- V8 has such bugs. Examples from Chrome's records: CVE-2024-2887, "Type Confusion in WebAssembly", shown at the Pwn2Own contest in March 2024 ([Chrome release note](https://chromereleases.googleblog.com/2024/03/stable-channel-update-for-desktop_26.html)); CVE-2024-3833; CVE-2024-9859; CVE-2026-3542. Between three and six V8 bugs a year from 2023 to 2026 are on the US government's list of bugs used in real attacks ([CISA list](https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json)).
- V8's team says of its own record that 60% of the Chrome exploits caught from 2021 to 2023 began in V8, and that "roughly half of the bugs discovered and exploited in V8 affected one of its compilers" ([V8](https://v8.dev/blog/sandbox)).
- Reasoning: every one of those records assumes the attacker supplies the JavaScript or the WebAssembly that V8 compiles. Here V8 compiles only the game's own code and one fixed module. A player's program is data inside that module. Most of those bugs are therefore out of reach. What stays in reach is the fixed module running on data the attacker chooses, and the engine's own functions handling values the attacker chooses. No primary source addresses this case directly.

Node's position is plain. Its security policy lists what it trusts: "The code it is asked to run, including JavaScript, WASM and native code, even if said code is dynamically loaded". Its permission flags are "not a sandbox against malicious same-process code". Of V8's newer internal barrier: "The V8 sandbox is an in-process isolation mechanism internal to V8 that is not a Node.js security boundary." ([Node security policy](https://raw.githubusercontent.com/nodejs/node/main/SECURITY.md)).

How quickly fixes arrive in Node:

- Node 24 pins V8 13.6, a version Chrome has left behind. Node's maintainers write: "V8 branches in Node.js lack of an official maintenance process due to a missing LTS supported branch" ([maintaining V8](https://github.com/nodejs/node/blob/main/doc/contributing/maintaining/maintaining-V8.md)).
- One dated example: a memory bug in `JSON.parse` was fixed in V8 on 2026-10-01 and shipped in Node 26.15.1 on 2026-12-17, about 11 weeks later ([Node's post](https://nodejs.org/en/blog/vulnerability/december-2026-json-parse-vulnerability)). Node 24 was not affected.
- Node published security releases eight times in 2026, on no fixed schedule ([list](https://nodejs.org/en/blog/vulnerability)).
- Reasoning: because Node trusts the code it runs, a Chrome fix for a bug that needs hostile JavaScript is not a Node security bug by Node's own definition, and nothing commits Node to carrying it.
- Node 24 gets security fixes until 2028-04-30 ([schedule](https://github.com/nodejs/Release/blob/main/schedule.json)).

For comparison, Cloudflare runs strangers' code directly in V8 and says "the Workers patch gap is now under 24 hours" ([Cloudflare](https://developers.cloudflare.com/workers/reference/security-model/)).

### The program check

The program check runs Sucrase on a program's text in ordinary JavaScript. That cannot corrupt memory, but it can take time or run out of stack. ADR 0003 records both happening, and the patch and limits that answer them. On a server the check reads strangers' text outside the sandbox, so those limits carry the weight there. Reasoning, not a source.

## 2. Further barriers

Ordered from the weakest to the strongest.

### A fresh WebAssembly module for each battle

Measured: loading another module took 2 to 3 ms and 16 MB. It confines a QuickJS bug to one battle and gives memory back when the battle ends (see section 3). A module for each robot would confine a bug to one robot, at eight times the cost.

### A worker thread

A worker thread is a second thread inside the same Node process.

- It keeps the server answering while a battle is computed. Node's guide: "the Event Loop should orchestrate client requests, not fulfill them itself" ([Node guide](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop)).
- It can be stopped from outside: `worker.terminate()` will "Stop all JavaScript execution in the worker thread as soon as possible" ([Node docs](https://nodejs.org/api/worker_threads.html)). Measured with the engine inside the worker and a program stuck in one tick: 6 to 18 ms.
- It is not a security barrier: "Most Node.js APIs are available inside of it" (same page). It shares the process, its memory and its user.
- Its memory limits "only affect the JS engine, and no external data, including no `ArrayBuffer`s" (same page). Measured: a worker limited to a 32 MB heap filled a 200 MB WebAssembly memory without being stopped.
- Measured: eight empty workers started in about 6 ms each, with 12 MB each; one started alone took about 30 ms.

### A separate process

- It has its own memory and can be killed whatever it is doing.
- It can be started as a different user (`uid` and `gid` in [Node's docs](https://nodejs.org/api/child_process.html)) and without the database's password, so that a full escape finds only the battle it was given. Reasoning.
- Node's permission flags can deny a process the file system, child processes and workers, and children inherit them. But the docs say "This feature does not protect against malicious code", and on Node 24 they do not cover the network ([permissions](https://nodejs.org/docs/latest-v24.x/api/permissions.html)).
- Node warns about one process for each request: "your server might become a fork bomb" ([Node guide](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop)).
- Measured on Windows: a Node process that loads the engine and the sandbox started in about 130 ms and took 67 MB.

### Confinement by Linux

Linux can confine a process in ways Windows cannot, at no cost in money.

- **Control groups** cap real memory and processor use. At the memory limit "the OOM killer is invoked in the cgroup" ([kernel docs](https://docs.kernel.org/admin-guide/cgroup-v2.html)).
- **systemd**, which starts services on most Linux servers, sets these with a line each: `MemoryMax`, `CPUQuota`, `PrivateNetwork` ("configures only the loopback network device"), `ProtectSystem=strict`, `NoNewPrivileges`, `DynamicUser` ([systemd](https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html)).
- Two settings that look right do not fit Node. A limit on address space fails because V8 reserves "a large virtual memory cage per WebAssembly memory instance (currently typically 8GB…)" ([Node command line](https://nodejs.org/api/cli.html)). `MemoryDenyWriteExecute` "is incompatible with programs and libraries that generate program code dynamically at runtime", which V8 does.
- **nsjail**, **bubblewrap** and **isolate** wrap one process in the same kernel features. bubblewrap's own warning: "bubblewrap is not a complete, ready-made sandbox with a specific security policy" ([bubblewrap](https://raw.githubusercontent.com/containers/bubblewrap/main/README.md)). isolate's: "Running Isolate in containers is not recommended" ([isolate](https://www.ucw.cz/isolate/isolate.1.html)).
- All of these share the server's kernel, so a kernel bug defeats them. None exists on Windows. On the owner's computer they would run only inside Docker or another Linux layer.

### Containers

- Docker says containers "are, by default, quite secure; especially if you run your processes as non-privileged users" ([Docker](https://docs.docker.com/engine/security/)). Its pages read did not say for or against untrusted code.
- "By default, a container has no resource constraints" ([Docker](https://docs.docker.com/engine/containers/resource_constraints/)). Limits are flags: `--memory`, `--cpus`, `--pids-limit`, `--network none`, `--read-only`, `--cap-drop ALL`.
- Escapes from the program underneath Docker were published in 2024 (CVE-2024-21626, fixed in [runc 1.1.12](https://github.com/opencontainers/runc/security/advisories/GHSA-xr7r-f8xq-vfvv)) and in November 2025 (CVE-2025-31133 and two others, [advisory](https://github.com/opencontainers/runc/security/advisories/GHSA-9493-h29p-rfm2)). Reasoning: they mostly need control of how the container is set up, which a player's program would not have.
- AWS explains why it did not rest Lambda on containers: "their reliance on a single operating system kernel means that there is a fundamental tradeoff between security and code compatibility" ([Firecracker paper](https://www.usenix.org/system/files/nsdi20-paper-agache.pdf)).

### gVisor

gVisor is "an application kernel that implements a Linux-like interface", written in Go, so that "No system call is passed through directly to the host" ([gVisor](https://gvisor.dev/docs/), [security](https://gvisor.dev/docs/architecture_guide/security/)). It needs Linux 5.9 or later and no virtualisation. Its cost is "higher per-system call overhead", while "there is no runtime cost imposed for CPU operations" ([performance](https://gvisor.dev/docs/architecture_guide/performance/)). A battle is almost all computing. Not verified: whether Node 24 runs cleanly under it, and which hosts allow it to be installed.

### Small virtual machines

Firecracker starts a virtual machine in "`<= 125 ms`" with "memory overhead `<= 5 MiB`" for the machine itself ([specification](https://raw.githubusercontent.com/firecracker-microvm/firecracker/main/SPECIFICATION.md)). It "requires read/write access to `/dev/kvm`" ([getting started](https://raw.githubusercontent.com/firecracker-microvm/firecracker/main/docs/getting-started.md)). Hetzner's cloud servers do not allow that: nested virtualisation "is not possible on cloud server" ([Hetzner](https://docs.hetzner.com/cloud/servers/faq/)). Each machine also needs a Linux kernel and a Node process inside it.

### Platforms that isolate for you

| Platform | Its barrier | Limits that matter | Price | Hard cap on the bill |
|---|---|---|---|---|
| Fly.io Machines | "Application code runs in Firecracker microVMs" ([Fly](https://docs.fly.io/reference/architecture)) | The cheapest processors are shared: 5 ms in every 80 ms, with saved-up bursts ([Fly](https://docs.fly.io/machines/cpu-performance)) | $2.19 a month for 256 MB, $6.70 for 1 GB ([pricing](https://docs.fly.io/about/pricing)) | No: "It doesn't stop your Machines… and it doesn't cap your bill" ([billing](https://docs.fly.io/about/billing)) |
| Cloudflare Workers | V8 isolates, then "Linux namespaces and `seccomp`" round the process ([security model](https://developers.cloudflare.com/workers/reference/security-model/)) | 128 MB including WebAssembly; 5 minutes of processor at most ([limits](https://developers.cloudflare.com/workers/platform/limits/)) | $5 a month, with 30 million processor-milliseconds ([pricing](https://developers.cloudflare.com/workers/platform/pricing/)) | Partly, since November 2026: "A limit does not guarantee a maximum invoice amount." ([spend management](https://developers.cloudflare.com/billing/manage/spend-management/)) |
| Google Cloud Run | gVisor or a small virtual machine ([Cloud Run](https://docs.cloud.google.com/run/docs/about-execution-environments)) | | 180,000 processor-seconds a month free ([pricing](https://cloud.google.com/run/pricing)) | No ([budgets](https://docs.cloud.google.com/billing/docs/how-to/budgets)) |
| AWS Lambda | Firecracker | 30 minutes at most; up to 10 GB ([limits](https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html)) | 400,000 GB-seconds a month free ([pricing](https://aws.amazon.com/lambda/pricing/)) | No, alerts only ([budgets](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html)) |
| Vercel Sandbox | "Each sandbox runs in a Firecracker microVM" ([Vercel](https://vercel.com/docs/sandbox)) | | 5 processor-hours a month free; then $0.128 an hour ([pricing](https://vercel.com/docs/vercel-sandbox/pricing)) | Yes on the free plan |
| E2B | A virtual machine for each sandbox ([E2B](https://github.com/e2b-dev/infra)) | | About $0.05 a processor-hour; paid plan $150 a month ([pricing](https://e2b.dev/pricing)) | Not stated |
| Railway | Not stated | | $20 a processor-month by use ([pricing](https://railway.com/pricing)) | Yes |
| A rented server at a fixed price | None of its own | | From about €5.50 a month | Yes: "Your server's bill will never exceed its monthly price cap." ([Hetzner](https://www.hetzner.com/cloud/cost-optimized/)) |

Reasoning: these platforms separate one customer from another. They do not separate one battle from the next inside the game's own server, unless the game starts a machine or sandbox for each. On Fly.io, a second Machine that only computes battles and holds no passwords would be separated from the one with the database by Fly's virtual machine.

Deno, a rival to Node with a stricter permission system, is being wound down: "We will support the Deno runtime for another year… After that year we will end our development of the Deno runtime" ([Deno, 2026-10-09](https://deno.com/blog/cloudflare)). Its own advice for untrusted code was to add further layers in any case ([Deno security](https://docs.deno.com/runtime/fundamentals/security/)).

## 3. Limits: memory, processor time, battle time and the bill

### The budget does not limit time

The budget counts QuickJS's checkpoints, which sit at loops, jumps and calls. A call to a built-in function is one checkpoint however much work the function does. So the time one unit takes depends on what the program calls.

Measured: a battle of one test program against a robot that does nothing, stopped from outside after 40 seconds (400 seconds for the string search). Every program stayed inside the rules: the engine cut its turn short at 5 units, as for any overrun.

| What the tick handler does | Time for one tick of that one robot |
|---|---|
| An empty loop | About 1.5 ms |
| A regular expression built to backtrack without end | No measurable extra: the regular-expression code checks the budget itself |
| Fills a 12 MB typed array, again and again | 8 to 11 s |
| Copies a 12 MB typed array onto itself | 11 to 13 s |
| Searches a 1.5-million-number typed array | 25 s |
| Searches a 7 MB string for something not there | 275 s |
| Searches a 500,000-item array; joins a 200,000-item array; sorts a million numbers; sorts 20,000 numbers as text; repeats a string to 8 MB; writes 100,000 numbers as JSON | Each over 40 s, when it was stopped |

A three-minute battle is 4,320 ticks. At ten seconds a tick, one such robot makes it take 12 hours. [`hosting-with-a-server.md`](https://github.com/whereareyoumurphy/CompileAndConquer/blob/research/hosting-with-a-server/docs/research/hosting-with-a-server.md) measured only the empty loop, and listed the slowest battle a program can cause as not verified. This is that figure: there is no useful upper limit.

In the browser this harms only the player who wrote it, who can cancel the battle. On a server it holds a processor for as long as it is allowed to.

Battlecode, a programming contest at MIT, counts work as the game does and has the same gap: library calls there have "fixed or zero cost", and "bypassing the bytecode limit" is a named way to be disqualified ([2012 specification](https://s3.amazonaws.com/battlecode-releases-2012/docs/specs.html)).

What bears on it, as facts:

- The work one built-in call can do is bounded by the memory it works on, so by the memory cap. Reasoning: a smaller cap shortens the worst tick in proportion.
- ADR 0001 already names a custom build of QuickJS with a finer meter. A build that counted work inside built-in functions would close the gap, and would be a new ruleset.
- A limit by the clock, applied from outside, stops the battle whatever the program does. See below for what that does to the result.

### Memory

- ADR 0001 records that a program "can still take about 2 GB" between two measurements. Measured in Node today: one robot whose program fills large arrays took the Node process to 2,060 MB, in setup or in a tick, before the engine shut it down for going over the cap. The battle then finished normally, in about 3 seconds.
- 2 GB is the module's own ceiling: the package creates its memory with a maximum of 32,768 pages of 64 KB. Every robot in the module shares that ceiling.
- WebAssembly memory only grows. Measured: after a runtime that took 381 MB was closed, the module still held 381 MB. It is reused by the next runtime, and returned to the system only when the whole module is dropped.
- The wrapper library accepts a memory made by the caller, with a lower ceiling ([options](https://github.com/justjake/quickjs-emscripten/blob/main/doc/quickjs-emscripten-core/interfaces/CustomizeVariantOptions.md)). Measured: with a 64 MB ceiling, a program that took memory without end got an ordinary "out of memory" error at 63 MB, and the sandbox carried on working. The engine's `loadSandbox` does not offer this today.
- A worker thread's own limits do not cover this memory (section 2, measured).
- Past that, the limit is the operating system's: a control group or container limit kills the whole process, and every battle in it.
- An open report on the wrapper library from October 2026 describes the same undercounting that ADR 0001 found, and the same stack overflow ([issue 275](https://github.com/justjake/quickjs-emscripten/issues/275)). No maintainer had answered it.

### Time by the clock

- Inside one thread, nothing can interrupt a tick that is running except QuickJS's own checkpoint. Reasoning from how Node works: timers do not fire while the thread is busy.
- From another thread, `worker.terminate()` does (measured, 6 to 18 ms).
- From outside the process, killing it does. Linux can also cap processor seconds: at the limit the process "is sent a SIGXCPU signal", then killed ([getrlimit](https://man7.org/linux/man-pages/man2/getrlimit.2.html)).
- A battle stopped by the clock has no outcome under the rules. ADR 0001 says "wall-clock time never changes a result". Reasoning: a clock limit decides differently on a fast machine and a slow one, so what a stopped battle counts as has to be decided outside the engine. A program can also choose when to stall, for instance once it is losing.
- Every service that limits by time reports the cost of it. Screeps players see the same code use "40 to 200+" of their allowance, depending on "the serverload" ([Screeps forum](https://screeps.com/forum/post/6426)). Code judges tell operators to switch off processor speed scaling to keep timings steady ([DOMjudge](https://www.domjudge.org/docs/manual/main/install-judgehost.html)).

### What is sent in

The engine itself limits none of these. Each is a size a stranger could choose:

- the length of a battle in ticks;
- the length of a program, and how long the program check spends on it;
- how many battles one player asks for.

The log is limited by the ruleset (20,000 entries of 2,000 characters for each robot). The recording was 0.8 to 8.6 MB for the battles measured.

### The bill

A rented server at a fixed price cannot cost more, whatever a program does; it can only be slow. Platforms that bill by use turn a stalled battle into money, and Fly.io, AWS and Google state that their spending alerts do not stop anything (table in section 2). Cloudflare lets a limit be set for each request: "To prevent accidental runaway bills or denial-of-wallet attacks, configure the maximum amount of CPU time" ([Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)).

Free computing attracts abuse. GitLab reported "a massive uptick in abuse of free pipeline minutes" for mining currency in 2021 ([GitLab](https://about.gitlab.com/blog/prevent-crypto-mining-abuse)); Heroku ended its free plans in 2022 citing "an extraordinary amount of effort to manage fraud and abuse" ([Heroku](https://www.heroku.com/blog/next-chapter/)). A program in this game has no network and no way to send a result out except through a battle, so mining is not the risk; wasted processor time is. Reasoning.

## 4. How others do it, and what went wrong

### Screeps

Screeps runs every player's JavaScript on its servers all day.

- It began with Node's `vm` module, with players sharing a process. When one ran out of time, "the whole fork rather than vm is terminated", and "All the players contexts in this process disappear" ([architecture](https://docs.screeps.com/architecture.html)). Node says of that module: "The `node:vm` module is not a security mechanism. Do not use it to run untrusted code." ([Node](https://nodejs.org/api/vm.html)).
- In 2018 it moved to `isolated-vm`, which gives each player a separate V8 heap ([Screeps forum](https://screeps.com/forum/post/9317)). The rollout stopped the game at least once: "There is a critical error in isolated-vm integration, ticks are stopped currently" (same thread).
- Limits are by time: a processor allowance in milliseconds a tick, and "256 MB for each player. If you exceed this limit, your VM may be reset" ([changelog](https://blog.screeps.com/2018/03/changelog-2018-03-05/)).
- `isolated-vm` warns: "Running untrusted code is an extraordinarily difficult problem", and "It's a good idea to keep instances of `isolated-vm` in a different nodejs process than other critical infrastructure". Its memory limit is "more of a guideline": "A determined attacker could use 2-3 times this limit". It is in "maintenance mode" ([isolated-vm](https://github.com/laverdet/isolated-vm)). It had a critical advisory in August 2026: memory corruption reachable from inside ([advisory](https://github.com/laverdet/isolated-vm/security/advisories/GHSA-864f-rcv7-6rh4)).
- Players found a way to take more processor time than allowed, which slowed a server; staff wrote that it "went unnoticed for too long" ([Screeps forum](https://screeps.com/forum/post/16743)). How it worked was not published.
- The widely reported Screeps security problem was not on the server. Text that one player's program wrote was shown as HTML in other players' game windows, and the Steam version of the game could run commands on their computers. It was reported in August 2023, dismissed in July 2024 ("We do not see this as a serious security threat"), and fixed in January 2026 after it became news ([issue](https://github.com/screeps/screeps/issues/162), [researcher's account](https://outsidetheasylum.blog/screeps/)). Reasoning: robot names and logs written by one player and shown to another are this game's equivalent.

### Code judges

- **isolate**, from the programming olympiad, confines each run with Linux namespaces and control groups. It limits processor time first, with clock time "as a precaution against sleeping programs", and memory, processes, file size and network ([isolate](https://www.ucw.cz/isolate/isolate.1.html)).
- **DOMjudge**, used at the university world finals, runs submissions "inside a chroot environment" with control groups, and limits "primarily in CPU time" ([DOMjudge](https://www.domjudge.org/docs/manual/main/judging.html)).
- **Judge0** wraps isolate and was broken three times in 2024, each time through its own wrapper and not through isolate:
  - CVE-2024-28185: "The application does not account for symlinks placed inside the sandbox directory" ([advisory](https://github.com/judge0/judge0/security/advisories/GHSA-h9g2-45c8-89cf)). The researcher: "this file write is performed outside of the isolate sandbox!" ([write-up](https://tantosec.com/blog/judge0/)).
  - CVE-2024-28189: the fix for the first was bypassed ([advisory](https://github.com/judge0/judge0/security/advisories/GHSA-3xpw-36v7-2cmg)).
  - CVE-2024-29021: a submission with network access reached the judge's own database, which had a default password ([advisory](https://github.com/judge0/judge0/security/advisories/GHSA-q7vg-26pg-v5hr)).
  - Its Docker container ran with full privileges, which turned each into control of the server.
- **Piston** lists what it defends against: fork bombs, "runaway output", "out of drive space attacks", with network off by default. Its free public service closed on 2026-02-15 ([Piston](https://github.com/engineer-man/piston)).

### Other programming games

- **Battlecode** counts instructions and not time, because time "leads to problems such as nondeterminism", and so that "re-running the same match between the same bots produces exactly the same results" ([2024 specification](https://releases.battlecode.org/specs/battlecode24/3.0.5/specs.md.html)). The gap in its count is in section 3.
- **Halite III** ran each player's code as its own Linux user inside control groups, with the network blocked, 2 seconds a turn and 1 GB of memory ([worker source](https://raw.githubusercontent.com/HaliteChallenge/Halite-III/master/apiserver/worker/worker.py), [rules](https://halite3webapp.azurewebsites.net/learn-programming-challenge/developing-a-bot)).
- **Robocode Tank Royale** took the other road: "Bots are not running on the server like with the original Robocode game", so the server "will not be able to constrain how much CPU, RAM, disk space, etc. the bot is allowed to use" ([Tank Royale](https://robocode.dev/articles/tank-royale.html)).
- **Shopify Functions**, not a game, is the closest in design: a count of instructions ("11 million instructions"), 10 MB of memory, and "you can't use any randomizing or clock functionality" ([Shopify](https://shopify.dev/docs/api/functions/current)).

### Services that publish how they do it

- **Cloudflare**: "V8 is an extraordinarily complicated piece of technology, creating a wider "attack surface" than virtual machines." So "we apply another layer of sandboxing for defense in depth", and customers are grouped by trust "in the case a zero-day security vulnerability is found in V8" ([Cloudflare](https://developers.cloudflare.com/workers/reference/security-model/)).
- **AWS** put even its virtual machine monitor in a second cage, against "a hypothetical bug that allows the guest to inject code" ([Firecracker paper](https://www.usenix.org/system/files/nsdi20-paper-agache.pdf)).
- **Val Town** went through Node's `vm`, then `vm2`, then Deno. Of `vm2`: "sandbox escapes kept coming". Its lesson: "You can't really use JavaScript to build a JavaScript sandbox." It now runs each piece of code in "temporary Deno subprocesses of a Node.js server" ([Val Town](https://blog.val.town/blog/first-four-val-town-runtimes/)).
- **vm2** was abandoned in 2023 over "an escape so complicated that fixing it seems impossible", revived in October 2025, and closed dozens more advisories in 2026. Its README now says it "should not be your only line of defense" ([vm2](https://github.com/patriksimek/vm2), [2023 notice](https://github.com/patriksimek/vm2/issues/533)).
- **Figma** first ran plugins in the page's own JavaScript engine behind a shim, found flaws that "could have allowed code inside the sandbox to escape", and moved to QuickJS in WebAssembly ([Figma](https://www.figma.com/blog/an-update-on-plugin-security/)).
- **Fly.io**: "the most important attack surface you need to reduce is exposure to your network" ([Fly.io](https://fly.io/blog/sandboxing-and-workload-isolation/)).

### What went wrong, by kind

| Kind of failure | Examples |
|---|---|
| A sandbox written in JavaScript, inside the engine it guards | vm2; Figma's first design; Node's `vm` |
| The code round a sound sandbox | Judge0's file writes and privileged container; handing internal objects into `isolated-vm`; Screeps showing players' text as HTML |
| Using up the machine | Fork bombs, endless output and full disks (Piston's list); loops taking a server down (Val Town); one player's limit resetting everyone (Screeps) |
| Taking more than a fair share | Screeps' processor exploit; Battlecode's uncounted calls |
| Limits by time giving different answers | Screeps' varying processor figures; the steps judges take to steady their timing |
| Free computing abused | GitLab, GitHub and Heroku in 2021 and 2022 |

Reasoning: every operator found that has published its reasons, and that serves strangers, puts a process or a virtual machine round its language sandbox. Screeps is the one that runs `isolated-vm` without a documented outer layer. None of the games found separates each battle from the server as strongly as the general services do; what a game server holds is also worth less to a thief.

## 5. The same result in Node as in the browser

### What is already checked

`apps/web/src/determinism.browser.test.ts` computes a battle of eight robots, for a full three minutes, in each of the three arenas, twice: in the game's real Web Worker in a browser, and in Node. The robots scan, shoot, draw on random, log, make a mistake and overrun. It compares the two recording files by length and by a SHA-256 hash, so by every byte.

- On every pull request it runs in Microsoft Edge against Node 24.
- Every night it runs in Firefox and in WebKit, the engine behind Safari, against Node 24.
- All passed on 2027-01-02: the run on `main` and the nightly run.

So the answer today is yes, to the last digit, for those browsers on Linux on Intel-type processors.

### Why it holds

- JavaScript requires addition, subtraction, multiplication and division to give the exactly rounded answer: "Return 𝔽(ℝ(x) + ℝ(y))", and the same for the others ([specification](https://tc39.es/ecma262/multipage/ecmascript-data-types-and-values.html)).
- Square root is exact too. The specification's text is "Return 𝔽(the square root of ℝ(n))", and its list of functions whose accuracy is left open does not include it: "acos, acosh, asin, asinh, atan, atanh, atan2, cbrt, cos, cosh, exp, expm1, hypot, log, log1p, log2, log10, pow, random, sin, sinh, tan, and tanh" ([specification](https://tc39.es/ecma262/multipage/numbers-and-dates.html)). That is what ADR 0002 relies on. Checked today: the engine's code, outside its tests, calls none of the listed functions. It does write `2 ** 32` in three places in `battle.ts`, and the specification leaves the accuracy of `**` open as well: "an implementation-approximated Number value". Every engine in the check gives exactly 4,294,967,296, but that rests on the engines and not on the specification.
- V8 has changed its own sine and cosine several times, most recently to a new library during 2026 ([history](https://api.github.com/repos/v8/v8/commits?path=src/base/ieee754.cc)). Reasoning: Node 24's V8, version 13.6, is older than that change, and this is the kind of difference ADR 0002 found between Edge and Node. It will recur whenever the server and the browsers are on different V8 versions, which is always.
- Programs run in one fixed WebAssembly file, the same bytes everywhere. WebAssembly requires exact arithmetic: "Floating-point arithmetic follows the IEEE 754 standard" with "round-to-nearest ties-to-even" ([specification](https://webassembly.github.io/spec/core/exec/numerics.html)). Its stated exceptions are the bits of a not-a-number value, threads, one optional set of instructions, and running out of memory or stack ([design notes](https://github.com/WebAssembly/design/blob/main/Nondeterminism.md)).
- Checked in the 0.32.0 file: it uses no threads and none of the optional instructions, and it takes no mathematics from outside; its `Math` is compiled in. QuickJS turns every not-a-number into one fixed form before a program can look at it ([`quickjs.h`](https://github.com/justjake/quickjs-emscripten/blob/main/vendor/quickjs/quickjs.h)); tried on the installed build, four different ones read back as the same bytes.
- Two physics engines make the same promise on the same grounds. Rapier: "fully cross-platform deterministic", provided `Math.sin` and the like are avoided ([Rapier](https://rapier.rs/docs/user_guides/javascript/determinism/)). Box2D: "sqrtf is deterministic", while "atan2f gives different answers on different platforms" ([Box2D](https://box2d.org/posts/2024/08/determinism/)).

### What could still differ

| What | Why | Checked? |
|---|---|---|
| A server on an ARM processor | The rules are the same for ARM, but no run has compared it | No |
| Safari on a real iPhone or Mac | The nightly check uses Playwright's WebKit on Linux. A bug in Safari on Apple's ARM processors once broke this very library and is worked round in its source ([issue 166](https://github.com/justjake/quickjs-emscripten/issues/166)) | No |
| The game as built for release | The check runs the engine as the test runner serves it, not the minified build. Vite minifies the browser build and not a server build ([Vite](https://vite.dev/config/build-options#build-minify)), and Node can run the TypeScript as written ([Node](https://nodejs.org/api/typescript.html#type-stripping)). A minifier may work out sums in advance; a single `+ - * /` done in advance is exact, a power or a `Math` function may not be. Reasoning | No |
| A different version of the QuickJS package on the server and in the browser | Work may be counted differently. ADR 0001 pins the version and records it in every battle | Pinned, recorded |
| A different Sucrase, or a program converted in one place and not the other | ADR 0003: a program can tell which converter was used | Pinned |
| Running out of real memory | WebAssembly leaves it open whether a request for memory succeeds. A server short of memory could refuse what a browser granted, or the reverse | No |
| The depth of the stack | The 32 KB limit exists so that QuickJS reports an overflow before the stack underneath runs out (ADR 0001, "Tested in Node only") | In Node only |
| Numbers with thousands separators in two log notes | `log.ts` formats them with `toLocaleString("en-GB")`, which depends on language data built into Node or the browser. Official Node builds carry the full data ([Node](https://nodejs.org/api/intl.html)); a Node built without it would write the number differently | No |
| A battle stopped by the clock | Section 3: the server might stop a battle the browser would finish | Not applicable yet |
| A bug in one browser's engine | Such as the Safari one above | Cannot be ruled out |

The order of a sort is fixed by the specification when the comparison is consistent: "the sort is stable" ([specification](https://tc39.es/ecma262/multipage/indexed-collections.html)). The order of an object's own keys is fixed too: "in ascending chronological order of property creation" ([specification](https://tc39.es/ecma262/multipage/ordinary-and-exotic-objects-behaviours.html)). The clock and time zone reach the WebAssembly module, but the engine removes `Date` and `Math.random` from what a program sees.

## 6. How many battles a small server could compute at once

A battle is computed on one processor from start to finish, so a server computes as many at once as it has processors. Node's guide says the same of workers: "If you have 4 logical cores and 5 Workers, one of these Workers cannot make progress" ([Node guide](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop)).

Measured on the owner's computer, eight robots in the Open field arena, three minutes at most:

| | Time | Memory |
|---|---|---|
| One battle of the eight stand-in robots, 2,979 ticks | About 1.0 s | About 300 MB for the Node process |
| One battle of the eight sample robots, 1,141 ticks | About 0.3 s | |
| Eight stand-in robots in each of the three arenas, on GitHub's Linux machines (from `scripts/speedBaseline.json`) | 1.5 to 3.3 s | |
| Battles on other seeds, one worker thread | 2.3 s on average, 2.9 s at most | 380 MB for the process |
| Two workers at once | 0.96 battles a second | 674 MB |
| Four workers at once | 1.38 battles a second | 1,224 MB |
| Eight workers at once | 2.17 battles a second | 2,395 MB |

- Each battle being computed took 200 to 300 MB, nearly all of it the recording being built and Node's own memory, not the programs. Node frees it only when it needs to, so a lower limit may do; that was not tried.
- GitHub's machines took about three times as long as the owner's computer for the same battles. Reasoning: a small server's processor is likely to be nearer GitHub's than the owner's. That was not measured.
- Small servers priced today, from [`hosting-with-a-server.md`](https://github.com/whereareyoumurphy/CompileAndConquer/blob/research/hosting-with-a-server/docs/research/hosting-with-a-server.md) and the hosts' pages: two shared processors and 4 GB for about €6 a month at Hetzner; one shared processor and 1 GB for $6.70 at Fly.io or $6 at DigitalOcean.
- Estimate for two processors and 4 GB: two ordinary battles at once, each taking two to three seconds, so roughly 40 to 60 a minute if it did nothing else. Memory allows about ten at once, so processors are the limit.
- Estimate for one processor and 1 GB: one at a time, and three at most in memory. One program that takes 2 GB (section 3) is more than the whole server has.
- Shared processors are not all of a processor. Fly.io's cheapest allow 5 ms in every 80 ms once a saved-up burst is spent ([Fly](https://docs.fly.io/machines/cpu-performance)), which is about 225 processor-seconds an hour, or some 75 three-second battles. Hetzner's shared plans publish no figure.
- All of this is for ordinary programs. A battle of programs that overrun every tick with an empty loop takes 11 to 13 ms a tick, so about a minute ([`hosting-with-a-server.md`](https://github.com/whereareyoumurphy/CompileAndConquer/blob/research/hosting-with-a-server/docs/research/hosting-with-a-server.md)). A battle with one program from section 3 takes hours unless it is stopped.

## Trade-offs

- **The sandbox alone** costs nothing and is the same code as the browser. It leaves the server open to a stall and to 2 GB of memory from one program, both measured, and rests other players' data on QuickJS having no reachable memory bug and V8 none behind it.
- **A fresh module for each battle** is nearly free and stops one battle reaching the next. It does nothing about time.
- **A worker thread** makes a battle stoppable and keeps the server answering. Node is explicit that it protects nothing.
- **A separate process without the database's password** is the first layer that limits what a full escape would find. It costs about 130 ms and 70 MB a process, or a pool of them kept running. It works on Windows and Linux alike.
- **Linux confinement, containers and gVisor** add real ceilings on memory and processor and take away the network. They cost configuration, and they make the owner's Windows computer and the published server differ unless both use Docker.
- **A virtual machine for each battle** is what the large services use. On a £10 budget it means a platform billed by use, and most of those cannot cap the bill.
- **A limit by the clock** is the only complete answer to a stalled battle with the engine as it is. It brings back what ADR 0001 kept out: a result that depends on the machine.
- **A finer meter inside QuickJS** would keep results independent of the machine and bound the time. It means the game building and maintaining its own QuickJS, which would also end the wait on the wrapper library for security fixes, and it is a new ruleset.
- **Keeping QuickJS current** competes with keeping old battles reproducible, because the QuickJS version is part of the ruleset.

## Not verified

- Whether any of the memory bugs fixed in QuickJS after the game's copy can be reached in the game's build. No attack was tried.
- Whether a program that controlled the module's memory could really misuse the engine's functions as reasoned in section 1. It was read from source, not tried.
- How long one tick can take at worst. The programs tried were first attempts, and several were stopped before they finished.
- How any of this behaves on Linux or on a host's processors. Every measurement is from the owner's Windows computer, apart from the checks on GitHub.
- The start-up time and memory of a container, gVisor, nsjail, bubblewrap or a virtual machine. No primary figures were found, apart from Firecracker's own.
- Whether Node 24 runs under gVisor, and which hosts allow gVisor, nsjail or nested virtual machines.
- A battle on an ARM processor, in Safari on Apple hardware, or from the minified release build, compared with Node.
- Whether a lower memory limit on Node would shrink the 200 to 300 MB a battle takes without slowing it.
- How Screeps is protected beyond `isolated-vm`, how its processor exploit worked, and whether its time limit is by the clock or by processor time.
- No first-hand account was found of anyone running this wrapper library, `quickjs-emscripten`, on a server for strangers' code.
- Sandboxes for Codeforces, HackerRank, LeetCode, CodinGame and Kaggle. Nothing first-hand was found or readable.
- Several quotations are fragments returned by the reading tool. The figures for CVE numbers, dates and prices were each read from the page linked, but not every one was read twice.
- Every Hetzner plan was marked "currently unavailable" when read, as the hosting research also found.
