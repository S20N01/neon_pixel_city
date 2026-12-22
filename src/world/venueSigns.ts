/**
 * The big signs over the six venues, 18 × 4.5 metres each: a painted board
 * with something going on in it, and the title in letters that stand out
 * from it. Texels, 16 per metre. Pure module.
 */
import type { LandmarkId } from '../config';
import { Rng } from '../core/rng';
import { kana, kanaDown } from '../render/kana';
import { blink, darker, lighter, mixHex, Picture, textWidth, type Swatch } from '../render/picture';
import { CRAB, INK, MOTH, ONIGIRI, SKULL, solid, SQUID } from '../render/stamps';
import { blocks, halo, outlines, titleHeight, titleWidth, tubes } from '../render/tubes';

/** Texels of a board. */
export const BOARD = { w: 288, h: 72 } as const;

export interface VenueSign {
  board: Picture;
  /** Nothing but the title, in its place on the board. */
  letters: Picture;
}

/** Paints the board `b` and the title `l`. */
type Painter = (b: Picture, l: Picture, rng: Rng) => void;

const { w: W, h: H } = BOARD;

// ── Shared pieces ───────────────────────────────────────────────

/** Sheet metal with seams and a folded edge. */
function sheet(p: Picture, color: number): void {
  p.rect(0, 0, W, H, color);
  for (let y = 7; y < H; y += 8) p.rect(0, y, W, 1, darker(color, 0.3));
  for (let x = 47; x < W - 2; x += 48) p.rect(x, 0, 1, H, darker(color, 0.5)), p.rect(x + 1, 0, 1, H, lighter(color, 0.1));
}

/** A tube along the edge, `inset` texels in, with its corners cut. */
function frame(p: Picture, inset: number, color: number, look: number): void {
  const [w, h] = [W - inset * 2, H - inset * 2];
  p.box(inset + 1, inset + 1, w - 2, h - 2, darker(color, 0.55), 0.18);
  for (const [x, y, fw, fh] of [[3, 0, w - 6, 1], [3, h - 1, w - 6, 1], [0, 3, 1, h - 6], [w - 1, 3, 1, h - 6]] as const) p.rect(inset + x, inset + y, fw, fh, color, look);
  for (const [x, y] of [[1, 2], [2, 1], [w - 2, 2], [w - 3, 1], [1, h - 3], [2, h - 2], [w - 2, h - 3], [w - 3, h - 2]] as const) p.px(inset + x, inset + y, color, look);
}

/** Bulbs all around, their light running clockwise. */
function bulbs(p: Picture, inset: number, color: number, gap = 6): void {
  const [w, h] = [W - inset * 2 - 3, H - inset * 2 - 3];
  const n = Math.floor((w + h) / gap) * 2;
  for (let k = 0; k < n; k++) {
    const d = (k / n) * 2 * (w + h);
    const [x, y] = d < h ? [0, d] : d < h + w ? [d - h, h] : d < 2 * h + w ? [w, h - (d - h - w)] : [w - (d - 2 * h - w), 0];
    const [bx, by] = [inset + Math.round(x), inset + Math.round(y)];
    p.rect(bx - 1, by - 1, 5, 5, darker(color, 0.8));
    p.rect(bx, by, 3, 3, color, blink((k % 4) as 0));
    p.px(bx + 1, by + 1, 0xffffff, 0.9);
  }
}

/** Lettering with a tube's glow around it. */
function glowing(p: Picture, x: number, y: number, text: string, color: number, look: number, scale = 2): void {
  p.tone(x - 2, y - 2, textWidth(text, scale) + 4, 5 * scale + 4, color, 0.16);
  p.text(x + 1, y - 1, text, darker(color, 0.75), 0, scale);
  p.text(x, y, text, color, look, scale);
}

/** Colour at `t` (0..1) of a row of colours, in steps. */
const ramp = (colors: readonly number[], t: number): number => colors[Math.min(colors.length - 1, Math.max(0, Math.floor(t * colors.length)))]!;

// ── The six ─────────────────────────────────────────────────────

