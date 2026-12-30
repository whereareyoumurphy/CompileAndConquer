import type { BattleCamera, ViewSize } from "./battleCamera.ts";
import { COLOURS, colourOf, FONT, ROBOT_HEIGHT } from "./look/theme.ts";
import { nameTags, TAG, type NameTag } from "./nameTags.ts";
import type { Scene } from "./scene.ts";

/** How far a damage number floats up before it has faded, in CSS pixels. */
const DAMAGE_RISE = 26;
const BAR = { segments: 10, height: 5, inset: 4, below: 18 };
const NAME_FONT = `600 12px ${FONT}`;

/** Whether dark lettering reads better on a colour than white does. */
const isLight = (colour: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
  return 0.3 * r! + 0.59 * g! + 0.11 * b! > 120;
};

/** Draws what is written over a battle: the name tags and the damage numbers. The context measures in CSS pixels. */
export function drawOverlay(
  c: CanvasRenderingContext2D,
  scene: Scene,
  startHealth: number,
  camera: BattleCamera,
  view: ViewSize,
) {
  c.clearRect(0, 0, view.width, view.height);
  c.textBaseline = "middle";
  c.lineJoin = "round";

  // What a hit cost floats up beside the robot and fades.
  c.textAlign = "left";
  c.strokeStyle = COLOURS.ink;
  c.lineWidth = 3.5;
  for (const { x, y, amount, weapon, age } of scene.damages) {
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
  c.font = NAME_FONT;
  for (const tag of nameTags(scene, startHealth, camera, view, (text) => c.measureText(text).width)) drawTag(c, tag);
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
