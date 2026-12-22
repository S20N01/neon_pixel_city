/**
 * Hangs the signs on the ordinary buildings: a board over every shop, tall
 * ones sticking out over the pavement, a stack of small ones where a stairway
 * leads up to somebody, and screens high on the walls. Pure module.
 *
 *  - nothing hangs through a cable, a fire escape or another sign
 *  - signs that stick out start above everybody's head, and sit between the
 *    windows or on a corner pillar, where no balcony is in the way
 */
import { Rng } from '../core/rng';
import type { CityLayout, Tower } from './cityLayout';
import { bayGrid, bayStart, FACADE, floorBase, upperFloors } from './facade';
import { cableAreas, fireBays, onFace, overlaps, towerFaces, type Area, type TowerFace } from './faces';
import { hasShops, type ShopPlace } from './shopLayout';
import { shopDef } from './shops/catalogue';
import { SIGN_COUNT, signSize, type SignArt } from './signArt';

export interface SignPlace {
  art: SignArt;
  /** Middle of its bottom edge. */
  x: number;
  y: number;
  z: number;
  /** Turned like its wall: local +z points out into the street. */
  rotY: number;
  /** In metres. */
  w: number;
  h: number;
  /** Sticks out from the wall with a picture on both sides, instead of hanging flat on it. */
  blade: boolean;
  /** The wall it hangs on (a tower's index, and which of its faces), and the part of it that it takes up. */
  tower: number;
  face: number;
  area: Area;
}

/** Where a shop's board begins. */
export const BOARD_Y = 3.16;
/** Signs that stick out begin above the ledge over the shops. */
const BLADE_Y = 4.62;
/** Gap between the wall and a sign that sticks out, and how thick those are. */
export const BRACKET = 0.18;
export const THICK = 0.2;
/** Metres per texel, for all but the big screens. */
const PX = 1 / FACADE.texels;

export function placeSigns(layout: Pick<CityLayout, 'towers' | 'landmarks' | 'extent' | 'cables' | 'shops'>, seed: number): SignPlace[] {
  const rng = new Rng(seed);
  const signs: SignPlace[] = [];
  /** The last few tall signs and screens: the next one is another. */
  const recent: string[] = [];
  const fresh = (kind: 'tall' | 'ad'): SignArt => {
    let k: number;
    do k = rng.int(0, SIGN_COUNT[kind] - 1);
    while (recent.includes(kind + k));
    recent.push(kind + k);
    if (recent.length > 7) recent.shift();
    return { kind, k };
  };

  layout.towers.forEach((t, tower) => {
    if (!hasShops(layout, t)) return;
    for (const f of towerFaces(t)) {
      if (!(t.roadFaces & f.bit)) continue;
      const wall = new Wall(layout, t, tower, f, signs);
      const shops = layout.shops.filter(s => s.tower === tower && s.face === f.idx && shopDef(s.id).sign);
      for (const s of shops) wall.flat({ kind: 'board', shop: s.id }, s.u, BOARD_Y);
      dress(wall, rng, shops, fresh);
    }
  });
  return signs;
}

function dress(wall: Wall, rng: Rng, shops: readonly ShopPlace[], fresh: (kind: 'tall' | 'ad') => SignArt): void {
  const { top } = wall;
  const [left, right] = rng.shuffle([wall.pillars[0]!, wall.pillars[1]!]);
  // One corner for the building's own big sign, the other for everybody upstairs.
  if (top > 13 && rng.chance(0.42)) wall.blade(fresh('tall'), left!, rng.pick([BLADE_Y, BLADE_Y + 1.6, floorBase(1) + 0.3]));
  if (top > 11 && rng.chance(0.4)) {
    const floors = rng.int(3, Math.min(7, upperFloors(top) + 2));
    const first = rng.int(0, SIGN_COUNT.tenant - 1);
    // Steps of 5 through 24 signs: no two in a stack are the same.
    for (let k = 0; k < floors; k++) wall.blade({ kind: 'tenant', k: (first + k * 5) % SIGN_COUNT.tenant }, right!, BLADE_Y + 0.2 + k * 0.88);
  }
  // Every shop would like a second sign, for whoever comes along the pavement.
  for (const s of shops) {
    if (!rng.chance(0.8)) continue;
    const near = [...wall.slots].sort((a, b) => Math.abs(a - s.u) - Math.abs(b - s.u)).slice(0, 2);
    const art: SignArt = { kind: 'blade', shop: s.id };
    if (!near.some(u => wall.blade(art, u, BLADE_Y))) wall.blade(art, near[0]!, floorBase(1) + rng.range(0.4, 1.4));
  }
  if (top > 18 && rng.chance(0.5)) {
    const w = rng.pick([6, 7.5, 9]);
    const y = rng.range(floorBase(1) + 0.4, Math.min(top - w / 2 - 1.5, 26));
    wall.flat(fresh('ad'), wall.f.width / 2, y, w);
  }
}

/** One wall, and what is already on it. */
class Wall {
  readonly top: number;
  /** The corner pillars, and every place between two windows as well. */
  readonly pillars: readonly number[];
  readonly slots: readonly number[];
  private readonly taken: Area[];

  constructor(layout: Pick<CityLayout, 'cables'>, t: Tower, private readonly tower: number, readonly f: TowerFace, private readonly signs: SignPlace[]) {
    this.top = t.y0 + t.h;
    const grid = bayGrid(f.width);
    const fire = fireBays(t, f);
    this.pillars = [FACADE.pillar / 2, f.width - FACADE.pillar / 2];
    const between = Array.from({ length: grid.bays - 1 }, (_, k) => k + 1).filter(k => !fire.includes(k - 1) || !fire.includes(k));
    this.slots = [...this.pillars, ...between.map(k => bayStart(grid, k))];
    this.taken = cableAreas(layout, f);
  }

  /** Hangs a sign flat on the wall, its middle at `u`. `w`: its width in metres, if it isn't 16 texels per metre. */
  flat(art: SignArt, u: number, y: number, w?: number): boolean {
    const size = signSize(art);
    const scale = w === undefined ? PX : w / size.w;
    return this.hang(art, u, y, size.w * scale, size.h * scale, false);
  }

  /** Puts up a sign that sticks out. */
  blade(art: SignArt, u: number, y: number): boolean {
    const size = signSize(art);
    return this.hang(art, u, y, size.w * PX, size.h * PX, true);
  }

  private hang(art: SignArt, u: number, y: number, w: number, h: number, blade: boolean): boolean {
    const half = (blade ? THICK : w) / 2;
    const area = { u0: u - half, u1: u + half, y0: y, y1: y + h };
    if (area.u0 < 0 || area.u1 > this.f.width || area.y1 > this.top - 0.7) return false;
    if (this.taken.some(a => overlaps(a, area, 0.05))) return false;
    this.taken.push(area);
    this.signs.push({ art, ...onFace(this.f, u, 0), y, rotY: this.f.rotY, w, h, blade, tower: this.tower, face: this.f.idx, area });
    return true;
  }
}
