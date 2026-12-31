import type { Ruleset } from "@compile-and-conquer/engine";
import type { BattleCamera, ViewSize } from "./battleCamera.ts";
import { robotHeight } from "./look/theme.ts";
import type { Scene } from "./scene.ts";

/** A robot's name tag as it should be drawn, in CSS pixels from the view's top-left corner. */
export interface NameTag {
  robot: number;
  /** Its place in the battle, counted from 1: colour is never the only way to tell two robots apart. */
  number: string;
  /** Empty where only the chosen robot is named. */
  name: string;
  /** The share of the health it began with that it still has, from 0 to 1. */
  health: number;
  /** The same for its energy. */
  energy: number;
  selected: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** How a tag is laid out: its height, the square that holds the number, and the space round the name. */
export const TAG = { height: 30, number: 14, inset: 2, gap: 5 };
/** The width of a tag with no name: enough for its bars to be read. */
const UNNAMED = 32;
/** The space kept between a tag and its robot's head, and between two tags. */
const CLEAR = 4;
const APART = 2;

/**
 * The tags of the robots in view and still fighting, each over its robot's head. Where two would cover each
 * other, the one further from the camera moves up out of the way, or down if there is no room above.
 * With `short`, only the chosen robot is named, for a narrow view.
 */
export function nameTags(
  scene: Scene,
  { startHealth, startEnergy }: Pick<Ruleset, "startHealth" | "startEnergy">,
  { project, sees }: BattleCamera,
  view: ViewSize,
  widthOf: (text: string) => number,
  short = false,
): NameTag[] {
  const tall = robotHeight(scene.robotScale);
  const { height } = TAG;
  const within = (value: number, most: number) => Math.min(Math.max(0, most), Math.max(0, value));
  const placed: NameTag[] = [];
  const tags = scene.robots
    .flatMap((robot, i): NameTag[] => {
      if (robot.destroyed || !sees(robot, tall / 2)) return [];
      const head = project(robot, tall);
      const name = short && !robot.selected ? "" : robot.name;
      const width = Math.min(
        view.width,
        name ? TAG.inset + TAG.number + TAG.gap + Math.ceil(widthOf(name)) + TAG.gap : UNNAMED,
      );
      return [
        {
          robot: i,
          number: String(i + 1),
          name,
          health: robot.health / startHealth,
          energy: robot.energy / startEnergy,
          selected: robot.selected,
          x: within(head.x - width / 2, view.width - width),
          y: within(head.y - CLEAR - height, view.height - height),
          width,
          height,
        },
      ];
    })
    .sort((a, b) => b.y - a.y || a.robot - b.robot);

  for (const tag of tags) {
    const beside = placed.filter(
      (other) => tag.x < other.x + other.width + APART && other.x < tag.x + tag.width + APART,
    );
    const free = (y: number) => beside.every((other) => Math.abs(other.y - y) >= height + APART);
    // The only places worth trying are where it is and just clear of each tag in its way.
    const above = beside.map((other) => other.y - height - APART).filter((y) => y >= 0 && y < tag.y && free(y));
    const below = beside
      .map((other) => other.y + height + APART)
      .filter((y) => y > tag.y && y <= view.height - height && free(y));
    if (!free(tag.y)) {
      if (above.length > 0) tag.y = Math.max(...above);
      else if (below.length > 0) tag.y = Math.min(...below);
    }
    placed.push(tag);
  }
  return placed;
}
