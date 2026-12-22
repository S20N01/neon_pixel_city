/**
 * Puts the shopkeepers' things out on the pavement: menu boards, flags,
 * plants and crates in the gaps between two shops, bicycles in front of the
 * ones that are closed, lanterns at both sides of a bar. Pure module.
 *
 *  - what stands beside a shop is something that shop would own (see `outside` in the catalogue)
 *  - nothing stands in front of an open door or reaches the line people walk on
 *  - two of a kind keep apart
 */
import { Rng } from '../core/rng';
import type { Box } from '../core/Collision';
import type { CityLayout } from './cityLayout';
import { FACADE } from './facade';
import { onFace, towerFaces, type TowerFace } from './faces';
import type { ShopPlace } from './shopLayout';
import { shopDef } from './shops/catalogue';

export type ClutterKind = 'menu' | 'curryFlag' | 'beerFlag' | 'saleFlag' | 'plant' | 'flowers' | 'crates' | 'boxes' | 'bicycle' | 'stools' | 'bags' | 'umbrellas' | 'lantern';

export interface Thing {
  kind: ClutterKind;
  /** On the wall behind it; the thing itself reaches out from there. */
  x: number;
  z: number;
  /** Height of its foot above the pavement. */
  y: number;
  /** Turned so that local +z points out into the street. */
  rotY: number;
  paint: number;
  /** What you bump into. */
  solid?: Box;
}

/** Room a thing takes: metres along the wall and out from it. `front` ones need a whole closed shop behind them. */
export const FOOTPRINT: Record<ClutterKind, { w: number; d: number; front?: boolean }> = {
  menu: { w: 0.7, d: 0.6 },
  curryFlag: { w: 0.4, d: 0.35 },
  beerFlag: { w: 0.4, d: 0.35 },
  saleFlag: { w: 0.4, d: 0.35 },
  plant: { w: 0.6, d: 0.6 },
  flowers: { w: 1, d: 0.46 },
  crates: { w: 1, d: 0.46 },
  boxes: { w: 0.64, d: 0.5 },
  bicycle: { w: 1.8, d: 0.58, front: true },
  stools: { w: 1.32, d: 0.52, front: true },
  bags: { w: 1.3, d: 0.6, front: true },
  umbrellas: { w: 0.46, d: 0.46 },
  lantern: { w: 0, d: 0 },
};

const PAINTS: Partial<Record<ClutterKind, readonly number[]>> = {
  menu: [0xc8824a, 0x5a8ac0, 0xd85a5a, 0x4a9a7a],
  curryFlag: [0xe03a2a, 0xe86a20],
  beerFlag: [0x2a5ad0, 0xe8a020, 0x1f8a6a],
  saleFlag: [0xe8328a, 0xe03a2a, 0x8a3ad0],
  plant: [0xc86a48, 0x4a7ab8, 0xe8dcc8, 0x8a5aa8],
  flowers: [0xb07a4a, 0x5a9a92, 0xe8e0d0],
  crates: [0xe8b020, 0xd83a30, 0x2f7ad8],
  bicycle: [0x42d0c4, 0xf0587a, 0xf4c040, 0x8a7af0, 0xf0f0f4],
  stools: [0xe03a34, 0x3a80d8, 0xf0b030],
};

/** Height of a lantern's middle above the pavement. */
const LANTERN_Y = 2.42;
/** How far a thing may stick out past the wall between two shops, into their frames. */
const LEEWAY = 0.34;
const GAP_TO_WALL = 0.05;
/** Two of a kind this far apart no longer mind each other. */
const FAR = 40;

type City = Pick<CityLayout, 'towers' | 'shops'>;

export function placeClutter(layout: City, seed: number): Thing[] {
  const rng = new Rng(seed);
  const things: Thing[] = [];
  /** Puts something in front of a wall at `u`, `out` metres away from it. */
  const add = (kind: ClutterKind, f: TowerFace, u: number, out = GAP_TO_WALL, turn = 0, y = 0): void => {
    const { w, d } = FOOTPRINT[kind];
    const [a, b] = [onFace(f, u - w / 2, GAP_TO_WALL), onFace(f, u + w / 2, GAP_TO_WALL + d)];
    const solid: Box | undefined = w ? { minX: Math.min(a.x, b.x), minZ: Math.min(a.z, b.z), maxX: Math.max(a.x, b.x), maxZ: Math.max(a.z, b.z) } : undefined;
    things.push({ kind, ...onFace(f, u, out), y, rotY: f.rotY + turn, paint: rng.pick(PAINTS[kind] ?? [0xffffff]), solid });
  };
  /** The one whose next of a kind is furthest away, give or take. */
  const choose = (kinds: readonly ClutterKind[], at: { x: number; z: number }): ClutterKind | undefined => {
    let best: ClutterKind | undefined;
    let most = -1;
    for (const kind of new Set(kinds)) {
      const near = things.reduce((d, t) => (t.kind === kind ? Math.min(d, Math.hypot(t.x - at.x, t.z - at.z)) : d), FAR);
      const score = near + rng.range(0, 14);
      if (score > most) [best, most] = [kind, score];
    }
    return best;
  };

  const rows = new Map<string, ShopPlace[]>();
  for (const s of layout.shops) {
    if (layout.towers[s.tower]!.backdrop) continue;
    const key = `${s.tower}:${s.face}`;
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key)!.push(s);
  }
  for (const shops of rows.values()) {
    const t = layout.towers[shops[0]!.tower]!;
    const f = towerFaces(t).find(face => face.idx === shops[0]!.face)!;
    shops.sort((a, b) => a.u - b.u);
    const half = (s: ShopPlace): number => shopDef(s.id).w / FACADE.texels / 2;
    const owned = (s: ShopPlace | undefined): readonly ClutterKind[] => (s && shopDef(s.id).outside) ?? [];

    for (const s of shops) {
      if (owned(s).includes('lantern')) for (const side of [-1, 1]) add('lantern', f, s.u + side * (half(s) - 0.2), 0, 0, LANTERN_Y);
      const before = owned(s).filter(k => FOOTPRINT[k].front && FOOTPRINT[k].w < half(s) * 2);
      if (before.length && rng.chance(0.75)) {
        const kind = choose(before, s)!;
        const slack = half(s) - FOOTPRINT[kind].w / 2;
        add(kind, f, s.u + rng.range(-slack, slack) * 0.7);
      }
    }
    // Between two shops, and between the last one and the corner of the house.
    for (let k = 0; k <= shops.length; k++) {
      const [left, right] = [shops[k - 1], shops[k]];
      const from = left ? left.u + half(left) : 0.06;
      const to = right ? right.u - half(right) : f.width - 0.06;
      const u = (from + to) / 2;
      const fits = [...owned(left), ...owned(right)].filter(kind => {
        const { w, front } = FOOTPRINT[kind];
        if (front || !w) return false;
        // At the end of the wall only the shop's side gives way.
        return u - w / 2 > from - (left ? LEEWAY : 0) && u + w / 2 < to + (right ? LEEWAY : 0);
      });
      if (!fits.length || !rng.chance(0.86)) continue;
      const kind = choose(fits, onFace(f, u, 0))!;
      const flag = kind.endsWith('Flag');
      // Flags hang out over the pavement, boards look at whoever is coming.
      const turn = flag ? -rng.range(0.7, 1.1) : kind === 'menu' ? rng.range(-0.4, 0.4) : rng.range(-0.06, 0.06);
      add(kind, f, u, flag ? 0.2 : GAP_TO_WALL, turn);
    }
  }
  return things;
}
