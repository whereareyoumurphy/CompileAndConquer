import type { Arena } from "@compile-and-conquer/engine";

/** A rectangle in a picture: its top-left corner, measured across and down, then its size. */
export interface PictureRectangle {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What a small picture of an arena is drawn from, in the arena's own units. */
export interface ArenaThumbnail {
  width: number;
  height: number;
  walls: PictureRectangle[];
  /** Where replenishments can appear, measured across and down. */
  spots: { x: number; y: number }[];
}

/**
 * The shapes of an arena's thumbnail, straight from the arena data. An arena measures up
 * from its bottom edge and a picture down from its top, so everything in it is turned over.
 */
export function arenaThumbnail(arena: Omit<Arena, "name">): ArenaThumbnail {
  return {
    width: arena.width,
    height: arena.height,
    walls: arena.walls.map((wall) => ({
      x: wall.x,
      y: arena.height - wall.y - wall.height,
      width: wall.width,
      height: wall.height,
    })),
    spots: arena.replenishmentSpots.map(({ x, y }) => ({ x, y: arena.height - y })),
  };
}
