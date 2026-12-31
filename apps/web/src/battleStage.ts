import { REPLENISHMENT_KINDS } from "@compile-and-conquer/engine";
import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Scene as World,
  Vector3,
  type Material,
  type MeshToonMaterial,
  type PerspectiveCamera,
} from "three";
import { WEARS } from "./effects.ts";
import {
  uprightsModel,
  HOVER,
  mineModel,
  missileModel,
  MODEL_RADIUS,
  outlineMaterial,
  replenishmentModel,
  robotModel,
  solidMaterial,
} from "./look/art.ts";
import type { Model } from "./look/art.ts";
import { createPaint, type Fill, type Paint } from "./look/paint.ts";
import { shieldDome, shieldMesh } from "./look/shield.ts";
import {
  BOUNDARY_HEIGHT,
  BOUNDARY_THICKNESS,
  colourOf,
  COLOURS,
  FLASH_STRENGTH,
  HIDDEN_MARKS,
  ROBOT_SCALE,
  SHOT_HEIGHT,
  SMOKE,
  WALL_HEIGHT,
} from "./look/theme.ts";
import type { Scene } from "./scene.ts";

const radians = (degrees: number) => (degrees * Math.PI) / 180;
/** A place on the floor, `height` units up, in three.js's world. */
const over = (x: number, y: number, height = 0): [number, number, number] => [x, height, -y];

/** How far apart the lines of the grid are, and how far apart its numbers, in arena units. */
const GRID_STEP = 100;
const GRID_NUMBERS = 200;

/** A battle's solids and paint in three.js's world, ready to be drawn. Needs no browser. */
export interface BattleStage {
  world: World;
  /** Sets everything out as it is in a scene. `time` only stirs the robots as they hover, and the fire on and behind them. */
  set(scene: Scene, time: number, grid: boolean, camera: PerspectiveCamera): void;
  dispose(): void;
}

/** The segments of a digit lit on a seven-segment display: top, upper left, upper right, middle, lower left, lower right, bottom. */
const DIGITS = [
  "1110111",
  "0010010",
  "1011101",
  "1011011",
  "0111010",
  "1101011",
  "1101111",
  "1010010",
  "1111111",
  "1111011",
];
/** Each segment's two ends, across and up, in a digit one wide and two high. */
const SEGMENTS = [
  [0, 2, 1, 2],
  [0, 1, 0, 2],
  [1, 1, 1, 2],
  [0, 1, 1, 1],
  [0, 0, 0, 1],
  [1, 0, 1, 1],
  [0, 0, 1, 0],
] as const;

