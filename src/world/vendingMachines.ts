/**
 * The vending machines on the pavements, in sets 2.4 metres wide and 0.74
 * deep. Each kind carries something on its roof that you can tell from down
 * the street. Parts painted with PAINT take the colour of the house next door.
 */
import { Rng } from '../core/rng';
import { bevel, paint, panel, TX } from '../render/brushes';
import { kana, kanaWidth } from '../render/kana';
import { smooth, type Model, type Modeller, type Vec } from '../render/Modeller';
import { LIVE_KIND } from '../render/paintedMaterial';
import { blink, darker, lighter, PAINT, Picture, textWidth, type Swatch } from '../render/picture';
import { INK } from '../render/stamps';
import type { VendingKind } from './cityLayout';
import { facingRoad, flowing, lantern, STEEL, steam, umbrella } from './parts';
import { cat, COATS } from './shops/cats';

const TALL = 1.9;
/** The instance colours whatever is left in PAINT; the greys shade it. */
const COAT = 0xd0d0d0;
const GOODS = [0xe8382e, 0x2f8fe0, 0xf89a2a, 0x3fc070, 0xf4e04a, 0x9a4ae0];

const LOGOS = {
  bolt: ['....##', '...##.', '..##..', '.#####', '...##.', '..##..', '.##...'],
  bowl: ['..#..#..', '...#..#.', '..#..#..', '........', '########', '########', '.######.', '..####..'],
  umbrella: ['...#...', '.#####.', '#######', '#######', '...#...', '...#...', '.#.#...', '..#....'],
  paw: ['..#..#..', '.##..##.', '.##..##.', '#..##..#', '#.####.#', '.######.', '.######.', '..#..#..'],
  flake: ['...#...', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '...#...'],
  gear: ['..#.#..', '.#####.', '###.###', '.#...#.', '###.###', '.#####.', '..#.#..'],
} as const;

/** A metal box behind a painted front. From the side street you see its back: the brand, a grille, and what people have stuck on it. */
function cabinet(m: Modeller, x: number, front: Picture, color: number, look: number, logo: keyof typeof LOGOS): void {
  const [wide, tall, deep] = [front.width / TX, front.height / TX, 0.72];
  const metal = (w: number): Picture =>
    paint(w, tall, (p, pw, ph) => {
      bevel(p, 0, 0, pw, ph, color, look);
      for (let y = 3; y < 10; y += 2) p.rect(2, y, pw - 4, 1, darker(color, 0.5), look);
    });
  const back = metal(wide);
  const rows = LOGOS[logo];
  const [w, h] = [back.width, back.height];
  back.tone(1, 11, w - 2, 1, INK, 0.3), back.tone(1, h - 3, w - 2, 1, INK, 0.2);
  const pale = ((color >> 8) & 255) > 180;
  back.sprite(Math.round(w / 2 - rows[0].length), 13, rows, { '#': [pale ? darker(color, 0.45) : lighter(color, 0.55), look] }, 2);
  back.rect(w - 6, 11, 4, 3, 0xf8df5b), back.rect(w - 5, 12, 1, 1, INK), back.rect(2, 10, 3, 3, 0xff6aa8), back.px(3, 11, 0xffffff);
  m.box(wide, tall, deep, x, 0, 0, { front, back, sides: metal(deep), top: [darker(color, 0.35), look] });
}

/** The lit board across the top of a machine. */
function board(p: Picture, y: number, h: number, back: Swatch, text: string, ink: Swatch): void {
  p.rect(1, y, p.width - 2, h, ...back);
  p.text(Math.round((p.width - textWidth(text)) / 2), y + Math.floor((h - 5) / 2), text, ...ink);
}

/** A window with a tube of light along its upper edge. */
function lit(p: Picture, x: number, y: number, w: number, h: number, light: number, glow = 0.42): void {
  p.rect(x, y, w, h, light, glow);
  p.rect(x, y + h - 1, w, 1, lighter(light, 0.8), 1.02);
}

/** Everything drops behind this. */
function flap(p: Picture, x: number, y: number, w: number, metal: Swatch = [0x8a8a8a, PAINT]): void {
  p.rect(x, y, w, 4, INK);
  p.rect(x, y + 4, w, 1, ...metal);
}

