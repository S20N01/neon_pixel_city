/**
 * Draws RoadTraffic's cars. Six instanced meshes share one instance-matrix
 * buffer, so moving 100+ cars is a single upload per frame. Brake lights
 * flare when a car decelerates or stands at a red light.
 */
import * as THREE from 'three';
import { NEON, NEON_KEYS } from '../config';
import type { RoadTraffic } from '../sim/roadTraffic';
import { coloredBox, merge } from '../render/geometry';
import { glowTexture } from '../render/textures';

const PAINT = [0xd9d4e6, 0x2c3158, 0xb8483e, 0x2f6f86, 0xe6b23a, 0x5d3c80, 0x1d1d2a, 0x8792a6];
const BASE_LEN = 4.4;
const TAIL = new THREE.Color(1.2, 0.08, 0.12);
const BRAKE = new THREE.Color(5, 0.25, 0.35);

export class CarRenderer {
  readonly group = new THREE.Group();
  private readonly matrices: THREE.InstancedBufferAttribute;
  private readonly tails: THREE.InstancedMesh;
  private readonly prevV: Float32Array;
  private readonly braking: Uint8Array;
  private readonly m = new THREE.Matrix4();
  private readonly s = new THREE.Vector3();

  constructor(private readonly traffic: RoadTraffic) {
    const n = traffic.cars.length;
    this.prevV = new Float32Array(n);
    this.braking = new Uint8Array(n).fill(2);
    this.matrices = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16).setUsage(THREE.DynamicDrawUsage);

    // Model faces -z. Body + roof are white so the instance colour paints them; tyres/trim stay dark.
    const tyre = 0x0b0b12;
    const parts = [
      coloredBox(1.84, 0.6, 4.4, 0, 0.62, 0, 0xffffff),
      coloredBox(1.6, 0.07, 2.1, 0, 1.47, 0.3, 0xffffff),
      coloredBox(1.88, 0.1, 4.46, 0, 0.36, 0, 0x2a2a36),
    ];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(coloredBox(0.3, 0.56, 0.72, sx * 0.8, 0.28, sz * 1.38, tyre));
    const body = this.mesh(merge(parts), new THREE.MeshLambertMaterial({ vertexColors: true }));
    traffic.cars.forEach((c, i) => body.setColorAt(i, new THREE.Color(PAINT[c.paint % PAINT.length]!)));

    this.mesh(
      new THREE.BoxGeometry(1.62, 0.52, 2.0).translate(0, 1.18, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x10142a, roughness: 0.15, metalness: 0.8, emissive: 0x1a1030 }),
    );
    this.mesh(
      merge([coloredBox(0.42, 0.13, 0.06, -0.62, 0.8, -2.22, 0xffffff), coloredBox(0.42, 0.13, 0.06, 0.62, 0.8, -2.22, 0xffffff)]),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.8, 3.2) }),
    );
    // Full-width cyberpunk light bar at the rear.
    this.tails = this.mesh(new THREE.BoxGeometry(1.7, 0.09, 0.06).translate(0, 0.82, 2.22), new THREE.MeshBasicMaterial());
    const glow = glowTexture();
    const beams = this.mesh(
      new THREE.PlaneGeometry(3.4, 11).rotateX(-Math.PI / 2).translate(0, 0.04, -2.2 - 5),
      new THREE.MeshBasicMaterial({ map: glow, color: new THREE.Color(0.32, 0.29, 0.24), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    const under = this.mesh(
      new THREE.PlaneGeometry(2.8, 5.6).rotateX(-Math.PI / 2).translate(0, 0.05, 0),
      new THREE.MeshBasicMaterial({ map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    traffic.cars.forEach((c, i) => {
      // Roughly a third of the cars have a neon underglow.
      const key = NEON_KEYS[(c.paint * 3 + i) % NEON_KEYS.length]!;
      under.setColorAt(i, (i * 7) % 3 === 0 ? new THREE.Color(NEON[key]).multiplyScalar(0.6) : new THREE.Color(0));
    });
    beams.renderOrder = under.renderOrder = 2;
  }

  private mesh(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, material, this.traffic.cars.length);
    mesh.instanceMatrix = this.matrices;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return mesh;
  }

  update(dt: number): void {
    const cars = this.traffic.cars;
    const arr = this.matrices.array as Float32Array;
    let tailsDirty = false;
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i]!;
      const p = this.traffic.pose(car);
      this.m.makeRotationY(p.yaw).scale(this.s.set(1, 1, car.len / BASE_LEN)).setPosition(p.x, 0, p.z);
      this.m.toArray(arr, i * 16);
      const decel = (this.prevV[i]! - car.v) / Math.max(dt, 1e-4);
      this.prevV[i] = car.v;
      const brake = decel > 0.8 || car.v < 0.4 ? 1 : 0;
      if (brake !== this.braking[i]) {
        this.braking[i] = brake;
        this.tails.setColorAt(i, brake ? BRAKE : TAIL);
        tailsDirty = true;
      }
    }
    this.matrices.needsUpdate = true;
    if (tailsDirty && this.tails.instanceColor) this.tails.instanceColor.needsUpdate = true;
  }
}
