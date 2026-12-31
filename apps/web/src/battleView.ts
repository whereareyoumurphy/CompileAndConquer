import type { Recording } from "@compile-and-conquer/engine";
import { WebGLRenderer } from "three";
import { battleCamera, cameraBetween, closeCamera, robotAt, type BattleCamera, type ViewSize } from "./battleCamera.ts";
import { drawOverlay } from "./battleOverlay.ts";
import { createBattleStage, type BattleStage } from "./battleStage.ts";
import { followIn, type Focus } from "./follow.ts";
import { FONT } from "./look/theme.ts";
import { sceneAt, type SceneOptions } from "./scene.ts";
import { onMap, robotOnMap, smallMap } from "./smallMap.ts";
import { winnerCloseness, winnerFocus } from "./winnerMoment.ts";

/** What the viewer has chosen to see. */
export interface ViewOptions extends SceneOptions {
  /** Draw a coordinate grid on the floor, numbered every 200 units. */
  grid?: boolean;
  /** Follow the robot being watched from nearby, or the action when there is none, with a small map of the whole arena. */
  closer?: boolean;
  /** Show each robot's name tag, unless this is false. */
  nameTags?: boolean;
}

/** Draws a battle. The picture is a function of the recording, a moment in time and what the viewer chose to see, nothing else. */
export interface BattleView {
  /**
   * Draw this moment of the recording. `time` is in ticks and may fall between two. Past the last tick, the camera
   * moves in on the winner, and the name tags and the small map make way.
   */
  draw(recording: Recording, time: number, options?: ViewOptions): void;
  /** The robot at a point of the page in that picture, in the arena or on the small map, if there is one: for selecting a robot with a click. */
  robotAt(recording: Recording, time: number, options: ViewOptions, clientX: number, clientY: number): number | null;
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
  let follow: { recording: Recording; made: ReturnType<typeof followIn> } | null = null;

  const stageFor = (recording: Recording) => {
    if (stage?.recording !== recording) {
      stage?.made.dispose();
      const { arena, ruleset, robots } = recording.header;
      stage = { recording, made: createBattleStage(arena, ruleset.robotRadius, robots.length) };
    }
    return stage.made;
  };
  const viewSize = () => ({ width: element.clientWidth, height: element.clientHeight });
  const wholeCamera = ({ header: { arena } }: Recording, view: ViewSize) => {
    const key = [arena.width, arena.height, view.width, view.height].join();
    if (camera?.key !== key) camera = { key, made: battleCamera(arena, view) };
    return camera.made;
  };
  const closerCamera = (recording: Recording, time: number, robot: number | null, view: ViewSize) => {
    if (follow?.recording !== recording) follow = { recording, made: followIn(recording) };
    return closeCamera(follow.made(time, robot), view);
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
    const from = options.closer
      ? closerCamera(recording, time, options.selected ?? null, view)
      : wholeCamera(recording, view);
    const pastEnd = time - (recording.frames.length - 1);
    if (pastEnd > 0) return { scene, from: winnerCamera(recording, pastEnd, from, view), map: null, tagged: false };
    return { scene, from, tagged: options.nameTags ?? true, map: options.closer ? smallMap(scene, from, view) : null };
  };
  /** Out of sight, or squeezed to nothing: there is no picture to draw, and no camera could take it in. */
  const hidden = () => element.clientWidth === 0 || element.clientHeight === 0;

  return {
    robotAt(recording, time, options, clientX, clientY) {
      if (hidden()) return null;
      const box = element.getBoundingClientRect();
      const point = { x: clientX - box.left - element.clientLeft, y: clientY - box.top - element.clientTop };
      const { scene, from, map } = picture(recording, time, options);
      return map && onMap(map, point) ? robotOnMap(map, point) : robotAt(scene, from, point);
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

      const { scene, from, map, tagged } = picture(recording, time, options);
      const battle = stageFor(recording);
      battle.set(scene, time, options.grid ?? false, from.camera);
      renderer.render(battle.world, from.camera);
      drawOverlay(context, scene, recording.header.ruleset, from, view, map, tagged);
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
