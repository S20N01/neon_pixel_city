/**
 * The facade grid, shared by the tower shader (which paints windows, shops
 * and signs) and the 3D facade details (which hang sills, AC units,
 * balconies, awnings and fire escapes on that same grid).
 *
 * Both sides make their random choices with the same 32-bit integer hash
 * (PCG), so the GPU and the CPU agree exactly on, say, which street bays are
 * shops: integer maths is bit-identical in GLSL ES 3.0 and in JavaScript,
 * unlike the usual fract(sin()) float hashes. Pure module, no three.js.
 */

export const FACADE = {
  /** Pixel-art texels per metre on every facade. */
  texels: 16,
  /** Storey height of the upper floors. */
  floorH: 3.2,
  /** Height of the street-level storey (shops, shutters, sign band). */
  groundH: 4.4,
  /** Corner pillar width; window bays fill the face between the pillars. */
  pillar: 0.5,
  /** Bays are at least this wide. */
  minBay: 2.2,
  /** Window inset from its bay's sides, from the storey floor and from the storey top. */
  winSide: 0.35,
  winBottom: 0.8,
  winTop: 0.55,
  /** No upper-floor windows this close to the roof (the cornice band). */
  roofBand: 0.7,
  /** Street-level shop window (from the ground) and the neon sign band above it. */
  shopBottom: 0.2,
  shopTop: 3.0,
  signBottom: 3.2,
  signTop: 3.9,
  /** Share of street bays that are shops (the rest are rolling shutters). */
  shopChance: 0.62,
  /** Share of windows with an AC unit hanging under them. */
  acChance: 0.2,
  /** Window sills are modelled up to this height (above it they're too small to see). */
  sillTop: 24,
} as const;

/** Bit in a tower's `aRoad` attribute: facade details are modelled in 3D (no painted AC units). */
export const DETAILED_BIT = 16;

/** Salts: one independent random stream per kind of choice. */
export const SALT = {
  style: 1,
  shade: 2,
  shop: 3,
  ac: 4,
  faceKind: 5,
  balconyBay: 6,
  balconyFloor: 7,
  awning: 8,
  fireSide: 9,
  pipe: 10,
  planter: 11,
  tint: 12,
  neonRail: 13,
} as const;

/** Wall styles, chosen per tower. */
export const STYLE = { panels: 0, brick: 1, ribbed: 2, tiles: 3 } as const;

/** PCG output permutation (O'Neill), on unsigned 32-bit integers. */
export function pcg(v: number): number {
  const state = (Math.imul(v >>> 0, 747796405) + 2891336453) >>> 0;
  const word = Math.imul(((state >>> ((state >>> 28) + 4)) ^ state) >>> 0, 277803737) >>> 0;
  return ((word >>> 22) ^ word) >>> 0;
}

/** The tower seed as the shader sees it: a float32 attribute, quantised to 1/65536. */
export function seedBits(seed: number): number {
  return Math.floor(Math.fround(seed) * 65536);
}

/**
 * Uniform hash in [0, 1) for one facade choice.
 * @param face 0..3 = +x, −x, +z, −z (FACE bit order)
 * @param bay window bay along the face (−1 for face-wide choices)
 * @param floor upper-floor index (−1 for street level)
 */
export function facadeHash(seed: number, face: number, bay: number, floor: number, salt: number): number {
  const key = (((salt & 0xff) << 24) | ((face & 0xf) << 20) | (((floor + 512) & 0x3ff) << 10) | ((bay + 512) & 0x3ff)) >>> 0;
  const h = pcg((key ^ pcg(seedBits(seed))) >>> 0);
  return (h >>> 8) / 16777216;
}

/** GLSL twin of `pcg` / `facadeHash`. Expects `seed` from a flat varying. */
export const FACADE_HASH_GLSL = /* glsl */ `
uint pcgHash(uint v) {
  uint state = v * 747796405u + 2891336453u;
  uint word = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return (word >> 22u) ^ word;
}
float facadeHash(float seed, float face, float bay, float floorIdx, float salt) {
  uint key = (uint(salt) << 24u) | (uint(face) << 20u)
    | ((uint(int(floorIdx) + 512) & 1023u) << 10u) | (uint(int(bay) + 512) & 1023u);
  uint h = pcgHash(key ^ pcgHash(uint(floor(seed * 65536.0))));
  return float(h >> 8u) / 16777216.0;
}`;

/** How a face's window bays are laid out. */
export interface BayGrid {
  /** Face width. */
  width: number;
  bays: number;
  bayW: number;
}

export function bayGrid(width: number): BayGrid {
  const inner = Math.max(width - FACADE.pillar * 2, 0.5);
  const bays = Math.max(1, Math.floor(inner / FACADE.minBay));
  return { width, bays, bayW: inner / bays };
}

/** Left edge (u) of a bay. */
export const bayStart = (g: BayGrid, bay: number): number => FACADE.pillar + bay * g.bayW;

/** Base height of an upper floor. */
export const floorBase = (floor: number): number => FACADE.groundH + floor * FACADE.floorH;

/** Number of whole upper floors whose windows sit below the roof band of a tower topping out at `top`. */
export function upperFloors(top: number): number {
  return Math.max(0, Math.floor((top - FACADE.roofBand - FACADE.groundH + FACADE.winTop - 0.01) / FACADE.floorH));
}

/** Wall style and brightness of a tower, as the shader picks them. */
export function towerStyle(seed: number): { style: number; shade: number } {
  return {
    style: Math.floor(facadeHash(seed, 0, 0, 0, SALT.style) * 4),
    shade: 0.75 + 0.5 * facadeHash(seed, 0, 0, 0, SALT.shade),
  };
}