/** A steaming bowl in tubes: 56 wide, 60 high. */
function bowl(p: Picture, x: number, y: number): void {
  const red: Swatch = [0xff4a38, 1.5];
  const gold: Swatch = [0xffc84a, 1.4];
  // The bowl, with the maze pattern every noodle bar has.
  for (let j = 0; j < 20; j++) {
    const half = Math.round(8 + 18 * Math.sqrt(j / 19));
    p.rect(x + 27 - half, y + 3 + j, half * 2, 1, 0x7a1c20, 0.3);
    p.rect(x + 27 - half, y + 3 + j, 2, 1, ...red), p.rect(x + 25 + half, y + 3 + j, 2, 1, ...red);
  }
  p.rect(x + 17, y, 20, 2, ...red), p.rect(x, y + 22, 54, 2, ...red);
  for (let k = 0; k < 6; k++) p.box(x + 6 + k * 7, y + 14, 5, 5, ...gold), p.rect(x + 8 + k * 7, y + 16, 3, 1, ...gold);
  // What is in it: noodles, half an egg, a slice of fish cake.
  for (let i = 4; i < 50; i++) for (const lift of [0, 3]) p.px(x + i, y + 25 + lift + Math.round(Math.sin(i * 0.55 + lift) * 1.2), ...gold);
  p.disc(x + 13, y + 30, 5, 0xfff4e0, 1.1), p.disc(x + 13, y + 30, 2.4, 0xff9a2a, 1.3);
  p.disc(x + 25, y + 30, 4.4, 0xfff4f4, 1.1), p.disc(x + 25, y + 30, 2.6, 0xff6aa8, 1.3, 1.4);
  // Chopsticks pull noodles up and let them down again.
  for (const [way, lift] of [[4, 0], [5, 5]] as const) {
    const on = blink(way);
    for (const d of [0, 4]) p.line(x + 34, y + 38 + lift + d, x + 55, y + 47 + lift + d * 1.6, 0xffb070, on);
    for (let k = 0; k < 4; k++) for (let j = 27; j < 39 + lift; j++) p.px(x + 34 + k * 2 + (j % 6 < 3 ? 0 : 1), y + j, gold[0], on);
  }
  // Steam climbs in four steps.
  for (const [sx, late] of [[8, 0], [17, 2], [27, 1]] as const) {
    for (let j = 0; j < 18; j++) p.rect(x + sx + Math.round(Math.sin(j * 0.6 + sx) * 1.6), y + 38 + j, 2, 1, 0xffe4d0, blink(((Math.floor(j / 4.5) + late) % 4) as 0));
  }
}

/** Rooftops against the evening sky. */
function rooftops(p: Picture, rng: Rng): void {
  for (const [shade, low, high] of [[0x2c1a58, 14, 26], [0x150c30, 5, 13]] as const) {
    for (let x = 0; x < W; ) {
      const w = rng.int(12, 30);
      const h = rng.int(low, high);
      p.rect(x, 0, w, h, shade, 0.12);
      p.rect(x, h - 1, w, 1, lighter(shade, 0.22), 0.2);
      if (rng.chance(0.4)) p.rect(x + rng.int(2, w - 4), h, 1, rng.int(3, 7), shade, 0.12);
      for (let j = 2; j < h - 3; j += 4) for (let i = 2; i < w - 2; i += 4) if (rng.chance(0.34)) p.rect(x + i, j, 2, 2, rng.pick([0xffc870, 0xffa050, 0xb8d8ff, 0xff8ac8]), rng.chance(0.06) ? blink(6) : 0.9);
      x += w;
    }
  }
}

/** A cat, seen from the front. */
const SITTING = ['.#...#.......', '.##.##.......', '.#####.......', '.#o#o#.......', '.#####.......', '..###........', '..####.......', '..#####......', '.#######.....', '.#######.....', '.########....'];

