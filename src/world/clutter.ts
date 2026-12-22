/** Draws what stands outside the shops (see clutterLayout.ts), with a shadow under each thing. */
import * as THREE from 'three';
import { instanced } from '../render/geometry';
import { createPaintedMaterial } from '../render/paintedMaterial';
import { createShadowMaterial } from '../render/wetGround';
import { SIDEWALK_HEIGHT } from './cityLayout';
import { FOOTPRINT, type ClutterKind } from './clutterLayout';
import { CLUTTER_MODELS } from './clutterModels';
import { lay } from './patches';
import type { Stage } from './stage';

/** How far the free edge of a flag swings, in metres. */
const SWAY = 0.09;

export function buildClutter({ layout, scene, uniforms }: Stage): void {
  for (const kind of Object.keys(CLUTTER_MODELS) as ClutterKind[]) {
    const things = layout.clutter.filter(t => t.kind === kind);
    if (!things.length) continue;
    const { geometry, skin } = CLUTTER_MODELS[kind]();
    const material = createPaintedMaterial(uniforms, skin, { cut: 'prop', sway: kind.endsWith('Flag') ? SWAY : 0 });
    scene.add(
      instanced(geometry, material, things, (t, o) => {
        o.position.set(t.x, SIDEWALK_HEIGHT + t.y, t.z);
        o.rotation.y = t.rotY;
        return new THREE.Color(t.paint);
      }),
    );
  }
  const standing = layout.clutter.filter(t => FOOTPRINT[t.kind].w > 0);
  scene.add(
    lay(
      standing.map(({ kind, x, z, rotY }) => {
        const { w, d } = FOOTPRINT[kind];
        // Patches reach out along −z, things along +z.
        return { x, z, rotY: rotY + Math.PI, w: w + 0.3, d: d + 0.3, ahead: d / 2 };
      }),
      0.032,
      createShadowMaterial(),
      1,
    ),
  );
}
