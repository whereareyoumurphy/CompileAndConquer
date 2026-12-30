---
status: accepted
---

# Sucrase converts every program

Programs are written in TypeScript, and the sandbox runs JavaScript. Robots brought onto a phone have to be converted there, where the Monaco editor is not supported and its converter is a download of about 2.5 MB compressed. So Sucrase (47 KB) takes the types out of every program: on a phone, on desktop, and for the sample robots when the game is built. Monaco has a converter of its own, but is used only to edit programs and list their problems. With one converter, a robot cannot be allowed to fight on one device and refused on another, or run as slightly different code.

Decided on 2026-12-29 and built on 2026-12-30, in `apps/web/src/programCheck.ts`.

## Considered Options

- **Monaco's converter on phones too.** It worked on a Pixel 7a in Chrome, but the download is about fifty times larger and Monaco does not support mobile browsers.
- **Convert on desktop and carry the JavaScript in the robot file.** Nothing to convert on a phone, but the code that runs could differ from the program shown with it, which matters for a robot from a stranger. Files and links would also be larger.
- **Sucrase on phones only.** Leaves working desktop code alone, but keeps separate converters that do not always agree on which programs are valid.

## Consequences

- A version can fight if Sucrase converts it, nothing in it is refused below, and the sandbox can read the result. The editor may still list a problem that does not stop a robot fighting.
- Sucrase drops a `namespace` without saying so, and does not properly support `import x = ...` or `export = ...`. All three are found in the code and refused with a message and the line. `module X {}`, the older way of writing a namespace, is refused with them. They are looked for in the tokens of Sucrase's own parser, so the same words in text or a comment are not refused. The parser is not part of what Sucrase's package offers, which is one more reason to pin the version.
- `async` functions and `await` are refused too, with a message and the line. Nothing in the robot API needs waiting for (ADR 0001), and the engine never carries on what waits: what follows an `await` would not run, and an error in an async function would be lost. They are looked for in the tokens of the converted program. Should one get past the check, the engine notes in the robot's log if setup did not finish, or, once a battle, if the program left work queued to run later. What is given to a promise's `then`, which the check lets through, is queued once the promise settles. Nothing is queued, and so nothing is noted, for a promise that never settles or for an error lost in an async function that never waits.
- A program with more than 100 brackets of any kind inside each other, not counting those in types, is refused with a message and the line. Some of these the sandbox could read. But it runs out of stack at 113 conditions with blocks, misreads lists taken apart at 255 deep, and overflows when about 180 functions call each other, so one limit that is easy to state is set below them all. What nests without brackets, such as `else if`, is limited only by the sandbox's stack (ADR 0001).
- Sucrase is patched, in `patches/`, since some nesting took it several times as long for each level, and the check runs on the page itself. It converted the values of a class's fields once only to throw the result away; now it skips them, and what comes out is the same.
- Sucrase also reads the default values of an arrow function twice, so that each one inside another doubles the work. The patch counts the characters its parser reads again from the same place, over all the times that one check reads a program. Past a limit the program is refused as nested too deeply, with a line. So there is a second limit on nesting, lower than 100 brackets but only for what is read twice: about 15 default values inside each other, or 12 casts with brackets, and fewer if what is inside them is long. The rest of the program makes no difference to this limit. It is counted and not timed, so every device refuses the same programs. When a mistake is under such nesting and the limit is reached while looking for its line, the line given can be that of a function around it.
- After each `<` or `<<`, Sucrase first tries what follows as types, and in a long list such as `[1 << 3, 1 << 3]` it read on to the end each time. The patch keeps the places that types could not be read from, and does not read from them again. Where each entry is tried inside the one before, as in `[i < n, i < n]`, it reads the list in stretches, so that it does not run out of stack. What comes out is the same: hundreds of thousands of made-up programs gave the same tokens, code and errors before and after. There is also a limit on all that is read again in one check, nested or not, with a message of its own that the program takes too long to check. Lists of 20,000 shifts or comparisons stay below it. The search for the line of a mistake has a limit too, past which the line given is that of a function around it.
- An upgrade of Sucrase needs the patch made again.
- Robot files and links carry only the program, never what it converts to.
- Sucrase takes types out without regard for programs whose lines end without semicolons, where a type can be all that keeps two statements apart, or a `return` and its value together. So the check first puts in a semicolon, or moves the `return` down to its value, where one is needed. No line moves.
- Sucrase blames a mistake inside an arrow function on the function's arrow, which could be far above it. The check reads on from there to find the line the mistake is on.
- Sucrase keeps every line where it was, so a line in a log is the line the player wrote.
- A program that reads its own source text or an error's stack can tell which converter was used. A change of converter, or of its version, could therefore change a battle, so the version is pinned.
- Compared in Node on 2026-12-29 (Sucrase 3.35.1, TypeScript 5.9): ten sample programs converted to equivalent code, and 60 eight-robot battles under version one's rules gave identical recordings. Once built, 150 battles between the sample robots, in all three arenas, gave the same recordings as before. Sucrase has not been tried on a phone or in Safari.
