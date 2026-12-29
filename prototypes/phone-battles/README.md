# PROTOTYPE: battles on a phone

Throwaway, never merged. It answers [Battles on a phone](https://github.com/whereareyoumurphy/BattleBots/issues/67): the layout upright and sideways, setup by touch, which of the readings, log and commentary a phone shows, and what stands in for the editor.

Open `phone-battles.html` on a phone, or with a double-click on a computer, where it shows in a phone-sized frame. The chosen layout and the three it came from, switched in the white strip or with `?variant=`: **D** the chosen one (A's battle, B's places to fill, programs hidden), **A** the arena fills the screen, **B** the arena with tabs under it, **C** a close view above a live map. The strip's menu has a speed test of the close view.

- The arena is the one from `../battle-look`, and the logs are from `../playground-look`.
- Battles are stored recordings, whatever is set up. Import, Open recording and Save recording do nothing.
- `node build.mjs` rebuilds the page. `node check.mjs OUTDIR` plays through it in headless Edge and saves pictures.
