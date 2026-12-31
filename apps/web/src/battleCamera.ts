import { PerspectiveCamera, Vector3 } from "three";
import type { Focus } from "./follow.ts";
import {
  BOUNDARY_THICKNESS,
  CAMERA_FIELD,
  CAMERA_TILT,
  CLOSE_CAMERA_FIELD,
  CLOSE_CAMERA_TILT,
  robotHeight,
  ROBOT_SCALE,
} from "./look/theme.ts";
import type { Scene } from "./scene.ts";

/** A place on the arena's floor, in arena units. */
export interface Place {
  x: number;
  y: number;
}

/** The size of the view, in CSS pixels. */
export interface ViewSize {
  width: number;
  height: number;
}

/** A point in the view, in CSS pixels from its top-left corner. */
export interface ViewPoint {
  x: number;
  y: number;
}

export interface BattleCamera {
  /** What three.js draws with. In its world x is the arena's, y is height above the floor, and z is the arena's y turned round. */
  camera: PerspectiveCamera;
  /** Where in the view something is seen that is over a place on the floor, `height` units up. */
  project: (place: Place, height?: number) => ViewPoint;
  /** Whether something there is in view. */
  sees: (place: Place, height?: number) => boolean;
  /** Whether something there is far enough in front of the camera to be drawn, in view or not. What is behind it has no place in the view. */
  faces: (place: Place, height?: number) => boolean;
  /** The place on the floor, in the arena or outside it, that is seen at a point of the view. */
  floorAt: (point: ViewPoint) => Place;
}

/** How much of each side of the view is covered by something else, in CSS pixels. */
export interface Covered {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** How the camera on the whole arena is set, where it is not as on a computer. */
export interface WholeArena {
  /** How far above level it looks down from, in degrees. */
  tilt?: number;
  /** What the arena is kept clear of. */
  clear?: Covered;
  /** How much larger than the rules' circle robots are drawn: there is room at the edges for them. */
  robotScale?: number;
}

/** How much of the view the arena may fill. */
const FILL = 0.975;
/** How far from a robot, as drawn, a click still picks it out: a little more than the ring round its feet. */
const PICK_WITHIN = 30;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** What can be asked of a camera once it is where it is to stay. */
function settled(camera: PerspectiveCamera, view: ViewSize): BattleCamera {
  const point = new Vector3();
  /** Where something is in three.js's own measure of the view: from -1 to 1 across, up and, if it is in front, away. */
  const within = ({ x, y }: Place, height: number) => point.set(x, height, -y).project(camera);
  return {
    camera,
    project(place, height = 0) {
      const { x, y } = within(place, height);
      return { x: ((x + 1) / 2) * view.width, y: ((1 - y) / 2) * view.height };
    },
    sees(place, height = 0) {
      const { x, y, z } = within(place, height);
      return Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) <= 1;
    },
    faces: (place, height = 0) => Math.abs(within(place, height).z) <= 1,
    floorAt({ x, y }) {
      // Along the line of sight, down to the floor.
      const from = camera.position;
      point.set((x / view.width) * 2 - 1, 1 - (y / view.height) * 2, 0).unproject(camera);
      const along = from.y / (from.y - point.y);
      return { x: from.x + (point.x - from.x) * along, y: -(from.z + (point.z - from.z) * along) };
    },
  };
}

