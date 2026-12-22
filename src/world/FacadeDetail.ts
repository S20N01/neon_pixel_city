/**
 * Modelled facade and rooftop details: window sills and planters, AC units,
 * balconies (some with neon rails), striped shop awnings, fire escapes, drain
 * pipes, ledges, cornices and parapets, and rooftop gear (stair huts, water
 * tanks, condensers, antennas, dishes).
 *
 * Every kind is one vertex-coloured InstancedMesh, so the whole lot costs a
 * couple of dozen draw calls, and the meshes are kept lean (faces that sit
 * against a wall or a roof are dropped, flat decals instead of boxes) because
 * there are thousands of them. Placement comes from the pure facadeLayout.
 *
 * Local frame of every detail: the wall is the plane z = 0, +z points out of
 * the building, +x runs along the face, y = 0 is the anchor height.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NEON } from '../config';
import { instanced } from '../render/geometry';
import type { CityUniforms } from '../render/cityLight';
import { createDetailMaterial } from '../render/detailMaterial';
import type { FacadeDetail, Placement } from './facadeLayout';

/** How a part follows the instance's x scale (see createDetailMaterial). */
type Fit = 'stretch' | -1 | 0 | 1;
/** Box faces to leave out (they touch a wall or a roof, so they are never seen). */
type Side = 'px' | 'nx' | 'py' | 'ny' | 'pz' | 'nz';

interface PartOptions {
  /** 0..1: how much the instance colour tints this part. */
  tint?: number;
  /** Emissive strength. */
  glow?: number;
  fit?: Fit;
  skip?: Side[];
}

type Paint = number | ((cx: number, cy: number, cz: number) => number);

const SIDES: Record<Side, [number, number, number]> = {
  px: [1, 0, 0],
  nx: [-1, 0, 0],
  py: [0, 1, 0],
  ny: [0, -1, 0],
  pz: [0, 0, 1],
  nz: [0, 0, -1],
};

/** Removes the triangles of an indexed geometry that face one of `sides`. */
function dropSides(g: THREE.BufferGeometry, sides: Side[]): void {
  const index = g.index;
  if (!index) throw new Error('FacadeDetail: dropSides needs an indexed geometry');
  const normal = g.getAttribute('normal');
  const kept: number[] = [];
  for (let t = 0; t < index.count; t += 3) {
    const a = index.getX(t);
    const facing = sides.some(s => {
      const [x, y, z] = SIDES[s];
      return normal.getX(a) * x + normal.getY(a) * y + normal.getZ(a) * z > 0.99;
    });
    if (!facing) kept.push(a, index.getX(t + 1), index.getX(t + 2));
  }
  g.setIndex(kept);
}

/**
 * A coloured part ready to merge: indexed, no UVs, detail attributes set.
 * `paint` is one colour, or a function of each triangle's centroid so
 * stripes and slats can be painted by position.
 */
function part(geo: THREE.BufferGeometry, paint: Paint, o: PartOptions = {}): THREE.BufferGeometry {
  let g = geo;
  if (o.skip?.length) dropSides(g, o.skip);
  if (typeof paint !== 'number' && g.index) {
    g = geo.toNonIndexed();
    geo.dispose();
  }
  g.deleteAttribute('uv');
  const pos = g.getAttribute('position');
  const n = pos.count;
  const col = new Float32Array(n * 3);
  const c = new THREE.Color();
  if (typeof paint === 'number') {
    c.set(paint);
    for (let v = 0; v < n; v++) c.toArray(col, v * 3);
  } else {
    for (let t = 0; t < n; t += 3) {
      const cx = (pos.getX(t) + pos.getX(t + 1) + pos.getX(t + 2)) / 3;
      const cy = (pos.getY(t) + pos.getY(t + 1) + pos.getY(t + 2)) / 3;
      const cz = (pos.getZ(t) + pos.getZ(t + 1) + pos.getZ(t + 2)) / 3;
      c.set(paint(cx, cy, cz));
      for (let k = 0; k < 3; k++) c.toArray(col, (t + k) * 3);
    }
  }
  if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const fit = o.fit ?? 'stretch';
  const fill = (v: number): THREE.BufferAttribute => new THREE.BufferAttribute(new Float32Array(n).fill(v), 1);
  g.setAttribute('aTint', fill(o.tint ?? 0));
  g.setAttribute('aGlow', fill(o.glow ?? 0));
  g.setAttribute('aStretch', fill(fit === 'stretch' ? 1 : 0));
  g.setAttribute('aAnchor', fill(fit === 'stretch' ? 0 : fit));
  g.setAttribute('aRim', fill(0));
  return g;
}

