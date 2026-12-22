/**
 * Traffic lights and pedestrian signals for every intersection, driven by the
 * SignalNetwork. Each corner mast hangs a head over the lane it serves
 * (right-hand traffic, near side) and shows the little figures to both
 * crossings. Lamp colours are only re-uploaded when a light actually changes.
 */
import * as THREE from 'three';
import { CITY } from '../config';
import { bevel, paint, panel } from '../render/brushes';
import type { CityUniforms } from '../render/cityLight';
import { dissolve } from '../render/cutaway';
import { createPaintedMaterial } from '../render/paintedMaterial';
import { pictureTexture } from '../render/pictureTexture';
import { Modeller, type Model } from '../render/Modeller';
import { darker, lighter, Picture } from '../render/picture';
import { INK, solid } from '../render/stamps';
import { LANE_OFFSET } from '../sim/roadTraffic';
import type { Axis, SignalNetwork } from '../sim/signals';
import { SIDEWALK_HEIGHT, SIGNAL_INSET } from './cityLayout';

/** Lens colours, lit and not. */
export const LENS = {
  red: [new THREE.Color(2.4, 0.1, 0.12), new THREE.Color(0.09, 0.014, 0.024)],
  yellow: [new THREE.Color(2.4, 1.4, 0.12), new THREE.Color(0.085, 0.052, 0.012)],
  green: [new THREE.Color(0.1, 2.2, 1.2), new THREE.Color(0.012, 0.07, 0.05)],
} as const;
const LENSES = ['red', 'yellow', 'green'] as const;

/** Corner (sx, sz) → the travel direction whose near-side signal it holds, and mast rotation. */
const CORNERS: { sx: number; sz: number; axis: Axis; rot: number }[] = [
  { sx: -1, sz: 1, axis: 'x', rot: 0 }, // serves +x travel
  { sx: 1, sz: -1, axis: 'x', rot: Math.PI }, // serves -x travel
  { sx: -1, sz: -1, axis: 'z', rot: -Math.PI / 2 }, // serves +z travel
  { sx: 1, sz: 1, axis: 'z', rot: Math.PI / 2 }, // serves -z travel
];

/** Heights above the road: the mast, the middle of the traffic light, and the two figures (stop above walk). */
export const SIGNAL_Y = { mast: 5.4, head: 4.5, stop: 2.86, walk: 2.46 } as const;
/** Half the depth of the traffic light and of the pedestrian signal. */
export const SIGNAL_DEEP = { head: 0.17, figures: 0.19 } as const;

const STAND = [
  '..##..',
  '..##..',
  '.####.',
  '.####.',
  '.####.',
  '..##..',
  '..##..',
  '..##..',
];
const WALK = [
  '..##..',
  '..##..',
  '.###..',
  '######',
  '..##..',
  '.####.',
  '##..#.',
  '#...##',
];

/** What the lamps shine through, in white: a round lens, somebody standing, somebody walking. 8 texels each. */
export function lampPicture(): Picture {
  const p = new Picture(24, 8);
  p.rect(0, 0, 24, 8, 0x0a0a0c);
  p.disc(3.5, 3.5, 4, 0xe6e6e6);
  p.rect(2, 4, 2, 2, 0xffffff);
  p.sprite(9, 0, STAND, solid(0xffffff));
  p.sprite(17, 0, WALK, solid(0xffffff));
  return p;
}

/** A lamp facing −x that shows one of the three pictures. */
function lampGeometry(size: number, which: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(size, size).rotateY(-Math.PI / 2);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setX(i, (which + uv.getX(i)) / 3);
  return g;
}

