/**
 * Traffic-light masts and pedestrian signals for every intersection, driven
 * by the SignalNetwork. Each corner mast hangs a head over the lane it serves
 * (right-hand traffic, near side). Lamp colours are only re-uploaded when a
 * light actually changes.
 */
import * as THREE from 'three';
import { CITY } from '../config';
import type { Axis, SignalNetwork } from '../sim/signals';
import { coloredBox, merge } from '../render/geometry';
import { dissolve } from '../render/materials';
import { LANE_OFFSET } from '../sim/roadTraffic';
import { SIGNAL_INSET } from './cityLayout';

const OFF = { red: new THREE.Color(0.14, 0.02, 0.03), yellow: new THREE.Color(0.14, 0.09, 0.02), green: new THREE.Color(0.02, 0.12, 0.08) };
const ON = { red: new THREE.Color(5, 0.35, 0.35), yellow: new THREE.Color(5, 3.2, 0.5), green: new THREE.Color(0.4, 5, 2.6) };
const WALK = new THREE.Color(2.6, 3.6, 4.2);
const STOP = new THREE.Color(4.5, 1.2, 0.3);
const DARK = new THREE.Color(0.1, 0.05, 0.03);

/** Corner (sx, sz) → the travel direction whose near-side signal it holds, and mast rotation. */
const CORNERS: { sx: number; sz: number; axis: Axis; rot: number }[] = [
  { sx: -1, sz: 1, axis: 'x', rot: 0 }, // serves +x travel
  { sx: 1, sz: -1, axis: 'x', rot: Math.PI }, // serves -x travel
  { sx: -1, sz: -1, axis: 'z', rot: -Math.PI / 2 }, // serves +z travel
  { sx: 1, sz: 1, axis: 'z', rot: Math.PI / 2 }, // serves -z travel
];

interface Head {
  signal: number;
  axis: Axis;
}

export class SignalRenderer {
  readonly group = new THREE.Group();
  private readonly bulbs: THREE.InstancedMesh;
  private readonly walkLamps: THREE.InstancedMesh;
  private readonly heads: Head[] = [];
  private readonly peds: Head[] = [];
  private readonly state: Int8Array;
  private readonly pedState: Int8Array;
  private time = 0;

  constructor(private readonly signals: SignalNetwork, intersections: readonly { x: number; z: number }[]) {
    const half = CITY.roadWidth / 2 + SIGNAL_INSET;
    const reach = half - LANE_OFFSET; // mast arm length to sit over the lane centre
    // Local frame: mast at origin, arm along -z, head faces -x (toward oncoming cars).
    const metal = 0x2a2c44;
    const mastGeo = merge([
      coloredBox(0.16, 5.3, 0.16, 0, 2.65, 0, metal),
      coloredBox(0.12, 0.12, reach + 0.3, 0, 5.15, -reach / 2, metal),
      coloredBox(0.36, 1.15, 0.36, 0, 4.45, -reach, 0x181a2c),
      coloredBox(0.06, 1.3, 0.5, 0.2, 4.45, -reach, 0x101220), // backplate
      coloredBox(0.3, 0.5, 0.3, 0, 2.55, 0, 0x181a2c), // pedestrian signal housing
    ]);
    const metalMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const bulbMat = new THREE.MeshBasicMaterial();
    dissolve(metalMat);
    dissolve(bulbMat);
    const masts = new THREE.InstancedMesh(mastGeo, metalMat, intersections.length * 4);
    const bulbGeo = new THREE.BoxGeometry(0.06, 0.24, 0.24);
    this.bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, intersections.length * 12);
    this.walkLamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.32, 0.26), bulbMat, intersections.length * 8);

    const o = new THREE.Object3D();
    let mi = 0;
    let bi = 0;
    let wi = 0;
    intersections.forEach((c, signal) => {
      for (const k of CORNERS) {
        const x = c.x + k.sx * half;
        const z = c.z + k.sz * half;
        o.position.set(x, 0, z);
        o.rotation.set(0, k.rot, 0);
        o.updateMatrix();
        masts.setMatrixAt(mi++, o.matrix);
        // Three lamps on the head's face: red, yellow, green from the top.
        for (let lamp = 0; lamp < 3; lamp++) {
          const local = new THREE.Vector3(-0.2, 4.82 - lamp * 0.36, -reach).applyAxisAngle(THREE.Object3D.DEFAULT_UP, k.rot);
          o.position.set(x + local.x, local.y, z + local.z);
          o.updateMatrix();
          this.bulbs.setMatrixAt(bi++, o.matrix);
        }
        this.heads.push({ signal, axis: k.axis });
        // Pedestrian lamps face the opposite kerb of each crossing from this corner.
        for (const axis of ['x', 'z'] as const) {
          const nx = axis === 'x' ? -k.sx : 0;
          const nz = axis === 'z' ? -k.sz : 0;
          o.position.set(x + nx * 0.17, 2.55, z + nz * 0.17);
          o.rotation.set(0, Math.atan2(nz, nx) * -1, 0);
          o.updateMatrix();
          this.walkLamps.setMatrixAt(wi++, o.matrix);
          this.peds.push({ signal, axis });
        }
      }
    });
    this.state = new Int8Array(this.heads.length).fill(-1);
    this.pedState = new Int8Array(this.peds.length).fill(-1);
    for (const m of [masts, this.bulbs, this.walkLamps]) {
      m.matrixAutoUpdate = false;
      m.computeBoundingSphere();
      this.group.add(m);
    }
    this.update(0);
  }

  update(dt: number): void {
    this.time += dt;
    let dirty = false;
    this.heads.forEach((h, i) => {
      const light = this.signals.light(h.signal, h.axis);
      const s = light === 'red' ? 0 : light === 'yellow' ? 1 : 2;
      if (s === this.state[i]) return;
      this.state[i] = s;
      this.bulbs.setColorAt(i * 3, s === 0 ? ON.red : OFF.red);
      this.bulbs.setColorAt(i * 3 + 1, s === 1 ? ON.yellow : OFF.yellow);
      this.bulbs.setColorAt(i * 3 + 2, s === 2 ? ON.green : OFF.green);
      dirty = true;
    });
    if (dirty) this.bulbs.instanceColor!.needsUpdate = true;

    let pedDirty = false;
    const blink = Math.floor(this.time * 2.5) % 2;
    this.peds.forEach((p, i) => {
      const w = this.signals.walk(p.signal, p.axis);
      const s = w === 'walk' ? 0 : w === 'stop' ? 1 : blink ? 1 : 2;
      if (s === this.pedState[i]) return;
      this.pedState[i] = s;
      this.walkLamps.setColorAt(i, s === 0 ? WALK : s === 1 ? STOP : DARK);
      pedDirty = true;
    });
    if (pedDirty) this.walkLamps.instanceColor!.needsUpdate = true;
  }
}