/** Sets out a battle in an arena, with as many robots as it has. */
export function createBattleStage(arena: Scene["arena"], robotRadius: number, robotCount: number): BattleStage {
  const world = new World();
  world.background = new Color(COLOURS.page);
  const sun = new DirectionalLight(COLOURS.sun, 2.6);
  sun.position.set(-300, 700, 350);
  world.add(sun, new HemisphereLight(COLOURS.sky, COLOURS.underside, 1.5));

  const outline = outlineMaterial();
  const solid = solidMaterial();
  const spent: { dispose(): void }[] = [outline, solid, solid.gradientMap!];
  const made = <T extends { dispose(): void }>(thing: T): T => {
    spent.push(thing);
    return thing;
  };
  const place = (model: Model, material: Material) => {
    const group = new Group();
    group.add(new Mesh(model.solid, material), new Mesh(model.outline, outline));
    return group;
  };
  const kept = (model: Model) => {
    made(model.solid);
    made(model.outline);
    return model;
  };

  // The floor, the boundary and the walls stay as they are for the whole battle.
  const { width, height, walls } = arena;
  const floor = new Mesh(
    made(new PlaneGeometry(width, height).rotateX(-Math.PI / 2)),
    made(new MeshBasicMaterial({ color: COLOURS.floor })),
  );
  floor.position.set(width / 2, 0, -height / 2);
  const side = { height: BOUNDARY_HEIGHT / 2, depth: height, width: BOUNDARY_THICKNESS, z: -height / 2 };
  const end = { x: width / 2, width: width + 2 * BOUNDARY_THICKNESS, depth: BOUNDARY_THICKNESS };
  const colour = COLOURS.boundary;
  const uprights = [
    { ...end, z: -height - BOUNDARY_THICKNESS / 2, height: BOUNDARY_HEIGHT, colour },
    { ...end, z: BOUNDARY_THICKNESS / 2, height: 4, colour },
    { ...side, x: -BOUNDARY_THICKNESS / 2, colour },
    { ...side, x: width + BOUNDARY_THICKNESS / 2, colour },
    ...walls.map((wall) => ({
      x: wall.x + wall.width / 2,
      z: -wall.y - wall.height / 2,
      width: wall.width,
      height: WALL_HEIGHT,
      depth: wall.height,
      colour: COLOURS.wall,
    })),
  ];
  world.add(floor, place(kept(uprightsModel(uprights)), solid));

  // Paint, each coat over the last: what never changes, the grid, then what is painted for each picture. Smoke comes
  // before the radar arcs and the marks round the robots, so that however thick it is they show through it.
  const paints = [
    createPaint(),
    createPaint(),
    createPaint(),
    createPaint(),
    createPaint(HIDDEN_MARKS),
    createPaint(),
  ] as const;
  const [ground, gridLines, haze, washes, marks, air] = paints;
  paints.forEach((paint, i) => {
    made(paint).mesh.renderOrder = i + 1;
    world.add(paint.mesh);
  });
  paintGround(ground, width, height);
  paintNeon(ground, walls);
  ground.finish();
  paintGrid(gridLines, width, height);
  gridLines.finish();

  const dome = made(shieldDome());
  const size = (robotRadius / MODEL_RADIUS) * ROBOT_SCALE;
  const robots = Array.from({ length: robotCount }, (_, i) => {
    // Each has a material of its own, to flash by itself.
    const material: MeshToonMaterial = made(solid.clone());
    const root = new Group();
    root.scale.setScalar(size);
    world.add(root);
    // It has a model for each state it can be in, of which one is shown.
    const looks = WEARS.map((wear) => {
      const model = robotModel(colourOf(i), wear);
      const body = place(kept(model.body), material);
      const turret = place(kept(model.turret), material);
      root.add(body, turret);
      return { wear, body, turret, waist: model.waist };
    });
    // Its shield's dome glows over the marks on the floor, and under whatever is in the air.
    const shield = shieldMesh(dome, colourOf(i));
    made(shield.material);
    shield.mesh.renderOrder = paints.length - 0.5;
    root.add(shield.mesh);
    return { root, looks, material, shield };
  });
  /** As many copies of a model as a picture needs, made as they are first needed. The rest are hidden. */
  const copiesOf = (model: Model) => {
    const copies: Group[] = [];
    return (count: number) => {
      while (copies.length < count) {
        const another = place(model, solid);
        copies.push(another);
        world.add(another);
      }
      copies.forEach((copy, i) => (copy.visible = i < count));
      return copies.slice(0, count);
    };
  };
  const missiles = copiesOf(kept(missileModel()));
  const mines = copiesOf(kept(mineModel()));
  // One of each kind, of which at most one is shown.
  const replenishments = REPLENISHMENT_KINDS.map((kind) => {
    const model = place(kept(replenishmentModel(kind)), solid);
    world.add(model);
    return { kind, model };
  });

  const flash = new Color(COLOURS.flash);
  const [white, wreck] = [new Color("#ffffff"), new Color(COLOURS.wreck)];
  const right = new Vector3();
  const up = new Vector3();
  const toCamera = new Vector3();

  return {
    world,
    set(scene, time, grid, camera) {
      gridLines.mesh.visible = grid;
      washes.clear();
      paintWashes(washes, scene);
      washes.finish();
      marks.clear();
      paintMarks(marks, scene, size);
      marks.finish();

      scene.robots.forEach((robot, i) => {
        const { root, looks, material, shield } = robots[i]!;
        for (const { wear, body, turret } of looks) body.visible = turret.visible = wear === robot.wear;
        const { body, turret, waist } = looks.find(({ wear }) => wear === robot.wear)!;
        root.position.set(...over(robot.x, robot.y));
        body.rotation.y = -radians(robot.heading);
        turret.rotation.y = -radians(robot.turretHeading);
        // A destroyed robot has come down on the floor, dark and out of true.
        const hover = robot.destroyed ? 0 : HOVER + 1.4 * Math.sin(time * 0.16 + i * 2);
        body.position.y = hover;
        turret.position.y = hover + (robot.destroyed ? waist * 0.6 : waist);
        body.rotation.z = robot.destroyed ? 0.2 : 0;
        turret.rotation.x = robot.destroyed ? 0.3 : 0;
        root.scale.y = robot.destroyed ? size * 0.7 : size;
        shield.mesh.visible = robot.shield !== null;
        if (robot.shield) {
          shield.mesh.rotation.y = -radians(robot.shield.heading);
          shield.material.uniforms.strength!.value = robot.shield.strength;
        }
        material.color.copy(robot.destroyed ? wreck : white);
        material.emissive.copy(flash).multiplyScalar(robot.destroyed ? 0 : robot.flash * FLASH_STRENGTH);
      });

      const flying = scene.projectiles.filter((shot) => shot.weapon === "missile");
      missiles(flying.length).forEach((group, i) => {
        const shot = flying[i]!;
        group.position.set(...over(shot.x, shot.y, SHOT_HEIGHT));
        group.rotation.y = -radians(shot.heading);
      });
      mines(scene.mines.length).forEach((group, i) => {
        const { x, y } = scene.mines[i]!;
        group.position.set(...over(x, y));
      });
      for (const { kind, model } of replenishments) {
        const lying = scene.replenishment;
        model.visible = lying?.kind === kind;
        if (lying) model.position.set(...over(lying.x, lying.y));
      }

      camera.updateMatrixWorld();
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      toCamera.setFromMatrixColumn(camera.matrixWorld, 2);
      const facing = { right, up, toCamera };
      haze.clear();
      paintHaze(haze, scene, size, facing);
      haze.finish();
      air.clear();
      paintAir(air, scene, size, time, facing);
      air.finish();
    },
    dispose() {
      for (const thing of spent) thing.dispose();
    },
  };
}

