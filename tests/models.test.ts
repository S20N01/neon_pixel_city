import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CITY, LANDMARKS, NEON } from '../src/config';
import { Modeller, type Model } from '../src/render/Modeller';
import { Picture } from '../src/render/picture';
import { buildCarModel, type CarKind } from '../src/world/carModels';
import type { VendingKind } from '../src/world/cityLayout';
import { CLUTTER_MODELS } from '../src/world/clutterModels';
import { gateModel } from '../src/world/gates';
import { hoverCarModel, type HoverKind } from '../src/world/hoverCars';
import { benchModel, binModel, hydrantModel, lampModel, paperLantern, shelterGlass, shelterModel } from '../src/world/streetModels';
import { MACHINES, vendingModel } from '../src/world/vendingMachines';
import { FRONT, FRONT_ROWS, paintFront } from '../src/world/venueFronts';
import { venueTrim } from '../src/world/venueTrim';
import { YARD_IDS } from '../src/world/yards/layout';
import { wallModel, yardModel } from '../src/world/yards/yards';

type Corner = { p: THREE.Vector3; n: THREE.Vector3; u: number; v: number };

/** Triangles of a model, corner by corner. */
function triangles({ geometry }: Pick<Model, 'geometry'>): [Corner, Corner, Corner][] {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const [pos, nor, uv] = [g.getAttribute('position'), g.getAttribute('normal'), g.getAttribute('uv')];
  const corner = (i: number): Corner => ({ p: new THREE.Vector3().fromBufferAttribute(pos, i), n: new THREE.Vector3().fromBufferAttribute(nor, i), u: uv.getX(i), v: uv.getY(i) });
  return Array.from({ length: pos.count / 3 }, (_, i) => [corner(i * 3), corner(i * 3 + 1), corner(i * 3 + 2)]);
}

const winding = ([a, b, c]: [Corner, Corner, Corner]): THREE.Vector3 => b.p.clone().sub(a.p).cross(c.p.clone().sub(a.p));

const build = (draw: (m: Modeller) => void): Model => {
  const m = new Modeller();
  draw(m);
  return m.model();
};

describe('Modeller', () => {
  const solids: Record<string, (m: Modeller) => void> = {
    box: m => m.box(2, 1, 3, 0, 1, 0, 0xffffff),
    prism: m => m.prism(2, [[1, 0], [1, 1], [-1, 2], [-1, 0]], [0xffffff, 0xffffff, 0xffffff, 0xffffff], 0xffffff),
    lathe: m => m.lathe([[1, 0], [1.4, 1], [0.5, 2]], 0, 0, 0xffffff),
    'level sweep': m => m.sweep([[0, 0, 0], [0.4, 0.1, 1], [0.4, 0, 2]], () => [[-0.5, 0], [0.5, 0], [0.5, 0.6], [-0.5, 0.6]], 0xffffff),
    'sweep straight up': m => m.sweep([[0, 0, 0], [0, 1, 0], [0, 2, 0]], t => [[-1 - t, -1 - t], [1 + t, -1 - t], [1 + t, 1 + t], [-1 - t, 1 + t]], 0xffffff),
  };
  for (const [name, draw] of Object.entries(solids)) {
    it(`turns every face of a ${name} outward`, () => {
      const model = build(m => m.place(4, -3, 0.7, () => draw(m), 1));
      const list = triangles(model);
      const middle = list.flat().reduce((sum, c) => sum.add(c.p), new THREE.Vector3()).divideScalar(list.length * 3);
      for (const t of list) {
        const out = t[0].p.clone().add(t[1].p).add(t[2].p).divideScalar(3).sub(middle);
        expect(winding(t).dot(out)).toBeGreaterThan(0);
        expect(winding(t).normalize().dot(t[0].n)).toBeCloseTo(1);
      }
    });
  }

  it('shades a hose round, and lets it loop', () => {
    const loop = Array.from({ length: 25 }, (_, k) => [Math.cos((k / 12) * Math.PI) * 2, 3 + Math.sin((k / 12) * Math.PI) * 2, k * 0.1] as const);
    const list = triangles(build(m => m.hose(loop, 0.2, 0xffffff)));
    // Without the two ends: every face looks the same way as its corners.
    const mantle = list.filter(t => !t.every(c => c.n.equals(t[0].n)));
    expect(mantle).toHaveLength(24 * 6 * 2);
    for (const t of mantle) for (const { n } of t) expect(winding(t).normalize().dot(n)).toBeGreaterThan(0.6);
  });

  it('leaves out the underside of a box near the ground', () => {
    const down = (y: number): number => triangles(build(m => m.box(1, 1, 1, 0, y, 0, 0xffffff))).filter(t => winding(t).normalize().y < -0.9).length;
    expect(down(0)).toBe(0);
    expect(down(1)).toBe(2);
  });

  it('turns things counter-clockwise and nests places', () => {
    // A marker in front of something that faces left, which stands at (10, 0).
    const model = build(m => m.place(10, 0, -Math.PI / 2, () => m.place(0, 2, 0, () => m.box(0.1, 0.1, 0.1, 0, 0, 0, 0xffffff))));
    model.geometry.computeBoundingSphere();
    const { x, z } = model.geometry.boundingSphere!.center;
    expect(x).toBeCloseTo(8);
    expect(z).toBeCloseTo(0);
  });

  it('shows every face exactly the picture it was given', () => {
    const red = new Picture(16, 16);
    red.rect(0, 0, 16, 16, 0xff0000);
    const model = build(m => m.box(1, 1, 1, 0, 1, 0, { front: red, all: 0x0000ff }));
    for (const t of triangles(model)) {
      const front = t[0].n.z > 0.9;
      for (const { u, v } of t) {
        const i = (Math.floor(v * model.skin.height) * model.skin.width + Math.floor(u * model.skin.width)) * 4;
        expect([...model.skin.data.subarray(i, i + 3)]).toEqual(front ? [255, 0, 0] : [0, 0, 255]);
      }
    }
  });
});

