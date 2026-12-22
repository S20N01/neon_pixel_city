/**
 * Opens the shops: fills the ground floor of every ordinary building that
 * fronts a street with places from the catalogue. Pure module.
 *
 *  - shops stand between a wall's corner pillars, with a bit of wall between them
 *  - two shops of a kind keep as far apart as the city allows
 */
import { Rng } from '../core/rng';
import type { CityLayout, Tower } from './cityLayout';
import { FACADE } from './facade';
import { onFace, towerFaces, type TowerFace } from './faces';
import { SHOP } from './shops/kit';
import { SHOP_IDS, shopDef, type ShopId } from './shops/catalogue';

export interface ShopPlace {
  id: ShopId;
  /** Index into the city's towers, and which of its walls (see towerFaces). */
  tower: number;
  face: number;
  /** Its middle: metres along that wall, and in the world. */
  u: number;
  x: number;
  z: number;
  /** Turned so that local +z points out into the street. */
  rotY: number;
  /** Colour of the woodwork. */
  paint: number;
  /** 0..1, so that two of a kind don't move together. */
  seed: number;
}

/** Width of a shop in metres. */
export const shopWidth = (id: ShopId): number => shopDef(id).w / FACADE.texels;

/** Wall between two shops, at least, in texels. */
const GAP = 4;
const SIZES = [SHOP.large, SHOP.medium, SHOP.small] as const;
/** Shops of a kind this far apart no longer care about each other, in metres. */
const FAR = 90;
/** Buildings outside the city limit have shops too if they are this close to it. */
const IN_SIGHT = 16;

/** Every choice of shop widths that fills `room` texels so well that not even a small shop fits into the rest. */
export function fillings(room: number, from = 0): number[][] {
  const all: number[][] = [];
  for (let i = from; i < SIZES.length; i++) {
    const w = SIZES[i]!;
    if (w > room) continue;
    const rest = room - w - GAP;
    const more = fillings(rest, i);
    if (more.length) all.push(...more.map(m => [w, ...m]));
    else if (rest < SHOP.small) all.push([w]);
  }
  return all;
}

/** Ordinary buildings on the ground whose street level can be seen from the streets. */
export function hasShops(layout: Pick<CityLayout, 'landmarks' | 'extent'>, t: Tower): boolean {
  if (t.y0 > 0 || layout.landmarks.some(l => l.x === t.x && l.z === t.z)) return false;
  const past = Math.max(Math.abs(t.x) - t.w / 2, Math.abs(t.z) - t.d / 2) - layout.extent / 2;
  return !t.backdrop || past < IN_SIGHT;
}

export function placeShops(layout: Pick<CityLayout, 'towers' | 'landmarks' | 'extent'>, seed: number): ShopPlace[] {
  const rng = new Rng(seed);
  const shops: ShopPlace[] = [];
  const byKind = new Map<ShopId, ShopPlace[]>(SHOP_IDS.map(id => [id, []]));

  /** The kind of this width whose next neighbour of the same kind is furthest away, give or take. */
  const choose = (w: number, x: number, z: number): ShopId => {
    let best: ShopId | undefined;
    let most = -1;
    for (const id of SHOP_IDS) {
      if (shopDef(id).w !== w) continue;
      const near = byKind.get(id)!.reduce((d, s) => Math.min(d, Math.hypot(s.x - x, s.z - z)), FAR);
      const score = near + rng.range(0, 22);
      if (score > most) [best, most] = [id, score];
    }
    return best!;
  };

  layout.towers.forEach((t, tower) => {
    if (!hasShops(layout, t)) return;
    for (const f of towerFaces(t)) {
      if (!(t.roadFaces & f.bit)) continue;
      const room = Math.floor((f.width - FACADE.pillar * 2) * FACADE.texels);
      const options = fillings(room);
      if (!options.length) continue;
      const widths = rng.shuffle([...rng.pick(options)]);
      // What is left over goes between the shops, in equal parts.
      const gap = (room - widths.reduce((a, b) => a + b, 0)) / (widths.length + 1);
      let at = gap;
      for (const w of widths) {
        const place = settle(f, FACADE.pillar + (at + w / 2) / FACADE.texels);
        const id = choose(w, place.x, place.z);
        const shop = { id, tower, face: f.idx, ...place, paint: rng.pick(shopDef(id).paints ?? [0xffffff]), seed: rng.next() };
        shops.push(shop);
        byKind.get(id)!.push(shop);
        at += w + gap;
      }
    }
  });
  return shops;
}

/** The nearest spot along the wall where a shop's texels line up with the wall's own. */
function settle(f: TowerFace, u: number): { u: number; x: number; z: number; rotY: number } {
  const snapped = Math.round(u * FACADE.texels) / FACADE.texels;
  return { u: snapped, ...onFace(f, snapped, 0), rotY: f.rotY };
}
