import type { Recording } from "@battle-arena/engine";
import { sceneAt } from "./scene.ts";

/** Draws a battle. The picture is a function of the recording and a moment in time, nothing else. */
export interface BattleView {
  /** Draw this moment of the recording. `time` is in ticks and may fall between two. */
  draw(recording: Recording, time: number): void;
}

export const ROBOT_COLOURS = ["#4cc9f0", "#f72585", "#ffd166", "#80ed99", "#b388ff", "#ff9f1c", "#2ec4b6", "#e9ecef"];

const LOOK = {
  page: "#0d1117",
  floor: "#131a23",
  grid: "#18212c",
  boundary: "#3a4a60",
  wall: "#3a4a60",
  ink: "#0d1117",
  label: "#dbe2ea",
  turret: "#f4f6f8",
  /** How far the turret reaches, in robot radii. */
  turretLength: 1.5,
  /** How strongly a radar arc and its edge show over the floor. */
  radarFill: 0.1,
  radarEdge: 0.35,
  gunShot: "#ffe9a8",
  /** The length of a gun shot's streak, in arena units. */
  gunStreak: 14,
  missile: "#ff8a5c",
  /** A missile's dot and the tail behind it, in arena units. */
  missileSize: 4,
  missileTail: 16,
  blast: "#ffb37a",
  flash: "#ffffff",
  /** How strongly a destroyed robot's cross shows. */
  wreck: 0.35,
  /** How much of the canvas the arena fills. */
  fit: 0.97,
};

const radians = (degrees: number) => (degrees * Math.PI) / 180;

