import type { Recording } from "@compile-and-conquer/engine";
import { WebGLRenderer } from "three";
import {
  battleCamera,
  cameraBetween,
  closeCamera,
  robotAt,
  type BattleCamera,
  type ViewSize,
  type WholeArena,
} from "./battleCamera.ts";
import { drawOverlay } from "./battleOverlay.ts";
import { createBattleStage, type BattleStage } from "./battleStage.ts";
import { followIn, type Focus } from "./follow.ts";
import { FONT } from "./look/theme.ts";
import { sceneAt, type SceneOptions } from "./scene.ts";
import { onMap, robotOnMap, smallMap, type MapPlace } from "./smallMap.ts";
import { winnerCloseness, winnerFocus } from "./winnerMoment.ts";

/** What the viewer has chosen to see. */
export interface ViewOptions extends SceneOptions {
  /** Draw a coordinate grid on the floor, numbered every 200 units. */
  grid?: boolean;
  /** Follow the robot being watched from nearby, or the action when there is none, with a small map of the whole arena. */
  closer?: boolean;
  /** Show each robot's name tag, unless this is false. */
  nameTags?: boolean;
  /** Name only the robot being watched on its tag. */
  shortTags?: boolean;
  /** What the closer view follows, where that is not the robot being watched: another robot, or null for the action. */
  follow?: number | null;
  /** Have the closer view leave a robot for the action two seconds after it is destroyed. */
  leaveWrecks?: boolean;
  /** How the whole arena is seen, where it is not as on a computer. */
  whole?: Omit<WholeArena, "robotScale">;
  /** Where the small map goes, where it is not in the lower right corner. */
  map?: MapPlace;
}

/** What is at a point of the picture. */
export interface Picked {
  /** The robot there, in the arena or on the small map, if there is one. */
  robot: number | null;
  /** Whether the point is on the small map, and so not on the arena's floor. */
  onMap: boolean;
}

/** Draws a battle. The picture is a function of the recording, a moment in time and what the viewer chose to see, nothing else. */
export interface BattleView {
  /**
   * Draw this moment of the recording. `time` is in ticks and may fall between two. Past the last tick, the camera
   * moves in on the winner, and the name tags and the small map make way.
   */
  draw(recording: Recording, time: number, options?: ViewOptions): void;
  /** What is at a point of the page in that picture: for selecting a robot with a click. */
  pick(recording: Recording, time: number, options: ViewOptions, clientX: number, clientY: number): Picked;
  /** Takes the picture off the page and gives back what it held of the graphics chip. */
  dispose(): void;
}

/** More device pixels than this to a CSS pixel cost time to fill and cannot be seen. */
const MOST_PIXELS = 2;

