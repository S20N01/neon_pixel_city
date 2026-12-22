/**
 * Pure, deterministic city generation. No three.js in here: this module only
 * produces plain data, which keeps it unit-testable and lets the renderer,
 * the simulation and the collision world consume exactly the same layout.
 *
 * Placement is rule-based so the city reads as plausible:
 *  - shops and signs are only on facades that face a street
 *  - hydrants sit near corners, bins beside lamps, shelters between two lamps
 *  - cables span a street between two facades that actually face each other
 *  - nothing blocks a door, a crosswalk landing or the pedestrian path
 */
import { CITY, LANDMARKS, NEON_KEYS, type Face, type Landmark, type LandmarkId, type NeonKey } from '../config';
import { Rng } from '../core/rng';
import type { Box } from '../core/Collision';
import { FACE } from './faces';
import { placeClutter, type Thing } from './clutterLayout';
import { placeShops, type ShopPlace } from './shopLayout';
import { placeSigns, type SignPlace } from './signLayout';
import { placeStrays, type Perch } from './strays';
import { placeYards, yardSolids, type Yard } from './yards/layout';

export interface Tower {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  /** Base elevation (non-zero for stacked setback tiers). */
  y0: number;
  seed: number;
  tint: NeonKey;
  /** Glowing vertical strips on the corners. */
  neonEdges: boolean;
  /** Part of the far skyline, not reachable. */
  backdrop: boolean;
  /** FACE bitmask of facades that front a street. */
  roadFaces: number;
}

export interface CityBlock extends Box {
  i: number;
  j: number;
  plaza: boolean;
  landmark: LandmarkId | null;
}

export interface LandmarkPlacement {
  def: Landmark;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  /** Outward unit normal of the entrance face. */
  front: { x: number; z: number };
  /** Point on the sidewalk in front of the entrance. */
  door: { x: number; z: number };
  /** Y rotation that turns a -z facing object to face `front`. */
  rotY: number;
  block: number;
}

export interface Prop {
  kind: 'hydrant' | 'bin' | 'shelter' | 'bench';
  x: number;
  z: number;
  /** Y rotation for a -z facing model (front faces the road / centre). */
  rotY: number;
}

export interface Cable {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  sag: number;
  lanterns: boolean;
  tint: NeonKey;
}

export type GateId = 'neon' | 'cat' | 'rain' | 'star';

/** A neon gate across a street. */
export interface Gate {
  id: GateId;
  x: number;
  z: number;
  /** 0 when the street runs along z. */
  rotY: number;
}

/** What a set of vending machines sells: drinks, ramen, umbrellas and socks, tuna, ice cream or spare parts. */
export type VendingKind = 'cold' | 'hot' | 'rain' | 'cats' | 'ice' | 'parts';

export interface VendingSpot {
  x: number;
  z: number;
  rotY: number;
  tint: NeonKey;
  kind: VendingKind;
}

/** What stands on either side of each venue. */
const VENUE_MACHINES: Record<LandmarkId, readonly [VendingKind, VendingKind]> = {
  shop: ['cats', 'hot'],
  arcade: ['cold', 'ice'],
  noodle: ['hot', 'rain'],
  club: ['parts', 'cold'],
  apartment: ['ice', 'cats'],
  hacker: ['rain', 'parts'],
};

export interface CityLayout {
  pitch: number;
  extent: number;
  origin: number;
  /** Playable blocks in row-major order: index = j * CITY.blocks + i. */
  blocks: CityBlock[];
  towers: Tower[];
  landmarks: LandmarkPlacement[];
  colliders: Box[];
  lamps: { x: number; z: number; rotY: number }[];
  vending: VendingSpot[];
  /** Little shops along the ground floors, and the signs on the walls above them. */
  shops: ShopPlace[];
  signs: SignPlace[];
  /** What the shopkeepers put out on the pavement, and where the street cats sit. */
  clutter: Thing[];
  strays: Perch[];
  /** The strips beside the venues, and who moved in there. */
  yards: Yard[];
  gates: Gate[];
  props: Prop[];
  cables: Cable[];
  /** Steaming manholes in the roads. */
  vents: { x: number; z: number }[];
  /** Signalised road intersections (centre points). */
  intersections: { x: number; z: number }[];
  /** Road centre lines (city interior), used for traffic and markings. */
  roadLines: number[];
  /** Centre of the open square, and the radius of the pond's water. */
  plaza: { x: number; z: number; radius: number };
  spawn: { x: number; z: number; yaw: number };
  bounds: Box;
}