/** The floor's plates, and the line where the arena ends. */
function paintGround(paint: Paint, width: number, height: number) {
  const plate = 200;
  for (let x = 0; x < width; x += plate) {
    for (let y = 0; y < height; y += plate) {
      if ((x + y) % (2 * plate) === 0) continue;
      const [right, top] = [Math.min(width, x + plate), Math.min(height, y + plate)];
      paint.triangle(over(x, y, 0.3), over(right, y, 0.3), over(x, top, 0.3), COLOURS.floorPlate, 1);
      paint.triangle(over(x, top, 0.3), over(right, y, 0.3), over(right, top, 0.3), COLOURS.floorPlate, 1);
    }
  }
  for (const [ax, ay, bx, by] of [
    [0, 1, width, 1],
    [0, height - 1, width, height - 1],
    [1, 0, 1, height],
    [width - 1, 0, width - 1, height],
  ] as const)
    paint.line([over(ax, ay, 0.6), over(bx, by, 0.6)], 3, COLOURS.boundaryLine, 0.9);
}

/** A line of light along the top edges of each wall, with a faint glow inside it. */
function paintNeon(paint: Paint, walls: Scene["arena"]["walls"]) {
  for (const { x, y, width, height } of walls) {
    for (const [stroke, strength] of [
      [9, 0.14],
      [2, 0.85],
    ] as const) {
      const [left, right] = [x + stroke / 2, x + width - stroke / 2];
      const [bottom, top] = [y + stroke / 2, y + height - stroke / 2];
      for (const [ax, ay, bx, by] of [
        [x, bottom, x + width, bottom],
        [x, top, x + width, top],
        [left, y, left, y + height],
        [right, y, right, y + height],
      ] as const)
        paint.line([over(ax, ay, WALL_HEIGHT + 0.5), over(bx, by, WALL_HEIGHT + 0.5)], stroke, COLOURS.neon, strength);
    }
  }
}

