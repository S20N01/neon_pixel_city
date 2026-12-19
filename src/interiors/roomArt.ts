/**
 * Brushes for the rooms' pictures: boards, tiles, neon lettering, shelves.
 * Everything is in texels, 16 per metre, y up. Pure module.
 */
import type { Rng } from '../core/rng';
import { darker, lighter, mixHex, Picture, textWidth } from '../render/picture';
import { INK } from '../render/stamps';
import { FACADE } from '../world/facade';

/** Texels per metre, as everywhere in the city. */
export const TX = FACADE.texels;
/** Metres → whole texels. */
export const tx = (metres: number): number => Math.max(1, Math.round(metres * TX));

/** A picture for a face of w × h metres. */
export function paint(w: number, h: number, draw: (p: Picture, w: number, h: number) => void): Picture {
  const p = new Picture(tx(w), tx(h));
  draw(p, p.width, p.height);
  return p;
}

/** A raised panel: lit along the top and left, shaded along the bottom and right. */
export function bevel(p: Picture, x: number, y: number, w: number, h: number, color: number, look = 0): void {
  p.rect(x, y, w, h, color, look);
  p.rect(x, y, w, 1, darker(color, 0.45), look);
  p.rect(x + w - 1, y, 1, h, darker(color, 0.3), look);
  p.rect(x, y + h - 1, w, 1, lighter(color, 0.28), look);
  p.rect(x, y, 1, h, lighter(color, 0.12), look);
}

/** A flat panel face in one go. */
export const panel = (w: number, h: number, color: number, look = 0): Picture => paint(w, h, (p, pw, ph) => bevel(p, 0, 0, pw, ph, color, look));

/** Boards running along x, `wide` texels each, with staggered joints and a little grain. */
export function boards(p: Picture, rng: Rng, x: number, y: number, w: number, h: number, color: number, wide = 5, long = 34): void {
  for (let j = 0, row = 0; j < h; j += wide, row++) {
    const tall = Math.min(wide, h - j);
    for (let i = -rng.int(0, long); i < w; i += long) {
      const from = Math.max(i, 0);
      const to = Math.min(i + long, w);
      const c = mixHex(darker(color, 0.22), lighter(color, 0.1), rng.next());
      p.rect(x + from, y + j, to - from, tall, c);
      p.rect(x + from, y + j, to - from, 1, darker(c, 0.3));
      if (i > 0) p.rect(x + from, y + j, 1, tall, darker(c, 0.38));
      for (let n = rng.int(1, 3); n > 0; n--) {
        const at = rng.int(from, to);
        p.rect(x + at, y + j + rng.int(1, Math.max(1, tall - 1)), Math.min(rng.int(3, 9), to - at), 1, darker(c, 0.16));
      }
    }
  }
}

/** Upright boards. */
export function uprights(p: Picture, rng: Rng, x: number, y: number, w: number, h: number, color: number, wide = 6): void {
  for (let i = 0; i < w; i += wide) {
    const c = mixHex(darker(color, 0.15), lighter(color, 0.08), rng.next());
    p.rect(x + i, y, Math.min(wide, w - i), h, c);
    p.rect(x + i, y, 1, h, darker(c, 0.45));
    if (rng.chance(0.4)) p.rect(x + i + rng.int(2, Math.max(2, wide - 2)), y + rng.int(2, Math.max(3, h - 10)), 1, rng.int(4, 9), darker(c, 0.2));
  }
}

/** Square tiles with grout; `spread` is how much they differ from each other. */
export function tiles(p: Picture, rng: Rng, x: number, y: number, w: number, h: number, size: number, color: number, spread = 0.12, grout = darker(color, 0.4)): void {
  p.rect(x, y, w, h, grout);
  for (let j = 0; j < h; j += size) {
    for (let i = 0; i < w; i += size) {
      const c = mixHex(darker(color, spread), lighter(color, spread * 0.8), rng.next());
      const tw = Math.min(size - 1, w - i);
      const th = Math.min(size - 1, h - j);
      p.rect(x + i, y + j, tw, th, c);
      p.rect(x + i, y + j + th - 1, tw, 1, lighter(c, 0.12));
    }
  }
}

export function bricks(p: Picture, rng: Rng, x: number, y: number, w: number, h: number, color: number, mortar = darker(color, 0.45)): void {
  p.rect(x, y, w, h, mortar);
  for (let j = 0, row = 0; j < h; j += 4, row++) {
    for (let i = row % 2 ? -5 : 0; i < w; i += 10) {
      const from = Math.max(i, 0);
      const c = mixHex(darker(color, 0.2), lighter(color, 0.12), rng.next());
      const bw = Math.min(i + 9, w) - from;
      const bh = Math.min(3, h - j);
      if (bw > 0) p.rect(x + from, y + j, bw, bh, c), p.rect(x + from, y + j + bh - 1, bw, 1, lighter(c, 0.1));
    }
  }
}