/** The slot for coins, a button and the display. */
function till(p: Picture, x: number, y: number): void {
  p.rect(x, y, 5, 5, 0x20243f);
  p.rect(x + 1, y + 3, 3, 1, 0x7dffb0, 1.5);
  p.px(x + 1, y + 1, 0xe4e8f4);
  p.px(x + 3, y + 1, 0x42e8e0, 1.3);
}

/** Three shelves of cans, `x` to `x + 12`, with a price under every one. */
function cans(p: Picture, rng: Rng, x: number, y: number, colors: readonly number[], lights: readonly number[]): void {
  for (let row = 0; row < 3; row++) {
    const at = y + row * 4;
    p.rect(x - 1, at, 14, 1, 0x4a5a80, 0.4);
    for (let i = x; i < x + 12; i += 3) {
      const can = rng.pick(colors);
      p.rect(i, at + 1, 2, 3, can, 0.75);
      p.px(i, at + 2, lighter(can, 0.6), 0.9);
      p.px(i, at, rng.pick(lights), 1.5);
    }
  }
}

/** Cold drinks in the owner's colour, snacks next to them, and a bin for the bottles. */
function cold(m: Modeller): void {
  const rng = new Rng(23);
  const DARK = 0x3b4170;
  const drinks = paint(1, TALL, (p, w, h) => {
    bevel(p, 0, 0, w, h, COAT, PAINT), p.rect(0, 0, w, 1, INK);
    board(p, 22, 7, [0xfff6e0, 0.95], 'ZAP', [0xc81f4a, 0.5]);
    lit(p, 1, 8, 14, 13, 0xb8dcf4), cans(p, rng, 2, 8, GOODS, [0xff5a6a, 0x7fd0ff]);
    flap(p, 1, 2, 8), till(p, 10, 2);
  });
  const snacks = paint(0.94, TALL, (p, w, h) => {
    bevel(p, 0, 0, w, h, DARK), p.rect(0, 0, w, 1, INK);
    board(p, 22, 7, [0xff9a4c, 0.95], 'EAT', [0x3a1030, 0.2]);
    p.rect(1, 5, 9, 16, 0xf8dcb0, 0.34);
    for (let y = 5; y < 21; y += 4) {
      p.rect(1, y, 9, 1, 0x8a7a94, 0.4);
      for (let x = 1; x < 10; x += 3) {
        const bag = rng.pick(GOODS);
        p.rect(x, y + 1, 2, 3, bag, 0.65), p.rect(x, y + 2, 2, 1, lighter(bag, 0.55), 0.7);
      }
    }
    p.rect(11, 16, 3, 3, 0x7dffb0, 1.1);
    for (let y = 10; y < 15; y += 2) for (let x = 11; x < 14; x++) p.px(x, y, x === 12 ? 0x8f9ac8 : 0xd8e0ff, 0.5);
    p.rect(12, 7, 1, 2, INK), p.rect(2, 1, 8, 3, INK), p.rect(2, 4, 8, 1, lighter(DARK, 0.4));
  });
  cabinet(m, -0.69, drinks, COAT, PAINT, 'bolt');
  cabinet(m, 0.3, snacks, DARK, 0, 'bolt');
  const holes = paint(0.38, 0.9, (p, w, h) => {
    bevel(p, 0, 0, w, h, 0x3f8ad0), p.rect(1, 9, 4, 3, INK), p.rect(1, 3, 4, 4, 0xf4f0e4), p.rect(2, 4, 2, 2, 0x3d9a4a);
  });
  m.box(0.38, 0.9, 0.5, 0.99, 0, -0.06, { front: holes, all: panel(0.5, 0.9, 0x3674b4), top: 0x2c5c92 });
  m.box(0.07, 0.13, 0.07, 0.94, 0.9, 0, { all: 0x65d68a, top: 0xd8dcea });
  // One can that would last all week.
  const label = paint(1.76, 0.78, (p, w, h) => {
    p.rect(0, 0, w, h, 0xffdc38, 0.3), p.rect(0, 0, w, 2, 0xe8382e, 0.3), p.rect(0, h - 2, w, 2, 0xe8382e, 0.3);
    for (const x of [4, w - 9]) p.disc(x + 2, 5.5, 2.4, 0xfff6b0, 0.45);
    p.sprite(Math.round(w / 2) - 3, 1, ['...###', '..###.', '.###..', '######', '..###.', '.###..', '.##...', '.#....', '#.....'], { '#': [0xc81f4a, 0.4] });
  });
  m.place(-0.69, 0, Math.PI + 0.2, () => {
    m.lathe([[0.24, TALL], [0.28, TALL + 0.06], [0.28, TALL + 0.72], [0.22, TALL + 0.78]], 0, 0, label, [0xd8e0f4, 0.1], 10);
    m.box(0.1, 0.03, 0.16, 0, TALL + 0.78, 0.04, 0x9aa4c4);
  });
}