/** A coordinate grid on the floor, numbered along the bottom and up the left side. */
function paintGrid(paint: Paint, width: number, height: number) {
  const line = (ax: number, ay: number, bx: number, by: number) =>
    paint.line([over(ax, ay, 0.6), over(bx, by, 0.6)], 2.5, COLOURS.grid, 0.3);
  for (let x = GRID_STEP; x < width; x += GRID_STEP) line(x, 0, x, height);
  for (let y = GRID_STEP; y < height; y += GRID_STEP) line(0, y, width, y);

  const digit = { width: 12, height: 13, step: 20, stroke: 3 };
  const number = (value: number, x: number, y: number) =>
    Array.from(String(value), Number).forEach((character, i) => {
      const lit = DIGITS[character]!;
      const across = (u: number) => x + i * digit.step + u * digit.width;
      const upwards = (v: number) => y + v * digit.height;
      SEGMENTS.forEach(([au, av, bu, bv], segment) => {
        if (lit[segment] === "1")
          paint.line(
            [over(across(au), upwards(av), 0.6), over(across(bu), upwards(bv), 0.6)],
            digit.stroke,
            COLOURS.grid,
            0.9,
          );
      });
    });
  for (let x = 0; x < width; x += GRID_NUMBERS) number(x, x + 9, 9);
  for (let y = GRID_NUMBERS; y < height; y += GRID_NUMBERS) number(y, 9, y + 9);
}

/** What lies faintly on the floor and changes: replenishment spots, radar arcs, trails and the rings round mines. */
function paintWashes(paint: Paint, scene: Scene) {
  /** A ring on the floor, or the part of one from one compass heading to another. */
  const ring = (x: number, y: number, radius: number, height: number, from = 0, to = 360) =>
    Array.from({ length: 25 }, (_, step) => {
      const turn = radians(from + ((to - from) * step) / 24);
      return over(x + Math.sin(turn) * radius, y + Math.cos(turn) * radius, height);
    });
  const { replenishment } = scene;
  for (const { x, y } of scene.arena.replenishmentSpots) {
    // A broken ring, faint while the spot is empty, and a full one in its own colour round a replenishment.
    if (replenishment?.x === x && replenishment.y === y)
      paint.line(ring(x, y, 24, 0.9), 3, COLOURS[replenishment.kind], 0.95);
    else
      for (const quarter of [0, 90, 180, 270])
        paint.line(ring(x, y, 24, 0.9, quarter + 15, quarter + 75), 3, COLOURS.spot, 0.3);
  }
  for (const { robot, outline, strength } of scene.scans) {
    const [origin, ...rim] = outline.map(({ x, y }) => over(x, y, 1));
    for (let i = 1; i < rim.length; i++)
      paint.triangle(origin!, rim[i - 1]!, rim[i]!, colourOf(robot), 0.17 * strength);
    paint.line([origin!, ...rim, origin!], 2.5, colourOf(robot), 0.75 * strength);
  }
  for (const { robot, points } of scene.trails) {
    const path = points.map(({ x, y }) => over(x, y, 1.2));
    paint.line(path, 5, colourOf(robot), 0.05, 0.6);
  }
  for (const { owner, x, y, live } of scene.mines) {
    // A ring in the colour of the robot that laid it: faint until the mine is live.
    paint.line(ring(x, y, 15, 1.3), 2.5, colourOf(owner), live ? 0.95 : 0.35);
  }
}

/** The camera's directions in the world, for what is painted to face it. */
interface Facing {
  right: Vector3;
  up: Vector3;
  toCamera: Vector3;
}

/** Paints round patches that face the camera, brought a little nearer to it so that the floor does not cut them in half. */
function roundPatches(paint: Paint, { right, up, toCamera }: Facing) {
  const across = new Vector3();
  const along = new Vector3();
  return (x: number, y: number, height: number, radius: number, fill: Fill, colour: string, strength: number) => {
    const nearer = radius * 0.7;
    paint.patch(
      [x + toCamera.x * nearer, height + toCamera.y * nearer, -y + toCamera.z * nearer],
      across.copy(right).multiplyScalar(radius),
      along.copy(up).multiplyScalar(radius),
      fill,
      colour,
      strength,
    );
  };
}

