/**
 * Draws RoadTraffic's cars: one instanced mesh per kind of car (see
 * carModels.ts), plus the light and shadow they throw on the road. Brake lights flare
 * when a car slows down or stands at a red light, and the wheels turn.
 */
import * as THREE from 'three';
import { NEON, NEON_KEYS } from '../config';
import type { CityUniforms } from '../render/cityLight';
import { createPaintedMaterial } from '../render/paintedMaterial';
import { createLightPoolMaterial, createShadowMaterial } from '../render/wetGround';
import type { Car, RoadTraffic } from '../sim/roadTraffic';
import { buildCarModel, type CarKind } from './carModels';

/** By a car's `paint`. */
export const PAINT = [0xe4e0f0, 0x3a4274, 0xc84a3e, 0x2f7f96, 0xf2b92e, 0x6f48a0, 0x2a2a3a, 0x8f9ab0];
/** Vans come in white, taxis in yellow, and anything long is a truck. */
const kindOf = (car: Car): CarKind => (car.len > 5 ? 'truck' : car.paint === 0 ? 'van' : car.paint === 4 ? 'taxi' : 'sedan');

interface Fleet {
  /** Indices into traffic.cars. */
  cars: number[];
  mesh: THREE.InstancedMesh;
  /** Per car: metres driven, brakes on. */
  drive: THREE.InstancedBufferAttribute;
}

export class CarRenderer {
  readonly group = new THREE.Group();
  private readonly fleets: Fleet[] = [];
  /** Shared by the beams and the underglow, which every car has. */
  private readonly matrices: THREE.InstancedBufferAttribute;
  private readonly prevV: Float32Array;
  private readonly m = new THREE.Matrix4();

  constructor(private readonly traffic: RoadTraffic, tower: CityUniforms) {
    const n = traffic.cars.length;
    this.prevV = new Float32Array(n);
    this.matrices = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16).setUsage(THREE.DynamicDrawUsage);

    const shade = createShadowMaterial();
    for (const kind of ['sedan', 'taxi', 'van', 'truck'] as const) {
      const cars = traffic.cars.flatMap((c, i) => (kindOf(c) === kind ? [i] : []));
      if (!cars.length) continue;
      const { geometry, length, skin } = buildCarModel(kind);
      const drive = new THREE.InstancedBufferAttribute(new Float32Array(cars.length * 2), 2).setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('aDrive', drive);
      const mesh = new THREE.InstancedMesh(geometry, createPaintedMaterial(tower, skin, { car: true }), cars.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      cars.forEach((car, k) => mesh.setColorAt(k, new THREE.Color(PAINT[traffic.cars[car]!.paint % PAINT.length]!)));
      this.fleets.push({ cars, mesh, drive });
      const shadow = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.5, length + 0.5).rotateX(-Math.PI / 2).translate(0, 0.03, 0), shade, cars.length);
      shadow.instanceMatrix = mesh.instanceMatrix;
      shadow.frustumCulled = false;
      shadow.renderOrder = 1;
      this.group.add(mesh, shadow);
    }

    this.light(new THREE.PlaneGeometry(3.6, 10).rotateX(-Math.PI / 2).translate(0, 0.04, -2.1 - 5), createLightPoolMaterial(new THREE.Color(0.42, 0.37, 0.28), true));
    const under = this.light(new THREE.PlaneGeometry(3.2, 6).rotateX(-Math.PI / 2).translate(0, 0.05, 0), createLightPoolMaterial(new THREE.Color(1, 1, 1)));
    traffic.cars.forEach((c, i) => {
      // Roughly a third of the sedans have a neon underglow.
      const key = NEON_KEYS[(c.paint * 3 + i) % NEON_KEYS.length]!;
      under.setColorAt(i, kindOf(c) === 'sedan' && i % 3 === 0 ? new THREE.Color(NEON[key]).multiplyScalar(0.6) : new THREE.Color(0));
    });
  }

  /** Light on the road, one quad per car. */
  private light(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, material, this.traffic.cars.length);
    mesh.instanceMatrix = this.matrices;
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    this.group.add(mesh);
    return mesh;
  }

  update(dt: number): void {
    const { cars } = this.traffic;
    const all = this.matrices.array as Float32Array;
    for (const { cars: members, mesh, drive } of this.fleets) {
      const own = mesh.instanceMatrix.array as Float32Array;
      members.forEach((i, k) => {
        const car = cars[i]!;
        const p = this.traffic.pose(car);
        this.m.makeRotationY(p.yaw).setPosition(p.x, 0, p.z);
        this.m.toArray(own, k * 16);
        this.m.toArray(all, i * 16);
        const slowing = (this.prevV[i]! - car.v) / Math.max(dt, 1e-4) > 0.8;
        this.prevV[i] = car.v;
        drive.setXY(k, car.u, slowing || car.v < 0.4 ? 1 : 0);
      });
      mesh.instanceMatrix.needsUpdate = drive.needsUpdate = true;
    }
    this.matrices.needsUpdate = true;
  }
}
