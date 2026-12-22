/** Beside Null Space: televisions nobody wanted, a sofa to watch them from, and something with antennas that listens. */
import { Rng } from '../../core/rng';
import { bevel, paint, TX } from '../../render/brushes';
import { smooth, type Modeller, type Vec } from '../../render/Modeller';
import { blink, darker, lighter, LIVE, mixHex, Picture } from '../../render/picture';
import { INK, SKULL } from '../../render/stamps';
import { flowing, hanging, IRON, STEEL, umbrella, wheel, type Maker } from '../parts';

const GREEN = 0x65f69a;

// ── The heap of televisions ─────────────────────────────────────

/** What is on: paints a whole screen of w × h texels. */
type Channel = (p: Picture, w: number, h: number) => void;

const noise: Channel = (p, w, h) => p.rect(0, 0, w, h, 0xcfe0ff, LIVE);
const bars: Channel = (p, w, h) => [0xf4f4f4, 0xf0e040, 0x40e0e0, 0x50d850, 0xe050e0, 0xe84040, 0x4058e8].forEach((c, k) => p.rect(Math.floor((k * w) / 7), Math.floor(h * 0.25), Math.ceil(w / 7), h, c, 0.78));
const smiley: Channel = (p, w, h) => {
  const [x, y, r] = [(w - 1) / 2, (h - 1) / 2, h * 0.42];
  p.rect(0, 0, w, h, 0x2a4ad8, 0.6), p.disc(x, y, r, 0xffe04a, 0.95);
  for (const s of [-1, 1]) p.rect(Math.round(x + s * r * 0.4 - 0.4), Math.round(y + r * 0.1), 1, 2, INK), p.px(Math.round(x + s * r * 0.55), Math.round(y - r * 0.3), INK);
  p.rect(Math.round(x - r * 0.35), Math.round(y - r * 0.5), Math.round(r * 0.75), 1, INK);
};
const eye: Channel = (p, w, h) => {
  p.rect(0, 0, w, h, 0x2a0c34, 0.5);
  const [x, y] = [(w - 1) / 2, (h - 1) / 2];
  for (let i = 0; i < w; i++) {
    const half = h * 0.46 * Math.sqrt(Math.max(0, 1 - ((i - x) / (w * 0.5)) ** 2));
    p.rect(i, Math.round(y - half), 1, Math.round(half * 2), 0xffe8f0, 0.85);
  }
  p.disc(x, y, h * 0.32, 0xe0304a, 0.95), p.disc(x, y, h * 0.16, INK), p.rect(Math.round(x - 2), Math.round(y + 1), 2, 1, 0xffffff, 1);
};
const moon: Channel = (p, w, h) => {
  p.rect(0, 0, w, h, 0x101c50, 0.6), p.disc(w * 0.42, h * 0.52, h * 0.36, 0xfff0a8, 0.95), p.disc(w * 0.42 + h * 0.2, h * 0.62, h * 0.31, 0x101c50, 0.6);
  for (const [x, y] of [[0.75, 0.75], [0.88, 0.35], [0.12, 0.85], [0.7, 0.15]] as const) p.px(Math.floor(x * w), Math.floor(y * h), 0xffffff, 1);
};
const nightCat: Channel = (p, w, h) => {
  p.rect(0, 0, w, h, 0xe8506a, 0.75), p.rect(0, 0, w, 1, 0x8a2a50, 0.6);
  p.sprite(Math.floor((w - 7) / 2), 1, ['k.....k', 'kk...kk', 'kkkkkkk', 'kkykykk', 'kkkkkkk', '.kkkkk.'], { k: [0x180c24, 0], y: [0xfff0a0, 1.1] });
};
const weather: Channel = (p, w, h) => {
  p.rect(0, 0, w, h, 0x2a6ab8, 0.7);
  p.rect(2, h - 5, w - 4, 2, 0xf4f8ff, 0.9), p.rect(4, h - 3, w - 8, 1, 0xf4f8ff, 0.9);
  for (let x = 2; x < w - 2; x += 2) p.rect(x, 1 + ((x * 3) % 3), 1, 2, 0xa8f0ff, blink((x % 4) as 0));
};
const hello: Channel = (p, w, h) => (p.rect(0, 0, w, h, 0x08281c, 0.6), p.text(1, h - 7, 'HI', GREEN, 1.1), p.rect(9, h - 7, 2, 5, GREEN, blink(7)), p.rect(1, 1, w - 3, 1, 0x2a8a5a, 0.8));
const tunnel: Channel = (p, w, h) => {
  for (let k = 0; k * 2 < h; k++) p.rect(k * 1.4, k, w - k * 2.8, h - k * 2, [0xff4fa0, 0x5a1a8a, 0x42e8e0, 0x1c2a7a][k % 4]!, 0.8);
};