/** Inset of the pedestrian walking loop from the block edge (metres). */
export const WALK_INSET = CITY.sidewalk * 0.6;
/** How far people stray from that line, so that they don't walk in single file. */
export const WALK_SPREAD = 0.35;
/** Signal poles stand this far inside each block corner. */
export const SIGNAL_INSET = 0.7;
/** Sidewalks (every block, including the plaza) are raised kerb-high above the road. */
export const SIDEWALK_HEIGHT = 0.16;
/** Height of the water in the plaza's pond. */
export const WATER_LEVEL = 1;

/** Floor height at (x, z): sidewalk level on any block, road level elsewhere. */
export function groundHeight(layout: Pick<CityLayout, 'origin' | 'pitch'>, x: number, z: number): number {
  const half = CITY.roadWidth / 2;
  const on = (v: number): boolean => {
    const local = (((v - layout.origin) % layout.pitch) + layout.pitch) % layout.pitch;
    return local > half && local < half + CITY.blockSize;
  };
  return on(x) && on(z) ? SIDEWALK_HEIGHT : 0;
}

const FACE_NORMAL: Record<Face, { x: number; z: number }> = {
  n: { x: 0, z: -1 },
  s: { x: 0, z: 1 },
  e: { x: 1, z: 0 },
  w: { x: -1, z: 0 },
};

/** Rotation that turns an object facing -z so it faces the given normal. */
export function yawFor(n: { x: number; z: number }): number {
  return Math.atan2(-n.x, -n.z);
}

export function generateCity(seed: number = CITY.seed): CityLayout {
  const rng = new Rng(seed);
  const { blocks: n, blockSize, roadWidth, sidewalk, backdropRings } = CITY;
  const pitch = blockSize + roadWidth;
  const extent = n * pitch;
  const origin = -extent / 2;
  const centre = (n - 1) / 2;

  const layout: CityLayout = {
    pitch,
    extent,
    origin,
    blocks: [],
    towers: [],
    landmarks: [],
    colliders: [],
    lamps: [],
    vending: [],
    shops: [],
    signs: [],
    clutter: [],
    strays: [],
    yards: [],
    gates: [],
    props: [],
    cables: [],
    vents: [],
    intersections: [],
    roadLines: [],
    plaza: { x: 0, z: 0, radius: 0 },
    spawn: { x: 0, z: 0, yaw: 0 },
    bounds: { minX: origin + 1, minZ: origin + 1, maxX: -origin - 1, maxZ: -origin - 1 },
  };

  for (let i = 1; i < n; i++) layout.roadLines.push(origin + i * pitch);
  for (const z of layout.roadLines) for (const x of layout.roadLines) layout.intersections.push({ x, z });

  const blockRect = (i: number, j: number): Box => ({
    minX: origin + i * pitch + roadWidth / 2,
    minZ: origin + j * pitch + roadWidth / 2,
    maxX: origin + i * pitch + roadWidth / 2 + blockSize,
    maxZ: origin + j * pitch + roadWidth / 2 + blockSize,
  });

  const landmarkByBlock = new Map<string, (typeof LANDMARKS)[number]>(LANDMARKS.map(l => [`${l.block[0]},${l.block[1]}`, l]));

  for (let j = -backdropRings; j < n + backdropRings; j++) {
    for (let i = -backdropRings; i < n + backdropRings; i++) {
      const rect = blockRect(i, j);
      const backdrop = i < 0 || j < 0 || i >= n || j >= n;
      // Taller towers toward the city centre; the skyline rises behind the limit.
      const dist = Math.hypot(i - centre, j - centre) / (centre + backdropRings);
      const heightBias = backdrop ? 0.7 + rng.next() * 0.6 : 1.15 - dist * 0.8;
      const inner: Box = {
        minX: rect.minX + sidewalk,
        minZ: rect.minZ + sidewalk,
        maxX: rect.maxX - sidewalk,
        maxZ: rect.maxZ - sidewalk,
      };
      const isPlaza = !backdrop && i === CITY.plaza[0] && j === CITY.plaza[1];
      const landmark = backdrop ? undefined : landmarkByBlock.get(`${i},${j}`);
      if (!backdrop) layout.blocks.push({ ...rect, i, j, plaza: isPlaza, landmark: landmark?.id ?? null });

      if (isPlaza) {
        buildPlaza(layout, rect, rng);
        continue;
      }
      let lotArea = inner;
      if (landmark) lotArea = placeLandmark(layout, landmark, inner, rng, layout.blocks.length - 1);
      subdivide(layout, lotArea, inner, rng, heightBias, backdrop);
      if (!backdrop) placeLamps(layout, rect);
    }
  }

  for (const t of layout.towers) {
    if (t.backdrop || t.y0 > 0) continue;
    layout.colliders.push({ minX: t.x - t.w / 2, minZ: t.z - t.d / 2, maxX: t.x + t.w / 2, maxZ: t.z + t.d / 2 });
  }
  placeSignalPoles(layout);
  placeGates(layout);
  placeStreetProps(layout, rng);
  placeCables(layout, rng);
  placeVents(layout, rng);
  // These draw their own lots: a new shop in the catalogue leaves the rest of the city as it is.
  layout.shops = placeShops(layout, seed + 1);
  layout.signs = placeSigns(layout, seed + 2);
  layout.clutter = placeClutter(layout, seed + 3);
  layout.yards = placeYards(layout.landmarks);
  layout.colliders.push(...layout.clutter.flatMap(t => t.solid ?? []), ...layout.yards.flatMap(yardSolids));
  layout.strays = placeStrays(layout, seed + 4);
  return layout;
}