/** Draws battles inside an element, filling it. Throws if this browser cannot draw in 3D. */
export function createBattleView(element: HTMLElement): BattleView {
  const layer = () => {
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "position: absolute; inset: 0; width: 100%; height: 100%";
    return canvas;
  };
  const [solids, writing] = [layer(), layer()];
  const renderer = new WebGLRenderer({ canvas: solids, antialias: true, powerPreference: "high-performance" });
  const context = writing.getContext("2d")!;
  element.append(solids, writing);
  // The lettering is drawn in whatever is at hand until the font has arrived, which draws nothing by itself.
  for (const weight of [600, 700]) void document.fonts.load(`${weight} 12px ${FONT}`).catch(() => {});

  // Made once for each recording, and once for each size and shape of the view. Neither changes what is drawn, only how fast.
  let stage: { recording: Recording; made: BattleStage } | null = null;
  let camera: { key: string; made: BattleCamera } | null = null;
  // Where the closer view looks throughout a recording, also made once for each.
  let follow: { recording: Recording; leaveWrecks: boolean; made: ReturnType<typeof followIn> } | null = null;

  const stageFor = (recording: Recording) => {
    if (stage?.recording !== recording) {
      stage?.made.dispose();
      const { arena, robots } = recording.header;
      stage = { recording, made: createBattleStage(arena, robots.length) };
    }
    return stage.made;
  };
  const viewSize = () => ({ width: element.clientWidth, height: element.clientHeight });
  const wholeCamera = ({ header: { arena } }: Recording, { whole, robotScale }: ViewOptions, view: ViewSize) => {
    const set: WholeArena = { ...whole, ...(robotScale !== undefined && { robotScale }) };
    const key = JSON.stringify([arena.width, arena.height, view, set]);
    if (camera?.key !== key) camera = { key, made: battleCamera(arena, view, set) };
    return camera.made;
  };
  const closerCamera = (recording: Recording, time: number, options: ViewOptions, view: ViewSize) => {
    const { selected = null, leaveWrecks = false } = options;
    if (follow?.recording !== recording || follow.leaveWrecks !== leaveWrecks)
      follow = { recording, leaveWrecks, made: followIn(recording, { leaveWrecks }) };
    return closeCamera(follow.made(time, options.follow === undefined ? selected : options.follow), view);
  };
  // What the camera moves in on past the end, once more made once for each recording.
  let won: { recording: Recording; focus: Focus } | null = null;
  const winnerCamera = (recording: Recording, pastEnd: number, from: BattleCamera, view: ViewSize) => {
    if (won?.recording !== recording) won = { recording, focus: winnerFocus(recording) };
    return cameraBetween(from, closeCamera(won.focus, view), winnerCloseness(pastEnd), view);
  };
  /** What there is to draw, where it is seen from and, in the closer view, the map in its corner. */
  const picture = (recording: Recording, time: number, options: ViewOptions) => {
    const view = viewSize();
    const scene = sceneAt(recording, time, options);
    const from = options.closer ? closerCamera(recording, time, options, view) : wholeCamera(recording, options, view);
    const pastEnd = time - (recording.frames.length - 1);
    if (pastEnd > 0)
      return { scene, from: winnerCamera(recording, pastEnd, from, view), map: null, tags: "none" } as const;
    const tags = options.nameTags === false ? "none" : options.shortTags ? "short" : "all";
    return { scene, from, tags, map: options.closer ? smallMap(scene, from, view, options.map) : null } as const;
  };
  /** Out of sight, or squeezed to nothing: there is no picture to draw, and no camera could take it in. */
  const hidden = () => element.clientWidth === 0 || element.clientHeight === 0;

  return {
    pick(recording, time, options, clientX, clientY) {
      if (hidden()) return { robot: null, onMap: false };
      const box = element.getBoundingClientRect();
      const point = { x: clientX - box.left - element.clientLeft, y: clientY - box.top - element.clientTop };
      const { scene, from, map } = picture(recording, time, options);
      if (map && onMap(map, point)) return { robot: robotOnMap(map, point), onMap: true };
      return { robot: robotAt(scene, from, point), onMap: false };
    },

    draw(recording, time, options = {}) {
      if (hidden()) return;
      const view = viewSize();
      // Keep the drawing buffers in step with the element's size on screen.
      const ratio = Math.min(MOST_PIXELS, window.devicePixelRatio || 1);
      const [width, height] = [Math.floor(view.width * ratio), Math.floor(view.height * ratio)];
      if (solids.width !== width || solids.height !== height) {
        renderer.setPixelRatio(ratio);
        renderer.setSize(view.width, view.height, false);
        writing.width = width;
        writing.height = height;
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);

      const { scene, from, map, tags } = picture(recording, time, options);
      const battle = stageFor(recording);
      battle.set(scene, time, options.grid ?? false, from.camera);
      renderer.render(battle.world, from.camera);
      drawOverlay(context, scene, recording.header.ruleset, from, view, map, tags);
    },

    dispose() {
      stage?.made.dispose();
      renderer.dispose();
      // A browser allows a page only so many of these at once, and is slow to notice one is finished with.
      renderer.forceContextLoss();
      solids.remove();
      writing.remove();
    },
  };
}
