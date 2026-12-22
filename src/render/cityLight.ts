/**
 * The light every surface of the city shares: towers, their 3D details, cars,
 * shop fronts and the ground are all lit by the same few lines, so nothing in
 * the street looks pasted in.
 */
import * as THREE from 'three';
import { CUTAWAY } from './cutaway';
import { LOOK } from './glsl';

/** Real lights in the street at any time (LightPool decides which). */
export const POOL_LIGHTS = 3;

/** Time, weather and light: one set of uniforms for every material in the street. */
export interface CityUniforms {
  [key: string]: THREE.IUniform;
  uTime: THREE.IUniform<number>;
  uLit: THREE.IUniform<number>;
  uWet: THREE.IUniform<number>;
  uMoonDir: THREE.IUniform<THREE.Vector3>;
  uBase: THREE.IUniform<THREE.Color>;
  uSky: THREE.IUniform<THREE.Color>;
  uLightPos: THREE.IUniform<THREE.Vector3[]>;
  uLightColor: THREE.IUniform<THREE.Color[]>;
  uLightRange: THREE.IUniform<number[]>;
}

export function createCityUniforms(): CityUniforms {
  const each = <T>(make: () => T): T[] => Array.from({ length: POOL_LIGHTS }, make);
  return {
    uTime: { value: 0 },
    uLit: { value: 0.45 },
    uWet: { value: 0 },
    uMoonDir: { value: new THREE.Vector3(-0.45, 0.62, -0.5).normalize() },
    uBase: { value: new THREE.Color(0x3b3763) },
    uSky: { value: new THREE.Color(0x3a1d4f) },
    uLightPos: { value: each(() => new THREE.Vector3(0, -1000, 0)) },
    uLightColor: { value: each(() => new THREE.Color(0)) },
    uLightRange: { value: each(() => 1) },
  };
}

/**
 * What a street material starts from: fog (every material needs its own, the
 * renderer fills it in), plus the shared uniforms by reference, so a change
 * to one of them reaches the whole street.
 */
export const surfaceUniforms = (city: CityUniforms): Record<string, THREE.IUniform> => ({
  ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
  ...city,
  ...CUTAWAY,
  ...LOOK,
});

/** Nothing gets any brighter from a lamp nearer than this: people walk right through the light of a shop. */
const LAMP_REACH = 1.7;

/** Keeps three's own point lights from blinding whoever passes one. For onBeforeCompile of its lit materials. */
export function calmLamps(shader: THREE.WebGLProgramParametersWithUniforms): void {
  const chunk = THREE.ShaderChunk.lights_pars_begin.replace('pow( lightDistance, decayExponent )', `pow( max( lightDistance, ${LAMP_REACH.toFixed(1)} ), decayExponent )`);
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_pars_begin>', chunk);
}

/** Uniforms read by CITY_LIGHT_GLSL (shared by towers, their 3D details, cars and the ground). */
export const CITY_LIGHT_UNIFORMS = /* glsl */ `
  uniform vec3 uMoonDir;
  uniform vec3 uSky;
  uniform float uBands;
  uniform vec3 uLightPos[${POOL_LIGHTS}];
  uniform vec3 uLightColor[${POOL_LIGHTS}];
  uniform float uLightRange[${POOL_LIGHTS}];`;

/**
 * Night lighting of the city's surfaces: ambient, moon, sky bounce, the warm
 * glow of the street below and the pooled neon lights. With `bands` > 0 the
 * smooth falloffs snap to a few flat, dither-edged bands, the way pixel art
 * shades (`cell` is the texel used for the dither). Needs bayer4().
 */
export const CITY_LIGHT_GLSL = /* glsl */ `
  vec3 cityLight(vec3 n, vec3 wp, vec3 tint, vec2 cell, float bands) {
    vec3 light = vec3(0.34, 0.3, 0.52) * 0.75 + uSky * 0.6 * clamp(wp.y / 50.0, 0.0, 1.0);
    light += vec3(0.6, 0.65, 1.0) * max(dot(n, uMoonDir), 0.0) * 0.55;
    float dq = bayer4(cell);
    float glowH = 1.0 - smoothstep(0.0, 7.0, wp.y);
    glowH = mix(glowH, floor(glowH * 4.0 + dq) / 4.0, bands);
    light += mix(vec3(1.0, 0.55, 0.62), tint, 0.5) * 0.6 * glowH * step(abs(n.y), 0.5);
    for (int i = 0; i < ${POOL_LIGHTS}; i++) {
      vec3 L = uLightPos[i] - wp;
      float d = length(L);
      float att = pow(clamp(1.0 - d / uLightRange[i], 0.0, 1.0), 2.0);
      float pool = att * max(dot(n, L / max(d, 1e-3)), 0.0);
      pool = mix(pool, floor(pool * 5.0 + dq) / 5.0, bands);
      light += uLightColor[i] * pool;
    }
    return light;
  }`;
