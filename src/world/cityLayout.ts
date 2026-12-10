/**
 * Pure, deterministic city generation. No three.js in here: this module only
 * produces plain data, which keeps it unit-testable and lets the renderer and
 * the collision world consume exactly the same layout.
 */
import { CITY, LANDMARKS, NEON_KEYS, type Face, type LandmarkDef, type NeonKey } from '../config';
import { Rng } from '../core/rng';
import type { Box } from '../core/Collision';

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
}

export interface LandmarkPlacement {
  def: LandmarkDef;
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
}

export interface Billboard {
  x: number;
  y: number;
  z: number;
  rotY: number;
  w: number;
  h: number;
  variant: number;
}

export interface CityLayout {
  pitch: number;
  extent: number;
  origin: number;
  blocks: Box[];
  towers: Tower[];
  landmarks: LandmarkPlacement[];
  colliders: Box[];
  lamps: { x: number; z: number; rotY: number }[];
  vending: { x: number; z: number; rotY: number; tint: NeonKey }[];
  billboards: Billboard[];
  /** Road centre lines (city interior), used for traffic and markings. */
  roadLines: number[];
  plaza: { x: number; z: number; radius: number };
  spawn: { x: number; z: number; yaw: number };
  bounds: Box;
}

export const BILLBOARD_VARIANTS = 8;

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
    billboards: [],
    roadLines: [],
    plaza: { x: 0, z: 0, radius: 0 },
    spawn: { x: 0, z: 0, yaw: 0 },
    bounds: { minX: origin + 1, minZ: origin + 1, maxX: -origin - 1, maxZ: -origin - 1 },
  };

  for (let i = 1; i < n; i++) layout.roadLines.push(origin + i * pitch);

  const blockRect = (i: number, j: number): Box => ({
    minX: origin + i * pitch + roadWidth / 2,
    minZ: origin + j * pitch + roadWidth / 2,
    maxX: origin + i * pitch + roadWidth / 2 + blockSize,
    maxZ: origin + j * pitch + roadWidth / 2 + blockSize,
  });

  const landmarkByBlock = new Map<string, LandmarkDef>(LANDMARKS.map(l => [`${l.block[0]},${l.block[1]}`, l]));

  for (let j = -backdropRings; j < n + backdropRings; j++) {
    for (let i = -backdropRings; i < n + backdropRings; i++) {
      const block = blockRect(i, j);
      const backdrop = i < 0 || j < 0 || i >= n || j >= n;
      // Taller towers toward the city centre; the skyline rises behind the limit.
      const dist = Math.hypot(i - centre, j - centre) / (centre + backdropRings);
      const heightBias = backdrop ? 0.7 + rng.next() * 0.6 : 1.15 - dist * 0.8;
      if (!backdrop) layout.blocks.push(block);

      const inner: Box = {
        minX: block.minX + sidewalk,
        minZ: block.minZ + sidewalk,
        maxX: block.maxX - sidewalk,
        maxZ: block.maxZ - sidewalk,
      };

      if (!backdrop && i === CITY.plaza[0] && j === CITY.plaza[1]) {
        buildPlaza(layout, block, rng);
        continue;
      }

      const landmark = backdrop ? undefined : landmarkByBlock.get(`${i},${j}`);
      let lotArea = inner;
      if (landmark) lotArea = placeLandmark(layout, landmark, inner, rng);

      subdivide(layout, lotArea, rng, heightBias, backdrop);
      if (!backdrop) placeLamps(layout, block);
    }
  }

  for (const t of layout.towers) {
    if (t.backdrop || t.y0 > 0) continue;
    layout.colliders.push({ minX: t.x - t.w / 2, minZ: t.z - t.d / 2, maxX: t.x + t.w / 2, maxZ: t.z + t.d / 2, maxY: t.h });
  }
  placeBillboards(layout, rng);
  return layout;
}

function buildPlaza(layout: CityLayout, block: Box, rng: Rng): void {
  const cx = (block.minX + block.maxX) / 2;
  const cz = (block.minZ + block.maxZ) / 2;
  layout.plaza = { x: cx, z: cz, radius: 3.2 };
  layout.colliders.push({ minX: cx - 3.2, minZ: cz - 3.2, maxX: cx + 3.2, maxZ: cz + 3.2, maxY: 1.2 });
  layout.spawn = { x: cx, z: cz + 10, yaw: 0 };
  // Vending machines on the four plaza corners, facing inward.
  const inset = 6;
  const corners: [number, number][] = [
    [block.minX + inset, block.minZ + inset],
    [block.maxX - inset, block.minZ + inset],
    [block.minX + inset, block.maxZ - inset],
    [block.maxX - inset, block.maxZ - inset],
  ];
  for (const [x, z] of corners) addVending(layout, x, z, yawFor({ x: Math.sign(cx - x), z: 0 }), rng.pick(NEON_KEYS));
  placeLamps(layout, block);
}

