/**
 * Pure placement of the 3D facade and rooftop details (no three.js), so it is
 * deterministic and unit-testable like the rest of the city layout.
 *
 * Rules that keep it plausible:
 *  - details sit on the same window grid the tower shader paints (see facade.ts)
 *  - window details only on street faces of ordinary towers (venues keep their
 *    own facades), and never through a sign or on a cable's anchor
 *  - a face is either plain (sills, AC units, planters), an apartment front
 *    (columns of balconies) or a fire-escape face
 *  - awnings hang over the shops that want one, never under a fire ladder
 *  - rooftop gear never overlaps itself, the parapet or a setback tier above
 */
import { NEON } from '../config';
import type { CityLayout, Tower } from './cityLayout';
import { bayGrid, bayStart, FACADE, facadeHash, floorBase, SALT, STYLE, towerStyle, upperFloors } from './facade';
import { cableAreas, faceKind, fireBays, onFace, overlaps, towerFaces } from './faces';
import { shopWidth } from './shopLayout';
import { shopDef } from './shops/catalogue';

/** Linear-RGB colour. */
export type Rgb = readonly [number, number, number];

/** One instance: position, Y rotation (local +z = outward normal, +x = along the face) and scale. */
export interface Placement {
  x: number;
  y: number;
  z: number;
  rotY: number;
  sx: number;
  sy: number;
  sz: number;
  color?: Rgb;
}

export interface FacadeDetail {
  sills: Placement[];
  planters: Placement[];
  ac: Placement[];
  balconies: Placement[];
  /** Glowing strips (balcony rails); colour is emissive. */
  neonRails: Placement[];
  awnings: Placement[];
  /** Fire-escape landings, one per storey. */
  fireDecks: Placement[];
  /** Stair flights rising toward +x (A) or −x (B) in the face's frame. */
  fireStairsA: Placement[];
  fireStairsB: Placement[];
  fireLadders: Placement[];
  pipes: Placement[];
  /** Unit boxes scaled to fascias, belt courses and cornices around towers. */
  ledges: Placement[];
  parapets: Placement[];
  bulkheads: Placement[];
  tanks: Placement[];
  condensers: Placement[];
  antennas: Placement[];
  dishes: Placement[];
}

const srgb = (c: number): number => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
export function linear(hex: number, k = 1): Rgb {
  return [srgb(((hex >> 16) & 255) / 255) * k, srgb(((hex >> 8) & 255) / 255) * k, srgb((hex & 255) / 255) * k];
}

/** Wall paints by style (see STYLE): concrete panels, bricks, ribbed metal, tiles. */
const WALLS: readonly (readonly number[])[] = [
  [0x62607e, 0x4a5c78, 0x746a78, 0x44506e],
  [0x8a4a40, 0x74404c, 0x925e44, 0x64364a],
  [0x3f566a, 0x4c4a74, 0x316262, 0x5c4474],
  [0x86766c, 0x447472, 0x8a5c74, 0x62748c],
];

/** The wall colour of a tower, linear, times `k`. */
export function wallColor(t: Tower, k = 1): Rgb {
  const { style, shade } = towerStyle(t.seed);
  const paints = WALLS[style]!;
  return linear(paints[Math.floor(facadeHash(t.seed, 0, 0, 0, SALT.tint) * paints.length)]!, shade * k);
}

/** Concrete for balconies and ledges: the wall colour pulled toward a neutral grey. */
export function concreteColor(t: Tower, k = 1): Rgb {
  const w = wallColor(t);
  const grey = [0.15, 0.14, 0.19];
  return [((w[0] + grey[0]!) / 2) * k, ((w[1] + grey[1]!) / 2) * k, ((w[2] + grey[2]!) / 2) * k];
}

/** AC casings (sRGB hex). */
const CASINGS = [0xb8bccc, 0xc8bea4, 0x8a92aa, 0xa8aab8];

