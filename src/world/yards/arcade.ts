/** Beside Pixel Palace: capsule machines, claw machines, a dance floor for two and a photo booth. */
import { Rng } from '../../core/rng';
import { bevel, paint } from '../../render/brushes';
import { kana, kanaWidth } from '../../render/kana';
import { smooth } from '../../render/Modeller';
import { blink, darker, lighter, Picture, textWidth } from '../../render/picture';
import { INK } from '../../render/stamps';
import { glass, IRON, plush, STEEL, type Maker } from '../parts';

const CANDY = [0xff5aa8, 0x3fc8e0, 0xf8c030, 0x65d67a, 0xa878f8, 0xff8a3a];
const WHITE = 0xf4f0ff;

/** A row of bulbs, every other one lit in turn. */
function bulbs(p: Picture, y: number, step = 4): void {
  for (let x = 1; x < p.width - 1; x += step) p.rect(x, y, 2, 1, 0xffe08a, blink((x / step) & 1 ? 4 : 5));
}

/** Letters with a dark edge on a lit board. */
function title(p: Picture, y: number, text: string, color: number, look: number): void {
  const x = Math.round((p.width - textWidth(text)) / 2);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) p.text(x + dx, y + dy, text, darker(color, 0.75));
  p.text(x, y, text, color, look);
}

/** Fourteen machines and one basket for the empty halves. */
export const capsules: Maker = m => {
  const rng = new Rng(77);
  const [cols, wide, tall] = [7, 0.625, 0.875];
  const w = cols * wide;
  const x0 = -0.31;
  m.box(w + 0.1, 0.2, 0.54, x0, 0, 0, { all: darker(IRON, 0.2), back: null });
  for (const row of [0, 1]) {
    const y = 0.2 + row * tall;
    const front = paint(w, tall, p => {
      for (let k = 0; k < cols; k++) {
        const color = CANDY[(k * 2 + row * 3) % CANDY.length]!;
        const x = k * 10;
        bevel(p, x, 0, 10, 14, color, 0.14);
        // A window full of capsules, each with a clear lid.
        p.rect(x + 1, 5, 8, 8, 0x2f5a8a, 0.3), p.rect(x + 1, 12, 8, 1, 0xffffff, 0.75);
        for (const [i, j] of [[0, 0], [3, 0], [5, 0], [1, 3], [4, 3], [6, 3], [2, 5]] as const) {
          if (j > 3 && rng.chance(0.4)) continue;
          p.rect(x + 1 + i, 5 + j, Math.min(3, 8 - i), 2, rng.pick(CANDY), 0.6), p.px(x + 2 + i, 7 + j, 0xf4fcff, 0.7);
        }
        p.rect(x + 6, 1, 3, 3, INK), p.px(x + 7, 1, rng.pick(CANDY), 0.3), p.px(x + 5, 4, 0x7dffb0, 1.4);
      }
    });
    m.box(w, tall, 0.5, x0, y, 0, { front, back: null, all: 0x5a4a8a, bottom: null });
    // The handles you turn.
    const dial = paint(0.22, 0.22, (p, n) => (p.rect(0, 0, n, n, WHITE, 0.2), p.rect(1, 0, 1, n, 0x6a6488)));
    for (let k = 0; k < cols; k++) m.box(0.2, 0.2, 0.05, x0 - w / 2 + (k * 10 + 3) / 16, y + 0.05, 0.275, { all: 0xb8b0d0, front: dial, back: null });
  }

  // The sign hangs over the machines and lights them from above.
  const top = 0.2 + tall * 2;
  const sign = paint(w + 0.2, 0.72, (p, pw, ph) => {
    p.rect(0, 0, pw, ph, 0xd82a84, 0.4), p.rect(0, ph - 1, pw, 1, 0xffb0dc, 0.8), bulbs(p, 0), bulbs(p, ph - 1);
    const text = 'ガチャガチャ';
    const x = Math.round((pw - kanaWidth(text)) / 2);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1]] as const) kana(p, x + dx, 2 + dy, text, 0x5a0c3c);
    kana(p, x, 2, text, 0xfff0a0, 0.95);
    for (const [at, c] of [[6, 0x3fc8e0], [pw - 12, 0xf8c030]] as const) p.disc(at + 2, 5, 3.4, WHITE, 0.6), p.rect(at - 1, 2, 7, 3, c, 0.7), p.rect(at - 1, 5, 7, 1, 0x5a0c3c);
  });
  m.box(w + 0.2, 0.72, 0.8, x0, top, 0.1, { front: sign, all: 0x8a1a58, back: null, bottom: [0xffe8f6, 1] });
  // One capsule that did not fit. Something in it is looking out.
  const ball = new Picture(48, 24);
  ball.rect(0, 0, 48, 12, 0x3fc8e0, 0.35), ball.rect(0, 12, 48, 12, 0xe8f8ff, 0.42), ball.rect(0, 11, 48, 2, 0x1a7a94, 0.2);
  ball.rect(0, 20, 48, 2, 0xffffff, 0.8), ball.rect(4, 3, 9, 2, 0x9aecf8, 0.5);
  ball.sprite(18, 13, ['#.........#', '##.......##', '###########', '###########', '##y#####y##', '#####n#####'], { '#': [0x2a2140, 0.05], y: [0xf8df5b, 1.2], n: [0xf08a9a, 0.4] });
  m.place(x0 - 1.35, 0.1, Math.PI, () => m.blob(0, 0, 0, 0.47, 1, ball, 0, smooth, 14, 8), top + 1.16);
  m.lathe([[0.3, top + 0.72], [0.24, top + 0.78]], x0 - 1.35, 0.1, 0x5a0c3c, 0x5a0c3c, 10);

  const x = x0 + w / 2 + 0.34;
  const mesh = paint(0.5, 0.56, (p, pw, ph) => {
    for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++) p.px(i, j, (i + j) % 3 ? 0x2a2850 : STEEL);
    p.rect(0, ph - 1, pw, 1, 0xc8d0ec);
  });
  m.box(0.5, 0.56, 0.44, x, 0, 0, { sides: mesh, top: 0x1a1830, back: null });
  for (const [dx, dz, c] of [[-0.12, 0.08, 1], [0.1, 0.1, 2], [0, -0.08, 0], [0.14, -0.1, 3], [-0.14, -0.12, 4]] as const) m.blob(x + dx, 0.56, dz, 0.09, 0.9, CANDY[c]!, 0, smooth, 6, 4);
};