const RAMEN = [
  '..............//.',
  '....~...~....//..',
  '.....~...~..//...',
  '....~...~..//....',
  '..kk...ww.//.....',
  '.ykkgywoowywpwyg.',
  '.wwwwwwwwwwwwwww.',
  'rrrrrrrrrrrrrrrrr',
  '.rrwrrwrrwrrwrrr.',
  '..rrrrrrrrrrrrr..',
  '...rrrrrrrrrrr...',
  '.....wwwwwww.....',
];

/** Cans too hot to hold, and a cook in a box. */
function hot(m: Modeller): void {
  const [RED, CREAM] = [0xd8382c, 0xf4e2c0];
  const drinks = paint(1, TALL, (p, w, h) => {
    bevel(p, 0, 0, w, h, COAT, PAINT), p.rect(0, 0, w, 1, INK);
    board(p, 22, 7, [RED, 0.6], 'HOT', [0xffeab0, 0.95]);
    lit(p, 1, 8, 14, 13, 0xffa860), cans(p, new Rng(9), 2, 8, [0x6a3018, 0xf8c830, 0xfaf0dc, 0x9a2a2a, 0x2f8a4a], [0xff4a30, 0xff7a3a]);
    flap(p, 1, 2, 8), till(p, 10, 2);
  });
  const ramen = paint(1.3, TALL, (p, w, h) => {
    bevel(p, 0, 0, w, h, CREAM), p.rect(0, 0, w, 1, INK);
    // The picture that sells it: noodles, an egg, a slice of naruto.
    p.rect(1, 14, 19, 15, 0x2a4a9a, 0.4), p.rect(1, 28, 19, 1, 0xffd89a, 1);
    for (let k = 0; k < 12; k++) p.px(2 + ((k * 7) % 18), 24 + ((k * 5) % 4), 0x6a9ae8, 0.5);
    p.sprite(2, 15, RAMEN, { w: [0xfff4e0, 0.9], r: [0xf0402e, 0.7], '/': [0xc87a3a, 0.6], '~': [0xffffff, 0.75], y: [0xffd860, 0.8], o: [0xf89020, 0.9], g: [0x3fc060, 0.7], p: [0xff7ab0, 0.8], k: [0x14281c, 0.2] });
    // Small, large, and the one with everything.
    for (const [k, c] of [0xf8df5b, 0xff955c, 0xff5a6a].entries()) p.rect(2 + k * 6, 8, 5, 4, 0xffe8c4, 0.5), p.rect(3 + k * 6, 9, 3, 1 + (k > 0 ? 1 : 0), RED, 0.5), p.px(4 + k * 6, 7, c, 1.4);
    p.rect(1, 2, 12, 4, INK), p.rect(2, 2, 10, 3, 0xffb060, 0.7), p.rect(5, 2, 4, 1, RED, 0.6), p.rect(4, 3, 6, 1, 0xfff4e0, 0.95);
    till(p, 14, 1);
  });
  cabinet(m, -0.65, drinks, COAT, PAINT, 'bolt');
  cabinet(m, 0.51, ramen, CREAM, 0, 'bowl');
  const sign = paint(2.3, 0.66, (p, w, h) => {
    p.rect(0, 0, w, h, 0x2a0c18), p.rect(1, 1, w - 2, h - 2, RED, 0.42);
    const x = Math.round((w - kanaWidth('ラーメン')) / 2);
    kana(p, x + 1, 1, 'ラーメン', 0x5a0c14), kana(p, x, 2, 'ラーメン', 0xfff0c4, 0.95);
  });
  m.box(2.3, 0.66, 0.14, 0, TALL + 0.1, 0.24, { front: sign, back: panel(2.3, 0.66, 0x7a2028), all: 0x7a2028 });
  for (const x of [-0.9, 0.9]) m.box(0.08, 0.7, 0.08, x, TALL, 0.13, STEEL);
  for (const x of [-1.05, 1.05]) lantern(m, x, TALL + 0.02, 0.4, 0.11, 0xf0402e, 0.95);
  // The kitchen needs a chimney.
  m.tube(0.07, 0.07, 0.42, 0.72, TALL, -0.18, STEEL, INK, 6);
  m.cutout(steam(0.7, 0.9, [[2, 10, 0], [5, 14, 2], [8, 11, 4]]), 0.72, TALL + 0.42, -0.18);
}

