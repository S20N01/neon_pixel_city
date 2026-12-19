/**
 * Corner radar: a round pixel-art map that turns with the camera, so up is
 * always where you are looking.
 *
 * Every radar pixel looks up its colour in a tile map of the city each frame.
 * That is cheaper than it sounds (about 4,000 lookups) and keeps the map crisp
 * at any angle, where rotating an image would smear or shimmer.
 */
import { CITY, NEON } from '../config';
import type { CityLayout } from '../world/cityLayout';

export interface MapMarker {
  id: string;
  x: number;
  z: number;
  color: number;
  name: string;
}

/** Tile codes. Each venue building takes two: `venue + 2i` (roof) and `venue + 2i + 1` (walls). */
export const TILE = { void: 0, road: 1, line: 2, crossing: 3, walk: 4, plaza: 5, pool: 6, roof: 7, wall: 8, venue: 16 } as const;

export interface TileMap {
  tiles: Uint8Array;
  /** Cells per side. */
  size: number;
  /** World coordinate of the first cell's corner (same on both axes). */
  origin: number;
  /** Metres per cell. */
  cell: number;
}

/** Draws the street plan into a grid of tiles, one per half metre. */
export function rasterizeCity(layout: CityLayout, cell = 0.5): TileMap {
  const size = Math.round(layout.extent / cell);
  const tiles = new Uint8Array(size * size).fill(TILE.road);
  const at = (v: number): number => Math.min(size, Math.max(0, Math.round((v - layout.origin) / cell)));
  const fill = (minX: number, minZ: number, maxX: number, maxZ: number, tile: number): void => {
    for (let j = at(minZ); j < at(maxZ); j++) tiles.fill(tile, j * size + at(minX), j * size + at(maxX));
  };
  /** A building footprint: walls as an outline about one radar pixel thick. */
  const building = (b: { x: number; z: number; w: number; d: number }, roof: number, wall: number): void => {
    fill(b.x - b.w / 2, b.z - b.d / 2, b.x + b.w / 2, b.z + b.d / 2, wall);
    fill(b.x - b.w / 2 + 1.5, b.z - b.d / 2 + 1.5, b.x + b.w / 2 - 1.5, b.z + b.d / 2 - 1.5, roof);
  };

  const end = layout.origin + layout.extent;
  for (const line of layout.roadLines) {
    for (let s = layout.origin; s < end; s += 9) {
      fill(line - 0.75, s, line + 0.75, s + 4.5, TILE.line);
      fill(s, line - 0.75, s + 4.5, line + 0.75, TILE.line);
    }
  }
  const half = CITY.roadWidth / 2;
  for (const { x, z } of layout.intersections) {
    const out = half + 3;
    fill(x - half, z - out, x + half, z + out, TILE.crossing);
    fill(x - out, z - half, x + out, z + half, TILE.crossing);
    fill(x - half, z - half, x + half, z + half, TILE.road);
  }
  for (const b of layout.blocks) {
    fill(b.minX, b.minZ, b.maxX, b.maxZ, TILE.walk);
    if (b.plaza) fill(b.minX + 1.5, b.minZ + 1.5, b.maxX - 1.5, b.maxZ - 1.5, TILE.plaza);
  }
  for (const t of layout.towers) if (!t.backdrop && t.y0 === 0) building(t, TILE.roof, TILE.wall);
  layout.landmarks.forEach((lm, i) => building(lm, TILE.venue + i * 2, TILE.venue + i * 2 + 1));

  const { x, z, radius } = layout.plaza;
  for (let j = at(z - radius); j < at(z + radius); j++) {
    for (let i = at(x - radius); i < at(x + radius); i++) {
      const dx = layout.origin + (i + 0.5) * cell - x;
      const dz = layout.origin + (j + 0.5) * cell - z;
      if (dx * dx + dz * dz < radius * radius) tiles[j * size + i] = TILE.pool;
    }
  }
  return { tiles, size, origin: layout.origin, cell };
}

/** Tile at a world position; anything past the city limit is void. */
export function tileAt(map: TileMap, x: number, z: number): number {
  const i = Math.floor((x - map.origin) / map.cell);
  const j = Math.floor((z - map.origin) / map.cell);
  return i >= 0 && j >= 0 && i < map.size && j < map.size ? map.tiles[j * map.size + i]! : TILE.void;
}