// ── Blocks ─────────────────────────────────────────────────────────────

function buildPlaza(layout: CityLayout, block: Box, rng: Rng): void {
  const cx = (block.minX + block.maxX) / 2;
  const cz = (block.minZ + block.maxZ) / 2;
  layout.plaza = { x: cx, z: cz, radius: 3.2 };
  // The pond is round: three boxes come close enough.
  for (const a of [1, 2, 3]) {
    const [rx, rz] = [Math.cos((a * Math.PI) / 8) * 3.7, Math.sin((a * Math.PI) / 8) * 3.7];
    layout.colliders.push({ minX: cx - rx, minZ: cz - rz, maxX: cx + rx, maxZ: cz + rz });
  }
  layout.spawn = { x: cx, z: cz + 7, yaw: 0 };
  // Vending machines on the four plaza corners, facing inward.
  const inset = 6;
  for (const [x, z, kind] of [
    [block.minX + inset, block.minZ + inset, 'cats'],
    [block.maxX - inset, block.minZ + inset, 'rain'],
    [block.minX + inset, block.maxZ - inset, 'cold'],
    [block.maxX - inset, block.maxZ - inset, 'hot'],
  ] as const) {
    addVending(layout, { x, z, rotY: yawFor({ x: 0, z: Math.sign(cz - z) }), tint: rng.pick(NEON_KEYS), kind });
  }
  // Benches on a ring, all facing the pond.
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const x = cx + Math.cos(a) * 9;
    const z = cz + Math.sin(a) * 9;
    addProp(layout, { kind: 'bench', x, z, rotY: yawFor({ x: -Math.cos(a), z: -Math.sin(a) }) });
  }
  placeLamps(layout, block);
}

