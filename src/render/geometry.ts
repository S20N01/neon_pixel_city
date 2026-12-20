/** A geometry helper shared by the world builders. */
import * as THREE from 'three';

const dummy = new THREE.Object3D();

/**
 * One InstancedMesh for a list of items. `place` positions the scratch object
 * and may return a per-instance colour.
 */
export function instanced<T>(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  items: readonly T[],
  place: (item: T, o: THREE.Object3D, i: number) => THREE.Color | void,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, items.length));
  mesh.count = items.length;
  items.forEach((item, i) => {
    dummy.position.set(0, 0, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    const color = place(item, dummy, i);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (color) mesh.setColorAt(i, color);
  });
  mesh.matrixAutoUpdate = false;
  mesh.computeBoundingSphere();
  return mesh;
}