/** A glass box of toys. They have been in there for a while. */
export const claw: Maker = (m, color) => {
  const [W, D, base, glassTop] = [1.02, 0.96, 0.82, 1.78];
  const front = paint(W, base, (p, w, h) => {
    bevel(p, 0, 0, w, h, color);
    for (let x = 0; x < w; x++) for (let y = 0; y < 3; y++) p.px(x, y, (x + y) % 6 < 3 ? darker(color, 0.45) : color);
    p.rect(2, 4, 6, 6, INK), p.box(2, 4, 6, 6, lighter(color, 0.5), 0.5), p.rect(3, 5, 4, 1, 0x3a2f5c);
    p.rect(11, 6, 2, 3, 0x20243f), p.px(11, 8, 0x7dffb0, 1.5), p.px(12, 6, 0xffe08a, blink(7));
  });
  const side = paint(D, base, (p, w, h) => {
    bevel(p, 0, 0, w, h, color);
    p.sprite(4, 3, ['...#...', '..###..', '#######', '.#####.', '.##.##.', '.#...#.'], { '#': [lighter(color, 0.55), 0.25] });
  });
  m.box(W, base, D, 0, 0, 0, { front, sides: side, back: null, top: [0xe8f4ff, 0.42] });
  // Stick and button.
  m.box(W, 0.07, 0.2, 0, base - 0.05, D / 2 + 0.08, { all: darker(color, 0.4), top: 0x2a2450, back: null });
  m.limb([-0.2, base + 0.01, D / 2 + 0.09], [-0.18, base + 0.14, D / 2 + 0.09], 0.018, 0.018, STEEL, 4), m.blob(-0.18, base + 0.17, D / 2 + 0.09, 0.05, 1, 0xff3a4a, 0, smooth, 6, 4);
  m.box(0.1, 0.05, 0.1, 0.18, base + 0.02, D / 2 + 0.09, { all: 0xffe08a, top: [0xffd84a, blink(4)] });

  const post = lighter(color, 0.25);
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.box(0.06, glassTop - base, 0.06, x * (W / 2 - 0.03), base, z * (D / 2 - 0.03), { all: post, top: null });
  const mirror = paint(W, glassTop - base, (p, w, h) => {
    p.rect(0, 0, w, h, 0x7a68c8, 0.4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((x + y) % 5 === 0) p.px(x, y, 0xa898f0, 0.5);
    for (const [x, y] of [[3, 11], [12, 9], [8, 13]] as const) p.px(x, y, 0xffffff, 1.3);
  });
  m.quad([-W / 2, base, -D / 2 + 0.02], [W / 2, base, -D / 2 + 0.02], [W / 2, glassTop, -D / 2 + 0.02], [-W / 2, glassTop, -D / 2 + 0.02], mirror);
  const rng = new Rng(color);
  const toys = rng.shuffle([...CANDY, WHITE]);
  for (const [k, [x, y, z]] of ([[-0.3, 0.13, 0.22], [0.02, 0.13, 0.28], [0.32, 0.13, 0.2], [-0.16, 0.14, -0.12], [0.2, 0.14, -0.1], [0.04, 0.33, 0.08]] as const).entries()) plush(m, x, base + y, z, 0.155, toys[k]!, rng.range(-0.7, 0.7), 0.32);
  // The claw, holding on to nothing.
  m.limb([0.22, glassTop, 0.02], [0.22, base + 0.74, 0.02], 0.012, 0.012, 0xc8d0ec, 4), m.tube(0.05, 0.07, 0.07, 0.22, base + 0.68, 0.02, 0xd8e0f8, 0xd8e0f8, 6);
  for (let k = 0; k < 3; k++) {
    const [s, c] = [Math.sin(k * 2.1), Math.cos(k * 2.1)];
    m.limb([0.22 + s * 0.05, base + 0.69, 0.02 + c * 0.05], [0.22 + s * 0.13, base + 0.6, 0.02 + c * 0.13], 0.014, 0.014, STEEL, 4), m.limb([0.22 + s * 0.13, base + 0.6, 0.02 + c * 0.13], [0.22 + s * 0.06, base + 0.5, 0.02 + c * 0.06], 0.014, 0.01, STEEL, 4);
  }
  const pane = glass(W, glassTop - base);
  m.quad([-W / 2, base, D / 2], [W / 2, base, D / 2], [W / 2, glassTop, D / 2], [-W / 2, glassTop, D / 2], pane);
  for (const s of [-1, 1]) m.quad([(s * W) / 2, base, (s * D) / 2], [(s * W) / 2, base, (-s * D) / 2], [(s * W) / 2, glassTop, (-s * D) / 2], [(s * W) / 2, glassTop, (s * D) / 2], pane);

  const head = paint(W + 0.06, 0.44, (p, w, h) => {
    p.rect(0, 0, w, h, darker(color, 0.25), 0.3), p.rect(0, 0, w, 1, lighter(color, 0.5), 1.4);
    title(p, 1, 'GRAB', 0xfff0a0, 0.95);
  });
  m.box(W + 0.06, 0.44, D + 0.06, 0, glassTop, 0, { front: head, all: darker(color, 0.4), back: null, bottom: [0xfff0ff, 0.95] });
};

/** Up, up, down, down. */
export const dance: Maker = m => {
  const [PINK, CYAN, DARK] = [0xff5ab0, 0x42e8e0, 0x241c4c];
  const pads = paint(2.3, 1.34, (p, w, h) => {
    bevel(p, 0, 0, w, h, 0x4a4488);
    for (const [k, x] of [2, 20].entries()) {
      p.rect(x, 3, 15, 15, 0x15102c);
      for (const [i, j] of [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]] as const) p.rect(x + i * 5, 3 + j * 5, 4, 4, 0x5a5494), p.px(x + i * 5 + 1, 5 + j * 5, 0x8a84c4);
      const c = k ? CYAN : PINK;
      const UPWARD = ['.##.', '####', '.##.', '.##.'];
      const SIDEWAYS = ['..#.', '####', '####', '..#.'];
      for (const [i, j, rows, way] of [[1, 2, UPWARD, 4], [1, 0, [...UPWARD].reverse(), 5], [0, 1, SIDEWAYS.map(r => [...r].reverse().join('')), 5], [2, 1, SIDEWAYS, 4]] as const) p.rect(x + i * 5, 3 + j * 5, 4, 4, darker(c, 0.6), 0.3), p.sprite(x + i * 5, 3 + j * 5, rows, { '#': [lighter(c, 0.3), blink(way)] });
    }
    p.box(0, 0, w, h, 0x9a5af8, 1.1);
  });
  const step = paint(2.3, 0.17, (p, w) => (p.rect(0, 0, w, 3, DARK), p.rect(0, 1, w, 1, PINK, 1.5)));
  m.box(2.3, 0.17, 1.34, 0, 0, 0.48, { front: step, sides: 0x5a3a9a, top: pads, back: null });
  // Bars to hold on to when it gets serious.
  for (const [x, c] of [[-0.57, PINK], [0.57, CYAN]] as const) m.hose([[x - 0.36, 0.17, -0.12], [x - 0.36, 0.92, -0.1], [x - 0.26, 1.02, -0.1], [x + 0.26, 1.02, -0.1], [x + 0.36, 0.92, -0.1], [x + 0.36, 0.17, -0.12]], 0.035, lighter(c, 0.2), 5);

  const cone = (p: Picture, x: number, y: number, c: number): void => (p.disc(x, y, 5, 0x15102c), p.disc(x, y, 5, c, 1.3, 4), p.disc(x, y, 2, 0x4a4488), p.px(x - 1, y + 1, 0x9a94d8));
  const body = paint(1.62, 0.92, (p, w, h) => {
    bevel(p, 0, 0, w, h, DARK), cone(p, 6, 7, PINK), cone(p, w - 7, 7, CYAN);
    p.rect(w / 2 - 2, 2, 4, 6, 0x15102c), p.px(w / 2 - 1, 5, 0x7dffb0, 1.5), p.px(w / 2, 3, 0xffe08a, blink(7));
  });
  m.box(1.62, 0.92, 0.6, 0, 0, -0.8, { front: body, all: DARK, back: null });
  // Four lanes of arrows climb the screen: lit one row after the other, they seem to move.
  const screen = paint(1.36, 0.94, (p, w, h) => {
    p.rect(0, 0, w, h, INK), p.rect(1, 1, w - 2, h - 2, 0x1c1048, 0.5);
    for (let lane = 0; lane < 4; lane++) {
      const c = [PINK, CYAN, 0xf8df5b, 0x65f69a][lane]!;
      p.rect(3 + lane * 4, h - 4, 3, 2, 0xffffff, 0.9);
      for (let y = 0; y < 4; y++) if ((lane * 3 + y * 2) % 4 !== 1) p.rect(3 + lane * 4, 2 + y * 2, 3, 2, c, blink(((y + lane) % 4) as 0));
    }
    p.rect(w - 3, 2, 1, h - 5, 0x65f69a, 1.2), p.rect(w - 3, h - 6, 1, 3, 0xff4a5a, 1.2);
  });
  m.box(1.46, 1, 0.42, 0, 0.92, -0.86, { front: screen, all: 0x3a2f78, back: null });
  for (const s of [-1, 1]) {
    const tower = paint(0.2, 1.72, (p, w, h) => {
      p.rect(0, 0, w, h, DARK);
      for (let y = 1; y < h - 1; y += 3) p.rect(1, y, w - 2, 2, s > 0 ? CYAN : PINK, blink((3 - (Math.floor(y / 3) % 4)) as 0));
    });
    m.box(0.2, 1.72, 0.24, s * 0.94, 0.17, -0.66, { sides: tower, all: DARK, back: null });
  }
  const board = paint(2.1, 0.56, (p, w, h) => {
    p.rect(0, 0, w, h, 0x4a1a98, 0.35), p.box(0, 0, w, h, PINK, 1.5), title(p, 2, 'DANCE', 0xfff0a0, 0.95);
    for (const x of [2, w - 5]) p.sprite(x, 2, ['..#', '..#', '###', '###'], { '#': [CYAN, blink(x > 9 ? 4 : 5)] });
  });
  m.box(2.1, 0.56, 0.5, 0, 1.92, -0.74, { front: board, all: 0x33206c, back: null, bottom: [0xe8c8ff, 1.1] });
};