/** Ordinary tower that gets modelled window details (not a venue, not the far skyline). */
export function isDetailed(layout: Pick<CityLayout, 'landmarks'>, t: Tower): boolean {
  return !t.backdrop && t.y0 === 0 && !layout.landmarks.some(l => l.x === t.x && l.z === t.z);
}

export function generateFacadeDetail(layout: CityLayout): FacadeDetail {
  const out: FacadeDetail = {
    sills: [], planters: [], ac: [], balconies: [], neonRails: [], awnings: [],
    fireDecks: [], fireStairsA: [], fireStairsB: [], fireLadders: [], pipes: [],
    ledges: [], parapets: [], bulkheads: [], tanks: [], condensers: [], antennas: [], dishes: [],
  };
  layout.towers.forEach((t, i) => {
    addRoofline(out, t, layout.landmarks.find(l => l.x === t.x && l.z === t.z)?.front);
    if (isDetailed(layout, t)) addWindowDetail(out, layout, t, i);
  });
  addRooftops(out, layout);
  return out;
}

// ── Ledges, cornices, parapets ──────────────────────────────────────────

/** `front`: which way a venue looks. Its side walls are painted (see yards/murals.ts). */
function addRoofline(out: FacadeDetail, t: Tower, front?: { x: number; z: number }): void {
  const top = t.y0 + t.h;
  const stone = wallColor(t, 1.5);
  const box = (y: number, h: number, growX: number, color: Rgb = stone, growZ = growX): void => {
    out.ledges.push({ x: t.x, y, z: t.z, rotY: 0, sx: t.w + growX * 2, sy: h, sz: t.d + growZ * 2, color });
  };
  // Cornice under the roof edge, and a parapet wall around the roof.
  box(top - 0.5, 0.34, 0.2);
  const pt = 0.2;
  const ph = 0.55;
  for (const s of [-1, 1]) {
    out.parapets.push({ x: t.x, y: top, z: t.z + s * (t.d / 2 - pt / 2), rotY: 0, sx: t.w, sy: ph, sz: pt, color: stone });
    out.parapets.push({ x: t.x + s * (t.w / 2 - pt / 2), y: top, z: t.z, rotY: 0, sx: pt, sy: ph, sz: t.d - pt * 2, color: stone });
  }
  if (t.backdrop) return;
  // Fascia over the shopfronts (but not across a mural), then belt courses at floor lines, by wall style.
  if (t.y0 === 0) box(FACADE.groundH - 0.16, 0.2, front?.z ? -0.05 : 0.2, wallColor(t, 1.25), front?.x ? -0.05 : 0.2);
  const { style } = towerStyle(t.seed);
  const every = style === STYLE.panels ? 1 : style === STYLE.brick ? 2 : style === STYLE.tiles ? 3 : 0;
  if (!every) return;
  const floors = upperFloors(top);
  for (let f = 1; f < floors; f++) {
    const y = floorBase(f);
    if (f % every || y <= t.y0 + 0.5 || y > top - 1.5) continue;
    box(y - 0.06, 0.15, 0.09);
  }
}

// ── Windows, awnings, fire escapes ──────────────────────────────────────

/** Where an awning meets the wall: right under the shop's board. */
export const AWNING_Y = 3.14;