/** Local frame: the mast at the origin, its arm along −z, the light facing −x, toward oncoming cars. */
export function mastModel(reach: number): Model {
  const m = new Modeller();
  const STEEL = 0x4a5288;
  const CASE = 0x262b4c;
  const SHELL = 0x3d4675;
  const wrap = paint(0.8, SIGNAL_Y.mast, (p, w, h) => {
    p.rect(0, 0, w, h, STEEL);
    p.rect(0, 0, w, 2, darker(STEEL, 0.5));
    for (let j = 0; j < 8; j++) for (let i = 0; i < w; i++) p.px(i, 4 + j, (i + j) % 8 < 4 ? 0xf8c63a : INK, (i + j) % 8 < 4 ? 0.2 : 0);
    p.rect(0, 13, w, 1, lighter(STEEL, 0.35));
    for (let y = 30; y < h; y += 20) p.rect(0, y, w, 1, darker(STEEL, 0.35));
  });
  m.lathe([[0.18, 0], [0.17, 0.14], [0.12, 0.2], [0.11, 0.86], [0.08, 0.92], [0.07, SIGNAL_Y.mast]], 0, 0, wrap, darker(STEEL, 0.4), 6);
  m.limb([0, SIGNAL_Y.mast - 0.5, 0], [0, SIGNAL_Y.mast - 0.1, -0.9], 0.06, 0.05, STEEL, 5);
  m.limb([0, SIGNAL_Y.mast - 0.1, -0.9], [0, SIGNAL_Y.mast - 0.04, -reach - 0.1], 0.05, 0.045, STEEL, 5);

  // The traffic light: a hood over every lens, and a board behind it with a reflective edge.
  m.place(0, -reach, 0, () => {
    const back = paint(0.62, 1.4, (p, w, h) => {
      p.rect(0, 0, w, h, 0xf2ead0, 0.22);
      p.rect(1, 1, w - 2, h - 2, INK);
    });
    // From behind you see three doors for changing the lamps, and one stray light that says it has power.
    const rear = paint(0.4, 1.18, (p, w, h) => {
      p.rect(0, 0, w, h, darker(SHELL, 0.5));
      for (const y of [0, 6, 12]) bevel(p, 0, y, w, 6, SHELL), p.rect(1, y + 2, 1, 2, darker(SHELL, 0.6));
      p.rect(3, 8, 2, 2, 0xf8c63a, 0.3), p.px(w - 2, h - 2, 0x42e8e0, 1.4);
    });
    m.box(0.06, 1.4, 0.62, 0.12, SIGNAL_Y.head - 0.7, 0, { left: back, all: darker(SHELL, 0.35) });
    m.box(0.06, 1.18, 0.4, 0.18, SIGNAL_Y.head - 0.59, 0, { right: rear, all: SHELL });
    m.box(SIGNAL_DEEP.head * 2 - 0.02, 1.16, 0.36, -0.01, SIGNAL_Y.head - 0.58, 0, { all: CASE, top: lighter(CASE, 0.25) });
    for (const y of [0.36, 0, -0.36]) m.box(0.16, 0.04, 0.32, -SIGNAL_DEEP.head - 0.08, SIGNAL_Y.head + y + 0.14, 0, { all: CASE, top: lighter(CASE, 0.35) });
  });

  // The figures for pedestrians, and the button that may or may not be connected to anything.
  m.box(SIGNAL_DEEP.figures * 2, 0.92, SIGNAL_DEEP.figures * 2, 0, SIGNAL_Y.walk - 0.26, 0, { all: panel(SIGNAL_DEEP.figures * 2, 0.92, CASE), top: lighter(CASE, 0.25) });
  const button = paint(0.24, 0.34, (p, w, h) => {
    bevel(p, 0, 0, w, h, 0xf8c63a);
    p.rect(1, 1, 2, 2, 0xff5a4a, 1.2);
  });
  m.box(0.24, 0.34, 0.24, 0.02, 1.2, 0.02, { sides: button, all: 0xa8822a });
  return m.model();
}

interface Head {
  signal: number;
  axis: Axis;
}

export class SignalRenderer {
  readonly group = new THREE.Group();
  private readonly lenses: THREE.InstancedMesh;
  private readonly stand: THREE.InstancedMesh;
  private readonly walk: THREE.InstancedMesh;
  private readonly heads: Head[] = [];
  private readonly peds: Head[] = [];
  private readonly state: Int8Array;
  private readonly pedState: Int8Array;
  private time = 0;