/** Puts the landmark on the requested face and returns the remaining lot area behind it. */
function placeLandmark(layout: CityLayout, def: LandmarkDef, inner: Box, rng: Rng): Box {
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
  const placement: LandmarkPlacement = {
    def,
    x,
    z,
    w,
    d,
    h: def.height,
    front,
    door: { x: faceX + front.x * 1.2, z: faceZ + front.z * 1.2 },
    rotY: yawFor(front),
  };
  layout.landmarks.push(placement);
  layout.towers.push({ x, z, w, d, h: def.height, y0: 0, seed: rng.next(), tint: def.color, neonEdges: false, backdrop: false });

  // Vending machines flank the entrance on the open sidewalk strips.
  const side = { x: -front.z, z: front.x };
  for (const s of [-1, 1]) {
    addVending(layout, faceX + side.x * s * (width / 2 + 2) - front.x * 1.2, faceZ + side.z * s * (width / 2 + 2) - front.z * 1.2, yawFor(front), def.color);
  }

  // Remaining lot area = inner minus the landmark band and a 1m alley.
  const band = depth + 1;
  if (front.z > 0) return { ...inner, maxZ: inner.maxZ - band };
  if (front.z < 0) return { ...inner, minZ: inner.minZ + band };
  if (front.x > 0) return { ...inner, maxX: inner.maxX - band };
  return { ...inner, minX: inner.minX + band };
}

function addVending(layout: CityLayout, x: number, z: number, rotY: number, tint: NeonKey): void {
  layout.vending.push({ x, z, rotY, tint });
  layout.colliders.push({ minX: x - 0.6, minZ: z - 0.6, maxX: x + 0.6, maxZ: z + 0.6, maxY: 2 });
}

function subdivide(layout: CityLayout, area: Box, rng: Rng, heightBias: number, backdrop: boolean): void {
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
      layout.towers.push({ x, z, w, d, h, y0: 0, seed: rng.next(), tint, neonEdges: rng.chance(0.28), backdrop });
      if (h > 34 && rng.chance(0.55)) {
        const k = rng.range(0.5, 0.75);
        layout.towers.push({ x, z, w: w * k, d: d * k, h: h * rng.range(0.2, 0.45), y0: h, seed: rng.next(), tint, neonEdges: rng.chance(0.5), backdrop });
      }
    }
  }
}

function placeLamps(layout: CityLayout, block: Box): void {
  const spacing = 12;
  const inset = 0.8;
  const lamps: CityLayout['lamps'] = [];
  const add = (x: number, z: number, n: { x: number; z: number }): void => {
    if (layout.landmarks.some(l => Math.hypot(l.door.x - x, l.door.z - z) < 4.5)) return;
    lamps.push({ x, z, rotY: yawFor(n) });
  };
  for (let t = block.minX + 6; t < block.maxX - 2; t += spacing) {
    add(t, block.minZ + inset, { x: 0, z: -1 });
    add(t, block.maxZ - inset, { x: 0, z: 1 });
  }
  for (let t = block.minZ + 6; t < block.maxZ - 2; t += spacing) {
    add(block.minX + inset, t, { x: -1, z: 0 });
    add(block.maxX - inset, t, { x: 1, z: 0 });
  }
  for (const l of lamps) {
    layout.lamps.push(l);
    layout.colliders.push({ minX: l.x - 0.15, minZ: l.z - 0.15, maxX: l.x + 0.15, maxZ: l.z + 0.15, maxY: 6 });
  }
}

function placeBillboards(layout: CityLayout, rng: Rng): void {
  const lim = layout.extent / 2 + layout.pitch * 1.5;
  for (const t of layout.towers) {
    if (t.y0 > 0 || t.h < 18 || Math.abs(t.x) > lim || Math.abs(t.z) > lim) continue;
    if (layout.landmarks.some(l => l.x === t.x && l.z === t.z) || !rng.chance(0.45)) continue;
    // Face the side pointing away from the block centre (toward a road).
    const faces: { x: number; z: number }[] = [
      { x: 1, z: 0 },
      { x: -1, z: 0 },
      { x: 0, z: 1 },
      { x: 0, z: -1 },
    ];
    const f = rng.pick(faces);
    const faceW = f.x !== 0 ? t.d : t.w;
    const w = Math.min(faceW - 1, rng.range(5, 9));
    if (w < 3) continue;
    const h = w * rng.range(0.4, 0.6);
    const y = rng.range(7, Math.min(t.h - h / 2 - 1, 30));
    layout.billboards.push({
      x: t.x + (f.x * (t.w / 2 + 0.12)),
      y,
      z: t.z + (f.z * (t.d / 2 + 0.12)),
      // PlaneGeometry faces +z, so rotate +z onto the face normal.
      rotY: Math.atan2(f.x, f.z),
      w,
      h,
      variant: rng.int(0, BILLBOARD_VARIANTS - 1),
    });
  }
}