/** Puts the landmark on the requested face and returns the remaining lot area behind it. */
function placeLandmark(layout: CityLayout, def: Landmark, inner: Box, rng: Rng, block: number): Box {
  const front = FACE_NORMAL[def.face];
  const depth = 14;
  const width = 20;
  const cx = (inner.minX + inner.maxX) / 2;
  const cz = (inner.minZ + inner.maxZ) / 2;
  const alongX = front.z !== 0;
  const w = alongX ? width : depth;
  const d = alongX ? depth : width;
  const x = alongX ? cx : front.x > 0 ? inner.maxX - depth / 2 : inner.minX + depth / 2;
  const z = alongX ? (front.z > 0 ? inner.maxZ - depth / 2 : inner.minZ + depth / 2) : cz;
  const faceX = x + (front.x * w) / 2;
  const faceZ = z + (front.z * d) / 2;
  layout.landmarks.push({
    def,
    x,
    z,
    w,
    d,
    h: def.height,
    front,
    door: { x: faceX + front.x * 1.2, z: faceZ + front.z * 1.2 },
    rotY: yawFor(front),
    block,
  });
  layout.towers.push({ x, z, w, d, h: def.height, y0: 0, seed: rng.next(), tint: def.color, neonEdges: false, backdrop: false, roadFaces: roadFacesOf(x, z, w, d, inner) });

  // Vending machines flank the entrance on the open sidewalk strips.
  const side = { x: -front.z, z: front.x };
  for (const [i, kind] of VENUE_MACHINES[def.id].entries()) {
    const along = (i ? 1 : -1) * (width / 2 + 2);
    addVending(layout, { x: faceX + side.x * along - front.x * 1.2, z: faceZ + side.z * along - front.z * 1.2, rotY: yawFor(front), tint: def.color, kind });
  }

  // Remaining lot area = inner minus the landmark band and a 1m alley.
  const band = depth + 1;
  if (front.z > 0) return { ...inner, maxZ: inner.maxZ - band };
  if (front.z < 0) return { ...inner, minZ: inner.minZ + band };
  if (front.x > 0) return { ...inner, maxX: inner.maxX - band };
  return { ...inner, minX: inner.minX + band };
}

/** Collider for part of a thing that faces along an axis: x0..x1 and z0..z1 in its own frame, where the road is at −z. */
function solid(layout: CityLayout, at: { x: number; z: number; rotY: number }, x0: number, x1: number, z0: number, z1: number): void {
  const c = Math.round(Math.cos(at.rotY));
  const s = Math.round(Math.sin(at.rotY));
  const xs = [x0 * c + z0 * s, x1 * c + z1 * s];
  const zs = [z0 * c - x0 * s, z1 * c - x1 * s];
  layout.colliders.push({ minX: at.x + Math.min(...xs), minZ: at.z + Math.min(...zs), maxX: at.x + Math.max(...xs), maxZ: at.z + Math.max(...zs) });
}

function addVending(layout: CityLayout, v: VendingSpot): void {
  layout.vending.push(v);
  solid(layout, v, -1.2, 1.2, -0.37, 0.37);
}

/** A facade "faces the road" when it sits on the block's outer building line. */
function roadFacesOf(x: number, z: number, w: number, d: number, inner: Box): number {
  const tol = 2.2;
  let m = 0;
  if (x + w / 2 > inner.maxX - tol) m |= FACE.px;
  if (x - w / 2 < inner.minX + tol) m |= FACE.nx;
  if (z + d / 2 > inner.maxZ - tol) m |= FACE.pz;
  if (z - d / 2 < inner.minZ + tol) m |= FACE.nz;
  return m;
}

function subdivide(layout: CityLayout, area: Box, inner: Box, rng: Rng, heightBias: number, backdrop: boolean): void {
  const aw = area.maxX - area.minX;
  const ad = area.maxZ - area.minZ;
  if (aw < 4 || ad < 4) return;
  const cols = Math.max(1, Math.min(3, Math.round(aw / rng.range(10, 16))));
  const rows = Math.max(1, Math.min(3, Math.round(ad / rng.range(10, 16))));
  const gap = 1;
  const lw = (aw - gap * (cols - 1)) / cols;
  const ld = (ad - gap * (rows - 1)) / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const w = lw - rng.range(0, 1.6);
      const d = ld - rng.range(0, 1.6);
      const x = area.minX + c * (lw + gap) + lw / 2;
      const z = area.minZ + r * (ld + gap) + ld / 2;
      const h = Math.max(8, (10 + Math.pow(rng.next(), 1.7) * 75) * heightBias);
      const tint = rng.pick(NEON_KEYS);
      layout.towers.push({ x, z, w, d, h, y0: 0, seed: rng.next(), tint, neonEdges: rng.chance(0.28), backdrop, roadFaces: roadFacesOf(x, z, w, d, inner) });
      if (h > 34 && rng.chance(0.55)) {
        const k = rng.range(0.5, 0.75);
        layout.towers.push({ x, z, w: w * k, d: d * k, h: h * rng.range(0.2, 0.45), y0: h, seed: rng.next(), tint, neonEdges: rng.chance(0.5), backdrop, roadFaces: 0 });
      }
    }
  }
}