/**
 * Box of size (w, h, d) centred at (x, y, z). Parts anchored to an end
 * (fit ±1) are authored around x = ±0.5, the end of the unit-wide frame.
 */
const box = (w: number, h: number, d: number, x: number, y: number, z: number, segs: [number, number, number] = [1, 1, 1]): THREE.BufferGeometry =>
  new THREE.BoxGeometry(w, h, d, ...segs).translate(x, y, z);

/** Flat w×h rectangle facing +z (a decal on the front of a part), centred at (x, y, z). */
const quad = (w: number, h: number, x: number, y: number, z: number, segsX = 1): THREE.BufferGeometry =>
  new THREE.PlaneGeometry(w, h, segsX, 1).translate(x, y, z);

/** Flat w×d rectangle facing up, centred at (x, y, z). */
const lid = (w: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry =>
  new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z);

function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts);
  parts.forEach(p => p.dispose());
  if (!g) throw new Error('FacadeDetail: incompatible parts');
  return g;
}

const WHITE = 0xffffff;
const IRON = 0x2c2a3e;
const IRON_LIT = 0x4a4864;
const DARK = 0x1c1b28;
const METAL = 0x55537a;

// ── Geometry, one per detail kind ────────────────────────────────────────

/** How far a ledge's top and underside reach in from its edge: to just behind the wall it runs around. */
const LEDGE_RIM = 0.22;

/**
 * A ledge running around a whole tower (fascias, belt courses, cornices),
 * standing on y = 0 and tinted entirely by the instance colour. It is hollow:
 * the street camera often stands inside a building, where a solid box would
 * lie across the view like a floor.
 */
function ledgeGeometry(): THREE.BufferGeometry {
  const strip = (y: number, up: 1 | -1): THREE.BufferGeometry => {
    // A square ring without any width; the shader pulls its inner corners in by `aRim`.
    const r = Math.SQRT1_2;
    const g = part(new THREE.RingGeometry(r, r, 4, 1, Math.PI / 4).rotateX((-up * Math.PI) / 2).translate(0, y, 0), WHITE, { tint: 1 });
    const rim = g.getAttribute('aRim');
    for (let v = 0; v < rim.count / 2; v++) rim.setX(v, LEDGE_RIM);
    return g;
  };
  return merged([part(box(1, 1, 1, 0, 0.5, 0), WHITE, { tint: 1, skip: ['py', 'ny'] }), strip(1, 1), strip(0, -1)]);
}

/** Unit box standing on the roof (parapet walls). */
function parapetGeometry(): THREE.BufferGeometry {
  return merged([part(box(1, 1, 1, 0, 0.5, 0), (_x, y) => (y > 0.99 ? 0xffffff : 0xd0d0d0), { tint: 1, skip: ['ny'] })]);
}

/** Window sill (top at y = 0), stretched to the window width. */
function sillGeometry(): THREE.BufferGeometry {
  return merged([part(box(1, 0.07, 0.16, 0, -0.035, 0.08), WHITE, { tint: 1, skip: ['nz'] })]);
}

