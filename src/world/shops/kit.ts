/**
 * What every little shop is painted with. A shop is four pictures behind each
 * other, and the shader (see shopMaterial.ts) looks through the holes of one
 * at the next, so the inside has real depth when you walk past:
 *
 *   front · frame, door and stickers on the glass; holes are the glass
 *   near  · the window display, or whoever leans on the counter
 *   folk  · people, who shift their weight now and then
 *   back  · the back wall. Its outermost texels also colour the side walls,
 *           the floor and the ceiling, so a lamp in the top row becomes a tube
 *           running into the shop
 *
 * Everything is in texels, 16 per metre, from the bottom-left corner. Pure module.
 */
import type { Rng } from '../../core/rng';
import { darker, lighter, lookByte, mixHex, PAINT, Picture, textWidth } from '../../render/picture';
import { person, type Person } from '../../render/stamps';

export const SHOP = {
  /** Height of every shop, from the pavement to its signboard. */
  h: 48,
  /** Widths: a door and a bit of window, a normal shop, a big one. */
  small: 40,
  medium: 56,
  large: 72,
  /** How far behind the glass each layer is. */
  near: 7,
  folk: 20,
  back: 40,
  /** People stand in columns this wide, each moving in its own time. */
  slot: 14,
} as const;

/** What the LIVE texels of a shop do. */
export const SHOP_LIVE = { still: 0, screens: 1, drums: 2, tanks: 3 } as const;

/** What painted wood looks like before it is painted: the shop's own colour multiplies it. */
const WOOD = 0xc4c4c4;

/** Light of an ordinary lit room, and of things on show in it. */
export const ROOM = 0.42;
export const GOODS = 0.52;

export class Shop {
  readonly h = SHOP.h;
  readonly front: Picture;
  readonly near: Picture;
  readonly folk: Picture;
  readonly back: Picture;

  constructor(readonly w: number, readonly rng: Rng) {
    [this.front, this.near, this.folk, this.back] = [0, 1, 2, 3].map(() => new Picture(w, SHOP.h)) as [Picture, Picture, Picture, Picture];
  }

  /** All layers in one, for looking at it from far away, where nothing moves. */
  flat(): Picture {
    const p = new Picture(this.w, this.h);
    for (const layer of [this.back, this.folk, this.near, this.front]) p.blit(0, 0, layer);
    const still = lookByte(GOODS);
    for (let i = 3; i < p.data.length; i += 4) if (p.data[i]! >= 254) p.data[i] = still;
    return p;
  }

  /** The back wall: `wall` above `skirt`, which is `low` texels high, a floor line, and lamps along the ceiling. */
  room(wall: number, { skirt = darker(wall, 0.35), low = 0, floor = darker(wall, 0.55), lamps = 0xffffff, glow = ROOM, every = 14 }: { skirt?: number; low?: number; floor?: number; lamps?: number; glow?: number; every?: number } = {}): void {
    const p = this.back;
    for (let y = 0; y < this.h; y++) p.rect(0, y, this.w, 1, mixHex(darker(wall, 0.18), lighter(wall, 0.08), y / this.h), glow);
    if (low) p.rect(0, 0, this.w, low, skirt, glow * 0.8), p.rect(0, low, this.w, 1, lighter(skirt, 0.2), glow);
    p.rect(0, 0, this.w, 2, floor, glow * 0.75);
    p.rect(0, this.h - 2, this.w, 2, darker(wall, 0.3), glow * 0.8);
    for (let x = Math.floor(every / 2) - 2; x < this.w; x += every) p.rect(x, this.h - 2, 4, 2, lamps, 1.3);
  }

  /** Somebody in column `slot`, standing on row y. */
  guest(slot: number, y: number, who: Person, glow = 0.45): void {
    person(this.folk, slot * SHOP.slot + 1, y, who, glow);
  }

