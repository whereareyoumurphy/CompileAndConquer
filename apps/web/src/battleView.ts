import type { Recording } from "@compile-and-conquer/engine";
import { WebGLRenderer } from "three";
import { battleCamera, robotAt, type BattleCamera } from "./battleCamera.ts";
import { drawOverlay } from "./battleOverlay.ts";
import { createBattleStage, type BattleStage } from "./battleStage.ts";
import { FONT } from "./look/theme.ts";
import { sceneAt, type SceneOptions } from "./scene.ts";

/** What the viewer has chosen to see. */
export interface ViewOptions extends SceneOptions {
  /** Draw a coordinate grid on the floor, numbered every 200 units. */
  grid?: boolean;
}

/** Draws a battle. The picture is a function of the recording, a moment in time and what the viewer chose to see, nothing else. */
export interface BattleView {
  /** Draw this moment of the recording. `time` is in ticks and may fall between two. */
  draw(recording: Recording, time: number, options?: ViewOptions): void;
  /** The robot drawn at a point of the page at that moment, if there is one: for selecting a robot with a click. */
  robotAt(recording: Recording, time: number, clientX: number, clientY: number): number | null;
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

  const stageFor = (recording: Recording) => {
    if (stage?.recording !== recording) {
      stage?.made.dispose();
      const { arena, ruleset, robots } = recording.header;
      stage = { recording, made: createBattleStage(arena, ruleset.robotRadius, robots.length) };
    }
    return stage.made;
  };
  const viewSize = () => ({ width: element.clientWidth, height: element.clientHeight });
  const cameraFor = ({ header: { arena } }: Recording) => {
    const view = viewSize();
    const key = [arena.width, arena.height, view.width, view.height].join();
    if (camera?.key !== key) camera = { key, made: battleCamera(arena, view) };
    return camera.made;
  };
  /** Out of sight, or squeezed to nothing: there is no picture to draw, and no camera could take it in. */
  const hidden = () => element.clientWidth === 0 || element.clientHeight === 0;

  return {
    robotAt(recording, time, clientX, clientY) {
      if (hidden()) return null;
      const box = element.getBoundingClientRect();
      const point = { x: clientX - box.left - element.clientLeft, y: clientY - box.top - element.clientTop };
      return robotAt(sceneAt(recording, time), cameraFor(recording), point);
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

      const scene = sceneAt(recording, time, options);
      const from = cameraFor(recording);
      const battle = stageFor(recording);
      battle.set(scene, time, options.grid ?? false, from.camera);
      renderer.render(battle.world, from.camera);
      drawOverlay(context, scene, recording.header.ruleset.startHealth, from, view);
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