const PAINTERS: Record<LandmarkId, Painter> = {
  /** Red lacquer, orange tubes and a bowl that never gets cold. */
  noodle(b, l, rng) {
    for (let y = 0; y < H; y += 9) b.rect(0, y, W, 9, mixHex(0x3c1218, 0x2a0b12, rng.next())), b.rect(0, y, W, 1, 0x16060a);
    frame(b, 3, 0xff4a38, 1.4), frame(b, 7, 0xf8c84a, 0.7);
    bowl(b, 14, 9);
    const at = 80;
    const hot = titleWidth('NEON ', 3);
    const ink = (x: number, _: number, i: number): Swatch => [x < hot ? 0xff3f6a : 0xff7a2a, i === 6 ? blink(6) : 1.45];
    tubes(l, at, 37, 'NEON NOODLES', ink);
    halo(b, l, x => (x - at < hot ? 0xff3f6a : 0xff7a2a));
    glowing(b, at, 15, 'HOT BROTH', 0xffd890, 1.3);
    // The word itself, on red paper.
    b.rect(at + 82, 11, 72, 20, 0xe03020, 0.75), b.box(at + 82, 11, 72, 20, 0x7a1410, 0.3);
    kana(b, at + 87, 14, 'ラーメン', 0xfff4e0, 1.5, 2);
    b.text(at + 166, 15, 'OPEN', 0x7af0a0, blink(4), 2);
  },

  /** A marquee: gold running into pink, bulbs chasing each other, invaders marching. */
  arcade(b, l, rng) {
    b.rect(0, 0, W, H, 0x1c0f3c);
    for (let k = 0; k < 90; k++) b.px(rng.int(8, W - 8), rng.int(8, H - 8), rng.pick([0x6a4ac0, 0x42e8e0, 0xf04fa8]), rng.range(0.3, 1));
    // The floor of some game runs to the horizon.
    for (let y = 8; y < 34; y++) {
      const near = 1 / (1 + (y - 8) * 0.16);
      if ([8, 9, 13, 18, 22, 25, 28, 30, 32].includes(y)) b.rect(6, y, W - 12, 1, 0x7a34c8, 0.35);
      for (let i = -14; i <= 14; i++) b.px(Math.round(W / 2 + i * 62 * near), y, 0x7a34c8, 0.35);
    }
    bulbs(b, 3, 0xffd86a);
    const x = Math.round((W - titleWidth('PIXEL PALACE', 4)) / 2);
    blocks(b, x + 3, 33, 'PIXEL PALACE', 4, () => [0x5a1470, 0.25]), blocks(b, x + 2, 34, 'PIXEL PALACE', 4, () => [0x8a1f88, 0.35]);
    const gold = [0xa838d8, 0xf04fa8, 0xff5f7a, 0xff9a3c, 0xffd23e, 0xfff3a0];
    blocks(l, x, 36, 'PIXEL PALACE', 4, (_, y) => [ramp(gold, y / titleHeight(4)), 1.35]);
    halo(b, l, () => 0xf04fa8, 4, 0.3);
    // The invader waves its arms.
    const march = (at: number, rows: readonly string[], color: number): void => {
      rows.forEach((row, j) => [...row].forEach((c, i) => c === '#' && b.rect(at + i * 2, 12 + (rows.length - 1 - j) * 2, 2, 2, color, 1.3)));
    };
    march(28, CRAB, 0x42e8e0), march(W - 46, SQUID, 0x65f0a0);
    for (const [ax, way] of [[24, 4], [52, 4], [24, 5], [52, 5]] as const) b.rect(ax - 1, way === 4 ? 23 : 13, 3, 4, 0x42e8e0, blink(way));
    glowing(b, 62, 15, 'INSERT COIN', 0xffe45b, blink(4)), glowing(b, 154, 15, 'STAY AWHILE', 0x42e8e0, 1.3);
  },

  /** A terminal somebody left logged in. */
  hacker(b, l, rng) {
    b.rect(0, 0, W, H, 0x06120e);
    for (let y = 3; y < H - 10; y += 6) for (let x = 8, n = 0; x < W - 24; x += rng.int(6, 15), n++) if (rng.chance(0.55)) b.text(x, y, rng.pick(['0', '1', '01', '10', 'A7', 'F0', '7E']), 0x1c5a3c, 0.35);
    b.rect(0, H - 9, W, 9, 0x123326, 0.3), b.text(8, H - 7, 'NULL:/ROOT', 0x65f69a, 0.9);
    for (let k = 0; k < 3; k++) b.rect(W - 10 - k * 8, H - 7, 5, 5, [0xff5a5a, 0xf8df5b, 0x65f69a][k]!, 0.9);
    b.box(0, 0, W, H, 0x2fae70, 0.8), b.rect(0, H - 10, W, 1, 0x2fae70, 0.8);
    SKULL.forEach((row, j) => [...row].forEach((c, i) => c === '#' && b.rect(12 + i * 2, 14 + (SKULL.length - 1 - j) * 2, 2, 2, 0x65f69a, j > 8 && j < 13 ? 1.1 : 1.35)));
    for (const ex of [22, 36]) b.rect(ex, 32, 3, 3, 0xff3f6a, blink(7));
    const at = 60;
    blocks(l, at, 29, 'NULL SPACE', 4, (_, y) => [y % 2 ? 0x8affb8 : 0x35c878, 1.3]);
    // Three rows have slipped, and the colours come apart around them.
    for (const [y, h, by] of [[34, 3, 3], [44, 2, -4], [51, 2, 2]] as const) slip(l, y, h, by);
    for (const [by, c] of [[-1, 0xf04fa8], [1, 0x42a8e8]] as const) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (l.has(x - by, y) && !l.has(x, y)) b.px(x, y, c, 0.7);
    b.rect(at - 2, 11, 176, 13, 0x06120e);
    b.text(at, 12, '> ACCESS GRANTED', 0x65f69a, 1.2, 2), b.rect(at + 130, 12, 6, 10, 0x9affc8, blink(7));
  },

  /** The chain's lit box: you can see it from the other end of town, and that is the point. */
  shop(b, l) {
    const paper: Swatch = [0xf6f1df, 0.62];
    b.rect(0, 0, W, H, ...paper);
    for (let x = 71; x < W; x += 72) b.rect(x, 0, 1, H, 0xd8d0b8, 0.5);
    for (const [y, h, c] of [[4, 3, 0xf8b830], [8, 2, 0xe03a28], [H - 7, 3, 0xf8b830], [H - 10, 2, 0xe03a28]] as const) b.rect(0, y, W, h, c, 0.8);
    b.box(0, 0, W, H, 0x8a7a50);
    // Their mascot is glad to see you at any hour.
    b.disc(37, 36, 24, 0xe03a28, 0.8), b.disc(37, 36, 21, 0xff5a40, 0.8);
    ONIGIRI.forEach((row, j) => [...row].forEach((c, i) => c !== '.' && b.rect(16 + i * 3, 21 + (ONIGIRI.length - 1 - j) * 3, 3, 3, c === 'w' ? 0xfffdf4 : 0x1d3a2c, c === 'w' ? 1 : 0.2)));
    for (const ex of [30, 42]) b.rect(ex, 38, 3, 4, INK), b.px(ex + 2, 41, 0xffffff, 1);
    b.rect(35, 36, 5, 1, 0xc02a20, 0.5), b.rect(27, 35, 3, 2, 0xff9a8a, 0.8), b.rect(45, 35, 3, 2, 0xff9a8a, 0.8);
    const red = titleWidth('24/7 ', 4);
    const x = 72;
    blocks(b, x + 1, 27, '24/7 MART', 4, () => [0xc8b890, 0.4]);
    blocks(l, x, 28, '24/7 MART', 4, at => [at < red ? 0xe02a1c : 0x0f8a7a, 0.72]);
    b.text(x, 14, 'EVERYTHING YOU NEED', 0x3a4a60, 0.12, 2);
    b.rect(238, 13, 38, 12, 0x0f8a7a, 0.8), b.text(242, 14, 'OPEN', 0xffffff, 1.3, 2);
  },

  /** The evening sky over the rooftops, and whoever lives up there. */
  apartment(b, l, rng) {
    const sky = [0x5a2a78, 0x4a2478, 0x3a2070, 0x2a1a60, 0x1e1450, 0x150f40];
    for (let y = 0; y < H; y++) b.rect(0, y, W, 1, ramp(sky, y / H), 0.4);
    for (let k = 0; k < 40; k++) b.px(rng.int(4, W - 4), rng.int(34, H - 3), 0xe8e0ff, rng.chance(0.3) ? blink(rng.int(0, 3) as 0) : rng.range(0.5, 1.2));
    const [mx, my] = [243, 43];
    for (const [r, k] of [[25, 0.45], [22, 0.6]] as const) b.disc(mx, my, r, 0x5a3a90, k);
    b.disc(mx, my, 19, 0xffeec0, 1);
    for (const [cx, cy, r] of [[-8, 9, 3.2], [9, 5, 4], [-3, 14, 2], [5, 13, 1.6]] as const) b.disc(mx + cx, my + cy, r, 0xf0d49a, 0.9);
    rooftops(b, rng);
    // A cat against the moon, with a tail that is up, then down.
    b.rect(mx - 17, 0, 34, 30, 0x150c30, 0.12), b.rect(mx - 17, 30, 34, 1, 0x4a2e88, 0.3), b.rect(mx - 17, 31, 6, 7, 0x150c30, 0.12);
    for (const [i, j] of [[4, 5], [12, 5], [20, 5], [28, 5], [4, 13], [20, 13], [12, 21], [28, 21]] as const) b.rect(mx - 17 + i, j, 3, 4, 0xffb060, 0.9);
    b.sprite(mx - 5, 31, SITTING, { '#': [0x0c0820, 0.05], o: [0xffe45b, 1.5] });
    for (const [way, i, j] of [[4, 0, 1], [4, 1, 2], [4, 1, 3], [4, 1, 4], [4, 1, 5], [4, 0, 6], [5, 1, 0], [5, 2, 0], [5, 3, 0], [5, 4, 1], [5, 4, 2]] as const) b.px(mx + 4 + i, 31 + j, 0x6a48b8, blink(way));
    // The house's own little sign.
    b.rect(13, 21, 14, 41, 0xff5aa8, 0.7), b.box(13, 21, 14, 41, 0x7a1f58, 0.3);
    kanaDown(b, 16, 59, 'アパート', 0xffffff, 1.5, 1, 2);
    frame(b, 3, 0xb48aff, 1.2);
    const x = 44;
    tubes(l, x, 38, 'HOME / 08', (at, _, i) => [at > titleWidth('HOME ', 3) && at < titleWidth('HOME /', 3) ? 0xff8ac8 : 0xa87aff, i === 8 ? blink(6) : 1.5]);
    halo(b, l, () => 0x9b5de5);
    glowing(b, x, 21, 'YOUR LITTLE CORNER', 0xffd890, 1.2);
  },

  /** A sun that never quite sets, and tonight's sound underneath. */
  club(b, l, rng) {
    sheet(b, 0x0c1230);
    frame(b, 3, 0x42e8e0, 1.4);
    const dusk = [0x8a2ad0, 0xc83ac0, 0xf04fa8, 0xff6a7a, 0xff9a5a, 0xffc84a, 0xfff08a];
    const [sx, sy, r] = [41, 37, 25];
    for (let y = -r; y <= r; y++) {
      // The lower half sinks into the sea, one gap wider than the last.
      if (y < 6 && ((6 - y) % 7) < 1 + (6 - y) / 9) continue;
      const half = Math.sqrt(r * r - y * y);
      b.rect(Math.round(sx - half), sy + y, Math.round(half * 2), 1, ramp(dusk, (y + r) / (2 * r + 1)), 1.05);
    }
    b.sprite(sx - 5, sy + 2, MOTH, solid(0x2a0c3a, 0.1));
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      if (Math.sin(a) < -0.75) continue;
      for (let d = 28; d < 31; d++) b.px(Math.round(sx + Math.cos(a) * d), Math.round(sy + Math.sin(a) * d), 0xffb06a, blink((k % 4) as 0));
    }
    const x = 78;
    const width = titleWidth('AFTERGLOW', 4);
    const hue = (at: number): number => ramp([0x42e8e0, 0x5ac8f0, 0x7aa8ff, 0xa888ff, 0xd070f0, 0xf060d0, 0xff5ab0], at / width);
    outlines(l, x, 33, 'AFTERGLOW', 4, at => [hue(at), 1.6], 0x101838);
    halo(b, l, at => hue(at - x), 5, 0.3);
    glowing(b, x, 14, 'TONIGHT IS YOURS', 0xd8f8ff, 1.2);
    // Levels: what is always there, and what comes and goes.
    for (let k = 0; k < 11; k++) {
      const steady = rng.int(1, 3);
      const most = rng.int(4, 7);
      for (let j = 0; j < most; j++) b.rect(212 + k * 6, 11 + j * 3, 4, 2, ramp([0x42e8e0, 0x42e8e0, 0x9a8aff, 0xf04fa8], j / 7), j < steady ? 1.2 : blink(((k * 3 + j) % 4) as 0));
    }
  },
};

/** Pushes `h` rows from `y` up sideways. */
function slip(p: Picture, y: number, h: number, by: number): void {
  for (let j = y; j < y + h; j++) {
    const row = p.data.slice(j * p.width * 4, (j + 1) * p.width * 4);
    p.clear(0, j, p.width, 1);
    for (let x = 0; x < p.width; x++) if (x + by >= 0 && x + by < p.width) p.data.set(row.subarray(x * 4, x * 4 + 4), (j * p.width + x + by) * 4);
  }
}

export function paintVenueSign(id: LandmarkId): VenueSign {
  const board = new Picture(W, H);
  const letters = new Picture(W, H);
  PAINTERS[id](board, letters, new Rng(id.length * 97 + id.charCodeAt(0)));
  return { board, letters };
}

/** What colour the edges of the letters are, seen from the side. */
export const LETTER_EDGE: Record<LandmarkId, Swatch> = {
  noodle: [0xc8481c, 0.6],
  arcade: [0xc03a98, 0.6],
  hacker: [0x1f8a54, 0.6],
  shop: [0x9a2a20, 0.3],
  apartment: [0x6a48b8, 0.6],
  club: [0x4a68c8, 0.6],
};