  /**
   * The usual front: a window over a low wall, and a glass door to the right
   * of it. The woodwork takes the shop's paint (see `paints` in the
   * catalogue). Returns the window's opening.
   */
  storefront({ door = this.w - 19, doorW = 16, riser = 7, head = 3, bars = [], riserColor }: { door?: number; doorW?: number; riser?: number; head?: number; bars?: readonly number[]; riserColor?: number } = {}): { x: number; w: number; y: number; h: number } {
    const p = this.front;
    const wood = WOOD;
    p.rect(0, 0, this.w, this.h, wood, PAINT);
    p.rect(0, 0, this.w, 2, darker(wood, 0.5), PAINT);
    p.rect(0, this.h - 1, this.w, 1, lighter(wood, 0.3), PAINT);
    p.rect(0, 0, 1, this.h, lighter(wood, 0.25), PAINT);
    p.rect(this.w - 1, 0, 1, this.h, darker(wood, 0.35), PAINT);
    const win = { x: 4, w: door - 7, y: riser, h: this.h - head - riser };
    this.opening(win.x, win.y, win.w, win.h);
    for (const b of bars) p.rect(win.x + b, win.y, 1, win.h, darker(wood, 0.1), PAINT);
    const [panel, look] = riserColor === undefined ? [darker(wood, 0.25), PAINT] : [riserColor, 0];
    p.rect(win.x - 1, 2, win.w + 2, riser - 4, panel, look);
    p.rect(win.x - 1, riser - 3, win.w + 2, 1, lighter(panel, 0.18), look);
    this.door(door, doorW);
    return win;
  }

  /** A hole with a dark top edge and a lit sill, framed in `frame` or in the shop's paint. */
  opening(x: number, y: number, w: number, h: number, frame?: number): void {
    const p = this.front;
    const [c, look] = frame === undefined ? [WOOD, PAINT] : [frame, 0];
    p.rect(x - 1, y - 1, w + 2, h + 2, lighter(c, 0.2), look);
    p.rect(x - 1, y + h, w + 2, 1, darker(c, 0.45), look);
    p.rect(x - 1, y - 1, w + 2, 1, lighter(c, 0.45), look);
    p.clear(x, y, w, h);
  }

  /** A glass door with a kick plate, a bar to pull, and a small window over it. */
  door(x: number, w: number): void {
    const p = this.front;
    p.rect(x - 1, 0, w + 2, this.h - 2, darker(WOOD, 0.35), PAINT);
    this.opening(x + 1, 40, w - 2, 4);
    p.rect(x, 1, w, 37, lighter(WOOD, 0.12), PAINT);
    p.rect(x, 37, w, 1, lighter(WOOD, 0.45), PAINT);
    p.rect(x + 2, 3, w - 4, 5, darker(WOOD, 0.15), PAINT);
    p.clear(x + 2, 9, w - 4, 26);
    p.rect(x + w - 5, 16, 1, 9, 0xf0e4c8, 0.15);
  }

  /** A round window. */
  porthole(cx: number, cy: number, r: number, frame: number): void {
    const p = this.front;
    p.disc(cx, cy, r + 1.6, darker(frame, 0.35));
    p.disc(cx, cy, r + 0.8, lighter(frame, 0.3));
    for (let y = Math.floor(cy - r); y <= cy + r; y++) {
      const half = Math.sqrt(Math.max(r * r - (y - cy) ** 2, 0));
      p.clear(Math.ceil(cx - half), y, Math.floor(cx + half) - Math.ceil(cx - half) + 1, 1);
    }
  }

  /** Open to the street: only a frame around the whole width. */
  openFront(color: number, { head = 6, side = 3, step = 2 }: { head?: number; side?: number; step?: number } = {}): void {
    const p = this.front;
    p.rect(0, 0, this.w, this.h, color);
    p.rect(0, this.h - 1, this.w, 1, lighter(color, 0.2));
    p.rect(0, 0, this.w, step, darker(color, 0.5));
    p.rect(0, 0, 1, this.h, lighter(color, 0.15));
    p.rect(this.w - 1, 0, 1, this.h, darker(color, 0.35));
    this.opening(side, step, this.w - side * 2, this.h - head - step, color);
  }