/** Flower box on a sill, with a couple of glowing blossoms. */
function planterGeometry(): THREE.BufferGeometry {
  return merged([
    part(box(0.6, 0.16, 0.2, 0, 0.08, 0.1), 0x5a3a2c, { fit: 0, skip: ['nz', 'ny'] }),
    part(box(0.26, 0.18, 0.16, -0.14, 0.24, 0.1), 0x2f8a5a, { fit: 0, skip: ['nz', 'ny'] }),
    part(box(0.24, 0.22, 0.17, 0.13, 0.26, 0.1), 0x3aa86a, { fit: 0, skip: ['nz', 'ny'] }),
    part(quad(0.07, 0.07, 0.07, 0.3, 0.19), NEON.magenta, { fit: 0, glow: 1.2 }),
    part(quad(0.06, 0.06, -0.17, 0.27, 0.185), NEON.yellow, { fit: 0, glow: 1.0 }),
  ]);
}

/** Window AC unit: light casing, dark fan, status LED; y = 0 is its underside. */
function acGeometry(): THREE.BufferGeometry {
  const front = 0.43;
  return merged([
    part(box(0.78, 0.5, 0.42, 0, 0.25, 0.22), WHITE, { tint: 1, fit: 0, skip: ['nz'] }),
    part(quad(0.32, 0.32, -0.15, 0.25, front + 0.004), 0x30323e, { fit: 0 }),
    part(quad(0.09, 0.09, -0.15, 0.25, front + 0.008), 0x8a8c9c, { fit: 0 }),
    part(quad(0.2, 0.04, 0.2, 0.32, front + 0.004), 0x6a6c7c, { fit: 0 }),
    part(quad(0.2, 0.04, 0.2, 0.22, front + 0.004), 0x6a6c7c, { fit: 0 }),
    part(quad(0.035, 0.035, 0.3, 0.42, front + 0.004), NEON.green, { fit: 0, glow: 2.5 }),
  ]);
}

/** Balcony in the wall's colour: slab, solid front, light rail; y = 0 is the storey floor. */
function balconyGeometry(): THREE.BufferGeometry {
  const slab = (_x: number, y: number, z: number): number => (y < -0.055 ? 0x8a8a8a : z > 0.94 ? 0xd8d8d8 : 0xffffff);
  return merged([
    part(box(1, 0.12, 0.95, 0, 0, 0.475), slab, { tint: 1, skip: ['nz'] }),
    part(box(1, 0.9, 0.06, 0, 0.51, 0.92), 0xe8e8e8, { tint: 1, skip: ['nz'] }),
    part(box(1, 0.05, 0.09, 0, 0.98, 0.92), 0xb8b6d0, { skip: ['nz'] }),
    ...[-1, 1].map(s => part(box(0.06, 0.9, 0.89, s * 0.47, 0.51, 0.445), 0xd0d0d0, { tint: 1, fit: s as Fit, skip: ['nz'] })),
  ]);
}

/** A glowing strip (tinted and lit by the instance colour). */
function neonStripGeometry(): THREE.BufferGeometry {
  return merged([part(box(1, 0.045, 0.045, 0, 0, 0), WHITE, { tint: 1, glow: 1, skip: ['nz'] })]);
}

