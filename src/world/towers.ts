/** The buildings: one box each, painted by the tower shader, plus the neon up their corners and the masts on top. */
import * as THREE from 'three';
import { instanced } from '../render/geometry';
import { Modeller, type Model } from '../render/Modeller';
import { neonColor } from '../render/neonColor';
import { createPaintedMaterial } from '../render/paintedMaterial';
import { blink } from '../render/picture';
import { createTowerMaterial } from '../render/towerMaterial';
import { DETAILED_BIT, FACADE } from './facade';
import { isDetailed, wallColor } from './facadeLayout';
import type { Stage } from './stage';

/** Towers at least this tall carry a mast with an aircraft-warning light. */
const TALL = 55;

function mastModel(): Model {
  const m = new Modeller();
  const steel = 0x5a5f94;
  m.box(0.5, 0.25, 0.5, 0, 0, 0, 0x2a2d50);
  m.limb([0, 0.2, 0], [0, 4.2, 0], 0.09, 0.05, steel);
  for (const [y, half] of [[1.7, 0.75], [2.4, 0.55], [3.1, 0.38]] as const) m.limb([-half, y, 0], [half, y, 0], 0.035, 0.035, steel, 4);
  m.box(0.4, 0.4, 0.4, 0, 4.15, 0, [0xff2a3c, blink(4)]);
  return m.model();
}

export function buildTowers({ layout, scene, uniforms }: Stage): void {
  const { towers } = layout;
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  box.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from(towers, t => t.seed), 1));
  box.setAttribute('aRoad', new THREE.InstancedBufferAttribute(Float32Array.from(towers, t => t.roadFaces | (isDetailed(layout, t) ? DETAILED_BIT : 0)), 1));
  box.setAttribute('aWall', new THREE.InstancedBufferAttribute(Float32Array.from(towers.flatMap(t => wallColor(t))), 3));
  scene.add(
    instanced(box, createTowerMaterial(uniforms), towers, (t, o) => {
      o.position.set(t.x, t.y0, t.z);
      o.scale.set(t.w, t.h, t.d);
      return neonColor(t.tint, 1.1);
    }),
  );

  // The tubes start over the shops, which have lights of their own.
  const strips = towers.filter(t => t.neonEdges).flatMap(t => [-1, 1].flatMap(sx => [-1, 1].map(sz => ({ t, x: t.x + (sx * t.w) / 2, z: t.z + (sz * t.d) / 2, y: t.y0 || FACADE.groundH }))));
  scene.add(
    instanced(new THREE.BoxGeometry(0.14, 1, 0.14).translate(0, 0.5, 0), new THREE.MeshBasicMaterial(), strips, ({ t, x, y, z }, o) => {
      o.position.set(x, y, z);
      o.scale.set(1, t.y0 + t.h - y, 1);
      return neonColor(t.tint, 1.9);
    }),
  );

  const tops = towers.filter(t => t.y0 + t.h > TALL);
  const mast = mastModel();
  scene.add(
    instanced(mast.geometry, createPaintedMaterial(uniforms, mast.skin), tops, (t, o) => {
      o.position.set(t.x, t.y0 + t.h, t.z);
      o.rotation.y = t.seed * Math.PI;
    }),
  );
}