/** What darkens the picture: the robots' shadows, then smoke. */
function paintHaze(paint: Paint, scene: Scene, size: number, facing: Facing) {
  const across = new Vector3(29 * size, 0, 0);
  const along = new Vector3(0, 0, 29 * size);
  for (const robot of scene.robots)
    paint.patch(over(robot.x + 3, robot.y - 3, 1.4), across, along, "shadow", COLOURS.shadow, 0.55);

  const round = roundPatches(paint, facing);
  for (const { source, x, y, age } of scene.smoke) {
    const { colour, strength, height, rise, drift, radius } = SMOKE[source];
    const [first, last] = radius;
    const grown = first + (last - first) * Math.sqrt(age);
    round(x + drift * age, y, height + rise * age, grown, "smoke", colour, strength * (1 - age * age));
  }
}

/** Round each robot still fighting: a ring with an arrow for its heading, and a line for its turret. */
function paintMarks(paint: Paint, scene: Scene, size: number) {
  scene.robots.forEach((robot, i) => {
    if (robot.destroyed) return;
    /** A point round the robot: a compass heading, and how far out. */
    const round = (heading: number, reach: number) =>
      over(
        robot.x + Math.sin(radians(heading)) * reach * size,
        robot.y + Math.cos(radians(heading)) * reach * size,
        1.6,
      );
    const circle = (from: number, to: number, reach: number) =>
      Array.from({ length: 41 }, (_, step) => round(from + ((to - from) * step) / 40, reach));

    // A ring in its colour, open where the arrow for its heading stands.
    const colour = colourOf(i);
    const { heading, turretHeading } = robot;
    paint.line(circle(heading + 24, heading + 336, 24.5), 3 * size, colour, 0.95);
    const [tip, notch] = [round(heading, 42), round(heading, 27)];
    paint.triangle(tip, round(heading - 26, 25.5), notch, colour, 0.95);
    paint.triangle(tip, notch, round(heading + 26, 25.5), colour, 0.95);
    // The turret: a white line out from the ring along its own heading.
    paint.line([round(turretHeading, 20), round(turretHeading, 84)], 3 * size, COLOURS.turretLine, 0.95, 0.1);
    // The robot being watched has a second ring, in white.
    if (robot.selected) paint.line(circle(0, 360, 31), 2 * size, COLOURS.selected, 0.95);
  });
}

