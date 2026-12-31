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
  /** Where in it a replenishment can appear. Programs are not told. */
  replenishmentSpots: { x: number; y: number }[];
}

export const openField: Arena = {
  name: "Open field",
  width: 1000,
  height: 1000,
  walls: [],
  replenishmentSpots: [
    { x: 500, y: 500 },
    { x: 250, y: 250 },
    { x: 750, y: 250 },
    { x: 250, y: 750 },
    { x: 750, y: 750 },
  ],
};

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
  replenishmentSpots: [
    { x: 500, y: 500 },
    { x: 500, y: 200 },
    { x: 500, y: 800 },
    { x: 200, y: 500 },
    { x: 800, y: 500 },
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
  replenishmentSpots: [
    { x: 600, y: 400 },
    { x: 200, y: 200 },
    { x: 200, y: 600 },
    { x: 1000, y: 200 },
    { x: 1000, y: 600 },
  ],
};

/** The arenas that ship with the game. */
export const systemArenas: Arena[] = [openField, pillars, divide];