const LAMP_SPACING = 12;

function placeLamps(layout: CityLayout, block: Box): void {
  const inset = 0.8;
  const lamps: CityLayout['lamps'] = [];
  const add = (x: number, z: number, n: { x: number; z: number }): void => {
    if (layout.landmarks.some(l => Math.hypot(l.door.x - x, l.door.z - z) < 4.5)) return;
    lamps.push({ x, z, rotY: yawFor(n) });
  };
  for (let t = block.minX + LAMP_SPACING / 2; t < block.maxX - 2; t += LAMP_SPACING) {
    add(t, block.minZ + inset, { x: 0, z: -1 });
    add(t, block.maxZ - inset, { x: 0, z: 1 });
  }
  for (let t = block.minZ + LAMP_SPACING / 2; t < block.maxZ - 2; t += LAMP_SPACING) {
    add(block.minX + inset, t, { x: -1, z: 0 });
    add(block.maxX - inset, t, { x: 1, z: 0 });
  }
  for (const l of lamps) {
    layout.lamps.push(l);
    layout.colliders.push({ minX: l.x - 0.15, minZ: l.z - 0.15, maxX: l.x + 0.15, maxZ: l.z + 0.15 });
  }
}

// ── Street furniture ───────────────────────────────────────────────────

/** One signal pole inside each block corner that touches an intersection. */
function placeSignalPoles(layout: CityLayout): void {
  const half = CITY.roadWidth / 2 + SIGNAL_INSET;
  for (const c of layout.intersections) {
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      const x = c.x + sx * half;
      const z = c.z + sz * half;
      layout.colliders.push({ minX: x - 0.15, minZ: z - 0.15, maxX: x + 0.15, maxZ: z + 0.15 });
    }
  }
}

/** How far a gate's posts stand from the middle of the road. */
export const GATE_POST = CITY.roadWidth / 2 + 0.5;
/** Gates stand this far into the block, behind the crosswalk. */
const GATE_INSET = 4.4;

/** One gate over each of four streets that leave the plaza, turning around it like a pinwheel. */
function placeGates(layout: CityLayout): void {
  const near = layout.pitch / 2;
  const past = near + CITY.roadWidth / 2 + GATE_INSET;
  const streets: readonly (readonly [GateId, number, number, number])[] = [
    ['neon', near, -past, 0],
    ['cat', past, near, Math.PI / 2],
    ['rain', -near, past, 0],
    ['star', -past, -near, Math.PI / 2],
  ];
  for (const [id, dx, dz, rotY] of streets) {
    const [x, z] = [layout.plaza.x + dx, layout.plaza.z + dz];
    layout.gates.push({ id, x, z, rotY });
    for (const s of [-1, 1]) {
      const [px, pz] = rotY ? [x, z + s * GATE_POST] : [x + s * GATE_POST, z];
      layout.colliders.push({ minX: px - 0.24, minZ: pz - 0.24, maxX: px + 0.24, maxZ: pz + 0.24 });
    }
  }
}

function addProp(layout: CityLayout, p: Prop): void {
  layout.props.push(p);
  if (p.kind === 'shelter') {
    // Only the seat with the glass behind it, and the advertisement: the rest is for standing in.
    solid(layout, p, -1.8, 1.8, 0.12, 0.54);
    solid(layout, p, -1.86, -1.7, -0.5, 0.54);
    return;
  }
  const r = PROP_RADIUS[p.kind];
  layout.colliders.push({ minX: p.x - r, minZ: p.z - r, maxX: p.x + r, maxZ: p.z + r });
}

const PROP_RADIUS: Record<Exclude<Prop['kind'], 'shelter'>, number> = { hydrant: 0.25, bin: 0.35, bench: 0.6 };
/** Lamps claim this much pavement around them. */
const LAMP_ROOM = 1;

