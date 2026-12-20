import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createTowerMaterial } from '../src/render/materials';
import { generateCity, type CityLayout, type Tower } from '../src/world/cityLayout';
import { bayGrid, FACADE, FACADE_HASH_GLSL, facadeHash, pcg, seedBits, upperFloors } from '../src/world/facade';
import { buildFacadeDetail } from '../src/world/FacadeDetail';
import { generateFacadeDetail, isDetailed, isShop, towerFaces, type Placement, type TowerFace } from '../src/world/facadeLayout';

/** Independent reference of the PCG hash in BigInt arithmetic (what GLSL's uint maths does). */
function pcgReference(v: number): number {
  const M = 0xffffffffn;
  const state = (BigInt(v >>> 0) * 747796405n + 2891336453n) & M;
  const word = (((state >> ((state >> 28n) + 4n)) ^ state) * 277803737n) & M;
  return Number((word >> 22n) ^ word);
}

describe('facade hash', () => {
  it('matches unsigned 32-bit reference arithmetic', () => {
    let v = 12345;
    for (let i = 0; i < 2000; i++) {
      expect(pcg(v)).toBe(pcgReference(v));
      v = (Math.imul(v, 1103515245) + 12345) >>> 0;
    }
    for (const edge of [0, 1, 0x7fffffff, 0x80000000, 0xffffffff]) expect(pcg(edge)).toBe(pcgReference(edge));
  });

  it('uses the same constants as its GLSL twin', () => {
    for (const k of ['747796405u', '2891336453u', '277803737u', '65536.0', '16777216.0', '512']) expect(FACADE_HASH_GLSL).toContain(k);
  });

  it('quantises the seed like a float32 attribute', () => {
    expect(seedBits(0.5)).toBe(32768);
    expect(seedBits(0.1)).toBe(Math.floor(Math.fround(0.1) * 65536));
  });

  it('is uniform on [0, 1) and independent across salts', () => {
    const n = 20000;
    let sum = 0;
    let both = 0;
    for (let i = 0; i < n; i++) {
      const seed = (i % 997) / 997;
      const a = facadeHash(seed, i % 4, (i >> 2) % 40, (i >> 7) % 30, 3);
      const b = facadeHash(seed, i % 4, (i >> 2) % 40, (i >> 7) % 30, 4);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThan(1);
      sum += a;
      if (a < 0.5 && b < 0.5) both++;
    }
    expect(sum / n).toBeCloseTo(0.5, 1);
    expect(both / n).toBeCloseTo(0.25, 1);
  });

  it('lays bays out evenly between the corner pillars', () => {
    for (const w of [3, 6.4, 9.9, 14, 21.3]) {
      const g = bayGrid(w);
      expect(g.bays * g.bayW).toBeCloseTo(Math.max(w - FACADE.pillar * 2, 0.5));
      if (w - FACADE.pillar * 2 >= FACADE.minBay) expect(g.bayW).toBeGreaterThanOrEqual(FACADE.minBay);
    }
    // Whole storeys only: the top window of a 20 m tower ends below the roof band.
    const top = 20;
    const f = upperFloors(top);
    expect(FACADE.groundH + f * FACADE.floorH - FACADE.winTop).toBeLessThanOrEqual(top - FACADE.roofBand);
    expect(FACADE.groundH + (f + 1) * FACADE.floorH - FACADE.winTop).toBeGreaterThan(top - FACADE.roofBand);
  });
});

/** The tower face a facade detail hangs on, and where along it (u), given how far out it sits. */
function faceOf(layout: CityLayout, p: Placement, out: number): { t: Tower; f: TowerFace; u: number } | null {
  const nx = Math.sin(p.rotY);
  const nz = Math.cos(p.rotY);
  for (const t of layout.towers) {
    for (const f of towerFaces(t)) {
      if (Math.abs(f.n.x - nx) > 1e-6 || Math.abs(f.n.z - nz) > 1e-6) continue;
      const dist = (p.x - f.o.x) * f.n.x + (p.z - f.o.z) * f.n.z;
      const u = (p.x - f.o.x) * f.a.x + (p.z - f.o.z) * f.a.z;
      if (Math.abs(dist - out) < 1e-6 && u > -1e-6 && u < f.width + 1e-6) return { t, f, u };
    }
  }
  return null;
}

