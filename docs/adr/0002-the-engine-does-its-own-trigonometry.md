---
status: accepted
---

# The engine does its own trigonometry

A battle must come out the same wherever it is computed. JavaScript leaves the accuracy of `Math.sin`, `Math.cos`, `Math.atan2` and `Math.hypot` to each engine, and on 2026-12-23 the first test to compare a battle computed in a browser Web Worker with the same battle in Node found them disagreeing: Edge 159 and Node 24, both built on V8, gave sines, cosines and arctangents that differed in the last digit, and the recordings parted at tick 13. So the engine works out its own sine, cosine, heading-of-a-direction and distance in `maths.ts`, from addition, subtraction, multiplication, division and square root only, which every engine must round identically. Nothing else in the engine may call the `Math` functions whose accuracy is not fixed.

Programs are not affected: they run in QuickJS compiled to WebAssembly (ADR 0001), whose `Math` is the same code everywhere.

## Considered Options

- **Keep `Math` and require recordings to match only within one engine.** Rejected: a recording made in one browser could not be checked against another, and a battle later computed on a server would not match the player's own.
- **Round positions and headings after each tick.** Hides most differences but not all: a value near a rounding boundary still lands either side, and one such tick is enough for two battles to part.
- **Do the engine's sums inside the WebAssembly module.** Deterministic, but every sine would cross into the sandbox and back, and the engine would no longer be plain TypeScript.

## Consequences

- The engine's results differ from `Math`'s in the last digit or two. They are within 2 in the fifteenth decimal place for sine and cosine, and exact on the compass points, where `Math` is not (`cos` of 90° is exactly 0).
- Angles are passed in degrees and reduced to one turn before any conversion to radians, so large headings lose no accuracy.
- Only Edge and Node have been compared. Firefox and Safari have different engines; the arithmetic relied on is required of them too, but that has not been run.
- The battle view may use `Math` freely: what it draws is not recorded.