/** For everybody who believed the forecast. */
function rain(m: Modeller): void {
  const SOCK = ['cc..', 'ss..', 'tt..', 'ss..', 'ssts', '.sst'];
  const colors = [0xff5aa8, 0x3fc8e0, 0xf8c030, 0x65d67a, 0xa878f8, 0xff7a3a, 0x4a7af0, 0xf4ecf4];
  const umbrellas = paint(1.06, TALL, (p, w, h) => {
    bevel(p, 0, 0, w, h, COAT, PAINT), p.rect(0, 0, w, 1, INK);
    board(p, 22, 7, [0x14407a, 0.4], 'DRY', [0xd8f4ff, 0.95]);
    lit(p, 1, 8, 15, 13, 0x9fd4f4);
    for (let k = 0; k < 5; k++) {
      const [x, c] = [2 + k * 3, colors[k]!];
      p.rect(x, 18, 1, 2, 0x4a5478, 0.4), p.px(x + 1, 19, 0x4a5478, 0.4);
      p.rect(x, 10, 2, 8, c, 0.6), p.rect(x, 11, 1, 7, lighter(c, 0.45), 0.7), p.px(x + 1, 13, darker(c, 0.4), 0.4), p.px(x, 9, 0x4a5478, 0.4);
    }
    flap(p, 1, 2, 9), till(p, 11, 2);
  });
  const ORANGE = 0xf07a30;
  const socks = paint(1.3, TALL, (p, w, h) => {
    bevel(p, 0, 0, w, h, ORANGE), p.rect(0, 0, w, 1, INK);
    board(p, 22, 7, [0xfff2dc, 0.85], 'SOCKS', [0xd03a1a, 0.4]);
    lit(p, 1, 7, 19, 14, 0x6a3a2a, 0.3);
    for (let k = 0; k < 8; k++) {
      const c = colors[(k * 3 + 1) % 8]!;
      p.sprite(1 + (k % 4) * 5, 7 + (k < 4 ? 7 : 0), SOCK, { c: [0xffffff, 0.8], s: [c, 0.6], t: [lighter(c, 0.6), 0.75] });
    }
    p.rect(1, 13, 19, 1, 0xf0c080, 0.5);
    flap(p, 1, 1, 12, [lighter(ORANGE, 0.4), 0]), till(p, 14, 1);
  });
  cabinet(m, -0.62, umbrellas, COAT, PAINT, 'umbrella');
  cabinet(m, 0.57, socks, ORANGE, 0, 'umbrella');
  m.tube(0.16, 0.12, 0.08, -0.62, TALL, 0, STEEL, INK, 6);
  umbrella(m, -0.62, TALL + 0.62, 0, 0.66, 0xf8cc30, 0.6);
  // A sock on the line, as a sample. It is not dry any more.
  m.limb([0.05, TALL, 0], [0.05, TALL + 0.5, 0], 0.022, 0.022, STEEL, 4), m.limb([1.1, TALL, 0], [1.1, TALL + 0.5, 0], 0.022, 0.022, STEEL, 4);
  m.limb([0.05, TALL + 0.48, 0], [1.1, TALL + 0.48, 0], 0.01, 0.01, 0xd8dcf0, 4);
  for (const [k, x] of [0.28, 0.56, 0.86].entries()) {
    const c = colors[[0, 3, 4][k]!]!;
    const sock = new Picture(4, 6);
    sock.sprite(0, 0, SOCK, { c: [0xffffff, 0.3], s: [c, 0.25], t: [lighter(c, 0.6), 0.3] });
    m.cutout(sock, x, TALL + 0.11, 0.01);
  }
}