describe('generateFacadeDetail', () => {
  const layout = generateCity();
  const detail = generateFacadeDetail(layout);

  it('is deterministic', () => {
    expect(generateFacadeDetail(generateCity())).toEqual(detail);
  });

  it('produces every kind of detail', () => {
    for (const [kind, list] of Object.entries(detail)) expect(list.length, kind).toBeGreaterThan(0);
  });

  it('keeps ledges hollow, so none lies across the view when the camera is inside a building', () => {
    const scene = new THREE.Scene();
    buildFacadeDetail(detail, createTowerMaterial().uniforms, scene);
    const { geometry } = scene.getObjectByName('facade-ledges') as THREE.Mesh;
    const pos = geometry.getAttribute('position');
    const index = geometry.index!;
    // A spot inside the building, off every diagonal. Which triangles lie over or under it?
    const [px, pz] = [0.1, 0.03];
    let covering = 0;
    for (let t = 0; t < index.count; t += 3) {
      const turns = [0, 1, 2].map(k => {
        const [a, b] = [index.getX(t + k), index.getX(t + ((k + 1) % 3))];
        return (pos.getX(a) - px) * (pos.getZ(b) - pz) - (pos.getX(b) - px) * (pos.getZ(a) - pz);
      });
      if (turns.every(v => v > 1e-6) || turns.every(v => v < -1e-6)) covering++;
    }
    expect(covering).toBe(0);
  });

  it('hangs window details only on street faces of ordinary towers', () => {
    const lists: [Placement[], number][] = [
      [detail.sills, 0],
      [detail.ac, 0],
      [detail.balconies, 0],
      [detail.awnings, 0],
      [detail.fireDecks, 0],
      [detail.pipes, 0.08],
    ];
    for (const [list, out] of lists) {
      for (const p of list) {
        const hit = faceOf(layout, p, out);
        expect(hit, `detail at ${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`).not.toBeNull();
        expect(isDetailed(layout, hit!.t)).toBe(true);
        expect(hit!.t.roadFaces & hit!.f.bit).toBeTruthy();
      }
    }
  });

  it('puts awnings over lit shops only, never under a fire escape', () => {
    for (const p of detail.awnings) {
      const hit = faceOf(layout, p, 0)!;
      const g = bayGrid(hit.f.width);
      const bay = Math.floor((hit.u - FACADE.pillar) / g.bayW);
      expect(isShop(hit.t, hit.f.idx, bay)).toBe(true);
      expect(p.y).toBeGreaterThan(FACADE.shopTop);
      expect(p.y).toBeLessThan(FACADE.signBottom);
      for (const d of detail.fireDecks) {
        const near = Math.hypot(d.x - p.x, d.z - p.z) < d.sx / 2 + p.sx / 2 - 0.05 && Math.abs(d.rotY - p.rotY) < 1e-6;
        expect(near).toBe(false);
      }
    }
  });

  it('never hangs an AC unit or sill on a balcony storey', () => {
    // Balconies by wall direction and storey.
    const key = (rotY: number, storey: number): string => `${rotY.toFixed(4)}|${storey}`;
    const storeyOf = (y: number): number => Math.floor((y - FACADE.groundH + 1e-6) / FACADE.floorH);
    const byStorey = new Map<string, Placement[]>();
    for (const b of detail.balconies) {
      const k = key(b.rotY, storeyOf(b.y));
      byStorey.set(k, [...(byStorey.get(k) ?? []), b]);
    }
    for (const p of [...detail.ac, ...detail.sills]) {
      for (const b of byStorey.get(key(p.rotY, storeyOf(p.y))) ?? []) {
        expect(Math.hypot(p.x - b.x, p.z - b.z)).toBeGreaterThanOrEqual(b.sx / 2);
      }
    }
  });

  it('keeps window details clear of billboards', () => {
    for (const b of layout.billboards) {
      const bn = { x: Math.sin(b.rotY), z: Math.cos(b.rotY) };
      for (const p of [...detail.ac, ...detail.balconies, ...detail.sills]) {
        if (Math.abs(Math.sin(p.rotY) - bn.x) > 1e-6 || Math.abs(Math.cos(p.rotY) - bn.z) > 1e-6) continue;
        // Same wall plane (the billboard hangs 0.12 m off it) and overlapping in u and y.
        const planeGap = (b.x - p.x) * bn.x + (b.z - p.z) * bn.z;
        if (Math.abs(planeGap - 0.12) > 0.3) continue;
        const along = Math.abs((b.x - p.x) * -bn.z + (b.z - p.z) * bn.x);
        const overlapU = along < b.w / 2 + p.sx / 2;
        const overlapY = p.y < b.y + b.h / 2 && p.y + 0.5 > b.y - b.h / 2;
        expect(overlapU && overlapY).toBe(false);
      }
    }
  });

  it('stands rooftop gear on roofs, apart from each other', () => {
    const gear = [...detail.bulkheads, ...detail.tanks, ...detail.condensers, ...detail.antennas, ...detail.dishes];
    for (const p of gear) {
      const roof = layout.towers.find(t => Math.abs(t.y0 + t.h - p.y) < 1e-6 && Math.abs(p.x - t.x) < t.w / 2 && Math.abs(p.z - t.z) < t.d / 2);
      expect(roof, `gear at ${p.x},${p.z}`).toBeDefined();
    }
    // Half-extents the generator reserves for each kind.
    const half = new Map<Placement, number>();
    const reserve = (list: Placement[], h: number): void => list.forEach(p => half.set(p, h * p.sx));
    reserve(detail.bulkheads, 1.6);
    reserve(detail.tanks, 1.3);
    reserve(detail.condensers, 0.75);
    reserve(detail.dishes, 0.6);
    reserve(detail.antennas, 0.4);
    for (let i = 0; i < gear.length; i++) {
      for (let j = i + 1; j < gear.length; j++) {
        const a = gear[i]!;
        const b = gear[j]!;
        if (a.y !== b.y) continue;
        const r = half.get(a)! + half.get(b)!;
        expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z))).toBeGreaterThan(r);
      }
    }
  });
});
