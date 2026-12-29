---
status: accepted
---

# Sucrase converts every program

Programs are written in TypeScript, and the sandbox runs JavaScript. Robots brought onto a phone have to be converted there, where the Monaco editor is not supported and its converter is a download of about 2.5 MB compressed. So Sucrase (47 KB) takes the types out of every program: on a phone, on desktop, and for the sample robots when the game is built. Monaco has a converter of its own, but is used only to edit programs and list their problems. With one converter, a robot cannot be allowed to fight on one device and refused on another, or run as slightly different code.

Decided on 2026-12-29 and not yet built. Until it is, Monaco's TypeScript converts players' programs and Oxc converts the sample robots.

## Considered Options

- **Monaco's converter on phones too.** It worked on a Pixel 7a in Chrome, but the download is about fifty times larger and Monaco does not support mobile browsers.
- **Convert on desktop and carry the JavaScript in the robot file.** Nothing to convert on a phone, but the code that runs could differ from the program shown with it, which matters for a robot from a stranger. Files and links would also be larger.
- **Sucrase on phones only.** Leaves working desktop code alone, but keeps separate converters that do not always agree on which programs are valid.

## Consequences

- A version can fight if Sucrase converts it, it uses none of the syntax barred below, and the sandbox can read the result. The editor may still list a problem that does not stop a robot fighting.
- Sucrase drops a `namespace` without saying so, and does not properly support `import x = ...` or `export = ...`. All three must be found in the code and refused with a clear message. That check has not been built.
- Robot files and links carry only the program, never what it converts to.
- Sucrase keeps every line where it was, so a line in a log is the line the player wrote.
- A program that reads its own source text or an error's stack can tell which converter was used. A change of converter, or of its version, could therefore change a battle, so the version should be pinned.
- Compared in Node on 2026-12-29 (Sucrase 3.35.1, TypeScript 5.9): ten sample programs converted to equivalent code, and 60 eight-robot battles under version one's rules gave identical recordings. Sucrase has not been tried on a phone or in Safari.
