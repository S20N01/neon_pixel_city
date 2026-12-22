/** Steam over the manholes. */
import * as THREE from 'three';
import { Rng } from '../core/rng';
import { createSteamMaterial } from '../render/effectMaterials';
import type { Stage } from './stage';

const PUFFS = 26;

/** Returns a function to tell it how many pixels high the frame is (puffs are point sprites). */
export function buildSteam({ layout, scene, animate }: Stage): (viewHeight: number) => void {
  const rng = new Rng(17);
  const pos: number[] = [];
  const phase: number[] = [];
  for (const v of layout.vents) {
    for (let k = 0; k < PUFFS; k++) {
      pos.push(v.x + rng.range(-0.4, 0.4), 0.1, v.z + rng.range(-0.4, 0.4));
      phase.push(rng.next());
    }
  }
  const puffs = new THREE.BufferGeometry();
  puffs.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  puffs.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
  const material = createSteamMaterial();
  const steam = new THREE.Points(puffs, material);
  steam.frustumCulled = false;
  steam.renderOrder = 5;
  scene.add(steam);
  animate(time => (material.uniforms.uTime!.value = time));
  return viewHeight => (material.uniforms.uScale!.value = viewHeight * 1.1);
}