export function createBattleView(canvas: HTMLCanvasElement): BattleView {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot draw on a 2D canvas.");
  const c = context;

  return {
    draw(recording, time) {
      const scene = sceneAt(recording, time);
      const { width, height, walls } = scene.arena;

      // Keep the drawing buffer in step with the element's size on screen.
      const ratio = window.devicePixelRatio || 1;
      const viewWidth = canvas.clientWidth;
      const viewHeight = canvas.clientHeight;
      const bufferWidth = Math.round(viewWidth * ratio);
      const bufferHeight = Math.round(viewHeight * ratio);
      if (canvas.width !== bufferWidth || canvas.height !== bufferHeight) {
        canvas.width = bufferWidth;
        canvas.height = bufferHeight;
      }
      c.setTransform(ratio, 0, 0, ratio, 0, 0);

      // Arena units to screen: the origin is bottom-left with y upwards, the screen's y runs down.
      const scale = Math.min(viewWidth / width, viewHeight / height) * LOOK.fit;
      const left = (viewWidth - width * scale) / 2;
      const top = (viewHeight - height * scale) / 2;
      const X = (x: number) => left + x * scale;
      const Y = (y: number) => top + (height - y) * scale;

      c.fillStyle = LOOK.page;
      c.fillRect(0, 0, viewWidth, viewHeight);
      c.fillStyle = LOOK.floor;
      c.fillRect(X(0), Y(height), width * scale, height * scale);

      c.strokeStyle = LOOK.grid;
      c.lineWidth = 1;
      c.beginPath();
      for (let x = 100; x < width; x += 100) {
        c.moveTo(X(x), Y(0));
        c.lineTo(X(x), Y(height));
      }
      for (let y = 100; y < height; y += 100) {
        c.moveTo(X(0), Y(y));
        c.lineTo(X(width), Y(y));
      }
      c.stroke();

      c.strokeStyle = LOOK.boundary;
      c.lineWidth = 2;
      c.strokeRect(X(0), Y(height), width * scale, height * scale);

      // A wall is given by its bottom-left corner; the canvas wants the top-left.
      c.fillStyle = LOOK.wall;
      for (const wall of walls) c.fillRect(X(wall.x), Y(wall.y + wall.height), wall.width * scale, wall.height * scale);

      const colourOf = (robot: number) => ROBOT_COLOURS[robot % ROBOT_COLOURS.length]!;

      // Radar arcs lie on the floor, under the robots: a faint wash in the robot's colour, edged a little stronger.
      for (const scan of scene.scans) {
        c.beginPath();
        scan.outline.forEach((point, i) => (i === 0 ? c.moveTo(X(point.x), Y(point.y)) : c.lineTo(X(point.x), Y(point.y))));
        c.closePath();
        c.fillStyle = colourOf(scan.robot);
        c.strokeStyle = colourOf(scan.robot);
        c.lineWidth = 1;
        c.globalAlpha = LOOK.radarFill;
        c.fill();
        c.globalAlpha = LOOK.radarEdge;
        c.stroke();
        c.globalAlpha = 1;
      }

      const radius = scene.robotRadius * scale;
      c.font = "600 11px system-ui, sans-serif";
      c.textAlign = "center";
      scene.robots.forEach((robot, i) => {
        const x = X(robot.x);
        const y = Y(robot.y);

        // A destroyed robot leaves a faint cross where it fell.
        if (robot.destroyed) {
          const arm = radius * 0.7;
          c.globalAlpha = LOOK.wreck;
          c.strokeStyle = colourOf(i);
          c.lineWidth = 3;
          c.beginPath();
          c.moveTo(x - arm, y - arm);
          c.lineTo(x + arm, y + arm);
          c.moveTo(x + arm, y - arm);
          c.lineTo(x - arm, y + arm);
          c.stroke();
          c.globalAlpha = 1;
          return;
        }

        // A solid coloured circle...
        c.beginPath();
        c.arc(x, y, radius, 0, Math.PI * 2);
        c.fillStyle = colourOf(i);
        c.fill();
        // ...that flashes white when it is hit...
        if (robot.flash > 0) {
          c.globalAlpha = robot.flash;
          c.fillStyle = LOOK.flash;
          c.fill();
          c.globalAlpha = 1;
        }
        c.strokeStyle = LOOK.ink;
        c.lineWidth = 1.5;
        c.stroke();

        // ...with a notch from the centre to the edge showing its heading.
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + Math.sin(radians(robot.heading)) * radius, y - Math.cos(radians(robot.heading)) * radius);
        c.stroke();

        // The turret: a pale line from the centre, reaching out past the body along its own heading.
        const reach = radius * LOOK.turretLength;
        c.strokeStyle = LOOK.turret;
        c.lineWidth = 3;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + Math.sin(radians(robot.turretHeading)) * reach, y - Math.cos(radians(robot.turretHeading)) * reach);
        c.stroke();
        c.lineCap = "butt";

        c.fillStyle = LOOK.label;
        c.fillText(robot.name, x, y - radius - 6);
      });

      // Shots fly over the robots: a gun shot is a short streak, a missile a larger dot with a tail.
      c.lineCap = "round";
      for (const shot of scene.projectiles) {
        const x = X(shot.x);
        const y = Y(shot.y);
        const back = (length: number) => [x - Math.sin(radians(shot.heading)) * length * scale, y + Math.cos(radians(shot.heading)) * length * scale] as const;
        if (shot.weapon === "gun") {
          c.strokeStyle = LOOK.gunShot;
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(...back(LOOK.gunStreak));
          c.stroke();
        } else {
          const tail = c.createLinearGradient(x, y, ...back(LOOK.missileTail));
          tail.addColorStop(0, LOOK.missile);
          tail.addColorStop(1, "transparent");
          c.strokeStyle = tail;
          c.lineWidth = Math.max(2, LOOK.missileSize * scale);
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(...back(LOOK.missileTail));
          c.stroke();
          c.fillStyle = LOOK.missile;
          c.beginPath();
          c.arc(x, y, Math.max(2.5, LOOK.missileSize * scale), 0, Math.PI * 2);
          c.fill();
        }
      }
      c.lineCap = "butt";

      // A blast is a ring that spreads and fades.
      for (const blast of scene.blasts) {
        c.globalAlpha = blast.strength;
        c.strokeStyle = LOOK.blast;
        c.lineWidth = 1 + 3 * blast.strength;
        c.beginPath();
        c.arc(X(blast.x), Y(blast.y), blast.radius * scale, 0, Math.PI * 2);
        c.stroke();
        c.globalAlpha = 0.25 * blast.strength;
        c.fillStyle = LOOK.blast;
        c.fill();
        c.globalAlpha = 1;
      }
    },
  };
}