/** Puts a camera a distance from a place on the floor, square-on and tilted down at it. */
function lookAt(camera: PerspectiveCamera, middle: Vector3, tilt: number, distance: number) {
  camera.position.set(middle.x, Math.sin(radians(tilt)) * distance, middle.z + Math.cos(radians(tilt)) * distance);
  camera.lookAt(middle);
  camera.near = distance / 10;
  camera.far = distance * 4;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

/** A camera looking down at a square of the floor, as near as it can be with the whole square in view. */
export function closeCamera({ x, y, size }: Focus, view: ViewSize): BattleCamera {
  const camera = new PerspectiveCamera(CLOSE_CAMERA_FIELD, view.width / view.height);
  const tilt = radians(CLOSE_CAMERA_TILT);
  // The square's near side takes up the most of the view. It must fit across, and, foreshortened by the tilt, down.
  const widest = Math.max(1 / camera.aspect, Math.sin(tilt)) / Math.tan(radians(CLOSE_CAMERA_FIELD / 2));
  const distance = (size / 2) * (widest + Math.cos(tilt));
  lookAt(camera, new Vector3(x, 0, -y), CLOSE_CAMERA_TILT, distance);
  return settled(camera, view);
}

/** A camera looking down on the arena from its near side, square-on, as near as it can be with the whole arena in view. */
export function battleCamera(
  arena: Pick<Scene["arena"], "width" | "height">,
  view: ViewSize,
  { tilt = CAMERA_TILT, clear = { top: 0, right: 0, bottom: 0, left: 0 }, robotScale = ROBOT_SCALE }: WholeArena = {},
): BattleCamera {
  // It is fitted to what is left of the view, however little that is, and then shows what is round that as well.
  const left = {
    width: Math.max(1, view.width - clear.left - clear.right),
    height: Math.max(1, view.height - clear.top - clear.bottom),
  };
  const camera = new PerspectiveCamera(CAMERA_FIELD, left.width / left.height);
  const point = new Vector3();
  const middle = new Vector3(arena.width / 2, 0, -arena.height / 2);

  // The furthest things out: the boundary's corners, at the floor and as high as a robot stands.
  const edge = BOUNDARY_THICKNESS;
  const corners = [-edge, arena.width + edge].flatMap((x) =>
    [-edge, arena.height + edge].flatMap((y) =>
      [0, robotHeight(robotScale)].map((height) => new Vector3(x, height, -y)),
    ),
  );
  /** Whether everything fits from here, once moved up or down to the middle of the view, and how far off the middle it is. */
  const lookFrom = (distance: number) => {
    lookAt(camera, middle, tilt, distance);
    const seen = corners.map((corner) => point.copy(corner).project(camera).toArray());
    const top = Math.max(...seen.map(([, y]) => y));
    const bottom = Math.min(...seen.map(([, y]) => y));
    return {
      fits: seen.every(([x]) => Math.abs(x) <= FILL) && top - bottom <= 2 * FILL,
      off: (top + bottom) / 2,
    };
  };

  // Halve in on the nearest distance that will do. The search starts nearer than any view allows, but not so near that the arena's near side is behind the camera.
  let tooNear = (arena.width + arena.height) / 2;
  let far = tooNear * 4;
  while (!lookFrom(far).fits) far *= 2;
  for (let i = 0; i < 24; i++) {
    const between = (tooNear + far) / 2;
    if (lookFrom(between).fits) far = between;
    else tooNear = between;
  }
  const { off } = lookFrom(far);
  const down = (-off * left.height) / 2 - clear.top;
  camera.setViewOffset(left.width, left.height, -clear.left, down, view.width, view.height);

  return settled(camera, view);
}

/** A camera part of the way from one to another: at the first when `part` is 0, and at the second when it is 1. */
export function cameraBetween(
  { camera: from }: BattleCamera,
  { camera: to }: BattleCamera,
  part: number,
  view: ViewSize,
): BattleCamera {
  const mix = (a: number, b: number) => a + (b - a) * part;
  const camera = new PerspectiveCamera(mix(from.fov, to.fov), view.width / view.height);
  camera.position.lerpVectors(from.position, to.position, part);
  camera.quaternion.slerpQuaternions(from.quaternion, to.quaternion, part);
  camera.near = Math.min(from.near, to.near);
  camera.far = Math.max(from.far, to.far);
  // Also makes the projection anew.
  const unmoved = { fullWidth: view.width, fullHeight: view.height, offsetX: 0, offsetY: 0 };
  const [a, b] = [from.view ?? unmoved, to.view ?? unmoved];
  camera.setViewOffset(
    mix(a.fullWidth, b.fullWidth),
    mix(a.fullHeight, b.fullHeight),
    mix(a.offsetX, b.offsetX),
    mix(a.offsetY, b.offsetY),
    view.width,
    view.height,
  );
  camera.updateMatrixWorld();
  return settled(camera, view);
}

/** The robot drawn at a point of the view, for picking one out with a click: the nearest that the point is on or just outside. */
export function robotAt(scene: Scene, { project, faces }: BattleCamera, point: ViewPoint): number | null {
  let picked: number | null = null;
  let least = 1;
  const tall = robotHeight(scene.robotScale);
  scene.robots.forEach((robot, i) => {
    if (!faces(robot) || !faces(robot, tall)) return;
    const feet = project(robot);
    const head = project(robot, robot.destroyed ? 0 : tall);
    const reach = Math.abs(project({ x: robot.x + PICK_WITHIN * scene.robotScale, y: robot.y }).x - feet.x);
    // The nearest the point is to the line from the robot's feet to its head, as a share of how near it must be.
    const [dx, dy] = [head.x - feet.x, head.y - feet.y];
    const length = dx * dx + dy * dy;
    const along =
      length === 0 ? 0 : Math.min(1, Math.max(0, ((point.x - feet.x) * dx + (point.y - feet.y) * dy) / length));
    const distance = Math.hypot(point.x - feet.x - dx * along, point.y - feet.y - dy * along) / reach;
    if (distance < least) {
      least = distance;
      picked = i;
    }
  });
  return picked;
}
