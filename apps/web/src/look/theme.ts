import "@fontsource/chakra-petch/latin-500.css";
import "@fontsource/chakra-petch/latin-600.css";
import "@fontsource/chakra-petch/latin-700.css";
import "@fontsource/jetbrains-mono/latin-400.css";

// How the game looks: its colours, its lettering and a battle's sizes. The models are beside it in art.ts, what
// fills a glow or a streak in paint.ts, a shield's dome in shield.ts, the code editor's colours in editorTheme.ts,
// and the shapes of panels and buttons in shapes.module.css. Nothing here knows a rule or reads a recording.

/** The robots' colours, in the order robots are entered in. Chosen to stay apart for the most common kinds of colour blindness. */
const ROBOT_COLOURS = ["#5ad7ff", "#ff4fa0", "#fff06a", "#168a45", "#b388ff", "#ff9f1c", "#3d5afe", "#ffffff"];

export const colourOf = (robot: number) => ROBOT_COLOURS[robot % ROBOT_COLOURS.length]!;

/** How light a colour is to the eye, from 0 to 1, as the WCAG measures it. */
const lightness = (colour: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const part = parseInt(colour.slice(i, i + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};

/** The colour for lettering on a robot's colour: dark or light, whichever stands out more from it. */
export const letteringOn = (robot: number) => {
  const [dark, back, light] = [COLOURS.ink, colourOf(robot), COLOURS.text].map((colour) => lightness(colour) + 0.05);
  return back! / dark! > light! / back! ? COLOURS.ink : COLOURS.text;
};

/**
 * The lettering of everything but code and logs, and that of code and logs. Both come with the game, under the SIL
 * Open Font Licence: see public/licences.
 */
export const FONT = '"Chakra Petch", sans-serif';
export const CODE_FONT = '"JetBrains Mono", Consolas, monospace';

/**
 * The colours of everything round the battle: the panels, buttons and words. The styles know each as a variable, so
 * `panel` is `--panel` and `dangerText` is `--danger-text`. `text` and `dim` can be read on any of the
 * backgrounds, and `faint` on all but `chosen` and `line`.
 */
export const INTERFACE = {
  /** Behind the panels, and inside what is typed in. */
  page: "#0a0f17",
  panel: "#0f1723",
  /** The strip along the top of a panel. */
  head: "#131d2b",
  /** A button, and a row the mouse is over. */
  raised: "#172232",
  /** What is chosen of a list, and the latest entry of a log. */
  chosen: "#1d3347",
  line: "#24364a",
  /** The edge of what can be pressed or typed in. */
  edge: "#35506b",
  text: "#dbe7f2",
  dim: "#93a9bf",
  /** What is not reached yet. */
  faint: "#7b8fa5",
  /** What is pressed, chosen or to be pressed next, and dark lettering to go on it. */
  highlight: "#b9e6ff",
  ink: "#07101a",
  /** The one thing there to be pressed, with the mouse over it. */
  highlightHover: "#e4f6ff",
  /** Laid over the line of a program that is highlighted. */
  highlightFill: "#b9e6ff26",
  /** The empty part of a bar. */
  track: "#ffffff24",
  warning: "#ffc53d",
  /** Red is only ever for danger and errors. */
  danger: "#ff5a4d",
  dangerText: "#ff9a92",
  dangerFill: "#2a1518",
  dangerButton: "#8e1f1a",
  dangerHover: "#a82822",
};

/** The colours of the battle itself. */
export const COLOURS = {
  /** Around the arena. */
  page: "#0a0f17",
  /** The outline round every solid thing, and dark lettering on a robot's colour. */
  ink: "#03060b",
  floor: "#1a2433",
  /** The floor's plates: every other one is a shade lighter. */
  floorPlate: "#1d2838",
  grid: "#7fa9d6",
  boundary: "#2b3a52",
  /** The line along the foot of the boundary, where the arena ends. */
  boundaryLine: "#86d3f7",
  wall: "#3f5170",
  /** The light along the top edges of a wall. */
  neon: "#86d3f7",
  /** The light on everything solid: from the sun, from above and back up from the floor. */
  sun: "#ffffff",
  sky: "#bcd6ff",
  underside: "#2a3348",
  shadow: "#000000",
  /** What is not in its robot's colour on a robot. */
  pale: "#eef3fa",
  steel: "#3a475c",
  barrel: "#1c2534",
  visor: "#a8fbff",
  /** What a destroyed robot's colours are darkened by. */
  wreck: "#6f7a8c",
  /** Burnt metal, where a robot is scorched or has lost armour. */
  burnt: "#171b22",
  /** The glow of a robot on fire. */
  fire: "#ff7a1f",
  turretLine: "#ffffff",
  selected: "#ffffff",
  thruster: "#73ccff",
  /** The thin lines that slip past a charging robot. */
  speedLine: "#ffffff",
  /** Shots, missiles and blasts run from white-hot to orange, whoever fired them. */
  hot: "#fff2cc",
  orange: "#ff8c26",
  missileTip: "#ff5a3c",
  /** The light on a live mine: red, since it is a danger to every robot. */
  mineLight: "#ff4438",
  /** A repair and ammunition, and the light round each. */
  repair: "#2fe08a",
  ammunition: "#ffc02e",
  /** The marking on the floor where a replenishment can appear. */
  spot: "#b9e6ff",
  flash: "#ffffff",
  text: "#e9f2fb",
  tag: "rgba(9, 15, 24, 0.85)",
  barBack: "rgba(255, 255, 255, 0.16)",
  /** A health bar, as health runs down. Red is only ever for danger. */
  healthy: "#e9f2fb",
  hurt: "#ffc53d",
  critical: "#ff4438",
  /** An energy bar, however much is left. */
  energy: "#58c8ff",
  /** The small map's floor, and what the camera shows of it. */
  map: "rgba(9, 15, 24, 0.85)",
  mapSeen: "#b9e6ff",
  /** What a hit cost a robot, from a gun and from anything that hits harder. */
  gunDamage: "#ffffff",
  heavyDamage: "#ffc53d",
};

/** The colour of a bar of health, by the fraction of it left. */
export const healthColour = (left: number) =>
  left > 0.6 ? COLOURS.healthy : left > 0.3 ? COLOURS.hurt : COLOURS.critical;

/**
 * Smoke by what gave it off: its colour, how strongly it covers what is behind it at first, how high up it starts and
 * how far it rises, and its radius at first and as it clears. Kept thin enough to see a robot through.
 * What rises from a robot also drifts east, out from behind the name tag above it.
 */
export const SMOKE = {
  missile: { colour: "#a9b4c4", strength: 0.36, height: 24, rise: 9, drift: 0, radius: [5, 14] },
  scorched: { colour: "#a3adbc", strength: 0.42, height: 44, rise: 40, drift: 45, radius: [7, 20] },
  burning: { colour: "#565d6b", strength: 0.45, height: 44, rise: 48, drift: 55, radius: [9, 26] },
  blast: { colour: "#59606d", strength: 0.5, height: 14, rise: 30, drift: 0, radius: [12, 25] },
} as const;
/** How much of its own colour, and of its pale and steel parts, a robot keeps as it is worn down: less, but always enough to know it by. */
export const WORN_COLOUR = { none: 1, scorched: 0.72, torn: 0.45 };

/** How strongly a robot whitens at the moment it is hit: not so much that its colour is lost under steady fire. */
export const FLASH_STRENGTH = 0.6;
/** How strongly the ring, the arrow and the turret line show through whatever stands in front of them. */
export const HIDDEN_MARKS = 0.4;

/** How much larger than the circle the rules use a robot is drawn: on a computer, and on a phone. */
export const ROBOT_SCALE = 1.25;
export const PHONE_ROBOT_SCALE = 1.5;
/** Heights above the floor, in arena units: of a robot as drawn on a computer, of a wall, and of a shot in flight. */
export const ROBOT_HEIGHT = 58;
export const WALL_HEIGHT = 27;
export const SHOT_HEIGHT = 24;
/** The height of a robot drawn at another scale. */
export const robotHeight = (scale: number) => (ROBOT_HEIGHT * scale) / ROBOT_SCALE;
/** The boundary's height along the far side, and how thick it is. The near side is low, to hide nothing. */
export const BOUNDARY_HEIGHT = 27;
export const BOUNDARY_THICKNESS = 14;

/** How far above level the camera looks down from, and how wide it sees, in degrees. */
export const CAMERA_TILT = 52;
export const CAMERA_FIELD = 24;
/** How far above level it looks down from on an upright phone: more of the height is filled from there. */
export const UPRIGHT_CAMERA_TILT = 66;
/** The same for the closer view, which looks along the floor more. */
export const CLOSE_CAMERA_TILT = 44;
export const CLOSE_CAMERA_FIELD = 34;