/** Striped shop awning; y = 0 is where it meets the wall above the shop window. */
function awningGeometry(): THREE.BufferGeometry {
  const stripes = 8;
  const drop = 0.34;
  const reach = 0.9;
  const len = Math.hypot(reach, drop);
  const tilt = Math.atan2(drop, reach);
  // Fabric-coloured stripes (tinted by the instance) between off-white ones.
  const tinted = (x: number): number => Math.floor((x + 0.5) * stripes) % 2;
  const paintStripes = (g: THREE.BufferGeometry): THREE.BufferGeometry[] => {
    // Split into the two stripe sets so only the fabric ones take the instance tint.
    const src = g.toNonIndexed();
    g.dispose();
    const pos = src.getAttribute('position');
    const nrm = src.getAttribute('normal');
    const sets: [number[], number[]][] = [[[], []], [[], []]];
    for (let t = 0; t < pos.count; t += 3) {
      const cx = (pos.getX(t) + pos.getX(t + 1) + pos.getX(t + 2)) / 3;
      const set = sets[tinted(cx)]!;
      for (let k = 0; k < 3; k++) {
        set[0].push(pos.getX(t + k), pos.getY(t + k), pos.getZ(t + k));
        set[1].push(nrm.getX(t + k), nrm.getY(t + k), nrm.getZ(t + k));
      }
    }
    src.dispose();
    return sets.map(([p, n], i) => {
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      out.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
      return part(out, i ? WHITE : 0xf2ece4, { tint: i });
    });
  };
  const top = new THREE.PlaneGeometry(1, len, stripes, 1).rotateX(-Math.PI / 2).rotateX(tilt).translate(0, -drop / 2, reach / 2);
  const under = new THREE.PlaneGeometry(1, len).rotateX(Math.PI / 2).rotateX(tilt).translate(0, -drop / 2, reach / 2);
  const valance = quad(1, 0.2, 0, -drop - 0.1, reach + 0.004, stripes);
  return merged([...paintStripes(top), ...paintStripes(valance), part(under, 0x7a7a7a, { tint: 1 })]);
}

/** Fire-escape landing with railings; y = 0 is the storey floor. */
function fireDeckGeometry(): THREE.BufferGeometry {
  const slat = (_x: number, _y: number, z: number): number => (Math.floor(z / 0.2) % 2 ? IRON : 0x363450);
  return merged([
    part(box(1, 0.05, 1.0, 0, 0, 0.52, [1, 1, 5]), slat, { skip: ['nz'] }),
    part(box(1, 0.04, 0.04, 0, 0.95, 1.0), IRON_LIT),
    part(box(1, 0.03, 0.03, 0, 0.5, 1.0), IRON),
    part(quad(1, 0.1, 0, 0.08, 1.02), IRON),
    ...[-1, 0, 1].map(s => part(box(0.04, 0.95, 0.04, s * 0.48, 0.5, 1.0), IRON, { fit: s as Fit, skip: ['py', 'ny'] })),
    ...[-1, 1].flatMap(s => [
      part(box(0.04, 0.04, 1.0, s * 0.48, 0.95, 0.52), IRON_LIT, { fit: s as Fit, skip: ['nz'] }),
      part(box(0.04, 0.95, 0.04, s * 0.48, 0.5, 0.04), IRON, { fit: s as Fit, skip: ['py', 'ny', 'nz'] }),
    ]),
    // Diagonal brackets into the wall, under each end.
    ...[-1, 1].map(s => part(box(0.04, 0.04, 0.95, 0, 0, 0).rotateX(0.6).translate(s * 0.2, -0.27, 0.45), IRON, { fit: s as Fit })),
  ]);
}

/**
 * One stair flight from a landing up to the next. `dir` +1 rises toward +x
 * from the left end, −1 toward −x from the right end.
 */
function fireStairGeometry(dir: 1 | -1): THREE.BufferGeometry {
  const run = 2.5;
  const rise = 3.2;
  const len = Math.hypot(run, rise);
  const angle = Math.atan2(rise, run) * dir;
  const anchor = (dir === 1 ? -1 : 1) as Fit;
  // The flight starts 0.4 m in from the anchored end and runs along the face.
  const startX = -dir * 0.5 + dir * 0.4;
  const midX = startX + (dir * run) / 2;
  const parts: THREE.BufferGeometry[] = [];
  for (const z of [0.38, 0.88]) parts.push(part(box(len, 0.08, 0.04, 0, 0, 0).rotateZ(angle).translate(midX, rise / 2, z), IRON, { fit: anchor }));
  parts.push(part(box(len, 0.035, 0.035, 0, 0, 0).rotateZ(angle).translate(midX, rise / 2 + 0.9, 0.9), IRON_LIT, { fit: anchor }));
  const steps = 10;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    parts.push(part(lid(0.18, 0.5, startX + dir * run * t, rise * t, 0.63), 0x4a4866, { fit: anchor }));
  }
  return merged(parts);
}

