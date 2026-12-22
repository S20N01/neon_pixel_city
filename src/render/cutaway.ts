/**
 * Keeps the view of the courier open. Three rules, all of them dithered so
 * that things dissolve pixel by pixel rather than turning into glass:
 *
 *  - a see-through window around the courier, in whatever stands in front
 *  - things close to the lens fade out before they can fill the picture
 *  - buildings the Stagehand has taken away are left out, with all their
 *    signs, sills and awnings
 */
import * as THREE from 'three';
import { MAX_GONE } from '../world/Stagehand';
import { BAYER } from './glsl';

/** Shared by reference with every material that uses `cutaway`. */
export const CUTAWAY = {
  /** The lens, and the courier's chest. */
  uCutA: { value: new THREE.Vector3(0, -1000, 0) },
  uCutB: { value: new THREE.Vector3(0, -1000, 0) },
  /** Radius of the see-through window at the lens and at the courier, in metres. */
  uCutR: { value: new THREE.Vector2() },
  /** Things nearer to the lens than x are gone, from y on they are all there. */
  uCutNear: { value: new THREE.Vector2(-2, -1) },
  uGoneCount: { value: 0 },
  uGoneBoxes: { value: Array.from({ length: MAX_GONE }, () => new THREE.Vector4()) },
  uGoneAmounts: { value: new Array<number>(MAX_GONE).fill(0) },
};

/** Where a material's things are: that decides which rules count. */
export type CutKind =
  /** The walls of a building. */
  | 'wall'
  /** Hangs on a wall or stands on a roof, and goes with its building. */
  | 'fixture'
  /** Stands or drives in the street. */
  | 'prop'
  /** Belongs to a room. */
  | 'room';

/** Declarations for `cutaway`. Needs bayer4(). */
export const CUTAWAY_UNIFORMS = /* glsl */ `
  uniform vec3 uCutA;
  uniform vec3 uCutB;
  uniform vec2 uCutR;
  uniform vec2 uCutNear;
  uniform int uGoneCount;
  uniform vec4 uGoneBoxes[${MAX_GONE}];
  uniform float uGoneAmounts[${MAX_GONE}];`;

const NEAR = /* glsl */ `
    cut = max(cut, 1.0 - smoothstep(uCutNear.x, uCutNear.y, along));`;

/** `reach`: how far outside the footprint a building's things still belong to it. */
const gone = (reach: string): string => /* glsl */ `
    for (int i = 0; i < uGoneCount; i++) {
      vec2 off = max(uGoneBoxes[i].xy - vWorld.xz, vWorld.xz - uGoneBoxes[i].zw);
      if (max(off.x, off.y) < ${reach}) cut = max(cut, uGoneAmounts[i]);
    }`;

const RULES: Record<CutKind, string> = {
  wall: gone('0.05'),
  // Awnings and signs reach out over the pavement; at eye level only door frames belong to the house.
  fixture: NEAR + gone('(vWorld.y > 2.4 ? 2.6 : 0.5)'),
  prop: NEAR,
  room: '',
};

/** Statement for the start of a fragment shader's main(). Needs `vWorld`. */
export const cutaway = (kind: CutKind): string => /* glsl */ `
  {
    vec3 ab = uCutB - uCutA;
    float span = max(length(ab), 1e-3);
    float along = dot(vWorld - uCutA, ab) / span;
    float t = clamp(along / span, 0.0, 1.0);
    float r = mix(uCutR.x, uCutR.y, t);
    float d = length(vWorld - (uCutA + ab * t));
    float cut = (1.0 - smoothstep(r * 0.55, r, d)) * (1.0 - smoothstep(0.86, 0.93, t));${RULES[kind]}
    if (cut > bayer4(gl_FragCoord.xy)) discard;
  }`;

/** Adds the rules to a built-in material's shader. `world` is the GLSL that finds a vertex's place in the world. */
export function injectCutaway(shader: THREE.WebGLProgramParametersWithUniforms, kind: CutKind, world = '(modelMatrix * at).xyz'): void {
  Object.assign(shader.uniforms, CUTAWAY);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
    .replace(
      '#include <project_vertex>',
      /* glsl */ `#include <project_vertex>
      {
        vec4 at = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          at = instanceMatrix * at;
        #endif
        vWorld = ${world};
      }`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vWorld;\n${CUTAWAY_UNIFORMS}\n${BAYER}`)
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${cutaway(kind)}`);
}

/** Gives a built-in material the same rules. */
export function dissolve(material: THREE.Material, kind: CutKind = 'fixture'): void {
  material.onBeforeCompile = shader => injectCutaway(shader, kind);
  material.customProgramCacheKey = () => `dissolve-${kind}`;
}