/** It has ears, it sells tuna, and the box next to it is occupied. */
function cats(m: Modeller): void {
  const X = -0.4;
  const front = paint(1.5, TALL, (p, w, h) => {
    bevel(p, 0, 0, w, h, COAT, PAINT), p.rect(0, 0, w, 1, INK);
    for (const x of [4, 15]) {
      p.rect(x, 24, 5, 3, 0xffe45a, 1.05), p.rect(x + 1, 23, 3, 5, 0xffe45a, 1.05), p.rect(x + 2, 23, 1, 5, INK);
      p.px(x + 1, 26, 0xffffff, 0.95);
    }
    p.rect(11, 22, 2, 1, 0xff7aa0, 0.8), p.px(10, 20, INK), p.px(11, 21, INK), p.px(12, 21, INK), p.px(13, 20, INK), p.px(9, 21, INK), p.px(14, 21, INK);
    for (const x of [1, 19]) p.rect(x, 22, 4, 1, 0xffffff, 0.35), p.rect(x, 20, 4, 1, 0xffffff, 0.35);
    lit(p, 1, 7, 22, 12, 0xffe2b0);
    p.rect(1, 14, 22, 1, 0x9a6a5a, 0.4);
    // Tins with a fish on them. One shelf is taken.
    const tin = (x: number, y: number, c: number): void => (p.rect(x, y, 4, 3, c, 0.65), p.rect(x, y + 2, 4, 1, 0xf0f4ff, 0.9), p.rect(x + 1, y + 1, 2, 1, 0xffffff, 0.85), p.px(x, y + 1, lighter(c, 0.5), 0.7));
    for (let k = 0; k < 4; k++) tin(2 + k * 5 + (k > 1 ? 1 : 0), 15, [0x2f8fe0, 0xe8485a, 0x3fc070, 0xf89a2a][k]!);
    cat(p, 5, 7, 'loaf', COATS.tuxedo, 0.12), tin(1, 7, 0x9a5ae0), tin(19, 7, 0x2f8fe0), tin(19, 10, 0xf89a2a);
    flap(p, 2, 1, 12), till(p, 17, 1);
  });
  cabinet(m, X, front, COAT, PAINT, 'paw');
  const ear = new Picture(8, 8);
  ear.rect(0, 0, 8, 8, COAT, PAINT);
  for (let y = 0; y < 5; y++) ear.rect(2 + Math.floor(y / 2), y, 4 - 2 * Math.floor(y / 2), 1, 0xff8ab4, 0.4);
  for (const s of [-1, 1]) m.place(X + s * 0.47, 0.12, Math.PI / 2, () => m.prism(0.22, [[0.25, TALL], [0, TALL + 0.46], [-0.25, TALL]], [[COAT, PAINT], [darker(COAT, 0.15), PAINT], null], { left: ear, right: [darker(COAT, 0.3), PAINT] }));
  const stripes = paint(0.4, 1.4, (p, w, h) => {
    p.rect(0, 0, w, h, COAT, PAINT);
    for (let y = 3; y < h; y += 5) p.rect(0, y, w, 2, darker(COAT, 0.4), PAINT);
  });
  const tail: Vec[] = flowing([[0.2, 1.5, -0.3], [0.42, 1.66, -0.32], [0.5, 2.0, -0.32], [0.38, 2.32, -0.32], [0.52, 2.6, -0.32], [0.7, 2.62, -0.32]], 2);
  m.hose(tail, t => 0.085 - t * 0.03, stripes, 5);

  // Two eyes in a box. They follow the tuna.
  const CARD = 0xb8864e;
  const card = (w: number, draw?: (p: Picture) => void): Picture =>
    paint(w, 0.56, (p, pw, ph) => (p.rect(0, 0, pw, ph, CARD), p.rect(0, 0, pw, 1, darker(CARD, 0.4)), p.rect(0, ph - 1, pw, 1, lighter(CARD, 0.25)), draw?.(p)));
  const den = card(0.7, p => {
    p.disc(5, 3.6, 3.2, 0x0c0814);
    for (const x of [4, 7]) p.rect(x, 4, 1, 1, 0xb8ff6a, blink(6));
  });
  m.box(0.7, 0.56, 0.56, 0.8, 0, 0.02, { front: den, back: card(0.7), sides: card(0.56), top: darker(CARD, 0.15) });
  m.lathe([[0.15, 0.56], [0.19, 0.66]], 0.8, 0.02, 0x3f9ae8, [0xf0a080, 0.15], 8);
  m.box(0.2, 0.05, 0.07, 0.8, 0.66, 0.03, { all: 0xc8dcf0, top: 0xe8f4ff });
}

