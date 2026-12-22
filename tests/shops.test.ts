import { describe, expect, it } from 'vitest';
import { drawable } from '../src/render/kana';
import { textWidth } from '../src/render/picture';
import { generateCity } from '../src/world/cityLayout';
import { FACADE } from '../src/world/facade';
import { overlaps, towerFaces } from '../src/world/faces';
import { fillings, shopWidth } from '../src/world/shopLayout';
import { paintShop, SHOP_IDS, shopDef } from '../src/world/shops/catalogue';
import { SHOP } from '../src/world/shops/kit';
import { paintSign, SIGN_COUNT, signSize, type SignArt } from '../src/world/signArt';

const layout = generateCity();
const wallKey = (p: { tower: number; face: number }): string => `${p.tower}/${p.face}`;

function byWall<T extends { tower: number; face: number }>(items: readonly T[]): T[][] {
  const walls = new Map<string, T[]>();
  for (const item of items) walls.set(wallKey(item), [...(walls.get(wallKey(item)) ?? []), item]);
  return [...walls.values()];
}

describe('the catalogue', () => {
  it.each(SHOP_IDS)('%s has a front, and nothing outside its width', id => {
    const def = shopDef(id);
    expect([SHOP.small, SHOP.medium, SHOP.large]).toContain(def.w);
    const shop = paintShop(id);
    expect(shop.front.width).toBe(def.w);
    // The frame closes on both sides and at the top, so nobody sees past the edge of a room.
    for (let x = 0; x < def.w; x++) expect(shop.front.has(x, SHOP.h - 1)).toBe(true);
    for (let y = 0; y < SHOP.h; y++) for (const x of [0, def.w - 1]) expect(shop.front.has(x, y)).toBe(true);
  });

  it('has something behind every window', () => {
    for (const id of SHOP_IDS) {
      const { front, back, w } = paintShop(id);
      for (let y = 0; y < SHOP.h; y++) for (let x = 0; x < w; x++) if (!front.has(x, y)) expect(back.has(x, y), `${id} at ${x},${y}`).toBe(true);
    }
  });

  it('paints the same shop every time', () => {
    for (const id of SHOP_IDS) expect(paintShop(id).flat().data).toEqual(paintShop(id).flat().data);
  });

  it('has names that can be written, on boards wide enough for them', () => {
    for (const id of SHOP_IDS) {
      const { sign, w } = shopDef(id);
      if (!sign) continue;
      expect(drawable(sign.kana), sign.kana).toBe(true);
      expect(textWidth(sign.name), sign.name).toBeLessThanOrEqual(w - 2);
    }
  });
});

describe('placeShops', () => {
  it('fills a wall until nothing more fits', () => {
    for (const room of [40, 55, 108, 133, 206, 221]) {
      for (const widths of fillings(room)) {
        const used = widths.reduce((a, b) => a + b, 0);
        expect(used).toBeLessThanOrEqual(room);
        expect(room - used).toBeLessThan(SHOP.small + 8 * widths.length);
      }
    }
    expect(fillings(39)).toEqual([]);
  });

  it('opens hundreds of shops, and at least a few of every kind', () => {
    expect(layout.shops.length).toBeGreaterThan(350);
    for (const id of SHOP_IDS) expect(layout.shops.filter(s => s.id === id).length, id).toBeGreaterThan(3);
  });

  it('keeps them between the corner pillars, side by side', () => {
    for (const shops of byWall(layout.shops)) {
      const { tower, face } = shops[0]!;
      const wall = towerFaces(layout.towers[tower]!)[face]!;
      const spans = shops.map(s => [s.u - shopWidth(s.id) / 2, s.u + shopWidth(s.id) / 2] as const).sort((a, b) => a[0] - b[0]);
      expect(spans[0]![0]).toBeGreaterThanOrEqual(FACADE.pillar - 0.05);
      expect(spans.at(-1)![1]).toBeLessThanOrEqual(wall.width - FACADE.pillar + 0.05);
      for (let i = 1; i < spans.length; i++) expect(spans[i]![0]).toBeGreaterThan(spans[i - 1]![1]);
    }
  });

  it('never puts two of a kind next to each other', () => {
    for (const shops of byWall(layout.shops)) expect(new Set(shops.map(s => s.id)).size).toBe(shops.length);
  });
});

describe('placeSigns', () => {
  const { signs } = layout;

  it('hangs a board over every shop with a name', () => {
    const named = layout.shops.filter(s => shopDef(s.id).sign);
    expect(signs.filter(s => s.art.kind === 'board').length).toBe(named.length);
  });

  it('hangs plenty of every other kind', () => {
    for (const kind of ['blade', 'tall', 'tenant', 'ad'] as const) expect(signs.filter(s => s.art.kind === kind).length, kind).toBeGreaterThan(20);
  });

  it('never hangs one sign through another', () => {
    for (const wall of byWall(signs)) {
      wall.forEach((a, i) => {
        for (const b of wall.slice(i + 1)) expect(overlaps(a.area, b.area)).toBe(false);
      });
    }
  });

  it('keeps everything that sticks out above people\'s heads', () => {
    for (const s of signs) if (s.blade) expect(s.y).toBeGreaterThan(4);
  });

  it('knows the size of every sign before painting it', () => {
    const arts: SignArt[] = SHOP_IDS.filter(id => shopDef(id).sign).flatMap(shop => [{ kind: 'board', shop }, { kind: 'blade', shop }] as const);
    for (const kind of ['tall', 'tenant', 'ad'] as const) for (let k = 0; k < SIGN_COUNT[kind]; k++) arts.push({ kind, k });
    for (const art of arts) {
      const { width: w, height: h } = paintSign(art);
      expect({ w, h }).toEqual({ ...signSize(art) });
    }
  });
});