  constructor(private readonly signals: SignalNetwork, intersections: readonly { x: number; z: number }[], tower: CityUniforms) {
    const half = CITY.roadWidth / 2 + SIGNAL_INSET;
    const reach = half - LANE_OFFSET; // mast arm length to sit over the lane centre
    const n = intersections.length * CORNERS.length;
    const mast = mastModel(reach);
    const masts = new THREE.InstancedMesh(mast.geometry, createPaintedMaterial(tower, mast.skin, { cut: 'prop' }), n);
    const lamp = new THREE.MeshBasicMaterial({ map: pictureTexture(lampPicture()) });
    dissolve(lamp, 'prop');
    this.lenses = new THREE.InstancedMesh(lampGeometry(0.3, 0), lamp, n * 3);
    this.stand = new THREE.InstancedMesh(lampGeometry(0.36, 1), lamp, n * 2);
    this.walk = new THREE.InstancedMesh(lampGeometry(0.36, 2), lamp, n * 2);

    const o = new THREE.Object3D();
    const put = (mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, turn: number): void => {
      o.position.set(x, y, z);
      o.rotation.set(0, turn, 0);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    };
    intersections.forEach((c, signal) => {
      for (const k of CORNERS) {
        const x = c.x + k.sx * half;
        const z = c.z + k.sz * half;
        put(masts, this.heads.length, x, SIDEWALK_HEIGHT, z, k.rot);
        LENSES.forEach((_, i) => {
          const at = new THREE.Vector3(-SIGNAL_DEEP.head - 0.01, SIDEWALK_HEIGHT + SIGNAL_Y.head + 0.36 - i * 0.36, -reach).applyAxisAngle(THREE.Object3D.DEFAULT_UP, k.rot);
          put(this.lenses, this.heads.length * 3 + i, x + at.x, at.y, z + at.z, k.rot);
        });
        this.heads.push({ signal, axis: k.axis });
        // The figures look across the street this corner's crossings lead over.
        for (const axis of ['x', 'z'] as const) {
          const nx = axis === 'x' ? -k.sx : 0;
          const nz = axis === 'z' ? -k.sz : 0;
          const d = SIGNAL_DEEP.figures + 0.01;
          const turn = Math.atan2(nz, -nx);
          put(this.stand, this.peds.length, x + nx * d, SIDEWALK_HEIGHT + SIGNAL_Y.stop, z + nz * d, turn);
          put(this.walk, this.peds.length, x + nx * d, SIDEWALK_HEIGHT + SIGNAL_Y.walk, z + nz * d, turn);
          this.peds.push({ signal, axis });
        }
      }
    });
    this.state = new Int8Array(this.heads.length).fill(-1);
    this.pedState = new Int8Array(this.peds.length).fill(-1);
    for (const m of [masts, this.lenses, this.stand, this.walk]) {
      m.matrixAutoUpdate = false;
      m.computeBoundingSphere();
      this.group.add(m);
    }
    this.update(0);
    for (const m of [this.lenses, this.stand, this.walk]) m.instanceColor!.setUsage(THREE.DynamicDrawUsage);
  }

  update(dt: number): void {
    this.time += dt;
    let dirty = false;
    this.heads.forEach((h, i) => {
      const s = LENSES.indexOf(this.signals.light(h.signal, h.axis));
      if (s === this.state[i]) return;
      this.state[i] = s;
      LENSES.forEach((lens, k) => this.lenses.setColorAt(i * 3 + k, LENS[lens][s === k ? 0 : 1]));
      dirty = true;
    });
    if (dirty) this.lenses.instanceColor!.needsUpdate = true;

    let pedDirty = false;
    const blink = Math.floor(this.time * 2.5) % 2;
    this.peds.forEach((p, i) => {
      const w = this.signals.walk(p.signal, p.axis);
      // 0 walk, 1 stop, 2 the figure blinks: hurry up.
      const s = w === 'walk' ? 0 : w === 'stop' ? 1 : blink ? 1 : 2;
      if (s === this.pedState[i]) return;
      this.pedState[i] = s;
      this.walk.setColorAt(i, LENS.green[s === 0 ? 0 : 1]);
      this.stand.setColorAt(i, LENS.red[s === 1 ? 0 : 1]);
      pedDirty = true;
    });
    if (pedDirty) this.walk.instanceColor!.needsUpdate = this.stand.instanceColor!.needsUpdate = true;
  }
}