/** Drop ladder below the first landing; y = 0 is the landing. */
function fireLadderGeometry(): THREE.BufferGeometry {
  const parts = [-1, 1].map(s => part(box(0.04, 2.0, 0.04, s * 0.2, -1.0, 0.85), IRON, { fit: 0, skip: ['py', 'ny'] }));
  for (let y = -1.8; y < 0; y += 0.3) parts.push(part(quad(0.4, 0.03, 0, y, 0.87), IRON_LIT, { fit: 0 }));
  return merged(parts);
}

/** Drain pipe standing on y = 0, stretched to the tower height. */
function pipeGeometry(): THREE.BufferGeometry {
  return merged([
    part(box(0.12, 1, 0.12, 0, 0.5, 0), 0x3a3852, { skip: ['py', 'ny', 'nz'] }),
    part(quad(0.03, 1, -0.03, 0.5, 0.062), 0x5a587e),
  ]);
}

/** Rooftop stair hut with a lit doorway and a lamp. */
function bulkheadGeometry(): THREE.BufferGeometry {
  return merged([
    part(box(2.6, 2.4, 2.6, 0, 1.2, 0), 0x3a3658, { skip: ['ny', 'py'] }),
    part(box(2.85, 0.16, 2.85, 0, 2.48, 0), (_x, y) => (y > 2.55 ? 0x55527a : 0x46436a), { skip: ['ny'] }),
    part(quad(0.95, 1.95, 0, 0.98, 1.305), 0xffb866, { glow: 1.1 }),
    part(quad(0.3, 0.1, 0, 2.18, 1.43), 0xffe0a0, { glow: 2.2 }),
  ]);
}

/** Wooden water tank on legs, with a conical roof. */
function tankGeometry(): THREE.BufferGeometry {
  const plank = (x: number, _y: number, z: number): number => (Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 12) % 2 ? 0x6a4636 : 0x7a5240);
  return merged([
    ...[-1, 1].flatMap(sx => [-1, 1].map(sz => part(box(0.1, 1.3, 0.1, sx * 0.72, 0.65, sz * 0.72), DARK, { skip: ['py', 'ny'] }))),
    part(box(1.9, 0.1, 1.9, 0, 1.33, 0), IRON, { skip: ['ny'] }),
    part(new THREE.CylinderGeometry(1.0, 1.0, 1.8, 12, 1, true).translate(0, 2.28, 0), plank),
    part(new THREE.CylinderGeometry(1.03, 1.03, 0.07, 12, 1, true).translate(0, 1.75, 0), DARK),
    part(new THREE.CylinderGeometry(1.03, 1.03, 0.07, 12, 1, true).translate(0, 2.75, 0), DARK),
    part(new THREE.ConeGeometry(1.1, 0.7, 12, 1, true).translate(0, 3.53, 0), 0x4a3436),
  ]);
}

/** Rooftop AC condenser with a fan on top (casing colour from the instance). */
function condenserGeometry(): THREE.BufferGeometry {
  return merged([
    part(box(1.2, 0.8, 1.0, 0, 0.4, 0), WHITE, { tint: 1, skip: ['ny'] }),
    part(quad(1.0, 0.5, 0, 0.4, 0.505), 0x3a3c4a),
    part(quad(1.0, 0.06, 0, 0.5, 0.51), 0x6a6c7a),
    part(quad(1.0, 0.06, 0, 0.32, 0.51), 0x6a6c7a),
    part(lid(0.76, 0.76, 0, 0.805, 0), 0x2a2c38),
    part(lid(0.7, 0.08, 0, 0.81, 0), 0x6a6a7a),
    part(lid(0.08, 0.7, 0, 0.812, 0), 0x6a6a7a),
  ]);
}

