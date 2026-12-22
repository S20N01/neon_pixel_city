/** Petals that let go of the cherry tree, one after the other, all year. */
import * as THREE from 'three';
import { Rng } from '../../core/rng';
import { SIDEWALK_HEIGHT } from '../cityLayout';
import type { Stage } from '../stage';

const COUNT = 26;
/** From the crown to the pavement, in metres and seconds. */
const DROP = 3.3;
const FALL = 9;

export function buildPetals({ scene, animate }: Stage, tree: { x: number; z: number }): void {
  const rng = new Rng(17);
  const petals = Array.from({ length: COUNT }, (_, k) => ({ angle: rng.range(0, Math.PI * 2), far: rng.range(0.7, 1.7), phase: k / COUNT + rng.range(0, 0.02), pace: rng.range(0.85, 1.15), sway: rng.range(0.18, 0.4) }));
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.075, 0.075), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), COUNT);
  petals.forEach((_, k) => mesh.setColorAt(k, new THREE.Color(rng.pick([0xff9ad0, 0xffc4e6, 0xf582c0]))));
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.position.set(tree.x, SIDEWALK_HEIGHT, tree.z);
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, DROP / 2, 0), DROP);
  scene.add(mesh);

  const at = new THREE.Object3D();
  animate(time => {
    petals.forEach(({ angle, far, phase, pace, sway }, k) => {
      const t = ((time * pace) / FALL + phase) % 1;
      const swing = time * 1.7 + phase * 40;
      const a = angle + t * 0.9;
      at.position.set(Math.sin(a) * (far + t * 0.5) + Math.sin(swing) * sway, DROP * (1 - t) + 0.03, Math.cos(a) * (far + t * 0.5) + Math.cos(swing * 0.8) * sway);
      at.rotation.set(Math.sin(swing) * 1.1 + 1.2, swing * 0.6, Math.cos(swing * 1.3) * 0.8);
      at.updateMatrix();
      mesh.setMatrixAt(k, at.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
}