  /** A small board on the front, so that writing on it can be read. */
  label(x: number, y: number, text: string, board: number, ink: number, glow = 0.5): void {
    const w = textWidth(text) + 4;
    this.front.rect(x, y, w, 9, board, glow * 0.6);
    this.front.rect(x, y, w, 1, darker(board, 0.4), glow * 0.5);
    this.front.text(x + 2, y + 2, text, ink, glow * 1.6);
  }
}

/** Rows of goods on boards: `rows` shelves from row y up, `gap` texels apart. */
export function rack(p: Picture, rng: Rng, x: number, y: number, w: number, rows: number, gap: number, goods: readonly number[], board = 0x6a4a34, glow = GOODS): void {
  for (let k = 0; k < rows; k++) {
    const base = y + k * gap;
    p.rect(x, base, w, 1, board, glow * 0.8);
    for (let at = x + 1; at < x + w - 1; ) {
      const c = rng.pick(goods);
      const pw = Math.min(rng.int(2, 4), x + w - 1 - at);
      const ph = rng.int(Math.ceil(gap * 0.4), gap - 3);
      p.rect(at, base + 1, pw, ph, c, glow);
      p.rect(at + pw - 1, base + 1, 1, ph, darker(c, 0.35), glow);
      p.rect(at, base + ph, Math.max(1, pw - 1), 1, lighter(c, 0.45), glow);
      at += pw + (rng.chance(0.25) ? 1 : 0);
    }
  }
}

/** Short curtains over a door or a counter, `n` strips wide. */
export function noren(p: Picture, x: number, y: number, w: number, h: number, n: number, color: number, glow = 0.32): void {
  const strip = w / n;
  for (let k = 0; k < n; k++) {
    const from = Math.round(x + k * strip);
    const to = Math.round(x + (k + 1) * strip) - 1;
    p.rect(from, y, to - from, h, color, glow);
    p.rect(from, y, to - from, 1, darker(color, 0.35), glow * 0.7);
    p.rect(to - 1, y, 1, h, darker(color, 0.25), glow * 0.8);
    p.rect(from + 1, y + 1, 1, h - 2, lighter(color, 0.12), glow);
  }
  p.rect(x - 1, y + h, w + 2, 1, 0x3a2418);
}

/** A round paper lantern, 7 wide and 8 tall. */
export function lantern(p: Picture, x: number, y: number, color = 0xf0483a, glow = 1): void {
  p.rect(x + 1, y + 1, 5, 6, color, glow);
  p.rect(x, y + 2, 7, 4, color, glow * 0.85);
  p.rect(x + 2, y, 3, 1, 0x1a1626);
  p.rect(x + 2, y + 7, 3, 1, 0x1a1626);
  p.rect(x + 2, y + 2, 2, 4, lighter(color, 0.45), glow * 1.2);
  p.rect(x, y + 4, 7, 1, darker(color, 0.2), glow * 0.8);
}

/** A lamp on a wire from the ceiling: `y` is the bottom of its shade. */
export function pendant(p: Picture, x: number, y: number, shade: number, light = 0xffe6b0): void {
  p.rect(x + 2, y + 3, 1, SHOP.h - y - 3, 0x1a1626, 0.1);
  p.rect(x + 1, y + 2, 3, 1, shade, 0.3);
  p.rect(x, y + 1, 5, 1, shade, 0.3);
  p.rect(x, y, 5, 1, light, 1.6);
}

/** A plant in a pot, about 9 wide. */
export function pot(p: Picture, rng: Rng, x: number, y: number, tall = 12, clay = 0xa8583c, leaves: readonly number[] = [0x2f7a56, 0x3d9a68, 0x256048], glow = 0): void {
  p.rect(x + 2, y, 5, 5, clay, glow);
  p.rect(x + 1, y + 4, 7, 1, lighter(clay, 0.2), glow);
  p.rect(x + 6, y, 1, 4, darker(clay, 0.35), glow);
  for (let k = 0; k < 16; k++) {
    const a = rng.range(0.35, Math.PI - 0.35);
    const r = rng.range(1, tall - 5);
    p.rect(Math.round(x + 4 + Math.cos(a) * r * 0.6), Math.round(y + 5 + Math.sin(a) * r), 2, 1, rng.pick(leaves), glow);
  }
}