/** What glows over the floor: replenishments, live mines, thrusters, charges, fires, shots, blasts, impacts and sparks. */
function paintAir(paint: Paint, scene: Scene, size: number, time: number, facing: Facing) {
  const { toCamera } = facing;
  const across = new Vector3();
  const along = new Vector3();
  const round = roundPatches(paint, facing);
  const glow = (x: number, y: number, height: number, radius: number, colour: string, strength: number) =>
    round(x, y, height, radius, "glow", colour, strength);
  /** A streak of light along a heading, turned to show the camera its width. */
  const streak = (
    { x, y, heading }: { x: number; y: number; heading: number },
    height: number,
    [length, width]: readonly [number, number],
    colour: string,
    strength: number,
  ) => {
    along.set(Math.sin(radians(heading)), 0, -Math.cos(radians(heading)));
    across.copy(toCamera).cross(along).normalize().multiplyScalar(width);
    along.multiplyScalar(length);
    paint.patch(over(x, y, height), across, along, "streak", colour, strength);
  };

  if (scene.replenishment) {
    const { kind, x, y } = scene.replenishment;
    // Light on the floor round it, and not over it, where it would hide which kind it is.
    paint.patch(over(x, y, 2), across.set(60, 0, 0), along.set(0, 0, 60), "glow", COLOURS[kind], 0.5);
  }
  for (const { x, y, live } of scene.mines) {
    if (!live) continue;
    // Its light beats, all the while it could go off.
    const beat = 0.7 + 0.3 * Math.sin(time * 0.35);
    glow(x, y, 6, 26 * beat, COLOURS.mineLight, 0.95);
    glow(x, y, 6, 9, COLOURS.hot, beat);
  }

  scene.robots.forEach((robot, i) => {
    if (robot.destroyed) return;
    if (robot.wear === "torn") {
      // Alight at the shoulder that has lost its armour, and flickering.
      const [ahead, aside] = [Math.sin(radians(robot.turretHeading)), Math.cos(radians(robot.turretHeading))];
      const flicker = 0.75 + 0.15 * Math.sin(time * 1.7 + i * 2) + 0.1 * Math.sin(time * 2.9 + i * 5);
      const [x, y] = [robot.x - aside * 11 * size, robot.y + ahead * 11 * size];
      glow(x, y, 38 * size, 21 * size * flicker, COLOURS.fire, 0.85);
      glow(x, y, 36 * size, 9 * size * flicker, COLOURS.hot, 0.9);
    }
    const [ahead, aside] = [Math.sin(radians(robot.heading)), Math.cos(radians(robot.heading))];
    for (const which of [-1, 1])
      glow(
        robot.x + (-ahead * 18 + aside * 6 * which) * size,
        robot.y + (-aside * 18 - ahead * 6 * which) * size,
        13 * size,
        14 * size,
        COLOURS.thruster,
        0.8,
      );
    if (!robot.charging) return;
    /** A streak lying along its heading: how far behind it, how far to its right, how high and what size. */
    const trailing = (
      back: number,
      right: number,
      height: number,
      [length, width]: [number, number],
      hue: string,
      strength: number,
    ) => {
      const [x, y] = [robot.x + (aside * right - ahead * back) * size, robot.y - (ahead * right + aside * back) * size];
      streak({ x, y, heading: robot.heading }, height * size, [length * size, width * size], hue, strength);
    };
    const flicker = 0.85 + 0.15 * Math.sin(time * 2.3 + i);
    for (const side of [-7, 7]) {
      trailing(40, side, 13, [32 * flicker, 11], COLOURS.orange, 1);
      trailing(32, side, 13, [20, 6], COLOURS.hot, 1);
    }
    // Speed lines, slipping back past it as it goes.
    for (let line = -3; line <= 3; line++) {
      const back = 24 + ((time * 9 + line * line * 23 + line * 31 + 93) % 60);
      trailing(back, line * 8.5, 8 + 4 * Math.abs(line), [18, 1.4], COLOURS.speedLine, 0.5);
    }
  });

  for (const shot of scene.projectiles) {
    const [dx, dy] = [Math.sin(radians(shot.heading)), Math.cos(radians(shot.heading))];
    if (shot.weapon === "missile") {
      glow(shot.x - dx * 13, shot.y - dy * 13, SHOT_HEIGHT, 24, COLOURS.orange, 0.95);
      glow(shot.x - dx * 11, shot.y - dy * 11, SHOT_HEIGHT, 11, COLOURS.hot, 1);
      continue;
    }
    // Two streaks with their heads at the shot.
    for (const [length, width, colour] of [
      [19, 8, COLOURS.orange],
      [13, 4, COLOURS.hot],
    ] as const) {
      const middle = { x: shot.x - dx * length * 0.8, y: shot.y - dy * length * 0.8, heading: shot.heading };
      streak(middle, SHOT_HEIGHT, [length, width], colour, 1);
    }
  }

  for (const blast of scene.blasts) {
    // The ring on the floor is the blast's true reach; the glow over it is only for show.
    const reach = blast.radius / 0.88;
    paint.patch(
      over(blast.x, blast.y, 2),
      across.set(reach, 0, 0),
      along.set(0, 0, reach),
      "ring",
      COLOURS.orange,
      blast.strength,
    );
    glow(blast.x, blast.y, SHOT_HEIGHT / 2, 30 + blast.radius, COLOURS.orange, blast.strength);
    glow(blast.x, blast.y, SHOT_HEIGHT / 2, 40, COLOURS.hot, blast.strength * blast.strength);
  }

  for (const { x, y, radius, strength } of scene.impacts) {
    glow(x, y, SHOT_HEIGHT, radius * 1.4, COLOURS.orange, strength);
    glow(x, y, SHOT_HEIGHT, radius * 0.8, COLOURS.hot, strength * strength);
  }
  for (const spark of scene.sparks) {
    // It rises a little, then falls, and cools from white-hot to orange as it goes.
    const height = SHOT_HEIGHT + 16 * spark.age - 30 * spark.age * spark.age;
    const left = 1 - spark.age;
    streak(spark, height, [4 + 7 * left, 3], COLOURS.orange, left);
    streak(spark, height, [3 + 5 * left, 1.6], COLOURS.hot, left * left);
  }
}
