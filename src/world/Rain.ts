/** GPU rain streaks. CPU cost per frame: two uniform writes. */
import * as THREE from 'three';
import { createRainMaterial } from '../render/materials';
import { Rng } from '../core/rng';

export class Rain {
  readonly mesh: THREE.LineSegments;
  private readonly material = createRainMaterial();

  constructor(count = 7000) {
    const rng = new Rng(3);
    const box = this.material.uniforms.uBox!.value as THREE.Vector3;
    const offsets = new Float32Array(count * 6);
    const ends = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const x = rng.next() * box.x;
      const y = rng.next() * box.y;
      const z = rng.next() * box.z;
      offsets.set([x, y, z, x, y, z], i * 6);
      ends[i * 2 + 1] = 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('aOffset', new THREE.BufferAttribute(offsets, 3));
    g.setAttribute('aEnd', new THREE.BufferAttribute(ends, 1));
    // `position` is required by three; the shader ignores it.
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 6), 3));
    this.mesh = new THREE.LineSegments(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
  }

  /** `amount` 0..1 fades the rain in and out smoothly. */
  update(time: number, center: THREE.Vector3, amount: number): void {
    this.mesh.visible = amount > 0.01;
    const u = this.material.uniforms;
    u.uTime!.value = time;
    (u.uCenter!.value as THREE.Vector3).copy(center);
    u.uOpacity!.value = 0.38 * amount;
  }
}
