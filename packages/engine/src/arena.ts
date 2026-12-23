/** A rectangular obstacle inside an arena: bottom-left corner, then size. */
export interface Wall {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The bounded space a battle takes place in. Plain data. */
export interface Arena {
  name: string;
  width: number;
  height: number;
  walls: Wall[];
}

export const openField: Arena = { name: "Open field", width: 1000, height: 1000, walls: [] };

export const pillars: Arena = {
  name: "Pillars",
  width: 1000,
  height: 1000,
  walls: [
    { x: 250, y: 250, width: 100, height: 100 },
    { x: 650, y: 250, width: 100, height: 100 },
    { x: 250, y: 650, width: 100, height: 100 },
    { x: 650, y: 650, width: 100, height: 100 },
  ],
};

export const divide: Arena = {
  name: "Divide",
  width: 1200,
  height: 800,
  walls: [
    { x: 590, y: 0, width: 20, height: 300 },
    { x: 590, y: 500, width: 20, height: 300 },
  ],
};

/** The arenas that ship with the game. */
export const systemArenas: Arena[] = [openField, pillars, divide];
