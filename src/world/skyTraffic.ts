/** Flying traffic on lanes high above the streets. */
import * as THREE from 'three';
import { Rng } from '../core/rng';
import { createPaintedMaterial } from '../render/paintedMaterial';
import { MIRROR_LAYER } from '../render/StreetMirror';
import { hoverCarModel, type HoverKind } from './hoverCars';
import type { Stage } from './stage';

/** Each direction has heights of its own, so crossing lanes never meet. All of them clear the cables and the gates. */
const HEIGHTS = { x: [24, 40], z: [32, 48] } as const;
/** Lanes begin and end this far outside the city, deep in the fog. */
const BEYOND = 200;
const PAINT = [0x3a4a8c, 0xc8405a, 0x2f8f9c, 0xd8d4ea, 0x8a4ac0];

const tilt = new THREE.Euler();

interface Flyer {
  axis: 'x' | 'z';
  /** The lane's place across, and its height. */
  across: number;
  y: number;
  dir: 1 | -1;
  /** Metres per second, and metres along the lane at the start. */
  speed: number;
  from: number;
}

export function buildSkyTraffic({ layout, scene, uniforms, animate }: Stage): void {
  const rng = new Rng(99);
  const span = layout.extent + BEYOND * 2;
  const fleet: Record<HoverKind, Flyer[]> = { cab: [], car: [], van: [] };
  for (const line of layout.roadLines) {
    for (const axis of ['x', 'z'] as const) {
      for (const height of HEIGHTS[axis]) {
        for (const dir of [1, -1] as const) {
          for (let n = rng.int(2, 3); n > 0; n--) {
            const kind = rng.chance(0.4) ? 'cab' : rng.chance(0.3) ? 'van' : 'car';
            fleet[kind].push({ axis, across: line + dir * 2.2, y: height + rng.range(-1, 1), dir, speed: rng.range(11, 24), from: rng.range(0, span) });
          }
        }
      }
    }
  }

  const at = new THREE.Matrix4();
  for (const kind of Object.keys(fleet) as HoverKind[]) {
    const flyers = fleet[kind];
    if (!flyers.length) continue;
    const { geometry, skin } = hoverCarModel(kind);
    const mesh = new THREE.InstancedMesh(geometry, createPaintedMaterial(uniforms, skin, { cut: 'prop' }), flyers.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.layers.enable(MIRROR_LAYER);
    flyers.forEach((_, i) => mesh.setColorAt(i, new THREE.Color(PAINT[i % PAINT.length])));
    scene.add(mesh);
    animate(time => {
      flyers.forEach(({ axis, across, y, dir, speed, from }, i) => {
        const along = (((from + time * speed) % span) - span / 2) * dir;
        const bob = Math.sin(time * 1.3 + from) * 0.25;
        const yaw = axis === 'x' ? (dir * Math.PI) / 2 : dir > 0 ? 0 : Math.PI;
        // Rolls a little with every gust.
        at.makeRotationFromEuler(tilt.set(0, yaw, Math.sin(time * 0.9 + from * 2) * 0.05, 'YXZ'));
        mesh.setMatrixAt(i, axis === 'x' ? at.setPosition(along, y + bob, across) : at.setPosition(across, y + bob, along));
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  }
}