/** Canvas side, dial centre and radii, in radar pixels. The spare edge holds the hard shadow. */
const SIZE = 84;
const C = 40;
const R_OUTER = 39.5;
const R_DIAL = 36.5;
/** Markers stay this far in; farther places slide along the rim. */
const R_MARKER = 32.5;
/** Metres per radar pixel. */
const MPP = 1.5;
/** Half the horizontal field of view, drawn as a brighter wedge. */
const VIEW_HALF_ANGLE = 0.45;

/** 0xRRGGBB, brightened by `k` and mixed toward `mix`, as a little-endian RGBA word. */
function rgba(color: number, k = 1, mix = 0, amount = 0): number {
  let word = 0xff000000;
  for (let shift = 16, out = 0; shift >= 0; shift -= 8, out += 8) {
    const c = ((color >> shift) & 255) * k;
    const m = (mix >> shift) & 255;
    word |= Math.min(255, Math.round(c + (m - c) * amount)) << out;
  }
  return word >>> 0;
}

const INK = rgba(0x05060f);
const WHITE = rgba(0xffffff);
const MAGENTA = rgba(NEON.magenta);

/** Five-row pixel "N" for the north mark. */
const LETTER_N = ['#..#', '##.#', '#.##', '#..#', '#..#'];

export class Minimap {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly image: ImageData;
  private readonly out: Uint32Array;
  /** The bezel and its shadow; never changes. */
  private readonly frame = new Uint32Array(SIZE * SIZE);
  /** Which palette each pixel uses: 0 = not on the dial, 1 = plain, 2 = in view, 3 and 4 = neon glow at the rim. */
  private readonly zone = new Uint8Array(SIZE * SIZE);
  private palettes: Uint32Array[] = [];
  private map: TileMap | null = null;
  private markers: readonly MapMarker[] = [];
  private seen: ReadonlySet<string> = new Set();

  constructor(readonly canvas: HTMLCanvasElement) {
    canvas.width = canvas.height = SIZE;
    this.ctx = canvas.getContext('2d')!;
    this.image = this.ctx.createImageData(SIZE, SIZE);
    this.out = new Uint32Array(this.image.data.buffer);
    this.buildDial();
  }

  setCity(layout: CityLayout, markers: readonly MapMarker[]): void {
    this.map = rasterizeCity(layout);
    this.markers = markers;
    const colors: number[] = [];
    colors[TILE.void] = 0x060716;
    colors[TILE.road] = 0x1f2352;
    colors[TILE.line] = 0x565b9e;
    colors[TILE.crossing] = 0x3a3f7c;
    colors[TILE.walk] = 0x343a76;
    colors[TILE.plaza] = 0x1d4858;
    colors[TILE.pool] = NEON.cyan;
    colors[TILE.roof] = 0x0f1130;
    colors[TILE.wall] = 0x5c48a6;
    layout.landmarks.forEach((lm, i) => {
      const neon = NEON[lm.def.color];
      colors[TILE.venue + i * 2] = scale(neon, 0.34);
      colors[TILE.venue + i * 2 + 1] = scale(neon, 0.85);
    });
    const palette = (k: number, mix: number, amount: number): Uint32Array =>
      Uint32Array.from(colors, c => rgba(c ?? 0, k, mix, amount));
    this.palettes = [palette(1, 0, 0), palette(1, 0, 0), palette(1.45, 0, 0), palette(1, NEON.cyan, 0.16), palette(1, NEON.cyan, 0.34)];
  }

  /** Places already visited are drawn hollow. */
  setSeen(ids: ReadonlySet<string>): void {
    this.seen = ids;
  }

  /**
   * @param heading the courier's yaw, 0 = facing -z
   * @param camYaw the camera's yaw (same convention); the map turns so this points up
   */
  draw(px: number, pz: number, heading: number, camYaw: number, time: number): void {
    const { map, out, zone, palettes } = this;
    if (!map) return;
    out.set(this.frame);

    const cos = Math.cos(camYaw);
    const sin = Math.sin(camYaw);
    const inv = 1 / map.cell;
    // World step per radar pixel, in cells.
    const ax = cos * MPP * inv;
    const ay = sin * MPP * inv;
    const ox = (px - map.origin) * inv;
    const oz = (pz - map.origin) * inv;
    for (let y = 0, i = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++, i++) {
        const z = zone[i]!;
        if (!z) continue;
        const dx = x - C;
        const dy = y - C;
        const u = Math.floor(ox + ax * dx + ay * dy);
        const v = Math.floor(oz - ay * dx + ax * dy);
        const inside = u >= 0 && v >= 0 && u < map.size && v < map.size;
        out[i] = palettes[z]![inside ? map.tiles[v * map.size + u]! : TILE.void]!;
      }
    }

