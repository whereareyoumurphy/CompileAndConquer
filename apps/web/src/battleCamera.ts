import { PerspectiveCamera, Vector3 } from "three";
import { BOUNDARY_THICKNESS, CAMERA_FIELD, CAMERA_TILT, ROBOT_HEIGHT, ROBOT_SCALE } from "./look/theme.ts";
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
}

/** How much of the view the arena may fill. */
const FILL = 0.975;
/** How far from a robot, as drawn, a click still picks it out: a little more than the ring round its feet. */
const PICK_WITHIN = 30 * ROBOT_SCALE;

/** A camera looking down on the arena from its near side, square-on, as near as it can be with the whole arena in view. */
export function battleCamera(arena: Pick<Scene["arena"], "width" | "height">, view: ViewSize): BattleCamera {
  const camera = new PerspectiveCamera(CAMERA_FIELD, view.width / view.height);
  const point = new Vector3();
  const tilt = (CAMERA_TILT * Math.PI) / 180;
  const middle = new Vector3(arena.width / 2, 0, -arena.height / 2);

  // The furthest things out: the boundary's corners, at the floor and as high as a robot stands.
  const edge = BOUNDARY_THICKNESS;
  const corners = [-edge, arena.width + edge].flatMap((x) =>
    [-edge, arena.height + edge].flatMap((y) => [0, ROBOT_HEIGHT].map((height) => new Vector3(x, height, -y))),
  );
  const moveTo = (distance: number) => {
    camera.position.set(middle.x, Math.sin(tilt) * distance, middle.z + Math.cos(tilt) * distance);
    camera.lookAt(middle);
    camera.near = distance / 10;
    camera.far = distance * 4;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };
  /** Whether everything fits from here, once moved up or down to the middle of the view, and how far off the middle it is. */
  const lookFrom = (distance: number) => {
    moveTo(distance);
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
  camera.setViewOffset(view.width, view.height, 0, (-off * view.height) / 2, view.width, view.height);

  return {
    camera,
    project({ x, y }, height = 0) {
      point.set(x, height, -y).project(camera);
      return { x: ((point.x + 1) / 2) * view.width, y: ((1 - point.y) / 2) * view.height };
    },
  };
}

/** The robot drawn at a point of the view, for picking one out with a click: the nearest that the point is on or just outside. */
export function robotAt(scene: Scene, { project }: BattleCamera, point: ViewPoint): number | null {
  let picked: number | null = null;
  let least = 1;
  scene.robots.forEach((robot, i) => {
    const feet = project(robot);
    const head = project(robot, robot.destroyed ? 0 : ROBOT_HEIGHT);
    const reach = Math.abs(project({ x: robot.x + PICK_WITHIN, y: robot.y }).x - feet.x);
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
