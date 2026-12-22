/** Things that lie flat on the pavement: shadows, and light. */
import * as THREE from 'three';
import { instanced } from '../render/geometry';
import { SIDEWALK_HEIGHT } from './cityLayout';

/** Something that stands on the pavement and faces −z, turned by `rotY`. */
export interface Spot {
  x: number;
  z: number;
  rotY: number;
}

/** A rectangle on the ground around a spot: its size, and how far it reaches out in front. */
export interface Patch extends Spot {
  w: number;
  d: number;
  ahead: number;
  color?: THREE.Color;
}

export const stand = (o: THREE.Object3D, p: Spot): void => {
  o.position.set(p.x, SIDEWALK_HEIGHT, p.z);
  o.rotation.y = p.rotY;
};

/** One quad per patch, `y` above the pavement. */
export function lay(patches: readonly Patch[], y: number, material: THREE.Material, order: number): THREE.InstancedMesh {
  const mesh = instanced(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, patches, (p, o) => {
    stand(o, p);
    o.position.y += y;
    o.translateZ(-p.ahead);
    o.scale.set(p.w, 1, p.d);
    return p.color;
  });
  mesh.renderOrder = order;
  return mesh;
}