/** Antenna mast with crossbars and a red warning light. */
function antennaGeometry(): THREE.BufferGeometry {
  return merged([
    part(box(0.09, 4.0, 0.09, 0, 2.0, 0), 0x3a3852, { skip: ['ny'] }),
    part(box(1.0, 0.05, 0.05, 0, 2.9, 0), METAL),
    part(box(0.05, 0.05, 0.7, 0, 3.35, 0), METAL),
    part(box(0.14, 0.14, 0.14, 0, 4.06, 0), 0xff3344, { glow: 3 }),
  ]);
}

/** Small satellite dish on a stand, tilted up toward the sky. */
function dishGeometry(): THREE.BufferGeometry {
  const tilt = 0.75;
  return merged([
    part(box(0.2, 0.6, 0.2, 0, 0.3, 0), 0x3a3852, { skip: ['ny'] }),
    part(new THREE.CylinderGeometry(0.55, 0.14, 0.16, 10, 1, true).rotateX(tilt).translate(0, 0.9, 0.08), 0x9a9cb0),
    part(new THREE.CircleGeometry(0.55, 10).rotateX(-Math.PI / 2).translate(0, 0.08, 0).rotateX(tilt).translate(0, 0.9, 0.08), 0xd4d6e8),
    part(box(0.03, 0.03, 0.5, 0, 0, 0).rotateX(-0.5).translate(0, 1.12, 0.36), METAL),
    part(box(0.08, 0.08, 0.08, 0, 1.25, 0.58), 0xc4c6d8),
  ]);
}

// ── Build ───────────────────────────────────────────────────────────────

/** Adds every detail kind to `scene` as one InstancedMesh each. */
export function buildFacadeDetail(detail: FacadeDetail, city: CityUniforms, scene: THREE.Scene): THREE.InstancedMesh[] {
  const wall = createDetailMaterial(city, true);
  const roof = createDetailMaterial(city, false);
  const color = new THREE.Color();
  const kinds: [string, Placement[], () => THREE.BufferGeometry, THREE.Material][] = [
    ['ledges', detail.ledges, ledgeGeometry, wall],
    ['parapets', detail.parapets, parapetGeometry, roof],
    ['sills', detail.sills, sillGeometry, wall],
    ['planters', detail.planters, planterGeometry, wall],
    ['ac', detail.ac, acGeometry, wall],
    ['balconies', detail.balconies, balconyGeometry, wall],
    ['neon-rails', detail.neonRails, neonStripGeometry, wall],
    ['awnings', detail.awnings, awningGeometry, wall],
    ['fire-decks', detail.fireDecks, fireDeckGeometry, wall],
    ['fire-stairs-a', detail.fireStairsA, () => fireStairGeometry(1), wall],
    ['fire-stairs-b', detail.fireStairsB, () => fireStairGeometry(-1), wall],
    ['fire-ladders', detail.fireLadders, fireLadderGeometry, wall],
    ['pipes', detail.pipes, pipeGeometry, wall],
    ['bulkheads', detail.bulkheads, bulkheadGeometry, roof],
    ['tanks', detail.tanks, tankGeometry, roof],
    ['condensers', detail.condensers, condenserGeometry, roof],
    ['antennas', detail.antennas, antennaGeometry, roof],
    ['dishes', detail.dishes, dishGeometry, roof],
  ];
  const meshes: THREE.InstancedMesh[] = [];
  for (const [name, items, geometry, material] of kinds) {
    if (!items.length) continue;
    const mesh = instanced(geometry(), material, items, (p, o) => {
      o.position.set(p.x, p.y, p.z);
      o.rotation.y = p.rotY;
      o.scale.set(p.sx, p.sy, p.sz);
      return p.color ? color.setRGB(p.color[0], p.color[1], p.color[2]) : undefined;
    });
    mesh.name = `facade-${name}`;
    scene.add(mesh);
    meshes.push(mesh);
  }
  return meshes;
}
