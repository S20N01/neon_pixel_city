/** The four walls of a building, and how to find a spot on one. Pure module. */
import type { CityLayout, Tower } from './cityLayout';
import { bayGrid, facadeHash, SALT, upperFloors } from './facade';

/** Bit flags for the walls, as in a tower's `roadFaces`. */
export const FACE = { px: 1, nx: 2, pz: 4, nz: 8 } as const;

/** One wall in the wall shader's convention: u runs from left to right as seen from outside. */
export interface TowerFace {
  idx: number;
  bit: number;
  /** Outward normal and along-face direction (both unit, on the ground plane). */
  n: { x: number; z: number };
  a: { x: number; z: number };
  /** Point at u = 0 on the wall. */
  o: { x: number; z: number };
  width: number;
  /** Turns local +z to the outward normal, and local +x along the wall. */
  rotY: number;
}

export function towerFaces(t: Pick<Tower, 'x' | 'z' | 'w' | 'd'>): TowerFace[] {
  const faces = [
    { idx: 0, bit: FACE.px, n: { x: 1, z: 0 }, a: { x: 0, z: -1 }, o: { x: t.x + t.w / 2, z: t.z + t.d / 2 }, width: t.d },
    { idx: 1, bit: FACE.nx, n: { x: -1, z: 0 }, a: { x: 0, z: 1 }, o: { x: t.x - t.w / 2, z: t.z - t.d / 2 }, width: t.d },
    { idx: 2, bit: FACE.pz, n: { x: 0, z: 1 }, a: { x: 1, z: 0 }, o: { x: t.x - t.w / 2, z: t.z + t.d / 2 }, width: t.w },
    { idx: 3, bit: FACE.nz, n: { x: 0, z: -1 }, a: { x: -1, z: 0 }, o: { x: t.x + t.w / 2, z: t.z - t.d / 2 }, width: t.w },
  ];
  return faces.map(f => ({ ...f, rotY: Math.atan2(f.n.x, f.n.z) }));
}

/** World point at (u along the face, `out` metres in front of it). */
export function onFace(f: TowerFace, u: number, out: number): { x: number; z: number } {
  return { x: f.o.x + f.a.x * u + f.n.x * out, z: f.o.z + f.a.z * u + f.n.z * out };
}

/** A part of a wall: metres along it, and height. */
export interface Area {
  u0: number;
  u1: number;
  y0: number;
  y1: number;
}

/** Do two areas come closer to each other than `gap`? */
export const overlaps = (a: Area, b: Area, gap = 0): boolean => a.u0 < b.u1 + gap && a.u1 > b.u0 - gap && a.y0 < b.y1 + gap && a.y1 > b.y0 - gap;

/** Where the cables across the street are anchored in a wall, with some room around them. */
export function cableAreas(layout: Pick<CityLayout, 'cables'>, f: TowerFace): Area[] {
  const areas: Area[] = [];
  for (const c of layout.cables) {
    for (const [x, y, z] of [[c.ax, c.ay, c.az], [c.bx, c.by, c.bz]] as const) {
      const out = (x - f.o.x) * f.n.x + (z - f.o.z) * f.n.z;
      const u = (x - f.o.x) * f.a.x + (z - f.o.z) * f.a.z;
      if (Math.abs(out) < 0.3 && u > -0.5 && u < f.width + 0.5) areas.push({ u0: u - 1, u1: u + 1, y0: y - 1.2, y1: y + 0.8 });
    }
  }
  return areas;
}

/** What a wall is like: plain windows, an apartment front with balconies, or one with a fire escape. */
export type FaceKind = 'plain' | 'balconies' | 'fire';

export function faceKind(t: Tower, f: TowerFace): FaceKind {
  const { bays } = bayGrid(f.width);
  const h = facadeHash(t.seed, f.idx, -1, -1, SALT.faceKind);
  if (upperFloors(t.y0 + t.h) < 2) return 'plain';
  return h < 0.3 ? 'balconies' : h < 0.5 && bays >= 3 ? 'fire' : 'plain';
}

/** The two bays at one end of a wall that a fire escape covers, if there is one. */
export function fireBays(t: Tower, f: TowerFace): readonly number[] {
  if (faceKind(t, f) !== 'fire') return [];
  const left = facadeHash(t.seed, f.idx, -1, -1, SALT.fireSide) < 0.5;
  const first = left ? 0 : bayGrid(f.width).bays - 2;
  return [first, first + 1];
}