/**
 * Hydrants near a corner of every block, bins beside some lamps, and a few
 * bus shelters halfway between two lamps on sides without a venue entrance.
 * Every candidate is rejected if it would crowd a door, a lamp, a crosswalk
 * landing or another prop.
 */
function placeStreetProps(layout: CityLayout, rng: Rng): void {
  const taken: { x: number; z: number; r: number }[] = [
    ...layout.lamps.map(l => ({ x: l.x, z: l.z, r: LAMP_ROOM })),
    ...layout.landmarks.map(l => ({ x: l.door.x, z: l.door.z, r: 5 })),
    ...layout.vending.map(v => ({ x: v.x, z: v.z, r: 1.6 })),
    ...layout.gates.flatMap(g => [-1, 1].map(s => ({ x: g.x + (g.rotY ? 0 : s * GATE_POST), z: g.z + (g.rotY ? s * GATE_POST : 0), r: 0.8 }))),
  ];
  const free = (x: number, z: number, r: number): boolean => taken.every(t => Math.hypot(t.x - x, t.z - z) > t.r + r);
  const claim = (p: Prop, r: number): void => {
    taken.push({ x: p.x, z: p.z, r });
    addProp(layout, p);
  };
  // Positions along each side of a block: (x, z, outward normal).
  const sidePoint = (b: Box, side: number, t: number, inset: number): { x: number; z: number; n: { x: number; z: number } } => {
    switch (side) {
      case 0: return { x: b.minX + t, z: b.minZ + inset, n: { x: 0, z: -1 } };
      case 1: return { x: b.maxX - inset, z: b.minZ + t, n: { x: 1, z: 0 } };
      case 2: return { x: b.maxX - t, z: b.maxZ - inset, n: { x: 0, z: 1 } };
      default: return { x: b.minX + inset, z: b.maxZ - t, n: { x: -1, z: 0 } };
    }
  };
  const size = CITY.blockSize;

  for (const b of layout.blocks) {
    if (b.plaza) continue;
    // Hydrant: ~3.5 m from a corner, on the kerb side of the sidewalk.
    for (let attempt = 0; attempt < 4; attempt++) {
      const p = sidePoint(b, rng.int(0, 3), rng.chance(0.5) ? 3.5 : size - 3.5, 1.0);
      if (free(p.x, p.z, 0.6)) {
        claim({ kind: 'hydrant', x: p.x, z: p.z, rotY: yawFor(p.n) }, 0.6);
        break;
      }
    }
    // Bus shelter on one side that isn't a venue frontage (40% of blocks).
    if (rng.chance(0.4)) {
      const lm = b.landmark ? layout.landmarks.find(l => l.def.id === b.landmark) : undefined;
      const side = rng.int(0, 3);
      const way = rng.chance(0.5) ? 1 : -1;
      const p = sidePoint(b, side, size / 2 + way * (LAMP_SPACING / 2), 0.85);
      const facesVenue = lm && lm.front.x === p.n.x && lm.front.z === p.n.z;
      if (!facesVenue && free(p.x, p.z, 2.2)) claim({ kind: 'shelter', x: p.x, z: p.z, rotY: yawFor(p.n) }, 2.2);
    }
  }
  // Bins next to roughly a quarter of the lamps.
  for (const l of layout.lamps) {
    if (!rng.chance(0.26)) continue;
    // Offset along the kerb (perpendicular to the lamp's facing).
    const ax = Math.cos(l.rotY);
    const az = -Math.sin(l.rotY);
    const x = l.x + ax * (LAMP_ROOM + 0.45);
    const z = l.z + az * (LAMP_ROOM + 0.45);
    if (free(x, z, 0.4)) claim({ kind: 'bin', x, z, rotY: l.rotY }, 0.4);
  }
}

// ── Overhead ───────────────────────────────────────────────────────────

const isLandmarkTower = (layout: CityLayout, t: Tower): boolean => layout.landmarks.some(l => l.x === t.x && l.z === t.z);

/**
 * Overhead cables strung across a street between two facades that face each
 * other. Some carry paper lanterns. Endpoints sit exactly on the facades.
 */
