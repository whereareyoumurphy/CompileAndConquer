import type { BattleCamera, ViewSize } from "./battleCamera.ts";
import { COLOURS, colourOf, FONT, ROBOT_HEIGHT } from "./look/theme.ts";
import { nameTags, TAG, type NameTag } from "./nameTags.ts";
import type { Scene } from "./scene.ts";
import type { SmallMap } from "./smallMap.ts";

/** How far a damage number floats up before it has faded, in CSS pixels. */
const DAMAGE_RISE = 26;
const BAR = { segments: 10, height: 5, inset: 4, below: 18 };
/** How large a robot's mark is on the small map, and the ring round the robot being watched. */
const MAP_MARK = { radius: 4, ring: 6.5 };
const NAME_FONT = `600 12px ${FONT}`;

/** Whether dark lettering reads better on a colour than white does. */
const isLight = (colour: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
  return 0.3 * r! + 0.59 * g! + 0.11 * b! > 120;
};

/** Draws what goes over a battle: the name tags if they are wanted, the damage numbers and, if there is one, the small map. The context measures in CSS pixels. */
export function drawOverlay(
  c: CanvasRenderingContext2D,
  scene: Scene,
  startHealth: number,
  camera: BattleCamera,
  view: ViewSize,
  map: SmallMap | null,
  tagged: boolean,
) {
  c.clearRect(0, 0, view.width, view.height);
  c.textBaseline = "middle";
  c.lineJoin = "round";

  // What a hit cost floats up beside the robot and fades.
  c.textAlign = "left";
  c.strokeStyle = COLOURS.ink;
  c.lineWidth = 3.5;
  for (const { x, y, amount, weapon, age } of scene.damages) {
    if (!camera.faces({ x, y }, ROBOT_HEIGHT / 2)) continue;
    const at = camera.project({ x, y }, ROBOT_HEIGHT / 2);
    const text = `-${Math.round(amount * 10) / 10}`;
    const missile = weapon === "missile";
    c.globalAlpha = 1 - age;
    c.font = `700 ${missile ? 18 : 14}px ${FONT}`;
    c.fillStyle = missile ? COLOURS.missileDamage : COLOURS.gunDamage;
    const [left, middle] = [at.x + 14, at.y - 4 - age * DAMAGE_RISE];
    c.strokeText(text, left, middle);
    c.fillText(text, left, middle);
  }
  c.globalAlpha = 1;

  // The tags go over the numbers, which soon float out from behind them.
  if (tagged) {
    c.font = NAME_FONT;
    for (const tag of nameTags(scene, startHealth, camera, view, (text) => c.measureText(text).width)) drawTag(c, tag);
  }

  if (map) drawMap(c, map);
}

/** The whole arena from above: its walls, what the camera shows, and every robot. */
function drawMap(c: CanvasRenderingContext2D, { x, y, width, height, walls, robots, seen }: SmallMap) {
  c.fillStyle = COLOURS.map;
  c.fillRect(x, y, width, height);
  c.fillStyle = COLOURS.wall;
  for (const wall of walls) c.fillRect(wall.x, wall.y, wall.width, wall.height);

  // The camera can show floor beyond the boundary, which is not on the map.
  c.save();
  c.beginPath();
  c.rect(x, y, width, height);
  c.clip();
  c.beginPath();
  for (const corner of seen) c.lineTo(corner.x, corner.y);
  c.closePath();
  c.fillStyle = COLOURS.mapSeen;
  c.globalAlpha = 0.12;
  c.fill();
  c.globalAlpha = 1;
  c.strokeStyle = COLOURS.mapSeen;
  c.lineWidth = 1.5;
  c.stroke();
  c.restore();

  c.strokeStyle = COLOURS.boundaryLine;
  c.lineWidth = 1;
  c.strokeRect(x, y, width, height);

  const circle = (robot: { x: number; y: number }, radius: number) => {
    c.beginPath();
    c.arc(robot.x, robot.y, radius, 0, 2 * Math.PI);
  };
  // A destroyed robot is only an outline, and lies under those still fighting.
  robots.forEach((robot, i) => {
    if (!robot.destroyed) return;
    circle(robot, MAP_MARK.radius - 1);
    c.strokeStyle = colourOf(i);
    c.stroke();
  });
  robots.forEach((robot, i) => {
    if (robot.destroyed) return;
    circle(robot, MAP_MARK.radius);
    c.fillStyle = colourOf(i);
    c.fill();
    c.strokeStyle = COLOURS.ink;
    c.stroke();
  });
  const watched = robots.find((robot) => robot.selected);
  if (watched) {
    circle(watched, MAP_MARK.ring);
    c.strokeStyle = COLOURS.selected;
    c.lineWidth = 1.5;
    c.stroke();
  }
}

/** A tag with two corners cut off: a number on its robot's colour, the name, and under them a bar of its health. */
function drawTag(c: CanvasRenderingContext2D, { robot, number, name, health, selected, x, y, width, height }: NameTag) {
  const colour = colourOf(robot);
  const cut = 5;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x + width - cut, y);
  c.lineTo(x + width, y + cut);
  c.lineTo(x + width, y + height);
  c.lineTo(x + cut, y + height);
  c.lineTo(x, y + height - cut);
  c.closePath();
  c.fillStyle = COLOURS.tag;
  c.fill();
  c.strokeStyle = colour;
  c.lineWidth = selected ? 2 : 1;
  c.stroke();

  const lettering = y + TAG.inset + TAG.number / 2 + 0.5;
  c.fillStyle = colour;
  c.fillRect(x + TAG.inset, y + TAG.inset, TAG.number, TAG.number);
  c.font = NAME_FONT;
  c.textAlign = "center";
  c.fillStyle = isLight(colour) ? COLOURS.ink : COLOURS.text;
  c.fillText(number, x + TAG.inset + TAG.number / 2, lettering);
  c.textAlign = "left";
  c.fillStyle = COLOURS.text;
  const from = TAG.inset + TAG.number + TAG.gap;
  // Only a name wider than the whole view is ever squeezed.
  c.fillText(name, x + from, lettering, Math.max(1, width - from - TAG.gap + 1));

  const step = (width - 2 * BAR.inset) / BAR.segments;
  for (let segment = 0; segment < BAR.segments; segment++) {
    const full = Math.min(1, Math.max(0, health * BAR.segments - segment));
    const left = x + BAR.inset + segment * step;
    c.fillStyle = COLOURS.barBack;
    c.fillRect(left, y + BAR.below, step - 1, BAR.height);
    c.fillStyle = health > 0.6 ? COLOURS.healthy : health > 0.3 ? COLOURS.hurt : COLOURS.critical;
    c.fillRect(left, y + BAR.below, (step - 1) * full, BAR.height);
  }
}