const FUR = [0xffb870, 0xf4ecf4, 0x5a4a78, 0xc88a5a];
/** A small square picture of somebody who came here to look silly. */
function snapshot(p: Picture, x: number, y: number, paper: number, skin: number, hair: number, ears: number): void {
  p.rect(x, y, 10, 11, 0xffffff, 0.7), p.rect(x + 1, y + 2, 8, 8, paper, 0.6);
  p.rect(x + 2, y + 2, 6, 2, hair, 0.5), p.rect(x + 2, y + 4, 6, 4, skin, 0.6), p.rect(x + 2, y + 7, 6, 1, hair, 0.5), p.px(x + 2, y + 6, hair, 0.5), p.px(x + 7, y + 6, hair, 0.5);
  p.px(x + 3, y + 5, INK), p.px(x + 6, y + 5, INK), p.px(x + 2, y + 4, 0xff7a90, 0.7), p.px(x + 7, y + 4, 0xff7a90, 0.7);
  for (const at of [2, 6]) p.rect(x + at, y + 8, 2, 1, ears, 0.6), p.px(x + at + (at > 3 ? 1 : 0), y + 9, ears, 0.6);
}

/** Four pictures, one of them good. */
export const booth: Maker = m => {
  const [W, H, D, PINK] = [2.8, 2.1, 1.4, 0xff7ab8];
  const [left, wide, sill, open] = [-1.24, 1.12, 0.12, 1.75];
  const front = paint(W, H, (p, w, h) => {
    p.rect(0, 0, w, h, WHITE), p.rect(0, 0, w, 2, 0x8a7ab8);
    for (let x = 0; x < w; x++) p.rect(x, 2, 1, Math.round(3 + Math.sin(x * 0.42) * 1.6), PINK, 0.12);
    // The way in, and pictures of everybody who was in there before you.
    const [x0, y0, pw, ph] = [Math.round((left + W / 2) * 16), Math.round(sill * 16), Math.round(wide * 16), Math.round(open * 16)];
    p.box(x0 - 1, y0 - 1, pw + 2, ph + 2, PINK, 1.2), p.clear(x0, y0, pw, ph);
    p.rect(22, 7, 21, 24, PINK, 0.3);
    snapshot(p, 22, 19, 0x8af0e8, 0xffd0b0, 0x5a3420, FUR[0]!), snapshot(p, 33, 19, 0xffe07a, 0xe8a878, 0x1f1a2c, FUR[2]!), snapshot(p, 22, 7, 0xc8a0ff, 0xc88a5a, 0x2a1c2c, FUR[3]!), snapshot(p, 33, 7, 0x9af0a0, 0xffd8c0, 0xe86a9a, FUR[1]!);
    for (const [x, y] of [[32, 18], [21, 30], [43, 6]] as const) p.sprite(x - 1, y - 1, ['#.#', '###', '.#.'], { '#': [0xff3a7a, 0.9] });
  });
  const side = paint(D, H, (p, w, h) => {
    p.rect(0, 0, w, h, WHITE), p.rect(0, 0, w, 2, 0x8a7ab8);
    for (let x = 0; x < w; x++) p.rect(x, 2, 1, Math.round(3 + Math.sin(x * 0.42 + 2) * 1.6), PINK, 0.12);
    // A camera, winking.
    p.rect(5, 14, 13, 9, 0x4a3a78), p.rect(8, 23, 5, 2, 0x4a3a78), p.disc(11, 18, 3.4, WHITE), p.disc(11, 18, 2.4, 0x3fc8e0, 0.5), p.px(10, 19, 0xffffff, 1), p.rect(15, 20, 2, 2, 0xffe08a, 1);
  });
  m.box(W, H, D, 0, 0, 0, { front, sides: side, back: null, top: 0xd8d0f0 });
  // Inside: a bench, a bright wall, and whoever is in there right now.
  const [x1, y1, zf, zb] = [left + wide, sill + open, D / 2, -0.1];
  const inside = paint(wide, open, (p, w, h) => {
    p.rect(0, 0, w, h, 0xffc8e4, 0.75), p.rect(0, 0, w, 7, 0xd87ab0, 0.5), p.rect(0, 7, w, 1, 0xffffff, 0.9);
    for (const x of [5, 11]) p.rect(x, 1, 3, 9, 0x3f5a9a, 0.4), p.rect(x - 1, 0, 4, 2, 0xffffff, 0.9), p.rect(x - 1, 0, 4, 1, 0xe8483e, 0.6);
    p.rect(4, 9, 11, 5, 0xf8c030, 0.5);
  });
  m.quad([left, sill, zb], [x1, sill, zb], [x1, y1, zb], [left, y1, zb], inside);
  m.quad([left, sill, zf], [left, sill, zb], [left, y1, zb], [left, y1, zf], [0xf098c8, 0.5]), m.quad([x1, sill, zb], [x1, sill, zf], [x1, y1, zf], [x1, y1, zb], [0xf098c8, 0.5]);
  m.quad([left, sill, zf], [x1, sill, zf], [x1, sill, zb], [left, sill, zb], [0xb86a98, 0.4]);
  const curtain = paint(wide, 1.06, (p, w, h) => {
    for (let x = 0; x < w; x++) p.rect(x, x % 5 < 2 ? 0 : 1, 1, h, x % 5 === 4 ? 0x9a2a68 : x % 5 < 2 ? 0xff9ace : 0xe85aa0, 0.14);
    for (let x = 2; x < w; x += 5) for (let y = 3; y < h; y += 5) p.px(x - ((y / 5) & 1), y, WHITE, 0.3);
  });
  m.cutout(curtain, left + wide / 2, y1 - 1.06, D / 2 - 0.05);

  const sign = paint(W + 0.1, 0.62, (p, w, h) => {
    p.rect(0, 0, w, h, PINK, 0.4), p.rect(0, 0, w, 1, 0xffc8e4, 0.9), p.rect(0, h - 1, w, 1, 0xffc8e4, 0.8);
    title(p, 3, 'SMILE!', 0xffffff, 0.95);
    for (const [x, c] of [[5, 0xffe07a], [w - 9, 0x8af0e8]] as const) p.sprite(x, 2, ['..#..', '.###.', '#####', '.###.', '.#.#.'], { '#': [c, blink(x > 9 ? 4 : 5)] });
  });
  m.box(W + 0.1, 0.62, D + 0.1, 0, H, 0.02, { front: sign, all: 0xd8488e, back: null, bottom: [0xffd0ea, 0.9] });
};
