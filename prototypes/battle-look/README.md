# PROTOTYPE: how the battle looks

Throwaway, never merged. It answers [How the battle looks](https://github.com/whereareyoumurphy/BattleBots/issues/65): camera angle, drawing approach, where the art comes from, damage, telling eight robots apart, and the winner moment.

Open `battle-look.html` with a double-click. Three looks, switched with the arrows or `?variant=`: **A** straight down (Canvas 2D), **B** tilted with the whole arena in view (three.js), **C** following the action (three.js).

- `gen.mjs` fights the version two sample robots and writes `recordings/`. The rough engine on this branch also records mines, replenishments and the drain.
- `core.js` works out everything to draw from the recording and the time alone. `flat.js` is A, `solid.js` is B and C, `hud.js` is tags and the ending.
- `node build.mjs` rebuilds the page. `shots.mjs` takes screenshots in headless Edge.

All art is drawn in code. The font is Chakra Petch (SIL Open Font Licence).
