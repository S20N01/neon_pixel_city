/** Flying traffic: instanced hovercars on sky lanes above the street grid. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Rng } from '../core/rng';

interface Car {
  axis: 0 | 1; // 0 = travels along x, 1 = along z
  line: number;
  lane: number;
  y: number;
  dir: 1 | -1;
  speed: number;
  phase: number;
}

const coloredBox = (w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.Color): THREE.BufferGeometry => {
  const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
  const n = g.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(col, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  return g;
};

export class Traffic {
  readonly group = new THREE.Group();
  private readonly cars: Car[] = [];
  private readonly bodies: THREE.InstancedMesh;
  private readonly lights: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly span: number;

  constructor(roadLines: number[], extent: number, seed = 99) {
    const rng = new Rng(seed);
    this.span = extent + 400;
    // Each axis gets its own altitudes so crossing lanes never meet, and both
    // stay above the street cables and signal masts (max ~16 m).
    const altitudes = { 0: [24, 40], 1: [32, 48] } as const;
    for (const line of roadLines) {
      for (const axis of [0, 1] as const) {
        for (const y of altitudes[axis]) {
          for (const dir of [1, -1] as const) {
            const count = rng.int(1, 2);
            for (let i = 0; i < count; i++) {
              this.cars.push({ axis, line, lane: dir * 2.2, y: y + rng.range(-1, 1), dir, speed: rng.range(14, 30), phase: rng.next() * this.span });
            }
          }
        }
      }
    }

    const body = mergeGeometries([
      new THREE.BoxGeometry(2.2, 0.6, 4.4).translate(0, 0, 0),
      new THREE.BoxGeometry(1.7, 0.5, 2.0).translate(0, 0.5, 0.2),
    ])!;
    const head = new THREE.Color(4, 4, 3.6);
    const tail = new THREE.Color(4, 0.3, 0.4);
    const under = new THREE.Color(0.4, 1.6, 2.4);
    const lights = mergeGeometries([
      coloredBox(0.5, 0.18, 0.1, -0.7, 0.05, -2.22, head),
      coloredBox(0.5, 0.18, 0.1, 0.7, 0.05, -2.22, head),
      coloredBox(1.9, 0.14, 0.1, 0, 0.1, 2.22, tail),
      coloredBox(1.8, 0.05, 3.6, 0, -0.33, 0, under),
    ])!;

    this.bodies = new THREE.InstancedMesh(body, new THREE.MeshStandardMaterial({ color: 0x2a2d52, roughness: 0.35, metalness: 0.6 }), this.cars.length);
    this.lights = new THREE.InstancedMesh(lights, new THREE.MeshBasicMaterial({ vertexColors: true }), this.cars.length);
    for (const mesh of [this.bodies, this.lights]) {
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
  }

  update(time: number): void {
    const half = this.span / 2;
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i]!;
      const t = ((c.phase + time * c.speed) % this.span) - half;
      const along = t * c.dir;
      // Model faces -z; rotate to its travel direction.
      const yaw = c.axis === 0 ? (c.dir > 0 ? -Math.PI / 2 : Math.PI / 2) : c.dir > 0 ? Math.PI : 0;
      const bob = Math.sin(time * 1.3 + c.phase) * 0.25;
      const x = c.axis === 0 ? along : c.line + c.lane;
      const z = c.axis === 0 ? c.line + c.lane : along;
      this.m.makeRotationY(yaw).setPosition(x, c.y + bob, z);
      this.bodies.setMatrixAt(i, this.m);
      this.lights.setMatrixAt(i, this.m);
    }
    this.bodies.instanceMatrix.needsUpdate = true;
    this.lights.instanceMatrix.needsUpdate = true;
  }
}
