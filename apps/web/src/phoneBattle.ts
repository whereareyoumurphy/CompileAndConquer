import type { Covered } from "./battleCamera.ts";
import type { Entrant } from "./battleSetup.ts";
import type { ViewOptions } from "./battleView.ts";
import { PHONE_ROBOT_SCALE, UPRIGHT_CAMERA_TILT } from "./look/theme.ts";
import type { RadarChoice } from "./radar.ts";

/** What the camera on a phone looks at: the whole arena, the action, or the chosen robot. */
export type CameraChoice = "arena" | "action" | "robot";

/** The first robot in a battle that is the player's own, or null if none is. */
export function ownRobot(sources: readonly Entrant["source"][]): number | null {
  const own = sources.findIndex((source) => source !== null);
  return own === -1 ? null : own;
}

/** The camera a battle starts with. `own` is the player's own robot in it. */
export function startingCamera(upright: boolean, own: number | null): CameraChoice {
  if (!upright) return "arena";
  return own === null ? "action" : "robot";
}

/**
 * What floats over the arena, in CSS pixels: the whole arena is kept clear of it. The styles are given the top bar's
 * height. The rest is what their controls come to, so a change of their sizes in PhoneBattle.module.css belongs here too.
 */
export const TOP_BAR = 56;
const UPRIGHT_COVER: Covered = { top: TOP_BAR, right: 0, bottom: 166, left: 0 };
/** With the sheet open, only the line of commentary is left at the foot of what it leaves of the screen. */
const UPRIGHT_SHEET_COVER: Covered = { ...UPRIGHT_COVER, bottom: 56 };
const SIDEWAYS_COVER: Covered = { top: TOP_BAR, right: 0, bottom: 56, left: 116 };
/** The small map, just under the top bar. */
const MAP = { top: TOP_BAR + 6, longest: 112 };

/** How a battle is drawn on a phone. */
export const phoneView = (
  upright: boolean,
  sheetOpen: boolean,
  camera: CameraChoice,
  chosen: number | null,
  { radar, nameTags }: { radar: RadarChoice; nameTags: boolean },
): ViewOptions => ({
  selected: chosen,
  radar,
  nameTags,
  shortTags: true,
  robotScale: PHONE_ROBOT_SCALE,
  closer: camera !== "arena",
  follow: camera === "robot" ? chosen : null,
  leaveWrecks: true,
  whole: upright
    ? { tilt: UPRIGHT_CAMERA_TILT, clear: sheetOpen ? UPRIGHT_SHEET_COVER : UPRIGHT_COVER }
    : { clear: SIDEWAYS_COVER },
  map: MAP,
});
