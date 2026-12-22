import { describe, expect, it } from 'vitest';
import type { Box } from '../src/core/Collision';
import { CollisionWorld } from '../src/core/Collision';
import { PLAYER } from '../src/config';
import { drawable } from '../src/render/kana';
import { generateCity, GATE_POST, SIDEWALK_HEIGHT, WATER_LEVEL } from '../src/world/cityLayout';
import { FOOTPRINT, type ClutterKind } from '../src/world/clutterLayout';
import { CLUTTER_MODELS } from '../src/world/clutterModels';
import { FACADE } from '../src/world/facade';
import { towerFaces } from '../src/world/faces';
import { shopDef } from '../src/world/shops/catalogue';
import { STRAYS } from '../src/world/strays';

const layout = generateCity();
const world = new CollisionWorld(16, layout.bounds);
layout.colliders.forEach(c => world.add(c));
const kinds = Object.keys(FOOTPRINT) as ClutterKind[];
const touch = (a: Box, b: Box): boolean => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;

describe('things outside the shops', () => {
  it.each(kinds)('there are a few of each: %s', kind => {
    expect(layout.clutter.filter(t => t.kind === kind).length).toBeGreaterThan(2);
  });

  it('are the same every time', () => {
    expect(generateCity().clutter).toEqual(layout.clutter);
  });

  it('keep out of each other, and out of everything else in the street', () => {
    const boxes = layout.clutter.flatMap(t => t.solid ?? []);
    const others = layout.colliders.filter(c => !boxes.includes(c));
    expect(boxes.flatMap((a, i) => [...boxes.slice(i + 1), ...others].filter(b => touch(a, b)).map(b => [a, b]))).toEqual([]);
  });

  it('do not stand in front of an open shop', () => {
    for (const s of layout.shops) {
      const t = layout.towers[s.tower]!;
      if (t.backdrop) continue;
      const f = towerFaces(t).find(face => face.idx === s.face)!;
      const def = shopDef(s.id);
      const middle = def.w / FACADE.texels / 2 - 0.4;
      for (const c of layout.clutter) {
        const { front, w } = FOOTPRINT[c.kind];
        if (front || !w || Math.abs((c.x - f.o.x) * f.n.x + (c.z - f.o.z) * f.n.z) > 1) continue;
        const u = (c.x - f.o.x) * f.a.x + (c.z - f.o.z) * f.a.z;
        expect(Math.abs(u - s.u) + 0.01, `${c.kind} at ${s.id}`).toBeGreaterThan(middle - w / 2);
      }
    }
  });

  it.each(kinds.filter(k => FOOTPRINT[k].w && !k.endsWith('Flag')))('%s is no bigger than the room it takes', kind => {
    const { geometry } = CLUTTER_MODELS[kind]();
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    const { w, d } = FOOTPRINT[kind];
    expect(Math.max(-min.x, max.x)).toBeLessThan(w / 2 + 0.06);
    expect(max.z).toBeLessThan(d + 0.06);
    expect(min.z).toBeGreaterThan(-0.06);
    // Full bags sag a little.
    expect(min.y).toBeGreaterThan(-0.1);
  });
});

describe('the street cats', () => {
  it('have names that can be written in the prompt', () => {
    expect(new Set(STRAYS.map(s => s.name)).size).toBe(STRAYS.length);
    for (const s of STRAYS) expect(s.name).toMatch(/^[A-Z]{3,7}$/);
  });

  it('have a perch each, far apart', () => {
    expect(layout.strays).toHaveLength(STRAYS.length);
    layout.strays.forEach((a, i) => layout.strays.slice(i + 1).forEach(b => expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(14)));
  });

  it('sit on something, the first one above the water', () => {
    expect(layout.strays[0]!.y).toBeGreaterThan(WATER_LEVEL);
    for (const s of layout.strays) expect(s.y).toBeGreaterThan(SIDEWALK_HEIGHT + 0.5);
  });

  it('can be reached and petted', () => {
    for (const s of layout.strays) {
      const p = { x: s.x + Math.sin(s.rotY) * 1.2, z: s.z + Math.cos(s.rotY) * 1.2 };
      world.resolveCircle(p, PLAYER.radius);
      expect(Math.hypot(p.x - s.x, p.z - s.z), JSON.stringify(s)).toBeLessThan(1.8);
    }
  });
});

describe('the gates', () => {
  it('lead away from the plaza in four directions', () => {
    expect(layout.gates.map(g => g.id).sort()).toEqual(['cat', 'neon', 'rain', 'star']);
    const ways = layout.gates.map(g => Math.round(Math.atan2(g.z - layout.plaza.z, g.x - layout.plaza.x) / (Math.PI / 2)));
    expect(new Set(ways).size).toBe(4);
  });

  it('span the road with their posts on the pavement', () => {
    for (const g of layout.gates) {
      const along = g.rotY ? g.z : g.x;
      expect(layout.roadLines.some(r => Math.abs(r - along) < 0.01)).toBe(true);
      for (const s of [-1, 1]) {
        const [x, z] = g.rotY ? [g.x, g.z + s * GATE_POST] : [g.x + s * GATE_POST, g.z];
        expect(layout.blocks.some(b => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ)).toBe(true);
      }
    }
  });
});

it('has every sign the shops could hang out', () => {
  for (const text of ['カレー', 'ビール', 'セール', 'ネオンドリ', 'ネコドリ', 'アメドリ', 'ホシドリ', '酒']) expect(drawable(text), text).toBe(true);
});