function addWindowDetail(out: FacadeDetail, layout: CityLayout, t: Tower, index: number): void {
  const top = t.y0 + t.h;
  const floors = upperFloors(top);
  for (const f of towerFaces(t)) {
    if (!(t.roadFaces & f.bit)) continue;
    const grid = bayGrid(f.width);
    const kind = faceKind(t, f);
    const mine = (s: { tower: number; face: number }): boolean => s.tower === index && s.face === f.idx;
    const taken = [...cableAreas(layout, f), ...layout.signs.filter(mine).map(s => s.area)];
    const free = (u0: number, u1: number, y0: number, y1: number): boolean => !taken.some(a => overlaps(a, { u0, u1, y0, y1 }, 0.04));
    const place = (u: number, outward: number, y: number, sx: number, sy = 1, sz = 1, color?: Rgb): Placement => {
      const p = onFace(f, u, outward);
      return { x: p.x, y, z: p.z, rotY: f.rotY, sx, sy, sz, color };
    };

    // Fire escape over the two end bays on one side.
    let ladder = Infinity;
    let covered: readonly number[] = fireBays(t, f);
    if (covered.length) {
      const u = bayStart(grid, covered[0]!) + grid.bayW;
      const w = grid.bayW * 2 - 0.3;
      const levels = Math.min(floors, 12);
      if (free(u - w / 2, u + w / 2, 4.4, floorBase(levels))) {
        for (let k = 0; k < levels; k++) {
          out.fireDecks.push(place(u, 0, floorBase(k), w));
          if (k < levels - 1) (k % 2 ? out.fireStairsB : out.fireStairsA).push(place(u, 0, floorBase(k), w));
        }
        ladder = u + (covered[0] === 0 ? -1 : 1) * (w / 2 - 0.4);
        out.fireLadders.push(place(ladder, 0, floorBase(0), 1));
      } else covered = [];
    }

    // Apartment fronts: balconies stacked in columns, some with a neon rail.
    const neonRail = facadeHash(t.seed, f.idx, -1, -1, SALT.neonRail) < 0.45;
    const railColor = linear(NEON[t.tint], 2.4);

    for (let bay = 0; bay < grid.bays; bay++) {
      const u0 = bayStart(grid, bay);
      const uc = u0 + grid.bayW / 2;
      const winW = grid.bayW - FACADE.winSide * 2;
      const underFire = covered.includes(bay);
      const column = kind === 'balconies' && facadeHash(t.seed, f.idx, bay, -1, SALT.balconyBay) < 0.6;
      for (let fl = 0; fl < floors; fl++) {
        const base = floorBase(fl);
        if (base < t.y0) continue;
        const sill = base + FACADE.winBottom;
        if (column && facadeHash(t.seed, f.idx, bay, fl, SALT.balconyFloor) < 0.85) {
          const bw = grid.bayW - 0.3;
          if (free(uc - bw / 2, uc + bw / 2, base - 0.06, base + 1.05)) {
            out.balconies.push(place(uc, 0, base, bw, 1, 1, concreteColor(t, 1.5)));
            if (neonRail) out.neonRails.push(place(uc, 0.92, base + 1.02, bw, 1, 1, railColor));
            continue;
          }
        }
        const hasAc = !underFire && facadeHash(t.seed, f.idx, bay, fl, SALT.ac) >= 1 - FACADE.acChance;
        if (hasAc && free(u0 + grid.bayW - 1.35, u0 + grid.bayW - 0.4, base, sill)) {
          const casing = CASINGS[Math.floor(facadeHash(t.seed, f.idx, bay, fl, SALT.tint) * CASINGS.length)]!;
          out.ac.push(place(u0 + grid.bayW - 0.875, 0, base + 0.18, 1, 1, 1, linear(casing)));
        }
        if (sill > FACADE.sillTop || !free(uc - winW / 2, uc + winW / 2, sill - 0.2, sill + 0.4)) continue;
        out.sills.push(place(uc, 0, sill, winW + 0.12, 1, 1, wallColor(t, 1.6)));
        if (!hasAc && !underFire && facadeHash(t.seed, f.idx, bay, fl, SALT.planter) < 0.12) out.planters.push(place(uc, 0.02, sill, 1));
      }
    }

    for (const s of layout.shops.filter(mine)) {
      const { awning } = shopDef(s.id);
      const w = shopWidth(s.id);
      if (awning !== undefined && Math.abs(s.u - ladder) > w / 2 + 0.3) out.awnings.push(place(s.u, 0, AWNING_Y, w, 1, 1, linear(awning)));
    }

    // A drainpipe down one corner of some faces.
    const ph = facadeHash(t.seed, f.idx, -1, -1, SALT.pipe);
    if (ph < 0.35) {
      const u = ph < 0.175 ? 0.22 : f.width - 0.22;
      if (free(u - 0.1, u + 0.1, 0, top)) out.pipes.push(place(u, 0.08, 0, 1, top - 0.5, 1));
    }
  }
}

