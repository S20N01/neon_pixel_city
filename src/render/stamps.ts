/**
 * Pixel stamps shared by the hand-painted pictures (shopfronts, rooms):
 * window panes, people, shelves of goods, posters, plants and small sprites.
 * Sizes are in texels, 16 per metre. Pure module.
 */
import type { Rng } from '../core/rng';
import { darker, lighter, type Picture, type Swatch } from './picture';

/** Outlines and dark openings. */
export const INK = 0x0b0a18;

/** A window pane: frame with a lit top edge and a dark sill, then its interior colour. */
export function pane(p: Picture, x: number, y: number, w: number, h: number, frame: number, inside: number, glow: number): void {
  p.rect(x - 1, y - 1, w + 2, h + 2, frame);
  p.rect(x - 1, y + h, w + 2, 1, lighter(frame, 0.3));
  p.rect(x - 1, y - 2, w + 2, 1, darker(frame, 0.6));
  p.rect(x, y, w, h, inside, glow);
}

/** Diagonal reflections, so it reads as glass. */
export function glare(p: Picture, x: number, y: number, w: number, h: number, k = 0.2): void {
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const d = (((i - j + x) % 46) + 46) % 46;
      if (d < 4 || d === 6) p.tone(x + i, y + j, 1, 1, 0xd8e4ff, k);
    }
  }
}

export interface Person {
  hair: number;
  top: number;
  skin?: number;
  hat?: number;
  /** Seen from behind (customers at a counter). */
  back?: boolean;
}

/** Head and shoulders, 12 wide and 18 tall, standing on row y. */
export function person(p: Picture, x: number, y: number, { hair, top, skin = 0xe9a57e, hat, back = false }: Person, glow: number): void {
  p.rect(x + 1, y, 10, 10, top, glow);
  p.rect(x + 2, y + 10, 8, 1, top, glow);
  p.rect(x + 1, y, 1, 8, darker(top, 0.35), glow);
  p.rect(x + 10, y, 1, 8, darker(top, 0.35), glow);
  p.rect(x + 3, y + 11, 6, 6, back ? hair : skin, glow);
  p.rect(x + 3, y + 15, 6, 3, hat ?? hair, glow);
  p.rect(x + 2, y + 14, 1, 3, hair, glow);
  p.rect(x + 9, y + 14, 1, 3, hair, glow);
  if (hat !== undefined) p.rect(x + 2, y + 15, 8, 1, darker(hat, 0.25), glow);
  if (!back) {
    p.px(x + 4, y + 13, INK, glow);
    p.px(x + 7, y + 13, INK, glow);
  }
}

/** A shelf of goods: a board, its price strip, and products in runs of two to four, the way shops face them. */
export function shelf(p: Picture, rng: Rng, x: number, y: number, w: number, tall: number, goods: readonly number[], glow: number): void {
  p.rect(x, y, w, 1, 0x6a7488, glow);
  p.rect(x, y + 1, w, 1, 0xf8df5b, glow);
  let at = x;
  while (at < x + w - 1) {
    const c = rng.pick(goods);
    const pw = rng.int(2, 4);
    const ph = rng.int(Math.ceil(tall * 0.55), tall);
    for (let n = rng.int(2, 4); n > 0 && at + pw <= x + w; n--, at += pw) {
      p.rect(at, y + 2, pw, ph, c, glow);
      p.rect(at + pw - 1, y + 2, 1, ph, darker(c, 0.4), glow);
      if (pw > 2) p.rect(at, y + 2 + Math.floor(ph / 2), pw - 1, 1, lighter(c, 0.65), glow);
    }
    if (rng.chance(0.4)) at++;
  }
}

/** Small framed notice. */
export function poster(p: Picture, x: number, y: number, w: number, h: number, paper: number, glow = 0): void {
  p.rect(x - 1, y - 1, w + 2, h + 2, INK);
  p.rect(x, y, w, h, paper, glow);
}

export function plant(p: Picture, rng: Rng, x: number, y: number): void {
  p.rect(x + 1, y, 8, 6, 0x9a5238);
  p.rect(x, y + 5, 10, 2, 0xb4674a);
  p.rect(x + 8, y, 1, 5, 0x6f3826);
  for (let k = 0; k < 26; k++) {
    const a = rng.range(0.1, Math.PI - 0.1);
    const r = rng.range(1, 8);
    p.rect(Math.round(x + 4 + Math.cos(a) * r * 0.8), Math.round(y + 7 + Math.sin(a) * r), 2, 2, rng.pick([0x2f7a56, 0x3d9a68, 0x256048]));
  }
}

// ── Pixel sprites ───────────────────────────────────────────────

export const ONIGIRI = [
  '......ww......',
  '.....wwww.....',
  '....wwwwww....',
  '....wwwwww....',
  '...wwwwwwww...',
  '..wwwwwwwwww..',
  '..wwnnnnnnww..',
  '.wwwnnnnnnwww.',
  '.wwwnnnnnnwww.',
  '..wwnnnnnnww..',
];

export const CRAB = [
  '..#.....#..',
  '...#...#...',
  '..#######..',
  '.##.###.##.',
  '###########',
  '#.#######.#',
  '#.#.....#.#',
  '...##.##...',
];

export const SQUID = [
  '...##...',
  '..####..',
  '.######.',
  '##.##.##',
  '########',
  '..#..#..',
  '.#.##.#.',
  '#.#..#.#',
];

export const BOWL = [
  '........../../',
  '........././..',
  '..~.~.~././...',
  '.wwwwwwwwwww..',
  'rrrrrrrrrrrrr.',
  '.rrrrrrrrrrr..',
  '.rwrwrwrwrwr..',
  '..rrrrrrrrr...',
  '....wwwww.....',
];

export const SKULL = [
  '.....########.....',
  '...############...',
  '..##############..',
  '.################.',
  '.################.',
  '##################',
  '###....####....###',
  '###....####....###',
  '###....####....###',
  '.###..##..##..###.',
  '..#####....#####..',
  '...############...',
  '.....########.....',
  '.....#.##.##.#....',
  '.....#.##.##.#....',
  '......#######.....',
];

export const CAT = [
  '.k...k.....',
  '.kk.kk.....',
  '.kkkkk.....',
  '.ykkyk.....',
  '.kkkkk...k.',
  '..kkkk....k',
  '..kkkkk...k',
  '.kkkkkkk..k',
  '.kkkkkkkk.k',
  '.kkkkkkkkk.',
  '.kk.kkkkkk.',
];

export const MOTH = [
  '#.........#.',
  '##.#...#.##.',
  '###.#.#.###.',
  '####.#.####.',
  '.####.####..',
  '..#######...',
  '.####.####..',
  '.###.#.###..',
  '..#..#..#...',
];

/** One colour for a sprite drawn in `#`. */
export const solid = (color: number, look = 0): Record<string, Swatch> => ({ '#': [color, look] });
