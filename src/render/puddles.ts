/**
 * Where water stands on the road. The wet ground and the rain ask the same
 * function, so rings appear exactly where puddles are drawn.
 */
import * as THREE from 'three';
import { Rng } from '../core/rng';

/** The map repeats after this many metres. Out of step with the street grid, or every road would have the same puddles. */
const SPAN = 26;
const SIZE = 128;
/** Share of the map that is under water. */
const FLOODED = 0.24;
/** Below this dryness there is open water. */
const WATER_LINE = 0.3;

/** Smooth noise that repeats after `cells` cells, for u and v in 0..1. */
function wrappedNoise(rng: Rng, cells: number): (u: number, v: number) => number {
  const values = Array.from({ length: cells * cells }, () => rng.next());
  const at = (i: number, j: number): number => values[(j % cells) * cells + (i % cells)]!;
  const ease = (t: number): number => t * t * (3 - 2 * t);
  return (u, v) => {
    const x = (((u % 1) + 1) % 1) * cells;
    const y = (((v % 1) + 1) % 1) * cells;
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [s, t] = [ease(x - i), ease(y - j)];
    return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t;
  };
}

/** Tileable map of the road: how dry each place is, from 0 in the deepest water to 1. */
export function puddleTexture(): THREE.DataTexture {
  const rng = new Rng(1234);
  const [bend, wide, mid, fine] = [wrappedNoise(rng, 6), wrappedNoise(rng, 6), wrappedNoise(rng, 13), wrappedNoise(rng, 29)];
  const ground = new Float32Array(SIZE * SIZE);
  for (let j = 0; j < SIZE; j++) {
    for (let i = 0; i < SIZE; i++) {
      const u = i / SIZE + bend(j / SIZE, 0.3) * 0.05;
      const v = j / SIZE + bend(0.7, i / SIZE) * 0.05;
      ground[j * SIZE + i] = wide(u, v) * 0.62 + mid(u, v) * 0.26 + fine(u, v) * 0.12;
    }
  }
  const line = Float32Array.from(ground).sort()[Math.floor(ground.length * FLOODED)]!;
  const dryness = Uint8Array.from(ground, g => 255 * Math.min(Math.max(WATER_LINE + g - line, 0), 1));
  const t = new THREE.DataTexture(dryness, SIZE, SIZE, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** `dryness(p)` of the road at a place in metres. Needs `uGrid`: origin, pitch, half road width, block size. */
export const PUDDLE_GLSL = /* glsl */ `
  uniform sampler2D uPuddles;
  const float WATER_LINE = ${WATER_LINE};
  float dryness(vec2 p) {
    vec2 off = abs(mod(p - uGrid.x + uGrid.y * 0.5, uGrid.y) - uGrid.y * 0.5);
    // Roads are higher in the middle: the water runs to the kerb.
    float side = min(off.x, off.y) / uGrid.z;
    return textureLod(uPuddles, p / ${SPAN.toFixed(1)}, 0.0).r + 0.07 - 0.14 * smoothstep(0.45, 1.0, side);
  }`;