function placeCables(layout: CityLayout, rng: Rng): void {
  const city = layout.towers.filter(t => !t.backdrop && t.y0 === 0 && t.roadFaces && !isLandmarkTower(layout, t));
  const gapMax = CITY.roadWidth + CITY.sidewalk * 2 + 4.5;
  for (const a of city) {
    for (const b of city) {
      // Across a street running along z: a's +x face looks at b's -x face.
      const pairX = a.roadFaces & FACE.px && b.roadFaces & FACE.nx && b.x > a.x;
      const pairZ = a.roadFaces & FACE.pz && b.roadFaces & FACE.nz && b.z > a.z;
      if (!pairX && !pairZ) continue;
      const faceA = pairX ? a.x + a.w / 2 : a.z + a.d / 2;
      const faceB = pairX ? b.x - b.w / 2 : b.z - b.d / 2;
      const gap = faceB - faceA;
      if (gap < CITY.roadWidth || gap > gapMax) continue;
      // Overlap of the two facades along the street.
      const lo = Math.max(pairX ? a.z - a.d / 2 : a.x - a.w / 2, pairX ? b.z - b.d / 2 : b.x - b.w / 2) + 1;
      const hi = Math.min(pairX ? a.z + a.d / 2 : a.x + a.w / 2, pairX ? b.z + b.d / 2 : b.x + b.w / 2) - 1;
      if (hi - lo < 2 || !rng.chance(0.35)) continue;
      const top = Math.min(a.h, b.h) - 1;
      if (top < 8) continue;
      const along = rng.range(lo, hi);
      const y1 = rng.range(7, Math.min(top, 16));
      const y2 = Math.min(top, Math.max(6.5, y1 + rng.range(-1.5, 1.5)));
      const [cx, cz] = pairX ? [(faceA + faceB) / 2, along] : [along, (faceA + faceB) / 2];
      if (layout.gates.some(g => Math.hypot(g.x - cx, g.z - cz) < 5)) continue;
      layout.cables.push(
        pairX
          ? { ax: faceA, ay: y1, az: along, bx: faceB, by: y2, bz: along, sag: rng.range(0.8, 2), lanterns: rng.chance(0.35), tint: rng.pick(NEON_KEYS) }
          : { ax: along, ay: y1, az: faceA, bx: along, by: y2, bz: faceB, sag: rng.range(0.8, 2), lanterns: rng.chance(0.35), tint: rng.pick(NEON_KEYS) },
      );
    }
  }
}

function placeVents(layout: CityLayout, rng: Rng): void {
  const lim = layout.extent / 2 - 8;
  for (const line of layout.roadLines) {
    for (let k = 0; k < 2; k++) {
      // Along a road, away from intersections.
      let t = rng.range(-lim, lim);
      const nearCross = (v: number): boolean => layout.roadLines.some(o => Math.abs(o - v) < 12);
      for (let guard = 0; guard < 10 && nearCross(t); guard++) t = rng.range(-lim, lim);
      if (nearCross(t)) continue;
      const lane = (rng.chance(0.5) ? 1 : -1) * (CITY.roadWidth / 4);
      layout.vents.push(rng.chance(0.5) ? { x: line + lane, z: t } : { x: t, z: line + lane });
    }
  }
}

/** Point on a block's pedestrian loop at arc length `s`, plus the unit tangent. */
export function loopPoint(b: Box, s: number): [number, number, number, number] {
  const minX = b.minX + WALK_INSET;
  const minZ = b.minZ + WALK_INSET;
  const w = b.maxX - b.minX - WALK_INSET * 2;
  const d = b.maxZ - b.minZ - WALK_INSET * 2;
  const p = ((s % (2 * (w + d))) + 2 * (w + d)) % (2 * (w + d));
  if (p < w) return [minX + p, minZ, 1, 0];
  if (p < w + d) return [minX + w, minZ + (p - w), 0, 1];
  if (p < 2 * w + d) return [minX + w - (p - w - d), minZ + d, -1, 0];
  return [minX, minZ + d - (p - 2 * w - d), 0, -1];
}

/** Side length of the (square) pedestrian loop. */
export const LOOP_SIDE = CITY.blockSize - WALK_INSET * 2;