interface Set {
  x: number;
  z: number;
  /** Width; everything else follows from it. */
  w: number;
  turn: number;
  coat: number;
  on: Channel;
  ears?: boolean;
}

/** From the bottom of the heap up. Each one stands on whatever is underneath. */
const HEAP: readonly Set[] = [
  { x: -1.92, z: 0.04, w: 1.06, turn: 0.1, coat: 0x8a5a38, on: smiley },
  { x: -0.72, z: -0.02, w: 1.22, turn: -0.05, coat: 0x3a4068, on: noise },
  { x: 0.62, z: 0.04, w: 1.3, turn: 0.04, coat: 0xa87850, on: bars },
  { x: 1.94, z: 0, w: 1.04, turn: -0.14, coat: 0xd8d0c0, on: moon },
  { x: -1.42, z: -0.02, w: 1.04, turn: -0.08, coat: 0xc84a3a, on: tunnel },
  { x: -0.1, z: -0.04, w: 1.42, turn: 0.03, coat: 0x2e3254, on: eye },
  { x: 1.32, z: 0, w: 1.1, turn: 0.12, coat: 0x7a4a34, on: noise },
  { x: 2.12, z: 0.06, w: 0.5, turn: -0.3, coat: 0x42b8b0, on: hello, ears: true },
  { x: -0.78, z: -0.02, w: 0.94, turn: 0.12, coat: 0xe0a83a, on: weather },
  { x: 0.38, z: 0, w: 1.04, turn: -0.1, coat: 0x9a6a44, on: nightCat },
  { x: -1.72, z: 0.02, w: 0.62, turn: 0.3, coat: 0xe8e0d4, on: noise, ears: true },
  { x: -0.2, z: 0, w: 0.72, turn: 0.06, coat: 0xb84a78, on: noise, ears: true },
];

function television(m: Modeller, { x, z, w, turn, coat, on, ears }: Set, y: number): number {
  const h = Math.round(w * 0.8 * TX) / TX;
  const front = paint(w, h, (p, pw, ph) => {
    bevel(p, 0, 0, pw, ph, coat);
    const [knobs, foot] = [pw > 12 ? 4 : 0, pw > 12 ? 2 : 1];
    const screen = new Picture(pw - knobs - 4, ph - foot - 3);
    on(screen, screen.width, screen.height);
    p.rect(1, foot, screen.width + 2, screen.height + 2, INK), p.blit(2, foot + 1, screen);
    // The glass is round at its corners.
    for (const [i, j] of [[2, foot + 1], [pw - knobs - 3, foot + 1], [2, ph - 3], [pw - knobs - 3, ph - 3]] as const) p.px(i, j, INK);
    if (!knobs) return;
    p.rect(pw - 4, 2, 3, ph - 4, darker(coat, 0.35)), p.rect(pw - 3, ph - 5, 2, 2, 0xe8e4f0), p.rect(pw - 3, ph - 8, 2, 2, 0xe8e4f0), p.px(pw - 3, 3, 0xff4a4a, 1.3);
  });
  m.place(x, z, turn, () => {
    m.box(w, h, w * 0.42, 0, 0, w * 0.12, { front, all: coat, sides: darker(coat, 0.12), back: darker(coat, 0.4), top: lighter(coat, 0.1) });
    m.box(w * 0.72, h * 0.74, w * 0.3, 0, h * 0.1, -w * 0.23, { all: darker(coat, 0.35), front: null, bottom: null });
    if (ears) for (const s of [-1, 1]) m.limb([s * 0.03, h, 0], [s * w * 0.42, h + 0.42 + w * 0.12, -0.04], 0.012, 0.01, 0xd8e0f4, 3);
    if (ears) m.box(0.14, 0.05, 0.1, 0, h, 0, INK);
  }, y);
  return y + h;
}

