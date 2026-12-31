import { arenaThumbnail, type PictureRectangle } from "./arenaThumbnail.ts";
import type { BattleCamera, Place, ViewPoint, ViewSize } from "./battleCamera.ts";
import type { Scene } from "./scene.ts";

/** A robot's mark on the small map. */
export interface MapRobot extends ViewPoint {
  destroyed: boolean;
  selected: boolean;
}

/** The whole arena in a corner of the closer view, seen from straight above. All of it in CSS pixels, from the view's top-left corner. */
export interface SmallMap extends PictureRectangle {
  walls: PictureRectangle[];
  /** In the order of the scene's list of robots. */
  robots: MapRobot[];
  /** The corners of the floor the camera shows: far left, far right, near right, near left. They can lie outside the map. */
  seen: ViewPoint[];
}

/** The map's longer side: this many pixels, or this share of the view's shorter side if that is less. */
const LONGEST = 170;
const SHARE = 0.36;
/** Where the map goes, if not to the view's lower right corner, and how long its longer side may be. */
export interface MapPlace {
  /** How far below the top of the view it is, along the right edge. */
  top: number;
  longest: number;
}
/** The space between the map and the view's edges. */
const MARGIN = 10;
/** How near its mark a click picks out a robot. */
const PICK_WITHIN = 12;

export function smallMap(scene: Scene, camera: BattleCamera, view: ViewSize, corner?: MapPlace): SmallMap {
  const { width, height, walls } = arenaThumbnail(scene.arena);
  const scale =
    Math.min(corner?.longest ?? LONGEST, SHARE * Math.min(view.width, view.height)) / Math.max(width, height);
  const left = view.width - MARGIN - width * scale;
  const top = corner?.top ?? view.height - MARGIN - height * scale;
  /** Where a place in the arena is on the map. The arena measures up from its near side, and the view down from its top. */
  const at = (place: Place) => ({ x: left + place.x * scale, y: top + (height - place.y) * scale });
  return {
    x: left,
    y: top,
    width: width * scale,
    height: height * scale,
    walls: walls.map((wall) => ({
      x: left + wall.x * scale,
      y: top + wall.y * scale,
      width: wall.width * scale,
      height: wall.height * scale,
    })),
    robots: scene.robots.map((robot) => ({ ...at(robot), destroyed: robot.destroyed, selected: robot.selected })),
    seen: [
      { x: 0, y: 0 },
      { x: view.width, y: 0 },
      { x: view.width, y: view.height },
      { x: 0, y: view.height },
    ].map((corner) => at(camera.floorAt(corner))),
  };
}

/** Whether a point of the view is on the map, and so not on the battle behind it. */
export const onMap = (map: SmallMap, { x, y }: ViewPoint) =>
  x >= map.x && x <= map.x + map.width && y >= map.y && y <= map.y + map.height;

/** The robot whose mark is at a point of the map, or the nearest if there are several. */
export function robotOnMap(map: SmallMap, point: ViewPoint): number | null {
  let picked: number | null = null;
  let least = PICK_WITHIN;
  map.robots.forEach(({ x, y }, i) => {
    const distance = Math.hypot(point.x - x, point.y - y);
    if (distance >= least) return;
    least = distance;
    picked = i;
  });
  return picked;
}