const MODELS: Record<string, () => Model> = {
  lamp: lampModel,
  hydrant: hydrantModel,
  bin: binModel,
  bench: benchModel,
  shelter: shelterModel,
  'shelter glass': shelterGlass,
  'paper lantern': paperLantern,
  ...CLUTTER_MODELS,
  ...Object.fromEntries((Object.keys(MACHINES) as VendingKind[]).map(k => [`${k} vending machines`, () => vendingModel(k)])),
  ...Object.fromEntries((['sedan', 'taxi', 'van', 'truck'] as CarKind[]).map(k => [k, () => buildCarModel(k)])),
  ...Object.fromEntries((['cab', 'car', 'van'] as HoverKind[]).map(k => [`flying ${k}`, () => hoverCarModel(k)])),
};
/** There is only one of each of these, so they may take more. */
const ONE_OFF: Record<string, () => Model> = {
  ...Object.fromEntries(LANDMARKS.map(l => [`${l.id} trim`, () => venueTrim(l.id, NEON[l.color])])),
  ...Object.fromEntries((['neon', 'cat', 'rain', 'star'] as const).map(id => [`${id} gate`, () => gateModel(id)])),
  ...Object.fromEntries(YARD_IDS.flatMap(id => [[`${id} yard`, () => yardModel({ id, entrance: 1 })], [`${id} mural`, () => wallModel({ id, entrance: -1 })]])),
};

describe('painted models', () => {
  for (const [name, make] of Object.entries({ ...MODELS, ...ONE_OFF })) {
    it(`${name}: sound geometry, light enough to ${name in MODELS ? 'repeat' : 'draw'}`, () => {
      const model = make();
      const list = triangles(model);
      expect(list.length).toBeGreaterThan(0);
      expect(list.length).toBeLessThan(name in MODELS ? 700 : 3000);
      for (const { p, n, u, v } of list.flat()) {
        expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
        expect(n.length()).toBeCloseTo(1, 3);
        expect(u >= 0 && u <= 1 && v >= 0 && v <= 1).toBe(true);
      }
      // No slivers: they would flicker at this resolution.
      expect(list.filter(t => winding(t).length() < 1e-8)).toEqual([]);
      const { picture, skin } = { picture: model.skin, skin: model.skin.width * model.skin.height };
      expect(picture.data.length).toBe(skin * 4);
      expect(skin).toBeLessThanOrEqual(512 * 512);
    });
  }
});

describe('venues', () => {
  for (const { id, color } of LANDMARKS) {
    it(`${id}: the front is painted all over`, () => {
      const p = paintFront(id);
      expect([p.width, p.height]).toEqual([FRONT.width, FRONT_ROWS]);
      let holes = 0;
      for (let i = 0; i < FRONT.width * FRONT.height; i++) if (!p.data.subarray(i * 4, i * 4 + 4).some(Boolean)) holes++;
      expect(holes).toBe(0);
    });

    it(`${id}: the awning hangs over people's heads, not over the road`, () => {
      const list = triangles(venueTrim(id, NEON[color])).flat();
      const reach = Math.max(...list.map(c => -c.p.z));
      expect(reach).toBeLessThan(CITY.sidewalk);
      // Everything further out than the door frame, except the frame itself.
      const low = Math.min(...list.filter(c => -c.p.z > 0.3).map(c => c.p.y));
      expect(low).toBeGreaterThan(2.6);
    });
  }
});