/** Ice cream, for those who are wet anyway. */
function ice(m: Modeller): void {
  const [PINK, MINT, X] = [0xff9ec8, 0x7af0cc, -0.46];
  const front = paint(1.4, TALL, (p, w, h) => {
    bevel(p, 0, 0, w, h, PINK), p.rect(0, 0, w, 1, INK);
    board(p, 20, 9, [0x2f7ad8, 0.45], 'ICE', [0xffffff, 0.95]);
    for (const x of [3, 18]) p.px(x, 22, 0xd8f4ff, 0.9), p.px(x - 1, 23, 0xd8f4ff, 0.9), p.px(x + 1, 23, 0xd8f4ff, 0.9), p.px(x, 24, 0xd8f4ff, 0.9);
    // Icing runs down over the board.
    [1, 2, 2, 1, 1, 3, 2, 1, 1, 2, 1, 1, 2, 3, 1, 1, 2, 2, 1, 1].forEach((drip, x) => p.rect(1 + x, 29 - drip, 1, drip, 0xfff4f8, 0.6));
    lit(p, 1, 7, 20, 12, 0xd4f2ff, 0.44), p.rect(1, 12, 20, 1, 0x6a8ab8, 0.4);
    const flavours = [0xff7ab0, 0x8a5230, 0x7ae8b8, 0xfff0c0, 0xb088f8];
    for (let k = 0; k < 5; k++) {
      const [x, c] = [2 + k * 4, flavours[k]!];
      p.sprite(x, 13, ['.s.', 'sls', 'ccc', '.c.'], { s: [c, 0.65], l: [lighter(c, 0.5), 0.8], c: [0xe0a050, 0.6] });
      p.rect(x, 9, 3, 3, flavours[(k + 2) % 5]!, 0.65), p.rect(x, 11, 1, 1, 0xffffff, 0.8), p.px(x + 1, 8, 0xe8c890, 0.6);
    }
    flap(p, 1, 1, 12, [lighter(PINK, 0.5), 0]), till(p, 16, 1);
  });
  cabinet(m, X, front, PINK, 0, 'flake');
  // Two scoops and a cherry, a metre high.
  const waffle = paint(1.2, 0.5, (p, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p.px(x, y, (x + y) % 4 === 0 || (x - y + 32) % 4 === 0 ? 0xa8642a : 0xf0b060, 0.12);
  });
  const scoop = (c: number): Picture => {
    const p = new Picture(32, 16);
    p.rect(0, 0, 32, 16, c, 0.3), p.rect(0, 0, 32, 5, darker(c, 0.18), 0.25), p.rect(0, 12, 32, 4, lighter(c, 0.35), 0.35);
    for (let k = 0; k < 16; k++) p.rect((k * 13) % 32, 5 + ((k * 5) % 8), k % 2 ? 2 : 1, k % 2 ? 1 : 2, GOODS[k % 6]!, 0.6);
    return p;
  };
  m.tube(0.2, 0.17, 0.1, X, TALL, 0, STEEL, INK, 8);
  m.lathe([[0.05, TALL + 0.04], [0.26, TALL + 0.52]], X, 0, waffle, null, 8);
  m.blob(X, TALL + 0.62, 0, 0.32, 0.85, scoop(0xff86b8), 0.06, (i, k) => (i === 1 ? (k % 2 ? 1 : -1) : 0), 8, 5);
  m.blob(X + 0.02, TALL + 0.95, 0, 0.25, 0.9, scoop(MINT), 0, smooth, 8, 5);
  m.blob(X + 0.03, TALL + 1.2, 0, 0.08, 1, [0xe82a4a, 0.4], 0, smooth, 6, 4), m.limb([X + 0.03, TALL + 1.26, 0], [X + 0.1, TALL + 1.4, 0.02], 0.012, 0.012, 0x4a8a3a, 4);

  // The chest where the big tubs live.
  const chest = paint(0.86, 0.84, (p, w, h) => {
    bevel(p, 0, 0, w, h, 0xe8f2ff), p.rect(0, 0, w, 1, INK), p.rect(0, h - 3, w, 2, MINT, 0.5);
    for (const [x, tall] of [[1, 2], [4, 1], [9, 1], [11, 3], [12, 1]] as const) p.rect(x, h - 3 - tall, 1, tall, 0x9ad4ff, 0.5);
    p.sprite(3, 1, ['..kkkk..', '.kkkkkk.', '.kwkkwk.', '.kwoowk.', 'kkwwwwkk', 'k.wwww.k', '.kwwwwk.', '..o..o..'], { k: [0x24305c, 0], w: [0xffffff, 0.5], o: [0xff9a30, 0.4] });
  });
  const lid = paint(0.86, 0.66, (p, w, h) => {
    p.rect(0, 0, w, h, 0xd0dcf0), p.rect(1, 1, w - 2, h - 2, 0xbfe8ff, 0.5);
    for (const [k, [x, y]] of ([[2, 2], [6, 2], [10, 2], [2, 6], [6, 6], [10, 6]] as const).entries()) p.rect(x, y, 3, 3, flavour(k), 0.55), p.px(x, y + 2, 0xffffff, 0.8);
    p.rect(Math.floor(w / 2), 1, 1, h - 2, 0x7a8ab0);
  });
  m.box(0.86, 0.84, 0.66, 0.72, 0, 0, { front: chest, back: panel(0.86, 0.84, 0xb8c8e0), sides: panel(0.66, 0.84, 0xc8d6ec), top: lid });
}
const flavour = (k: number): number => [0xff7ab0, 0xf8d060, 0x7ae8b8, 0xb088f8, 0xfff0e0, 0xff8a5a][k]!;

