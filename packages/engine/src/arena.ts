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