    // North rides on the bezel, turning against the camera.
    this.letterN(C + Math.round(sin * R_DIAL), C - Math.round(cos * R_DIAL));

    const beat = time % 1 < 0.5;
    for (const m of this.markers) {
      const rx = (m.x - px) / MPP;
      const rz = (m.z - pz) / MPP;
      let dx = cos * rx - sin * rz;
      let dy = sin * rx + cos * rz;
      const dist = Math.hypot(dx, dy);
      const far = dist > R_MARKER;
      if (far) {
        dx *= R_MARKER / dist;
        dy *= R_MARKER / dist;
      }
      const seen = this.seen.has(m.id);
      const radius = far ? 1 : seen ? 2 : beat ? 3 : 2;
      this.diamond(C + Math.round(dx), C + Math.round(dy), radius, rgba(m.color, seen && far ? 0.6 : 1), seen && !far);
    }

    this.arrow(camYaw - heading);
    this.ctx.putImageData(this.image, 0, 0);
  }

  private buildDial(): void {
    const { frame, zone } = this;
    for (let y = 0, i = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++, i++) {
        const dx = x - C;
        const dy = y - C;
        const r = Math.hypot(dx, dy);
        if (r < R_DIAL) {
          const inView = Math.abs(Math.atan2(dx, -dy)) < VIEW_HALF_ANGLE && r > 3 && r < R_DIAL - 3;
          zone[i] = r > R_DIAL - 1.5 ? 4 : r > R_DIAL - 3 ? 3 : inView ? 2 : 1;
        } else if (r < R_DIAL + 1) {
          frame[i] = rgba(NEON.cyan);
        } else if (r < R_OUTER) {
          // Lit from the top left, like the rest of the HUD's hard shadows.
          frame[i] = rgba(dx + dy < 0 ? 0x4a4d80 : 0x2a2c50);
        } else if (Math.hypot(dx - 2, dy - 2) < R_OUTER) {
          frame[i] = rgba(0);
        }
      }
    }
  }

  private plot(x: number, y: number, color: number): void {
    if (this.zone[y * SIZE + x]) this.out[y * SIZE + x] = color;
  }

  private diamond(cx: number, cy: number, radius: number, color: number, hollow: boolean): void {
    for (let y = -radius - 1; y <= radius + 1; y++) {
      for (let x = -radius - 1; x <= radius + 1; x++) {
        const d = Math.abs(x) + Math.abs(y);
        if (d > radius + 1) continue;
        this.plot(cx + x, cy + y, d > radius || (hollow && d < radius) ? INK : color);
      }
    }
  }

  /** A small plate on the bezel, so it never covers a marker. */
  private letterN(cx: number, cy: number): void {
    for (let y = -3; y <= 3; y++) {
      for (let x = -3; x <= 2; x++) {
        const on = LETTER_N[y + 2]?.[x + 2] === '#';
        this.out[(cy + y) * SIZE + cx + x] = on ? MAGENTA : INK;
      }
    }
  }

  /** The courier: a white arrowhead with a one-pixel dark outline, turned clockwise by `angle`. */
  private arrow(angle: number): void {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const inside = (dx: number, dy: number): boolean => {
      const x = Math.abs(cos * dx + sin * dy);
      const y = cos * dy - sin * dx;
      return y >= -5 && x <= (y + 5) * 0.42 && y <= 2 + x * 0.6;
    };
    for (let y = -7; y <= 7; y++) {
      for (let x = -7; x <= 7; x++) {
        if (inside(x, y)) this.plot(C + x, C + y, WHITE);
        else if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1)) this.plot(C + x, C + y, INK);
      }
    }
  }
}

/** 0xRRGGBB × k. */
function scale(color: number, k: number): number {
  let out = 0;
  for (let shift = 16; shift >= 0; shift -= 8) out |= Math.round(((color >> shift) & 255) * k) << shift;
  return out;
}
