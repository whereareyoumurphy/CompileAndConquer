# Framework, 2D renderer and code editor options

Research for [issue #5](https://github.com/whereareyoumurphy/BattleBots/issues/5), part of the map in [issue #2](https://github.com/whereareyoumurphy/BattleBots/issues/2).

Researched on 2026-12-22. This document reports facts and trade-offs. It does not make the choice; a later ticket does.

## How to read this

- **Versions, dates and licences** come from the npm registry (`https://registry.npmjs.org/<package>`) and the GitHub API, queried on 2026-12-22.
- **Bundle sizes** were measured for this ticket, not quoted. Each library was installed at the version listed and a minimal entry file was bundled with esbuild 0.28.2 (`bundle`, `minify`, ESM, browser platform, `NODE_ENV=production`), then gzipped at level 9. The entry files do the smallest realistic thing (mount a counter, draw a circle and a text label, open an editor). Vite 8 builds with Rolldown, so real numbers will differ a little, and a real app will pull in more of each library.
- **Playback performance** was not benchmarked. Statements about frame rate are reasoning from each project's own documentation and are marked as such. A prototype is the way to confirm them.
- Where a source did not say something, this document says so.

## Constraints taken from the map

- Browser-only first version, no backend, desktop-first.
- TypeScript throughout.
- The battle engine is a self-contained library that can later move to a server unchanged, so it must not depend on the UI framework or the renderer.
- The 2D view always plays back a pre-computed recording.
- Programs are JavaScript/TypeScript text first. A custom, BASIC-like robot language must stay possible later, which matters for the editor choice.

## Summary

| Category | Options that look strongest | Why | Main trade-off |
|---|---|---|---|
| Build tooling | Vite 8 | Current, first-party templates for every framework considered, built-in web worker support | None significant at this scale |
| App framework | React 19, Svelte 5, or no framework | All are current and TypeScript-first; the app is a handful of panels | React has the most editor and renderer bindings but the largest runtime; Svelte and Preact are far smaller |
| 2D renderer | Canvas 2D (no library) or PixiJS 8 | Both fit a "draw the state at time t" playback model | Canvas 2D costs 0 kB but you write everything; PixiJS adds about 167 kB gzip and gives a scene graph, sprites, filters and WebGL |
| Code editor | Monaco 0.58 or CodeMirror 6 | The only two actively maintained options with real TypeScript stories | Monaco has TypeScript IntelliSense built in but is roughly 1 MB gzip plus a 1.5 MB gzip worker; CodeMirror is about 170 kB gzip but TypeScript IntelliSense must be assembled |

One finding cuts across all three categories and is covered first: TypeScript 7 changed how TypeScript runs in a browser.

## Cross-cutting: TypeScript in the browser after TypeScript 7

This affects how a player's TypeScript program is type-checked in the editor and turned into JavaScript before a battle.

- TypeScript 7.0 was released on 2026-07-08 as a native (Go) port. The announcement says it "does not ship with an API" and that tools that embed TypeScript "can only currently rely on TypeScript 6.0". Source: [Announcing TypeScript 7.0](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/).
- TypeScript 7.1 (7.1.2 on npm, 2026-12-17) ships a new and different API, split into entry points: `typescript/sync`, `typescript/async`, `typescript/fs`, `typescript/ast` and an experimental `typescript/wasm`. Source: [Announcing TypeScript 7.1](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1/). The installed package confirms this: its root export is only `./lib/version.cjs`, so the classic `import ts from "typescript"` API (`ts.transpileModule`, `ts.createLanguageService`) is not there.
- WebAssembly support in 7.1 is experimental. It is published as `@typescript/typescript-wasip1-wasm` (57.6 MB unpacked on npm) and, per the announcement, "enables TypeScript 7.1 to run in the TypeScript Playground". The announcement lists no limitations and gives no download size.
- The classic JavaScript API lives on in TypeScript 6. The 7.0 announcement describes TypeScript 6.0 as intended to be the last release on the JavaScript codebase. `typescript@6.0.3` is the latest 6.x on npm, and `@typescript/typescript6` (6.0.2) re-exports the 6.0 API. Neither announcement says how long 6.x will be maintained.
- Measured: bundling `@typescript/typescript6` for a single `transpileModule` call is 3,492 kB minified, 1,002 kB gzip. It does not tree-shake.
- Monaco 0.58.0 bundles TypeScript 5.9.3 in its TypeScript worker (read from `typescriptServices.js` in the installed package). Its changelog does not mention TypeScript 6 or 7.
- `@typescript/vfs` 1.6.6 (2026-11-04), the virtual file system used to run the classic language service in a browser, declares `typescript: "*"` as a peer dependency.

Trade-offs for converting a player's TypeScript to JavaScript in the browser:

| Approach | Size (measured) | Type errors reported | Notes |
|---|---|---|---|
| Classic TypeScript 6 API in a worker | about 1,002 kB gzip | Yes | Stable API, but on the last JavaScript-based line |
| Reuse the editor's TypeScript worker (Monaco) | already paid for by the editor | Yes | Ties compilation to the editor choice; Monaco's worker is on TypeScript 5.9.3 |
| TypeScript 7.1 WebAssembly build | not measured; 57.6 MB unpacked package | Yes | Marked experimental by the TypeScript team |
| Type-stripping only, for example Sucrase 3.35.1 | 47 kB gzip | No | Sucrase's last npm publish was 2025-11-19 |
| Players write JavaScript; types only drive autocomplete | 0 | Editor only | Avoids the question for the first version |

This interacts with the sandbox and robot program model tickets, which decide where programs run.

## A. App framework and build tooling

### Build tooling: Vite

- Vite 8.4.5 (2026-12-21), MIT. Vite 8.0 was released 2026-03-12.
- "Vite 8 ships with Rolldown as its single, unified, Rust-based bundler", replacing the earlier esbuild and Rollup split. Source: [Vite 8 announcement](https://vite.dev/blog/announcing-vite8).
- Requires Node.js 20.19+ or 22.12+. Production builds target Baseline Widely Available browsers, "browser versions released around mid-2023". Source: [Vite guide](https://vite.dev/guide/).
- `create-vite` has TypeScript templates for every framework below: `vanilla-ts`, `react-ts`, `react-compiler-ts`, `vue-ts`, `preact-ts`, `lit-ts`, `svelte-ts`, `solid-ts`, `qwik-ts`. Source: [Vite guide](https://vite.dev/guide/).
- Monaco's own integration document says Vite "has built-in support for web workers", which is how editor and language workers are loaded. Source: [Monaco ESM integration](https://github.com/microsoft/monaco-editor/blob/main/docs/integrate-esm.md). The same mechanism would serve a worker that runs the battle engine or a program sandbox.
- Vitest 5.1.2 (2026-11-25) is the matching test runner. It is relevant because the battle engine is a library that needs deterministic tests.

Meta-frameworks (Next.js 16.5.3, SvelteKit 3.6.0, Astro 7.5.3) are current, but their main value is server rendering and routing across many pages. The first version has no backend and is essentially one screen, so they add concepts without an obvious return. This is a judgement, not a measured fact.

### Frameworks

Sizes are a minimal counter app, measured as described above.

| Framework | Version (published) | Latest major released | Licence | Min / gzip | TypeScript | Notes |
|---|---|---|---|---|---|---|
| React + react-dom | 19.3.1 (2026-10-14) | 19.0.0 on 2024-12-05 | MIT | 217.6 kB / 67.4 kB | Types via `@types/react` | Largest ecosystem of bindings: `@monaco-editor/react`, `@uiw/react-codemirror`, `@pixi/react` 9 (needs React 19 or later), `react-konva` (needs React 19.3) |
| Vue | 3.5.48 (2026-12-18) | 3.5.0 on 2024-09-03; 3.6 is at release candidate | MIT | 56.1 kB / 22.5 kB (render-function build, Options API disabled) | Written in TypeScript | Single-file components need the Vue compiler plugin |
| Svelte | 5.63.0 (2026-12-20) | 5.0.0 on 2024-10-19 | MIT | 64.0 kB / 24.1 kB | TypeScript in components | Compiled; SvelteKit is optional |
| Solid | 2.0.6 (2026-12-20) | 2.0.0 on 2026-11-17 | MIT | not measured (needs its JSX compiler) | Written in TypeScript | Major version is five weeks old; v1 line continues as 1.9.21 |
| Preact | 11.3.0 (2026-12-05) | 11.0.0 on 2026-09-30 | MIT | 13.1 kB / 5.6 kB | Ships its own types | React-style API; React-only bindings need the compatibility layer |
| Lit | 3.3.3 (2026-05-14) | 3.x | BSD-3-Clause | 15.4 kB / 6.0 kB | Written in TypeScript | Web components |
| None (`vanilla-ts`) | n/a | n/a | n/a | 0 | Native | Editor, renderer and engine are all framework-independent libraries |

All seven repositories had commits within a week of 2026-12-22 and none is archived (GitHub API). Note that the GitHub API now reports React's repository as `react/react`.

Trade-offs:

- **The framework matters less than usual here.** The heavy parts of the app (editor, battle view, engine) are imperative libraries that mount into a DOM element or a canvas. The framework only arranges panels, the robot list, logs and playback controls. Every option above can do that.
- **Framework size is small next to the editor.** The largest framework (React, 67 kB gzip) is under 7% of Monaco's main bundle and under half of CodeMirror's.
- **React** has ready-made wrappers for every editor and renderer in this document. A wrapper is a convenience, not a requirement: all of these libraries can be mounted by hand in a few lines in any framework.
- **Svelte, Vue and Solid** update the DOM with finer granularity than React's re-render model. For a playback scrubber that changes 60 times a second this is a minor ergonomic point; in every framework the canvas should be drawn outside the framework's render cycle.
- **Solid 2 and Preact 11** are recent major versions (November and September 2026). Their third-party ecosystems may still be catching up. This is an inference from the release dates, not a tested fact.
- **No framework** keeps the dependency count at its lowest and is realistic for one screen, but state-driven UI such as the robot list, version history and log panel is written by hand.

## B. 2D renderer for battle playback

### What playback needs

The workload is small: around 10 robots, their projectiles, an arena background, and probably a few labels and effects. That is tens to low hundreds of objects per frame.

Scrubbing and speed control are mostly a property of the playback code, not the renderer. This is reasoning, not a sourced fact. If the view is a function from (recording, time) to a picture, then:

- speed control is a multiplier on how fast playback time advances;
- scrubbing is setting playback time directly;
- smooth motion at any speed comes from interpolating between the two recorded ticks either side of playback time.

Renderers differ in how naturally they fit that model:

- **Immediate mode** (Canvas 2D): each frame clears and redraws from the state at time t. Seeking needs nothing extra.
- **Retained mode** (PixiJS, Konva, SVG, Phaser): the library keeps a tree of objects. On a seek, the set of live projectiles changes arbitrarily, so the playback code must add, remove or pool objects to match the state at time t.
- **Game engines** (Phaser, Excalibur) are built around their own update loop that advances a live simulation. Playback of a recording uses the renderer and little else.

### Options

Sizes are for an entry that creates a stage, draws a circle and a text label, and starts a frame loop.

| Option | Version (published) | Licence | Min / gzip | Rendering | TypeScript |
|---|---|---|---|---|---|
| Canvas 2D API | Browser built-in | n/a | 0 | Immediate mode, CPU or browser-accelerated | Types ship with TypeScript's DOM library |
| SVG | Browser built-in | n/a | 0 | Retained DOM elements | Same, or the framework's templates |
| PixiJS | 8.24.0 (2026-12-18); 8.0.0 on 2024-03-05 | MIT | 570.2 kB / 167.0 kB | WebGL (recommended), WebGPU and Canvas (both experimental) | Written in TypeScript |
| Konva | 10.14.0 (2026-12-09) | MIT (per npm) | 194.0 kB / 60.9 kB full; 125.9 kB / 39.8 kB importing only core plus four shapes | Canvas 2D scene graph | Written in TypeScript |
| Two.js | 0.8.26 (2026-12-08) | MIT | 208.9 kB / 53.6 kB | One API over SVG, Canvas 2D or WebGL | Ships types; still pre-1.0 |
| Phaser | 4.3.0 (2026-12-10); 4.0.0 on 2026-04-10 | MIT | 1,544.7 kB / 419.2 kB | WebGL and Canvas | Ships type definitions |
| Excalibur | 1.0.1 (2026-11-13); 1.0.0 on 2026-11-08 | BSD-2-Clause | 569.0 kB / 148.5 kB | WebGL game engine | Written in TypeScript |

Not carried forward: KAPLAY's `latest` tag (3001.0.19) was last published 2025-06-15, with version 4000 still in alpha.

### Canvas 2D (no library)

- Zero bundle cost and no version to track.
- MDN's guidance covers this workload: use `requestAnimationFrame`, pre-render repeated shapes to an offscreen canvas ("One `drawImage()` call is usually much faster than repeating the drawing operations it replaces"), layer multiple canvases so a static background is not redrawn, and scale for `devicePixelRatio`. It also advises "Avoid text rendering whenever possible" and avoiding `shadowBlur`. Source: [MDN, Optimizing canvas](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas).
- Fits the playback model directly: draw the state at time t, every frame.
- You write everything yourself: camera and zoom, hit testing if robots are clickable, sprite rotation, particle effects, text labels.
- Frame rate: tens to low hundreds of simple draws per frame is well inside what the MDN guidance treats as ordinary. Not benchmarked here.

### SVG

- Zero bundle cost; shapes are DOM elements, so they can be styled with CSS, inspected in developer tools and given click handlers and tooltips for free.
- Works naturally with a UI framework's templating, which then does the add-and-remove bookkeeping on a seek.
- Cost grows with element count because every moving object is a DOM node updated each frame. At this scale that is likely acceptable, but particle effects, trails and many simultaneous projectiles are where SVG degrades first. No primary source gives a threshold; this is the least certain performance claim in this document and would need a prototype.

### PixiJS 8

- Describes itself as "an advanced, open-source 2D and 3D engine", "Built on WebGL and optionally WebGPU". Source: [PixiJS introduction](https://pixijs.com/8.x/guides/getting-started/intro).
- Renderer status: WebGL is "Stable and widely supported" and recommended; WebGPU is experimental ("still maturing"); the Canvas renderer is an experimental fallback. Source: [PixiJS renderers](https://pixijs.com/8.x/guides/components/renderers).
- Playback controls: the ticker has a `speed` property (0.5 for slow motion, 2.0 for fast forward) that scales `deltaTime`. Source: [PixiJS ticker](https://pixijs.com/8.x/guides/components/ticker). The built-in loop can be stopped and the scene rendered from your own loop with `app.renderer.render(app.stage)`. Source: [PixiJS render loop](https://pixijs.com/8.x/guides/concepts/render-loop). The second form is the one that suits scrubbing, since playback time is then owned by the app.
- Performance guidance: sprites are the fastest path; Graphics objects of 100 points or fewer are batched; "hundreds of complex Graphics objects" can be slow; text that changes every frame is expensive and bitmap text is preferred for it. Source: [PixiJS performance tips](https://pixijs.com/8.x/guides/concepts/performance-tips). The battle workload is one to two orders of magnitude below the counts that page warns about.
- Gives a scene graph, sprites and spritesheets, filters, blend modes, masks and an asset loader, which matter if battles should look good (explosions, trails, glows).
- Costs about 167 kB gzip in a minimal build, needs a WebGL context, and is retained mode, so seeking needs object pooling or reconciliation.
- `@pixi/react` 9.0.0 (2026-11-25) requires React 19 or later and PixiJS 8.2.6 or later.

### Konva 10

- A retained scene graph drawn on Canvas 2D, with built-in hit detection, drag and drop, and bindings for React, Vue, Svelte and Angular. Source: [Konva performance tips](https://konvajs.org/docs/performance/All_Performance_Tips.html).
- Its performance page talks about culling at "tens of thousands of nodes", far above this workload. It also notes each layer costs canvas memory (about 41 MB per layer for a 1920 by 1080 stage on a retina screen) and that Konva warns above five layers.
- Its strengths are interactive editing features (dragging, transforming, per-shape events). Playback uses few of them. They would matter more for a future arena editor, which is out of scope on this map.

### Two.js

- One drawing API with interchangeable SVG, Canvas 2D and WebGL back ends. Still pre-1.0 (0.8.26) but actively published.
- Similar size to Konva with fewer features around interaction. No clear advantage for this workload over Canvas 2D or PixiJS was found in its documentation.

### Phaser 4

- "A fast, free, and fun open source HTML5 game framework that offers WebGL and Canvas rendering". Source: [Phaser documentation](https://phaser.io/oss/docs/phaser/getting-started/what-is-phaser). Phaser 4.0.0 was "a ground-up rebuild of the WebGL renderer". Source: [Phaser releases](https://github.com/phaserjs/phaser/releases).
- Includes physics (Arcade and Matter), input, audio, scenes, cameras, tweens and tilemaps.
- The ESM build did not tree-shake in this measurement: a minimal scene bundled to 419 kB gzip, the same as the whole prebuilt `phaser.esm.min.js` (416 kB gzip).
- Most of what it includes is not used by playback. Physics and the scene update loop would duplicate, and could be confused with, the deterministic battle engine, which must stay a separate library.

### Excalibur 1.0

- A TypeScript-native game engine that reached 1.0.0 on 2026-11-08.
- The same mismatch as Phaser at about a third of the size, with a much smaller community (about 2,400 GitHub stars against 41,000 for Phaser and 49,000 for PixiJS).

### Renderer trade-offs in short

- Every option can very likely hold a smooth frame rate at this object count on a desktop browser. The exception to watch is SVG once effects are added. None of this was benchmarked.
- The real differences are bundle size, how much you write yourself, how good the result can look, and how well the option fits "draw the state at time t".
- Canvas 2D and PixiJS sit at the two ends of a single trade: no dependency and full control, against a ready-made scene graph and GPU effects for about 167 kB gzip.
- Game engines bring a second game loop and a physics system that the architecture on the map has no use for.
- Whichever is chosen, keeping the renderer behind a small interface (for example `draw(frame)`) keeps the choice reversible, since the recording format is independent of it.

## C. In-browser code editor

### Monaco Editor

- 0.58.0 (2026-11-23), MIT. "The fully featured code editor from VS Code". The repository had commits on 2026-12-22 and a nightly `next` build dated the same day.
- It is still on 0.x versions. The README states that `monaco.d.ts` "is what is actually versioned, everything else is considered private and might break with any release".
- Recent breaking changes show active restructuring. Source: [Monaco changelog](https://github.com/microsoft/monaco-editor/blob/main/CHANGELOG.md).
  - 0.53.0 (2025-09-08) deprecated the AMD build and said the ESM build "should be used with a bundler, such as vite or webpack".
  - 0.55.0 (2025-11-20) added native Language Server Protocol support through a new `lsp` namespace and moved `languages.typescript` to a top-level `typescript` namespace.
  - 0.56.0 (2026-07-20) reorganised the ESM modules "to provide supported, tree-shakeable entry points".
- **TypeScript support is built in.** A TypeScript worker provides completions, hover, diagnostics and go-to-definition for TypeScript and JavaScript with no server. Extra type declarations can be registered so the robot API autocompletes. The bundled compiler is TypeScript 5.9.3 (see the cross-cutting section).
- **Size, measured:**

  | Piece | Min | Gzip |
  |---|---|---|
  | Default `monaco-editor` entry (all languages and features) | 4,552.8 kB | 1,185.5 kB |
  | Custom entry: editor API plus TypeScript and JavaScript only | 4,055.9 kB | 1,059.9 kB |
  | Editor API alone, plain text | 2,779.2 kB | 727.5 kB |
  | CSS | 176.0 kB | 27.3 kB |
  | Icon font | 150.9 kB | 74.3 kB |
  | `editor.worker` | 337.6 kB | 100.0 kB |
  | `ts.worker` | 6,912.6 kB | 1,521.6 kB |

  The custom entry was built without code splitting, so it is an upper bound for that configuration. The workers load separately and off the main thread. Monaco can be lazy-loaded so it does not block first paint.
- **Vite integration** needs a `MonacoEnvironment.getWorker` function that returns the right worker per language label, using Vite's `?worker` imports. Source: [Monaco ESM integration](https://github.com/microsoft/monaco-editor/blob/main/docs/integrate-esm.md). The example in that document calls a `getWorkerUrl` function it never defines, so expect to adapt it.
- **Mobile**: the README's answer to "Is the editor supported in mobile browsers or mobile web app frameworks?" is "No." The map says desktop-first, so this is a limit on later reach, not a blocker.
- **Custom language later**: syntax highlighting is declared with Monarch, a JSON-style tokenizer definition; the README points to the [Monarch playground](https://microsoft.github.io/monaco-editor/monarch.html). Completions, hover and diagnostics are added through provider functions, or since 0.55 through the built-in LSP client. Monarch is a tokenizer, not a parser, so it does not give a syntax tree.
- **React wrapper**: `@monaco-editor/react` 4.7.0 was last published to `latest` on 2025-02-13, with 4.8.0 at release candidate. Its repository had commits on 2026-12-05.

### CodeMirror 6

- Core packages are current: `@codemirror/view` 6.44.4 (2026-12-22), `@codemirror/state` 6.7.6 (2026-09-22), `@codemirror/lang-javascript` 6.2.5 (2026-03-02). The `codemirror` meta-package is 6.0.2 (2025-06-19); it only re-exports a default setup. MIT.
- Development moved off GitHub. `github.com/codemirror/dev` was archived on 2026-04-15 with the notice "This repository has moved to https://code.haverbeke.berlin/codemirror/dev". The new host's API showed activity on 2026-10-07 and packages are still being published, so the project is maintained; it is just no longer on GitHub. Sources: [archived repository](https://github.com/codemirror/dev), npm registry.
- Stated features include accessibility ("Works well with screen readers and keyboard-only users"), mobile support ("Use the platform's native selection and editing features on phones"), autocompletion, linting, code folding, search and collaborative editing. Source: [codemirror.net](https://codemirror.net/).
- **Size, measured**: `basicSetup` plus the JavaScript/TypeScript language package is 499.1 kB minified, 168.8 kB gzip. Adding the `@valtown/codemirror-ts` extensions brings it to 505.0 kB, 170.8 kB gzip, before the TypeScript compiler itself.
- **TypeScript support is syntax-only out of the box.** `@codemirror/lang-javascript` gives highlighting, indentation and syntax-aware completion of local names. Type-aware completion, hover and diagnostics have to be added:
  - `@valtown/codemirror-ts` 2.3.1 provides "lint, hover, goto, autocomplete, and twoslash extensions for CodeMirror + TypeScript", running the classic TypeScript language service in a worker through `@typescript/vfs`. Its repository **was archived on 2025-09-19**: "We won't be doing any first-party feature work on this codebase anymore". The `latest` npm release dates from 2024-12-28. Source: [val-town/codemirror-ts](https://github.com/val-town/codemirror-ts).
  - `@codemirror/lsp-client` 6.3.2 (2026-12-10) is a first-party Language Server Protocol client. Its README says a server can be run "directly in the client" if "it is written in JavaScript or can be compiled to WASM", connected through a small `Transport` interface. Source: [package README on npm](https://www.npmjs.com/package/@codemirror/lsp-client). TypeScript 7.1's WebAssembly build can run the LSP server as a WASI command per its announcement, but no source was found showing the two working together in a browser. Treat this as unproven.
  - Writing the glue directly against the classic TypeScript 6 language service in a worker is the third route. It is the most code and the least dependent on third parties.
  
  In every case the TypeScript compiler is an extra download (about 1 MB gzip for the classic API), loaded in a worker and only needed for type-aware features.
- **Custom language later**: the documented route is a Lezer grammar, "a parser generator system that converts a declarative description of a grammar into an efficient parser", wrapped as a language with highlighting, indentation, folding and completion attached. A simpler stream tokenizer is available but "quickly breaks down when you need more than tokenizing". Source: [CodeMirror language package example](https://codemirror.net/examples/lang-package/). A Lezer grammar yields a real syntax tree in the editor, which could also serve error reporting for a custom robot language.
- **React wrapper**: `@uiw/react-codemirror` 4.25.15, repository active on 2026-12-20.

### Ace

- `ace-builds` 1.45.2 (2026-10-21), BSD-3-Clause, repository active on 2026-12-22. Still maintained.
- Not investigated further. It has no built-in TypeScript language service comparable to Monaco's and no first-party LSP client comparable to CodeMirror's was found. Listed for completeness.

### Editor trade-offs in short

| | Monaco 0.58 | CodeMirror 6 |
|---|---|---|
| TypeScript IntelliSense | Built in, works immediately | Must be assembled; the best-known ready-made package is archived |
| Bundled TypeScript version | 5.9.3 | Whatever you load |
| Main-thread bundle (gzip) | about 1,060 to 1,186 kB | about 169 kB |
| TypeScript worker (gzip) | about 1,522 kB | about 1,002 kB if using the classic TypeScript 6 API |
| Feel | VS Code, familiar to programmers | Lighter, more configurable, less familiar |
| Mobile | Not supported | Supported |
| Custom language later | Monarch tokenizer plus providers or LSP | Lezer grammar with a syntax tree, or LSP |
| API stability | 0.x, three breaking reorganisations since September 2025 | 6.x since 2022, moved hosting in 2026 |
| Vite setup | Manual worker wiring | Plain imports |

- **Monaco** gets to a good TypeScript editing experience fastest and its download size matters little for a desktop-first hobby app loaded by a few friends, especially if lazy-loaded. Its costs are size, bundler wiring, no mobile, and a bundled compiler two major versions behind.
- **CodeMirror** is about a seventh of the main-thread size, works on mobile and has the stronger story for a custom robot language. Its cost is that type-aware TypeScript features are integration work resting on either an archived package, an unproven LSP-over-WebAssembly route, or hand-written glue.
- If the first version asks players for JavaScript with typed autocomplete of the robot API only, the gap narrows: CodeMirror's completion sources can be fed the robot API directly, without a TypeScript language service. That depends on the robot program model ticket.

## Open questions for the decision ticket

1. Does the first version need real type checking of player programs, or only autocomplete for the robot API? This decides most of the editor question and whether a TypeScript compiler ships to the browser at all.
2. How good should battles look? Plain shapes point to Canvas 2D; sprites, glows and particles point to PixiJS.
3. Is mobile viewing or editing ever wanted? Monaco rules out mobile editing.
4. How soon is the custom robot language likely? CodeMirror's Lezer route and Monaco's Monarch route differ most there.
5. A short prototype would settle what this research could not measure: actual frame rate while scrubbing, in SVG, Canvas 2D and PixiJS, with the expected number of robots, projectiles and effects.

## Sources

Official documentation and announcements:

- Vite guide: https://vite.dev/guide/
- Vite 8 announcement: https://vite.dev/blog/announcing-vite8
- Announcing TypeScript 7.0: https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/
- Announcing TypeScript 7.1: https://devblogs.microsoft.com/typescript/announcing-typescript-7-1/
- typescript-go README: https://github.com/microsoft/typescript-go/blob/main/README.md
- PixiJS introduction: https://pixijs.com/8.x/guides/getting-started/intro
- PixiJS renderers: https://pixijs.com/8.x/guides/components/renderers
- PixiJS ticker: https://pixijs.com/8.x/guides/components/ticker
- PixiJS render loop: https://pixijs.com/8.x/guides/concepts/render-loop
- PixiJS performance tips: https://pixijs.com/8.x/guides/concepts/performance-tips
- MDN, Optimizing canvas: https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas
- Konva performance tips: https://konvajs.org/docs/performance/All_Performance_Tips.html
- Phaser documentation: https://phaser.io/oss/docs/phaser/getting-started/what-is-phaser
- Phaser releases: https://github.com/phaserjs/phaser/releases
- Monaco changelog: https://github.com/microsoft/monaco-editor/blob/main/CHANGELOG.md
- Monaco ESM integration: https://github.com/microsoft/monaco-editor/blob/main/docs/integrate-esm.md
- Monaco README (mobile support, Monarch): https://github.com/microsoft/monaco-editor/blob/main/README.md
- CodeMirror: https://codemirror.net/
- CodeMirror language package example: https://codemirror.net/examples/lang-package/
- CodeMirror archived repository notice: https://github.com/codemirror/dev
- `@codemirror/lsp-client` README: https://www.npmjs.com/package/@codemirror/lsp-client
- val-town/codemirror-ts: https://github.com/val-town/codemirror-ts

Registries and APIs, queried 2026-12-22:

- npm registry, `https://registry.npmjs.org/<package>`, for versions, publish dates, licences, peer dependencies and unpacked sizes.
- GitHub REST API, `https://api.github.com/repos/<owner>/<repo>`, for last push date, archived status and star counts.

Measured locally on 2026-12-22:

- Bundle sizes, with esbuild 0.28.2 as described under "How to read this".
- Monaco's bundled TypeScript version and the TypeScript 7.1.2 package exports, read from the installed packages.

Not verified:

- No frame-rate benchmark was run for any renderer.
- The CodeMirror LSP client documentation on its new host could not be fetched (the host blocks automated requests); the README published to npm was used instead.
- The Monarch documentation page returned no readable content; the Monaco README's reference to it was used instead.
- Solid's bundle size was not measured.
- No source states how long TypeScript 6.x will be maintained.
