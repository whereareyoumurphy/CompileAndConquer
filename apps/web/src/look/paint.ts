import {
  Color,
  CustomBlending,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  GreaterDepth,
  BufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  type Vector3,
} from "three";

// Everything flat or glowing in a battle: marks on the floor, radar arcs, trails, smoke, shots, sparks and blasts.
// A coat of it is one mesh however much is in it, so that putting it down afresh for every picture costs little.

/** How a patch of paint is filled. Glows, rings and streaks add light to what is under them; the others cover it. */
export type Fill = "flat" | "glow" | "ring" | "streak" | "shadow" | "smoke";
const FILLS: Record<Fill, number> = { flat: 0, glow: 1, ring: 2, streak: 3, shadow: 4, smoke: 5 };

/** A point in three.js's world. */
type Point = readonly [x: number, y: number, z: number];

const vertexShader = `
attribute vec4 colour;
attribute vec3 place;
varying vec4 vColour;
varying vec3 vPlace;
void main() {
  vColour = colour;
  vPlace = place;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// The place runs from -1 to 1 across the patch each way; its third part says how it is filled.
const fragmentShader = `
uniform float opacity;
varying vec4 vColour;
varying vec3 vPlace;
void main() {
  float reach = length(vPlace.xy);
  float strength = 1.0;
  float covers = 1.0;
  if (vPlace.z < 0.5) {
  } else if (vPlace.z < 1.5) {
    strength = pow(max(0.0, 1.0 - reach), 1.7);
    covers = 0.0;
  } else if (vPlace.z < 2.5) {
    strength = smoothstep(0.12, 0.0, abs(reach - 0.88)) + 0.18 * step(reach, 0.88) * reach;
    covers = 0.0;
  } else if (vPlace.z < 3.5) {
    strength = 1.5 * pow(max(0.0, 1.0 - length(vec2(vPlace.x, vPlace.y * vPlace.y))), 1.1);
    covers = 0.0;
  } else if (vPlace.z < 4.5) {
    strength = smoothstep(1.0, 0.4, reach);
  } else {
    strength = smoothstep(1.0, 0.72, reach);
  }
  strength *= vColour.a * opacity;
  if (strength < 0.004) discard;
  gl_FragColor = vec4(vColour.rgb * strength, strength * covers);
}`;

/** A colour as it is to come out on the screen: three.js would otherwise keep it as linear light, which this shader does not use. */
const cache = new Map<string, readonly [number, number, number]>();
function screenColour(colour: string) {
  let known = cache.get(colour);
  if (!known) {
    const { r, g, b } = new Color(colour).convertLinearToSRGB();
    cache.set(colour, (known = [r, g, b]));
  }
  return known;
}

export interface Paint {
  mesh: Mesh;
  /** Takes everything off, to start the next picture. */
  clear(): void;
  triangle(a: Point, b: Point, c: Point, colour: string, strength: number): void;
  /** A line `width` wide lying flat through some points. Its strength may run from one end to the other. */
  line(points: readonly Point[], width: number, colour: string, strength: number, endStrength?: number): void;
  /** A rectangle filled out from its middle. `across` and `along` reach from the middle to two of its sides. */
  patch(middle: Point, across: Vector3, along: Vector3, fill: Fill, colour: string, strength: number): void;
  /** Puts what was painted since `clear` on the mesh. */
  finish(): void;
  dispose(): void;
}

/**
 * A coat of paint, put down in order: what is painted later covers what was painted earlier.
 * With `throughSolids`, paint that something stands in front of still shows through it, that strongly.
 */
export function createPaint(throughSolids = 0): Paint {
  const geometry = new BufferGeometry();
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    side: DoubleSide,
    uniforms: { opacity: { value: 1 } },
    transparent: true,
    depthWrite: false,
    // The shader gives colours already multiplied by how much they cover, so one mesh can both cover and add light.
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  // The same paint again, only where it is hidden.
  const behind = throughSolids > 0 ? material.clone() : null;
  if (behind) {
    behind.uniforms.opacity!.value = throughSolids;
    behind.depthFunc = GreaterDepth;
    const again = new Mesh(geometry, behind);
    again.frustumCulled = false;
    mesh.add(again);
  }

  const lists = { position: [] as number[], colour: [] as number[], place: [] as number[] };
  const sizes = { position: 3, colour: 4, place: 3 };
  const names = ["position", "colour", "place"] as const;

  const corner = (point: Point, colour: string, strength: number, u = 0, v = 0, fill: Fill = "flat") => {
    const [r, g, b] = screenColour(colour);
    lists.position.push(point[0], point[1], point[2]);
    lists.colour.push(r, g, b, strength);
    lists.place.push(u, v, FILLS[fill]);
  };

  return {
    mesh,
    clear() {
      for (const name of names) lists[name].length = 0;
    },
    triangle(a, b, c, colour, strength) {
      for (const point of [a, b, c]) corner(point, colour, strength);
    },
    line(points, width, colour, strength, endStrength = strength) {
      const strengthAt = (i: number) => strength + ((endStrength - strength) * i) / Math.max(1, points.length - 1);
      /** The two sides of the line at a point, square to the way it runs there. */
      const sides = points.map((point, i): [Point, Point] | null => {
        const before = points[Math.max(0, i - 1)]!;
        const after = points[Math.min(points.length - 1, i + 1)]!;
        const [dx, dz] = [after[0] - before[0], after[2] - before[2]];
        const length = Math.hypot(dx, dz);
        if (length < 1e-6) return null;
        const [sx, sz] = [(-dz / length) * (width / 2), (dx / length) * (width / 2)];
        return [
          [point[0] - sx, point[1], point[2] - sz],
          [point[0] + sx, point[1], point[2] + sz],
        ];
      });
      for (let i = 1; i < points.length; i++) {
        const from = sides[i - 1];
        const to = sides[i];
        if (!from || !to) continue;
        const [a, b] = [strengthAt(i - 1), strengthAt(i)];
        corner(from[0], colour, a);
        corner(from[1], colour, a);
        corner(to[0], colour, b);
        corner(to[0], colour, b);
        corner(from[1], colour, a);
        corner(to[1], colour, b);
      }
    },
    patch([x, y, z], across, along, fill, colour, strength) {
      const at = (u: number, v: number) =>
        corner(
          [x + across.x * u + along.x * v, y + across.y * u + along.y * v, z + across.z * u + along.z * v],
          colour,
          strength,
          u,
          v,
          fill,
        );
      at(-1, -1);
      at(1, -1);
      at(-1, 1);
      at(-1, 1);
      at(1, -1);
      at(1, 1);
    },
    finish() {
      const corners = lists.position.length / 3;
      const room = geometry.getAttribute("position")?.count ?? 0;
      if (corners > room) {
        // More than has ever been painted at once: room for it, and to spare.
        geometry.dispose();
        for (const name of names) {
          const attribute = new Float32BufferAttribute(new Float32Array(corners * 2 * sizes[name]), sizes[name]);
          attribute.setUsage(DynamicDrawUsage);
          geometry.setAttribute(name, attribute);
        }
      }
      if (corners > 0) {
        for (const name of names) {
          const attribute = geometry.getAttribute(name) as Float32BufferAttribute;
          attribute.array.set(lists[name]);
          attribute.clearUpdateRanges();
          attribute.addUpdateRange(0, lists[name].length);
          attribute.needsUpdate = true;
        }
      }
      geometry.setDrawRange(0, corners);
      mesh.visible = corners > 0;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      behind?.dispose();
    },
  };
}