/** Everything a robot might lose on the way home. */
function parts(m: Modeller): void {
  const [BODY, GREEN, X] = [0x39426e, 0x65f69a, -0.44];
  /** g gold, k black, w white, b blue, r red, y yellow, s steel. */
  const DRAWERS = [
    ['g..g', '.kk.', '.kk.', 'g..g'], ['.ww.', 'wbbw', 'wbkw', '.ww.'], ['r..r', 'rrrr', 'rrrr', '.rr.'], ['.ss.', 'yyyy', 'yyyy', 'kkkk'],
    ['.ss.', 's..s', 's..s', '.ss.'], ['.rr.', 'rwrr', '.ss.', '.s.s'], ['b...', 'bb.g', '.bb.', '..bb'], ['s.s.', 'ssss', 'ssss', '.ss.'],
    ['yy..', '.yy.', '..yy', 'gyy.'], ['s..s', '.ss.', '.ss.', 's..s'], ['.ww.', 'wrrw', 'wrkw', '.ww.'], ['kkkk', 'kbbk', 'kbbk', 'kkkk'],
  ];
  const inks: Record<string, Swatch> = { g: [0xf8c84a, 0.7], k: [0x1a2040, 0.1], w: [0xffffff, 0.8], b: [0x3f9aff, 0.9], r: [0xff4a5a, 0.8], y: [0xf8e04a, 0.7], s: [0xc8d4f0, 0.6] };
  const front = paint(1.4, TALL, (p, w, h) => {
    bevel(p, 0, 0, w, h, BODY), p.rect(0, 0, w, 1, INK);
    board(p, 23, 6, [0x0a2c1c, 0.3], 'PARTS', [GREEN, 0.95]);
    p.rect(1, 7, 20, 15, 0x14283a, 0.2);
    DRAWERS.forEach((rows, k) => {
      const [x, y] = [1 + (k % 4) * 5, 17 - Math.floor(k / 4) * 5];
      p.rect(x, y, 5, 5, 0x4a5a8c, 0.2), p.rect(x, y, 4, 4, 0x2c6a78, 0.35), p.sprite(x, y, rows, inks);
    });
    flap(p, 1, 1, 12, [lighter(BODY, 0.4), 0]), till(p, 16, 1);
  });
  cabinet(m, X, front, BODY, 0, 'gear');

  // The shopkeeper. The rest of it has been sold.
  m.tube(0.1, 0.08, 0.1, X - 0.25, TALL, 0, STEEL, null, 6);
  m.place(X - 0.25, 0, 0.3, () => {
    const face = paint(0.62, 0.46, (p, w, h) => {
      bevel(p, 0, 0, w, h, COAT, PAINT), p.rect(1, 3, w - 2, 3, 0x10142c);
      for (const x of [2, 6]) p.rect(x, 4, 2, 1, 0x5ff0ff, 1.4);
      for (const x of [3, 5]) p.px(x, 1, 0x3a3a48), p.px(x + 1, 1, 0x6a6a78);
    });
    m.box(0.62, 0.46, 0.46, 0, TALL + 0.09, 0, { front: face, all: panel(0.46, 0.46, COAT, PAINT), top: [lighter(COAT, 0.4), PAINT] });
    for (const s of [-1, 1]) m.box(0.07, 0.2, 0.2, s * 0.34, TALL + 0.22, 0, STEEL);
    m.limb([0.14, TALL + 0.55, 0], [0.2, TALL + 0.86, 0], 0.016, 0.012, STEEL, 4), m.blob(0.2, TALL + 0.9, 0, 0.055, 1, [0xff4a5a, blink(4)], 0, smooth, 6, 4);
  });
  // Its arm holds up what is on offer today.
  const joint = (x: number, y: number, z: number, r = 0.065): void => m.blob(x, y, z, r, 1, 0xf89a2a, 0, smooth, 6, 4);
  m.limb([X + 0.3, TALL, -0.05], [X + 0.46, TALL + 0.34, 0], 0.05, 0.04, STEEL, 5), joint(X + 0.46, TALL + 0.36, 0);
  m.limb([X + 0.46, TALL + 0.36, 0], [X + 0.3, TALL + 0.66, 0.14], 0.04, 0.035, STEEL, 5), joint(X + 0.3, TALL + 0.66, 0.14, 0.05);
  for (const s of [-1, 1]) m.box(0.035, 0.13, 0.06, X + 0.3 + s * 0.055, TALL + 0.7, 0.14, STEEL);
  const heart = new Picture(5, 5);
  heart.sprite(0, 0, ['r.r', 'rrr', '.r.'].map(r => `.${r}.`), { r: [0xff4a6a, 1.1] });
  m.cutout(heart, X + 0.3, TALL + 0.78, 0.15);

  // One battery, large.
  const cell = paint(1.7, 1.36, (p, w, h) => {
    p.rect(0, 0, w, h, 0x232a4e), p.rect(0, 0, w, 1, INK), p.rect(0, h - 5, w, 4, 0xf89a2a), p.rect(0, h - 1, w, 1, 0xffd08a);
    const x = Math.floor(w / 2) - 4;
    p.rect(x - 1, 1, 10, 15, 0x10142c);
    for (let k = 0; k < 4; k++) p.rect(x, 2 + k * 4 - (k > 2 ? 1 : 0), 8, 2, GREEN, k === 0 ? 1.1 : blink(((k + 3) % 4) as 0));
    p.sprite(x + 2, h - 5, ['..##', '.##.', '####', '.##.'], { '#': [0xfff6d0, 0.7] });
  });
  m.place(0.82, 0, Math.PI, () => {
    m.lathe([[0.27, 0], [0.28, 0.05], [0.28, 1.3], [0.24, 1.36]], 0, 0, cell, 0xc8d0e8, 10);
    m.tube(0.1, 0.1, 0.1, 0, 1.36, 0, 0xe0e6f8, 0xf4f8ff, 8);
  });
}

interface Machine {
  build(m: Modeller): void;
  /** Colour of its light on the pavement. The others light up in the colour of the house. */
  light?: number;
  /** What its live texels show. */
  live?: number;
}

export const MACHINES: Record<VendingKind, Machine> = {
  cold: { build: cold },
  hot: { build: hot, light: 0xff8a48, live: LIVE_KIND.steam },
  rain: { build: rain, light: 0xffc070 },
  cats: { build: cats, light: 0xffd090 },
  ice: { build: ice, light: 0xffa8d8 },
  parts: { build: parts, light: 0x7df0b4 },
};

export const vendingModel = (kind: VendingKind = 'cold'): Model => facingRoad(MACHINES[kind].build);