/** Twelve channels, nothing on. */
export const screens: Maker = m => {
  const tops: { x0: number; x1: number; y: number }[] = [];
  for (const set of HEAP) {
    const [x0, x1] = [set.x - set.w / 2, set.x + set.w / 2];
    const y = Math.max(0, ...tops.filter(t => t.x0 < x1 - 0.06 && t.x1 > x0 + 0.06).map(t => t.y));
    tops.push({ x0, x1, y: television(m, set, y) });
  }
  // One plug for all of them.
  const cables: readonly (readonly [color: number, path: readonly Vec[]])[] = [
    [0x1c1a30, [[-1.4, 0.9, 0.46], [-1.3, 0.5, 0.56], [-1.34, 0.04, 0.6], [-0.4, 0.03, 0.72], [0.9, 0.03, 0.66], [2.5, 0.03, 0.3]]],
    [0xe8483e, [[1.28, 1, 0.4], [1.27, 0.5, 0.52], [1.26, 0.04, 0.6], [1.8, 0.03, 0.7], [2.5, 0.03, 0.36]]],
    [0x42b8b0, [[0.62, 1.94, 0.34], [0.66, 1.3, 0.5], [0.7, 1.06, 0.46]]],
  ];
  for (const [color, path] of cables) m.hose(flowing(path, 2), 0.022, color, 4);
  m.box(0.3, 0.1, 0.16, 2.46, 0, 0.32, { all: 0xf4f0e4, front: paint(0.3, 0.1, (p, w, h) => (p.rect(0, 0, w, h, 0xf4f0e4), p.px(1, 0, INK), p.px(3, 0, 0xff4a4a, 1.4))) });
};

/** Best seat in the house. There is no house. */
export const sofa: Maker = m => {
  const CLOTH = 0x7a4a9a;
  const rng = new Rng(18);
  const weave = (w: number, h: number, c = CLOTH): Picture =>
    paint(w, h, (p, pw, ph) => {
      for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) p.px(x, y, (x + y) % 2 ? c : mixHex(c, darker(c, 0.3), rng.range(0.2, 0.7)));
      p.rect(0, ph - 1, pw, 1, lighter(c, 0.22));
    });
  // From the street you see its back: three patches, a blanket, and an opinion.
  const back = weave(1.9, 0.86);
  back.rect(4, 3, 5, 4, 0x42b8b0), back.box(4, 3, 5, 4, 0xe8f0e4), back.rect(23, 6, 4, 4, 0xf8a53a), back.box(23, 6, 4, 4, 0xfff0d0);
  back.sprite(13, 1, SKULL.filter((_, k) => k % 2 === 0).map(r => [...r].filter((_, k) => k % 2 === 0).join('')), { '#': [0xf0e8ff, 0.2] });
  m.box(1.9, 0.86, 0.26, 0, 0.1, -0.36, { front: weave(1.9, 0.86), back, sides: weave(0.26, 0.86), top: lighter(CLOTH, 0.14) });
  m.box(1.9, 0.3, 0.7, 0, 0.1, 0.1, { all: darker(CLOTH, 0.2), top: null });
  for (const [x, c] of [[-0.46, CLOTH], [0.46, 0x8a5aa8]] as const) m.box(0.9, 0.14, 0.72, x, 0.4, 0.12, { sides: weave(0.9, 0.14, c), top: weave(0.9, 0.72, lighter(c, 0.08)) });
  for (const s of [-1, 1]) m.box(0.24, 0.56, 0.96, s * 1.05, 0.08, 0, { sides: weave(0.96, 0.56), top: weave(0.24, 0.96, lighter(CLOTH, 0.12)) });
  const blanket = paint(0.62, 0.6, (p, w, h) => {
    for (let y = 0; y < h; y++) p.rect(0, y, w, 1, [0xff5a7a, 0xff5a7a, 0xf8e8d0, 0x42b8b0, 0xf8e8d0][y % 5]!);
    for (let x = 0; x < w; x += 2) p.clear(x, 0, 1, 1);
  });
  m.quad([0.86, 0.42, -0.5], [0.24, 0.42, -0.5], [0.24, 0.98, -0.5], [0.86, 0.98, -0.5], blanket);
  m.box(0.62, 0.03, 0.29, 0.55, 0.955, -0.36, 0xff5a7a);
  // Popcorn, a pad with a cable that ends nowhere, and somebody thought of the rain.
  const tub = new Picture(16, 4);
  for (let x = 0; x < 16; x++) tub.rect(x, 0, 1, 4, Math.floor(x / 2) % 2 ? 0xf4f0e4 : 0xe8483e);
  m.lathe([[0.09, 0.64], [0.12, 0.86]], -1.05, 0.16, tub, 0xfff0b8, 8), m.blob(-1.05, 0.87, 0.16, 0.1, 0.5, [0xfff0b8, 0.15], 0.24, (r, s) => Math.sin(r * 9 + s * 5), 6, 3);
  m.box(0.24, 0.05, 0.14, 0.36, 0.54, 0.22, { all: 0x2e3254, top: paint(0.24, 0.14, p => (p.rect(0, 0, 4, 2, 0x3a4068), p.px(0, 1, 0xf4f0e4), p.px(3, 1, 0xff4a4a), p.px(3, 0, 0x5ad86a))) });
  m.hose([[0.36, 0.57, 0.28], [0.34, 0.5, 0.5], [0.3, 0.05, 0.6], [0.1, 0.02, 0.9]], 0.014, INK, 4);
  umbrella(m, -0.5, 1.74, -0.12, 0.86, 0xf8c030, 1.64);
};