// ── Rooftop gear ────────────────────────────────────────────────────────

/** Small deterministic generator for rooftop scatter (independent of the facade hash streams). */
function roofRandom(seed: number): () => number {
  let i = 0;
  return () => facadeHash(seed, 15, i++ & 1023, 600, 200);
}

function addRooftops(out: FacadeDetail, layout: CityLayout): void {
  const lim = layout.extent / 2 + layout.pitch;
  for (const t of layout.towers) {
    if (layout.landmarks.some(l => l.x === t.x && l.z === t.z)) continue;
    if (t.backdrop && (Math.abs(t.x) > lim || Math.abs(t.z) > lim)) continue;
    const top = t.y0 + t.h;
    const rnd = roofRandom(t.seed);
    // Usable roof, inside the parapet, minus any setback tier standing on it.
    const inset = 0.45;
    const minX = t.x - t.w / 2 + inset;
    const maxX = t.x + t.w / 2 - inset;
    const minZ = t.z - t.d / 2 + inset;
    const maxZ = t.z + t.d / 2 - inset;
    const taken: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
    // Keep the centre clear for the aircraft-warning mast on the tallest towers.
    if (top > 55) taken.push({ minX: t.x - 0.6, maxX: t.x + 0.6, minZ: t.z - 0.6, maxZ: t.z + 0.6 });
    for (const o of layout.towers) {
      if (o !== t && Math.abs(o.y0 - top) < 0.01 && Math.abs(o.x - t.x) < t.w / 2 && Math.abs(o.z - t.z) < t.d / 2) {
        taken.push({ minX: o.x - o.w / 2 - 0.4, maxX: o.x + o.w / 2 + 0.4, minZ: o.z - o.d / 2 - 0.4, maxZ: o.z + o.d / 2 + 0.4 });
      }
    }
    const tryPlace = (hw: number, hd: number): { x: number; z: number } | null => {
      for (let attempt = 0; attempt < 8; attempt++) {
        if (maxX - minX < hw * 2 || maxZ - minZ < hd * 2) return null;
        const x = minX + hw + rnd() * (maxX - minX - hw * 2);
        const z = minZ + hd + rnd() * (maxZ - minZ - hd * 2);
        const r = { minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd };
        if (taken.some(o => o.minX < r.maxX + 0.3 && o.maxX > r.minX - 0.3 && o.minZ < r.maxZ + 0.3 && o.maxZ > r.minZ - 0.3)) continue;
        taken.push(r);
        return { x, z };
      }
      return null;
    };
    const turn = (): number => Math.floor(rnd() * 4) * (Math.PI / 2);
    const add = (list: Placement[], hw: number, hd: number, s = 1, color?: Rgb): void => {
      const p = tryPlace(hw * s, hd * s);
      if (p) list.push({ x: p.x, y: top, z: p.z, rotY: turn(), sx: s, sy: s, sz: s, color });
    };
    if (t.w > 7 && t.d > 7 && rnd() < 0.55) add(out.bulkheads, 1.6, 1.6);
    if (t.w > 6 && t.d > 6 && rnd() < 0.35) add(out.tanks, 1.3, 1.3, 0.85 + rnd() * 0.3);
    const units = Math.floor(rnd() * 3.2);
    for (let i = 0; i < units; i++) add(out.condensers, 0.75, 0.75, 0.8 + rnd() * 0.4, linear(CASINGS[Math.floor(rnd() * CASINGS.length)]!));
    if (rnd() < 0.3) add(out.antennas, 0.4, 0.4, 0.7 + rnd() * 0.8);
    if (rnd() < 0.3) add(out.dishes, 0.6, 0.6);
  }
}
