import {
  Color,
  CustomBlending,
  DoubleSide,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  SphereGeometry,
  type BufferGeometry,
} from "three";

// A raised shield: half a dome of light in its robot's colour, brighter at its edges, with a pattern of cells.

const vertexShader = `
varying vec3 vNormal;
varying vec3 vToCamera;
varying vec3 vPlace;
void main() {
  vPlace = position;
  vec4 seen = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vToCamera = normalize(-seen.xyz);
  gl_Position = projectionMatrix * seen;
}`;

const fragmentShader = `
uniform vec3 colour;
uniform float strength;
varying vec3 vNormal;
varying vec3 vToCamera;
varying vec3 vPlace;
void main() {
  float glancing = pow(1.0 - abs(dot(vNormal, vToCamera)), 1.6);
  float round = atan(vPlace.x, -vPlace.z);
  vec2 cells = vec2(round * 6.0, vPlace.y * 0.28);
  cells.x += step(1.0, mod(cells.y, 2.0)) * 0.5;
  vec2 within = abs(fract(cells) - 0.5);
  float line = smoothstep(0.40, 0.49, max(within.x, within.y));
  float rim = smoothstep(1.44, 1.56, abs(round)) + smoothstep(3.0, 0.0, vPlace.y);
  float light = 0.10 + glancing * 0.55 + line * 0.16 + rim * 0.75;
  gl_FragColor = vec4(mix(colour, vec3(1.0), clamp(rim * 0.35, 0.0, 1.0)) * light * strength, 0.0);
}`;

/** Half a dome over the northern half of a robot, at the size the models are made. */
export const shieldDome = (): BufferGeometry =>
  new SphereGeometry(33, 28, 12, Math.PI, Math.PI, 0, Math.PI / 2).scale(1, 1.25, 1);

/** A dome of light in a colour, and how strongly it glows, from 0 to 1. */
export function shieldMesh(dome: BufferGeometry, colour: string): { mesh: Mesh; material: ShaderMaterial } {
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    // Three.js would otherwise keep the colour as linear light, which this shader does not use.
    uniforms: { colour: { value: new Color(colour).convertLinearToSRGB() }, strength: { value: 1 } },
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    // It only ever adds light to what is behind it.
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });
  return { mesh: new Mesh(dome, material), material };
}
