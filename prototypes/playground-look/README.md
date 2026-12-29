# PROTOTYPE: the Playground in the new look

Throwaway, never merged. It answers [The Playground in the new look](https://github.com/whereareyoumurphy/BattleBots/issues/66): the layout of the desktop screen, how far the theme reaches into the editor, how readings are presented, and what gives way when space is short.

Open `playground-look.html` with a double-click. Three layouts, switched with the arrows in the white bar or `?variant=`: **A** everything at once, **B** the arena in the middle, **C** a code screen and a battle screen. The white bar also switches the editor's colours, the battle, the messages, the drain warning and a syntax error.

- The arena is the one from `../battle-look`. `extra.mjs` fights its battles again to get logs and budgets.
- `node build.mjs` rebuilds the page. `shots.mjs` takes screenshots in headless Edge.
- The code can be read but not typed in: it is coloured text, not Monaco. New, Import, Evolve and the like do nothing.

Fonts: Chakra Petch and JetBrains Mono (both SIL Open Font Licence).