/** Wear: random dark and light scratches over what is there. */
export function scuff(p: Picture, rng: Rng, n: number, k = 0.25, dark = 0x05040c, light = 0xd8d4ea): void {
  for (let i = 0; i < n; i++) p.tone(rng.int(0, p.width), rng.int(0, p.height), rng.int(1, 4), 1, rng.chance(0.65) ? dark : light, k * rng.range(0.4, 1));
}

/** Shade where a wall meets the ceiling, the floor and its neighbours. */
export function corners(p: Picture): void {
  for (let i = 0; i < 6; i++) {
    const k = 0.34 * (1 - i / 6);
    p.tone(i, 0, 1, p.height, INK, k);
    p.tone(p.width - 1 - i, 0, 1, p.height, INK, k);
    p.tone(0, p.height - 1 - i, p.width, 1, INK, k * 1.3);
  }
  p.tone(0, 0, p.width, 2, INK, 0.4);
}

/** Neon lettering: a bright core on a tinted backing, so it also reads where it doesn't bloom. Returns its width. */
export function neon(p: Picture, x: number, y: number, text: string, color: number, scale = 2, glow = 1.5): number {
  // The wall behind the tubes catches some of their light.
  p.tone(x - 3, y - 3, textWidth(text, scale) + 6, 5 * scale + 6, color, 0.16);
  p.tone(x - 1, y - 1, textWidth(text, scale) + 2, 5 * scale + 2, color, 0.2);
  p.text(x + 1, y - 1, text, darker(color, 0.7), 0, scale);
  p.text(x, y, text, lighter(color, 0.25), glow, scale);
  return textWidth(text, scale);
}

/** Neon in the middle of a picture. */
export const neonAcross = (p: Picture, y: number, text: string, color: number, scale = 2, glow = 1.5): number =>
  neon(p, Math.round((p.width - textWidth(text, scale)) / 2), y, text, color, scale, glow);

const CANS = [0x3d9a4a, 0xe8483e, 0x8a4a24, 0xf8a53a, 0xfff6e0, 0x3fa8e0, 0xf07ab8, 0x8a5ac8];

/** A lit cooler full of bottles and cans behind two glass doors. */
export function cooler(p: Picture, rng: Rng, x: number, y: number, w: number, h: number, glow = 0.5, light = 0x9fdcf4): void {
  p.rect(x, y, w, h, darker(light, 0.35), glow * 0.8);
  p.rect(x, y + h - 2, w, 2, 0xffffff, glow * 1.5);
  for (let at = y; at + 8 <= y + h - 2; at += 9) {
    p.rect(x, at, w, 1, 0x5f7f98, glow);
    for (let i = x + 1; i + 2 < x + w; ) {
      const c = rng.pick(CANS);
      const bottle = rng.chance(0.5);
      for (let n = rng.int(2, 4); n > 0 && i + 2 < x + w; n--, i += 3) {
        p.rect(i, at + 1, 2, bottle ? 4 : 4, c, glow);
        p.px(i, at + 3, lighter(c, 0.7), glow);
        if (bottle) p.px(i, at + 5, c, glow), p.px(i, at + 6, 0xffffff, glow);
        else p.rect(i, at + 5, 2, 1, 0xd8dcea, glow);
      }
    }
  }
  const mid = x + Math.floor(w / 2);
  p.rect(mid, y, 1, h, 0x55607c);
  p.rect(mid - 2, y + Math.floor(h * 0.35), 1, Math.floor(h * 0.3), 0xeaf2ff, glow);
  p.rect(mid + 2, y + Math.floor(h * 0.35), 1, Math.floor(h * 0.3), 0xeaf2ff, glow);
}

/** A row of book spines standing on row y. */
export function books(p: Picture, rng: Rng, x: number, y: number, w: number, tall: number, look = 0): void {
  for (let i = 0; i < w; ) {
    const c = rng.pick([0x8a3a4a, 0x2f5a6a, 0xd8b060, 0x4a4f8a, 0x3d7a5a, 0xe4dcc8, 0x6a3a7a, 0xc8643c]);
    const bw = Math.min(rng.int(1, 3), w - i);
    const bh = rng.int(Math.ceil(tall * 0.65), tall);
    p.rect(x + i, y, bw, bh, c, look);
    p.px(x + i, y + bh - 2, lighter(c, 0.5), look);
    i += bw;
    if (rng.chance(0.12)) i += rng.int(1, 3);
  }
}

/** Paper strips with scribbled lines: menus, notes, receipts. */
export function slips(p: Picture, rng: Rng, x: number, y: number, n: number, tall: number, gap = 5, colors: readonly number[] = [0xfff0dc, 0xffe08a, 0xfff0dc, 0xffc8b0]): void {
  for (let k = 0; k < n; k++) {
    const c = rng.pick(colors);
    const at = x + k * gap;
    p.rect(at, y, gap - 2, tall, c);
    p.rect(at, y, gap - 2, 1, darker(c, 0.3));
    for (let j = y + 2; j < y + tall - 1; j += 2) p.px(at + rng.int(0, gap - 3), j, 0x8a1f1c), p.px(at + 1, j, 0x8a1f1c);
  }
}
