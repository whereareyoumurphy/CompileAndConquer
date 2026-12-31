import {
  BackSide,
  BoxGeometry,
  Color,
  CylinderGeometry,
  DataTexture,
  Float32BufferAttribute,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  type BufferGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { ReplenishmentKind } from "@compile-and-conquer/engine";
import { COLOURS, WORN_COLOUR } from "./theme.ts";

// The models of the theme, put together in code from simple solids. A model faces north, which is
// towards -z, stands on y = 0 and is measured in arena units, for a robot whose circle has a radius of 20.

/** A model: its solids in their colours, and the same solids a little larger, for the outline. */
export interface Model {
  solid: BufferGeometry;
  outline: BufferGeometry;
}

/** The circle the rules use for a robot, at the size the models are made. */
export const MODEL_RADIUS = 20;
/** How high a robot hovers. */
export const HOVER = 4;

type Turn = [x?: number, y?: number, z?: number];

/** Collects the solids of a model. Sizes and places are across, up and towards the back; turns are in radians. */
function modelKit(outline: number) {
  const solids: BufferGeometry[] = [];
  const outlines: BufferGeometry[] = [];
  const add = (
    colour: string,
    make: (grown: number) => BufferGeometry,
    [x, y, z]: readonly [number, number, number],
    [turnX = 0, turnY = 0, turnZ = 0]: Turn,
  ) => {
    for (const [grown, list] of [
      [0, solids],
      [outline, outlines],
    ] as const) {
      const geometry = make(grown).toNonIndexed();
      geometry.deleteAttribute("uv");
      const { r, g, b } = new Color(colour);
      const { count } = geometry.getAttribute("position");
      const colours = new Float32Array(3 * count);
      for (let i = 0; i < count; i++) colours.set([r, g, b], 3 * i);
      geometry.setAttribute("color", new Float32BufferAttribute(colours, 3));
      list.push(geometry.rotateX(turnX).rotateY(turnY).rotateZ(turnZ).translate(x, y, z));
    }
  };
  return {
    box(colour: string, size: readonly [number, number, number], at: readonly [number, number, number], ...turn: Turn) {
      const [width, height, depth] = size;
      add(colour, (o) => new BoxGeometry(width + 2 * o, height + 2 * o, depth + 2 * o), at, turn);
    },
    /** A box that narrows and slopes down towards the front. */
    wedge(colour: string, size: readonly [number, number, number], at: readonly [number, number, number]) {
      const [width, height, depth] = size;
      const make = (o: number) => {
        const geometry = new BoxGeometry(width + 2 * o, height + 2 * o, depth + 2 * o);
        const position = geometry.getAttribute("position");
        for (let i = 0; i < position.count; i++) {
          if (position.getZ(i) > 0) continue;
          position.setX(i, position.getX(i) * 0.6);
          if (position.getY(i) > 0) position.setY(i, position.getY(i) * 0.15);
        }
        geometry.computeVertexNormals();
        return geometry;
      };
      add(colour, make, at, []);
    },
    tube(
      colour: string,
      [top, bottom, length]: readonly [number, number, number],
      at: readonly [number, number, number],
      ...turn: Turn
    ) {
      add(colour, (o) => new CylinderGeometry(top + o, bottom + o, length + 2 * o, 10), at, turn);
    },
    done: (): Model => ({ solid: mergeGeometries(solids), outline: mergeGeometries(outlines) }),
  };
}

export interface RobotModel {
  /** Legs, hips and thrusters: turned to the robot's heading. */
  body: Model;
  /** Chest, shoulders, head and guns: turned to its own heading, about its own origin. */
  turret: Model;
  /** How high on the body the turret sits. */
  waist: number;
}

/**
 * A stocky mech that hovers on thrusters, its legs held in a skating pose. One design for every robot, in its own colour.
 * Scorched, it is dulled and burnt in places; torn, it has lost a shoulder, a shin and a pack.
 */
export function robotModel(ownColour: string, wear: keyof typeof WORN_COLOUR): RobotModel {
  const { barrel, burnt } = COLOURS;
  const worn = (whole: string, part = 1) =>
    `#${new Color(whole).multiplyScalar(WORN_COLOUR[wear] * part).getHexString()}`;
  const [colour, dark, pale, steel] = [worn(ownColour), worn(ownColour, 0.4), worn(COLOURS.pale), worn(COLOURS.steel)];
  const visor = wear === "torn" ? COLOURS.fire : COLOURS.visor;
  const [scorched, torn] = [wear !== "none", wear === "torn"];
  const body = modelKit(0.7);
  const turret = modelKit(0.7);

  for (const side of [-1, 1]) {
    body.box(steel, [6, 9, 8], [side * 7, 13, 1]);
    body.box(colour, [10, 10, 15], [side * 10.5, 9, 0], 0, 0, side * 0.12);
    body.wedge(colour, [11, 9, 24], [side * 11.5, 3.5, -3]);
    // Torn, the right leg has only burnt metal where its armour was.
    if (torn && side > 0) body.box(burnt, [4, 4, 7], [side * 11.5, 6, -10], 0.2);
    else body.wedge(pale, [8, 5, 9], [side * 11.5, 6, -14]);
    body.box(scorched ? burnt : dark, [3, 6, 11], [side * 16.5, 9, 2]);
    // A thruster behind each leg.
    body.tube(steel, [3.4, 4.6, 8], [side * 6, 12, 13], Math.PI / 2 - 0.25);
  }
  body.box(dark, [13, 8, 13], [0, 13, 0]);
  body.wedge(pale, [7, 8, 6], [0, 11, -8]);

  turret.box(steel, [11, 5, 11], [0, 0, 0]);
  turret.box(colour, [19, 12, 14], [0, 8, 1]);
  turret.wedge(colour, [15, 9, 9], [0, 8, -9]);
  turret.wedge(pale, [8, 5, 7], [0, 4, -10]);
  for (const side of [-1, 1]) {
    // A gun either side of the chest, and over it a shoulder and a pack.
    turret.tube(steel, [2.5, 2.9, 25], [side * 4.6, 8.5, -23], -Math.PI / 2);
    turret.box(pale, [6.2, 6.6, 9], [side * 4.6, 8.5, -15]);
    turret.box(barrel, [6.4, 6.4, 4], [side * 4.6, 8.5, -34]);
    if (torn && side < 0) turret.box(burnt, [6, 6, 7], [side * 11, 8, 1], 0.3, 0.2, 0.3);
    else {
      turret.box(colour, [10, 12, 15], [side * 15.5, 10, 0], 0, 0, side * -0.16);
      turret.box(scorched ? burnt : pale, [7, 3, 11], [side * 16.5, 16.5, 0], 0, 0, side * -0.16);
    }
    if (torn && side > 0) turret.box(burnt, [5, 3, 7], [side * 7, 15, 7], 0.2);
    else turret.box(steel, [7, 7, 10], [side * 7, 18, 7], -0.25);
  }
  if (scorched) {
    // A gash across the chest, and a burn over the back of it.
    turret.box(burnt, [1.6, 9, 1], [5, 9, -13.6], 0, 0, 0.7);
    turret.box(burnt, [9, 0.8, 6], [-4, 14.2, 3], 0, 0.6);
  }
  turret.box(pale, [7, 6, 8], [0, 17, -1]);
  turret.box(visor, [6, 2.2, 2], [0, 17.4, -5.2]);

  return { body: body.done(), turret: turret.done(), waist: 19 };
}

/** A missile, centred on where it is. */
export function missileModel(): Model {
  const missile = modelKit(0.9);
  missile.tube(COLOURS.pale, [2.6, 2.6, 15], [0, 0, 0], -Math.PI / 2);
  missile.tube(COLOURS.missileTip, [0.3, 2.6, 6], [0, 0, -10], -Math.PI / 2);
  missile.box(COLOURS.steel, [10, 1, 4], [0, 0, 6]);
  missile.box(COLOURS.steel, [1, 10, 4], [0, 0, 6]);
  return missile.done();
}

/** A mine, lying on the floor: low enough for a robot to hover over. */
export function mineModel(): Model {
  const mine = modelKit(0.8);
  mine.tube(COLOURS.steel, [7, 9, 3], [0, 1.5, 0]);
  mine.tube(COLOURS.pale, [3, 4, 2], [0, 4, 0]);
  for (const turn of [0, Math.PI / 2]) mine.box(COLOURS.barrel, [21, 2, 3], [0, 1, 0], 0, turn);
  return mine.done();
}

/** A replenishment, lying on the floor: a cross on a disc for a repair, and a crate with rounds on it for ammunition. */
export function replenishmentModel(kind: ReplenishmentKind): Model {
  const model = modelKit(0.9);
  if (kind === "repair") {
    model.tube(COLOURS.barrel, [16, 18, 4], [0, 2, 0]);
    model.box(COLOURS.repair, [25, 6, 8], [0, 7, 0]);
    model.box(COLOURS.repair, [8, 6, 25], [0, 7, 0]);
    return model.done();
  }
  model.box(COLOURS.barrel, [32, 8, 22], [0, 4, 0]);
  for (const across of [-9, 0, 9]) {
    model.tube(COLOURS.ammunition, [2.6, 2.6, 13], [across, 10, 2], -Math.PI / 2);
    model.tube(COLOURS.pale, [0.6, 2.6, 5], [across, 10, -7], -Math.PI / 2);
  }
  return model.done();
}

/** Upright boxes standing on the floor, each given by its middle and its size: walls, or the boundary. */
export function uprightsModel(
  uprights: readonly { x: number; z: number; width: number; height: number; depth: number; colour: string }[],
): Model {
  const kit = modelKit(1);
  for (const { x, z, width, height, depth, colour } of uprights)
    kit.box(colour, [width, height, depth], [x, height / 2, z]);
  return kit.done();
}

/** Flat colour in three steps of light, for the solids of a model. */
export function solidMaterial(): MeshToonMaterial {
  const steps = new Uint8Array([105, 180, 255].flatMap((light) => [light, light, light, 255]));
  const gradientMap = new DataTexture(steps, 3, 1);
  gradientMap.minFilter = gradientMap.magFilter = NearestFilter;
  gradientMap.needsUpdate = true;
  return new MeshToonMaterial({ vertexColors: true, gradientMap });
}

/** The dark outline: the larger solids, seen from inside, so that they show only round the edge of the others. */
export const outlineMaterial = () => new MeshBasicMaterial({ color: COLOURS.ink, side: BackSide });