// ── Whoever lives in the van ────────────────────────────────────

/** Three racks out in the rain. That is what the umbrellas are for. */
export const racks: Maker = m => {
  const rng = new Rng(404);
  for (const [i, x] of [-0.86, 0, 0.86].entries()) {
    const front = paint(0.8, 1.8, (p, w, h) => {
      bevel(p, 0, 0, w, h, 0x2a2e4c), p.rect(1, 1, w - 2, h - 2, INK);
      for (let y = 2; y < h - 3; y += 3) {
        if (i === 1 && y > 12 && y < 22) continue;
        p.rect(1, y, w - 2, 2, 0x3a4068), p.rect(1, y + 1, w - 2, 1, 0x4c5486);
        for (let k = 0; k < 4; k++) p.px(3 + k * 2, y, rng.pick([GREEN, 0x42e8e0, 0xf8df5b]), rng.chance(0.5) ? blink(rng.int(0, 3) as 0) : 1.4);
      }
      if (i === 1) p.rect(1, 13, w - 2, 9, INK), p.rect(2, 14, w - 4, 7, GREEN, LIVE);
    });
    m.box(0.8, 1.8, 0.68, x, 0.06, 0, { front, all: 0x2a2e4c, sides: paint(0.68, 1.8, (p, w, h) => (bevel(p, 0, 0, w, h, 0x2a2e4c), [6, 12, 18].forEach(y => p.rect(2, y, w - 4, 1, INK)))), top: 0x343a60 });
  }
  m.box(2.6, 0.06, 0.74, 0, 0, 0, PLANK_DARK);
  umbrella(m, -0.62, 2.16, 0.06, 0.92, 0xff5aa8, 0.3), umbrella(m, 0.66, 2.24, 0, 0.92, 0x42c8d8, 0.4);
  for (const [k, c] of [0xe8483e, 0x42b8b0, 0xf8c030].entries()) m.hose(flowing([[-0.43 + k * 0.43, 1.5 - k * 0.2, 0.36], [-0.3 + k * 0.4, 0.8, 0.46], [-0.42 + k * 0.42, 0.08, 0.44], [0.4 + k * 0.3, 0.03, 0.56]], 2), 0.02, c, 4);
};
const PLANK_DARK = 0x5a4038;

