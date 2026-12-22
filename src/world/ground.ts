/** The road, the raised blocks with their pavements, and the glowing kerbs. */
import * as THREE from 'three';
import { CITY, NEON } from '../config';
import { instanced } from '../render/geometry';
import { asphaltTexture, pavingTexture } from '../render/pixelTextures';
import type { StreetMirror } from '../render/StreetMirror';
import { createGroundMaterial } from '../render/wetGround';
import { SIDEWALK_HEIGHT } from './cityLayout';
import type { Stage } from './stage';

export interface GroundOptions {
  mirror: StreetMirror;
  /** Where the puddles are (see puddles.ts). */
  puddles: THREE.Texture;
  /** Street grid: origin, pitch, half road width, block size. */
  grid: THREE.Vector4;
  /** The courier's umbrella light: position and strength, and its colour. */
  lamp: THREE.Vector4;
  lampColor: THREE.Color;
}

export function buildGround({ layout, scene, uniforms }: Stage, { mirror, ...shared }: GroundOptions): void {
  const road = createGroundMaterial(uniforms, mirror, { ...shared, map: asphaltTexture(), span: 4, tint: new THREE.Color(0.95, 0.92, 1.1) });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), road);
  ground.matrixAutoUpdate = false;
  scene.add(ground);

  // One slab per block, including the decorative ones past the city limit.
  const slabs: { x: number; z: number }[] = [];
  const middle = (i: number): number => layout.origin + (i + 0.5) * layout.pitch;
  for (let j = -CITY.backdropRings; j < CITY.blocks + CITY.backdropRings; j++) {
    for (let i = -CITY.backdropRings; i < CITY.blocks + CITY.backdropRings; i++) slabs.push({ x: middle(i), z: middle(j) });
  }
  const paving = createGroundMaterial(uniforms, mirror, { ...shared, map: pavingTexture(), span: 2, tint: new THREE.Color(0.62, 0.58, 0.78), paving: true });
  scene.add(
    instanced(new THREE.BoxGeometry(CITY.blockSize, SIDEWALK_HEIGHT, CITY.blockSize).translate(0, SIDEWALK_HEIGHT / 2, 0), paving, slabs, (b, o) => {
      o.position.set(b.x, 0, b.z);
    }),
  );

  const kerbs = layout.blocks.flatMap(b => {
    const cx = (b.minX + b.maxX) / 2;
    const cz = (b.minZ + b.maxZ) / 2;
    return [
      { x: cx, z: b.minZ, turn: 0 },
      { x: cx, z: b.maxZ, turn: 0 },
      { x: b.minX, z: cz, turn: Math.PI / 2 },
      { x: b.maxX, z: cz, turn: Math.PI / 2 },
    ];
  });
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(NEON.cyan).multiplyScalar(0.35) });
  scene.add(
    instanced(new THREE.BoxGeometry(CITY.blockSize, 0.04, 0.08), glow, kerbs, (k, o) => {
      o.position.set(k.x, 0.17, k.z);
      o.rotation.y = k.turn;
    }),
  );
}