/** A bowl around `c`, `r` wide, turned by `turn` and looking `up` (radians above the horizon), with its ear in front. */
function dish(m: Modeller, c: Vec, r: number, turn: number, up: number): void {
  const sides = 12;
  const at = (k: number, far: number, out: number): Vec => {
    const a = (k / sides) * Math.PI * 2;
    const [x, y] = [Math.sin(a) * far, Math.cos(a) * far];
    const [oy, oz] = [y * Math.cos(up) + out * Math.sin(up), out * Math.cos(up) - y * Math.sin(up)];
    return [c[0] + x * Math.cos(turn) + oz * Math.sin(turn), c[1] + oy, c[2] - x * Math.sin(turn) + oz * Math.cos(turn)];
  };
  const rings = [0.02, 0.55, 1].map(t => [t * r, t * t * r * 0.36] as const);
  for (let i = 1; i < rings.length; i++) {
    const [[r0, d0], [r1, d1]] = [rings[i - 1]!, rings[i]!];
    for (let k = 0; k < sides; k++) {
      const ring = [at(k, r0, d0), at(k + 1, r0, d0), at(k + 1, r1, d1), at(k, r1, d1)] as const;
      m.quad(ring[0], ring[3], ring[2], ring[1], k % 2 ? 0xe8ecfa : 0xd4daf0), m.quad(ring[0], ring[1], ring[2], ring[3], 0x8a94b8);
    }
  }
  for (const k of [0, 4, 8]) m.limb(at(k, r * 0.9, r * 0.3), at(0, 0, r * 0.95), 0.012, 0.012, STEEL, 3);
  m.limb(at(0, 0, r * 0.86), at(0, 0, r * 1.04), 0.05, 0.05, [GREEN, 1.4], 5);
}

/** It hears everything between here and the moon. */
export const mast: Maker = m => {
  const [top, levels] = [6.6, 7];
  const half = (y: number): number => 0.44 - 0.33 * (y / top);
  const rust = (y: number): number => (Math.floor(y / (top / levels)) % 2 ? 0xd8dcf0 : 0xe0483e);
  const corner = (k: number, y: number): Vec => [[-1, 1][k & 1]! * half(y), y, [-1, 1][(k >> 1) & 1]! * half(y)];
  for (let i = 0; i < levels; i++) {
    const [y0, y1] = [(i / levels) * top, ((i + 1) / levels) * top];
    for (let k = 0; k < 4; k++) m.limb(corner(k, y0), corner(k, y1), 0.034, 0.03, rust(y0 + 0.01), 4);
    for (const [a, b] of [[0, 1], [1, 3], [3, 2], [2, 0]] as const) m.limb(corner(a, y1), corner(b, y1), 0.02, 0.02, rust(y0 + 0.01), 3), m.limb(corner(i % 2 ? a : b, y0), corner(i % 2 ? b : a, y1), 0.017, 0.017, rust(y0 + 0.01), 3);
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.box(0.2, 0.1, 0.2, x * 0.44, 0, z * 0.44, 0x6a7098);
  m.limb([0, top, 0], [0, top + 1.1, 0], 0.03, 0.016, STEEL, 5), m.lathe([[0.07, top + 1.08], [0.08, top + 1.16], [0.05, top + 1.26]], 0, 0, [0xff3a3a, blink(4)], [0xff3a3a, blink(4)], 7);

  /** A long boom with a comb of rods across it, pointing where it hears something. */
  const yagi = (y: number, turn: number, long: number): void =>
    m.place(0, 0, turn, () => {
      m.limb([0, 0, -0.3], [0, 0, long], 0.018, 0.018, 0xd8dcf0, 4);
      for (let k = 0; k < 7; k++) m.limb([-0.34 + k * 0.03, 0, -0.26 + (k * (long + 0.2)) / 7], [0.34 - k * 0.03, 0, -0.26 + (k * (long + 0.2)) / 7], 0.011, 0.011, 0xb8c4e8, 3);
    }, y);
  yagi(4.9, 0.7, 1.3), yagi(5.7, -1.1, 1.1);
  dish(m, [0.1, 3.7, 0.46], 0.56, 0.5, 0.6);
  m.hose(flowing([[0.2, 3.3, 0.24], [0.3, 1.8, 0.34], [0.42, 0.3, 0.5], [0.7, 0.03, 0.56]], 2), 0.02, INK, 4);
};

/** Runs on whatever the taxi didn't use. */
export const generator: Maker = m => {
  const COAT = 0xf0b030;
  const front = paint(1.3, 0.72, (p, w, h) => {
    bevel(p, 0, 0, w, h, COAT), p.rect(2, 3, 8, 6, INK);
    for (let y = 4; y < 9; y += 2) p.rect(2, y, 8, 1, 0x5a5230);
    p.rect(12, 5, 6, 4, 0x2a2e4c), p.px(13, 7, GREEN, 1.4), p.px(15, 7, 0xf8df5b, blink(1)), p.px(17, 7, 0xff4a4a, blink(6));
    for (let x = 0; x < w; x++) if (Math.floor((x + 1) / 2) % 2) p.rect(x, 0, 1, 2, INK);
  });
  m.box(1.3, 0.72, 0.64, 0, 0.12, 0, { front, all: COAT, sides: paint(0.64, 0.72, (p, w, h) => (bevel(p, 0, 0, w, h, COAT), [4, 6, 8].forEach(y => p.rect(2, y, w - 4, 1, INK)))), top: lighter(COAT, 0.14) });
  for (const x of [-0.5, 0.5]) wheel(m, x, 0.14, 0.34, 0.14, 0.08, STEEL);
  m.hose(flowing([[0.4, 0.8, -0.1], [0.4, 1.1, -0.1], [0.46, 1.3, -0.12], [0.62, 1.38, -0.16]], 2), 0.06, 0x5a5f80, 6);
  m.limb([-0.4, 0.84, 0], [-0.4, 0.98, 0], 0.02, 0.02, INK, 4), m.limb([-0.4, 0.98, 0], [0.14, 0.98, 0], 0.024, 0.024, INK, 4), m.limb([0.14, 0.84, 0], [0.14, 0.98, 0], 0.02, 0.02, INK, 4);
  const can = paint(0.3, 0.38, (p, w, h) => (bevel(p, 0, 0, w, h, 0xd8402f), p.line(1, 1, 3, 4, 0x8a241c), p.line(3, 1, 1, 4, 0x8a241c)));
  m.place(0.98, 0.1, 0.4, () => (m.box(0.3, 0.38, 0.16, 0, 0, 0, { sides: can, top: 0xe8604a }), m.box(0.14, 0.06, 0.05, 0, 0.38, 0, 0x8a241c)));
};

/** Three metres of fence. The rest was stolen, which proves the point. */
export const fence: Maker = m => {
  const [half, tall] = [1.5, 1.9];
  for (const x of [-half, half]) m.box(0.09, tall + 0.1, 0.09, x, 0, 0, { all: 0x6a7098, top: 0x9aa4d0 });
  for (const y of [0.16, tall - 0.1]) m.box(half * 2, 0.06, 0.05, 0, y, 0, { all: 0x6a7098, bottom: null });
  for (let k = 1; k < 13; k++) m.box(0.035, tall + 0.04, 0.035, -half + (k / 13) * half * 2, 0.04, 0, { all: 0x565d84, top: 0x9aa4d0 });
  m.hose(hanging([-half, tall + 0.04, 0], [half, tall + 0.04, 0], 0.02, 4), 0.02, IRON, 4);
};

/** The same with a warning, and somebody who disagrees. */
export const keepOut: Maker = m => {
  fence(m, 0);
  const board = paint(1.36, 1.1, (p, w, h) => {
    p.rect(0, 0, w, h, 0xf8df5b, 0.18), p.box(0, 0, w, h, INK), p.px(0, 0, 0x8a6a2a), p.px(w - 1, h - 1, 0x8a6a2a);
    p.text(3, 9, 'KEEP', INK), p.text(5, 3, 'OUT', INK), p.rect(3, 15, w - 6, 1, 0xd8402f);
  });
  m.box(1.36, 1.1, 0.03, -0.42, 0.6, 0.05, { front: board, back: 0x8a8458, all: 0x8a8458 });
  const note = paint(0.44, 0.52, (p, w, h) => (p.rect(0, 0, w, h, 0xffb8d8, 0.15), p.sprite(1, 1, ['.#.#.', '#####', '#####', '.###.', '..#..'], { '#': [0xe0306a, 0.25] })));
  m.box(0.44, 0.52, 0.02, 0.78, 0.86, 0.04, { front: note, all: 0xe0a0c0 });
  for (const [x, y] of [[-1.05, 1.64], [0.2, 1.64]] as const) m.blob(x, y, 0.07, 0.03, 1, STEEL, 0, smooth, 4, 3);
};
