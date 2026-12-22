/** Beside Neon Noodles: tables under a striped canopy, a cart with a pot that is never empty, and what the kitchen keeps outside. */
import { Rng } from '../../core/rng';
import { boards, paint } from '../../render/brushes';
import { kana } from '../../render/kana';
import { lumps, smooth, type Modeller, type Vec } from '../../render/Modeller';
import { darker, lighter, mixHex, Picture } from '../../render/picture';
import { INK } from '../../render/stamps';
import { crateSkin } from '../clutterModels';
import { hanging, IRON, lantern, PLANK, steam, STEEL, stool, wheel, type Maker } from '../parts';

const [RED, CREAM, WARM] = [0xd8382c, 0xfff0d8, 0xffc070];

/** Striped cloth, `glow` of the light under it coming through. */
const stripes = (w: number, h: number, glow: number, wide = 8): Picture =>
  paint(w, h, (p, pw, ph) => {
    for (let x = 0; x < pw; x++) {
      const c = Math.floor((x + wide / 2) / wide) % 2 ? CREAM : RED;
      p.rect(x, 0, 1, ph, (x + wide / 2) % wide === 0 ? darker(c, 0.25) : c, glow);
    }
  });

/** Cloth over a frame of poles, open on all sides. */
export const canopy: Maker = m => {
  const [half, deep, eave, ridge] = [3.6, 1.9, 2.34, 3.02];
  const slope = Math.hypot(deep, ridge - eave);
  const top = stripes(half * 2, slope, 0.2);
  for (let x = 0; x < top.width; x += 23) top.tone(x + 4, 2, 9, 3, INK, 0.12);
  const under = stripes(half * 2, slope, 0.5);
  m.quad([-half, eave, deep], [half, eave, deep], [half, ridge, 0], [-half, ridge, 0], top), m.quad([half, eave, -deep], [-half, eave, -deep], [-half, ridge, 0], [half, ridge, 0], top);
  m.quad([-half, ridge - 0.02, 0], [half, ridge - 0.02, 0], [half, eave - 0.02, deep], [-half, eave - 0.02, deep], under), m.quad([half, ridge - 0.02, 0], [-half, ridge - 0.02, 0], [-half, eave - 0.02, -deep], [half, eave - 0.02, -deep], under);
  for (const s of [-1, 1]) {
    const gable: Vec[] = [[s * half, eave, s * deep], [s * half, eave, -s * deep], [s * half, ridge, 0]];
    m.face(gable, [[0, 0], [1, 0], [0.5, 1]], [CREAM, 0.3]), m.face([...gable].reverse(), [[0.5, 1], [1, 0], [0, 0]], [CREAM, 0.45]);
  }
  // Scallops along the edges.
  const hem = stripes(half * 2, 0.32, 0.26);
  for (let x = 0; x < hem.width; x++) {
    const k = (x + 4) % 8;
    hem.clear(x, 0, 1, k === 0 || k === 7 ? 3 : k === 1 || k === 6 ? 1 : 0), hem.rect(x, 4, 1, 1, 0xf8c84a, 0.3);
  }
  for (const s of [-1, 1]) m.cutout(hem, 0, eave - 0.3, s * (deep + 0.01));
  const pole = paint(0.12, eave, (p, w, h) => {
    for (let y = 0; y < h; y++) p.rect(0, y, w, 1, y % 10 < 5 ? 0xf4e8d8 : RED);
  });
  for (const x of [-3.43, 3.43]) for (const z of [-1.53, 1.53]) m.box(0.1, eave + 0.1, 0.1, x, 0, z, { sides: pole, top: null }), m.box(0.3, 0.1, 0.3, x, 0, z, 0x4a4460);
  // Lanterns between the front poles, and one long lamp over the tables.
  const line = hanging([-3.43, eave - 0.06, 1.62], [3.43, eave - 0.06, 1.62], 0.16, 14);
  m.hose(line, 0.012, INK, 3);
  for (let k = 1; k < 14; k += 2) lantern(m, line[k]![0], line[k]![1] - 0.24, 1.62, 0.15, k % 4 === 1 ? 0xff4a30 : 0xffa84a, 1);
  m.box(4.6, 0.05, 0.12, 0, ridge - 0.42, 0, { all: IRON, bottom: [0xffe6b8, 1.7] });
  for (const x of [-1.6, 1.6]) m.box(0.03, 0.4, 0.03, x, ridge - 0.38, 0, IRON);
};

/** Tonkotsu, extra everything. */
function bowl(m: Modeller, x: number, y: number, z: number, seed: number): void {
  const rng = new Rng(seed);
  const soup = paint(0.34, 0.34, (p, w) => {
    p.rect(0, 0, w, w, 0xe8a850, 0.2);
    for (let k = 0; k < 6; k++) p.rect(rng.int(0, 3), rng.int(0, w - 1), rng.int(2, 3), 1, 0xffe69a, 0.3);
    p.rect(1, 3, 2, 1, 0xfff8ec, 0.4), p.px(1, 3, 0xff9a2a, 0.4), p.px(4, 2, 0x3a9a44, 0.2), p.rect(4, 4, 1, 1, 0x1f3f38);
  });
  const side = new Picture(16, 3);
  side.rect(0, 0, 16, 3, RED), side.rect(0, 2, 16, 1, CREAM);
  for (let k = 1; k < 16; k += 4) side.px(k, 1, 0xf8d070);
  m.lathe([[0.07, y], [0.09, y + 0.03], [0.16, y + 0.11], [0.17, y + 0.13]], x, z, side, soup, 9);
}

/** Two bowls are waiting. Nobody ever saw who for. */
export const table: Maker = m => {
  const top = paint(1.24, 0.8, (p, w, h) => {
    boards(p, new Rng(5), 0, 0, w, h, 0xb8743c, 4), p.box(0, 0, w, h, darker(PLANK, 0.35));
  });
  m.box(1.24, 0.06, 0.8, 0, 0.66, 0, { all: darker(PLANK, 0.4), top });
  for (const x of [-0.52, 0.52]) for (const z of [-0.3, 0.3]) m.box(0.07, 0.66, 0.07, x, 0, z, { all: darker(PLANK, 0.45), top: null });
  m.box(1, 0.05, 0.05, 0, 0.18, 0, darker(PLANK, 0.5));
  for (const [x, z] of [[-0.34, 0.68], [0.36, 0.72], [-0.36, -0.7], [0.34, -0.68]] as const) stool(m, x, z, RED);
  bowl(m, -0.32, 0.72, 0.12, 3), bowl(m, 0.34, 0.72, -0.1, 8);
  // Soy sauce, chopsticks, and a candle in a glass.
  m.tube(0.035, 0.03, 0.14, 0.02, 0.72, 0.18, 0x4a1c14, 0xe8483e, 6), m.tube(0.04, 0.045, 0.1, -0.02, 0.72, -0.2, 0x3a6a58, 0xe8b070, 6);
  for (const s of [-1, 1]) m.limb([-0.02, 0.8, -0.2], [-0.02 + s * 0.04, 0.96, -0.2 + s * 0.02], 0.01, 0.01, 0xe8b070, 3);
  m.tube(0.05, 0.05, 0.1, 0.12, 0.72, -0.02, [WARM, 1.3], [0xfff0c0, 2], 6);
};

/** What is simmering, seen from above: radish, eggs, tofu, and something on sticks. */
function stew(): Picture {
  return paint(1.2, 0.56, (p, w, h) => {
    p.rect(0, 0, w, h, STEEL);
    for (const x of [1, 7, 13]) p.rect(x, 1, 5, h - 2, 0xc8843a, 0.35);
    for (const [x, y] of [[2, 2], [4, 5], [2, 6]] as const) p.rect(x, y, 2, 2, 0xfff0d0, 0.5);
    for (const [x, y] of [[8, 2], [10, 4], [8, 6]] as const) p.rect(x, y, 2, 1, 0xfff8ec, 0.55), p.px(x, y + 1, 0xe8c090, 0.4);
    for (const [x, c] of [[13, 0x8a4a2a], [15, 0xf0d090], [17, 0xe88a7a]] as const) p.rect(x, 1, 1, 6, 0xd8b070, 0.3), p.rect(x, 2, 1, 1, c, 0.4), p.rect(x, 4, 1, 1, c, 0.4);
  });
}

/** Been on this corner longer than the corner. */
export const cart: Maker = m => {
  const Z = -0.18;
  const WOODEN = 0x8a3a28;
  const front = paint(2.4, 0.62, (p, w, h) => {
    boards(p, new Rng(9), 0, 0, w, h, WOODEN, 5, 60);
    p.box(0, 0, w, h, 0xe0a848), p.rect(1, h - 2, w - 2, 1, darker(WOODEN, 0.5));
    for (const x of [6, 24]) p.box(x, 2, 9, 5, darker(WOODEN, 0.55)), p.rect(x + 4, 4, 1, 1, 0xf8d070, 0.4);
  });
  const end = paint(1, 0.62, (p, w, h) => (boards(p, new Rng(4), 0, 0, w, h, WOODEN, 5, 40), p.box(0, 0, w, h, 0xe0a848)));
  m.box(2.4, 0.62, 1, 0, 0.36, Z, { front, back: front, sides: end, top: null });
  for (const s of [-1, 1]) m.place(0.5, Z + s * 0.56, Math.PI / 2, () => wheel(m, 0, 0.42, 0, 0.42, 0.08, 0xd8a04a, 0x2a1c24));
  m.box(0.1, 0.36, 0.1, -1.05, 0, Z, IRON);
  for (const s of [-1, 1]) m.hose([[-1.2, 0.7, Z + s * 0.4], [-1.36, 0.7, Z + s * 0.4], [-1.44, 0.62, Z + s * 0.4]], 0.03, 0xe0a848, 5);
  const counter = paint(2.6, 1.16, (p, w, h) => (boards(p, new Rng(2), 0, 0, w, h, 0xe0b070, 4), p.rect(0, 0, w, 1, lighter(PLANK, 0.5))));
  m.box(2.6, 0.06, 1.16, 0, 0.98, Z + 0.06, { all: 0xb8803c, top: counter, bottom: 0x5a3018 });

  // The pot. What rises from it is what brings people here.
  m.box(1.24, 0.2, 0.6, -0.42, 1.04, Z - 0.06, { all: STEEL, sides: paint(1.24, 0.2, (p, w, h) => (p.rect(0, 0, w, h, STEEL), p.rect(0, h - 1, w, 1, lighter(STEEL, 0.5)))), top: stew() });
  m.cutout(steam(1.1, 0.85, [[2, 11, 0], [6, 14, 2], [10, 9, 4], [14, 12, 1]]), -0.42, 1.27, Z - 0.1);
  bowl(m, 0.36, 1.04, 0.16, 5), bowl(m, 0.02, 1.04, 0.2, 12);

  // The house cat, for luck. It has been waving since the opening.
  m.place(0.94, 0.12, -0.25, () => {
    const coat = paint(0.5, 0.3, (p, w, h) => (p.rect(0, 0, w, h, 0xfff6ec, 0.22), p.rect(0, 0, w, 1, 0xe0c8b8, 0.2), p.rect(3, 3, 2, 1, 0xf8c030, 0.6), p.rect(0, 4, w, 1, 0xe8302a, 0.3)));
    m.lathe([[0.1, 0], [0.13, 0.05], [0.12, 0.16], [0.09, 0.22]], 0, 0, coat, 0xfff6ec, 8);
    const face = new Picture(16, 8);
    face.rect(0, 0, 16, 8, 0xfff6ec, 0.22), face.rect(6, 4, 1, 1, INK), face.rect(9, 4, 1, 1, INK), face.rect(7, 3, 2, 1, 0xf07a8a, 0.4), face.px(5, 3, 0xffa8a8, 0.3), face.px(10, 3, 0xffa8a8, 0.3);
    m.place(0, 0, Math.PI, () => m.blob(0, 0.31, 0, 0.125, 0.86, face, 0, smooth, 8, 5));
    for (const s of [-1, 1]) m.tube(0.045, 0.004, 0.09, s * 0.07, 0.385, 0, 0xf08a8a, null, 4);
    m.limb([0.1, 0.18, 0.03], [0.15, 0.4, 0.05], 0.035, 0.045, [0xfff6ec, 0.22], 5), m.tube(0.05, 0.05, 0.02, -0.05, 0.08, 0.12, 0xf8c030, 0xf8c030, 6);
  }, 1.04);

  // Four posts, a tiled roof, and the curtain everybody ducks under.
  const [eave, ridge, half, deep] = [2.02, 2.46, 1.5, 0.82];
  for (const x of [-1.14, 1.14]) for (const z of [-0.42, 0.42]) m.box(0.07, eave - 1, 0.07, x, 1.02, Z + z, { all: WOODEN, top: null });
  const slope = Math.hypot(deep, ridge - eave);
  const roof = paint(half * 2, slope, (p, w, h) => {
    const shade = new Rng(6);
    for (let y = 0, row = 0; y < h; y += 4, row++) for (let x = row % 2 ? -3 : 0; x < w; x += 6) {
      const c = mixHex(0x2f4a5c, 0x44687a, shade.next());
      p.rect(x, y, 6, 4, c), p.rect(x, y, 6, 1, darker(c, 0.45)), p.rect(x + 1, y + 1, 2, 3, lighter(c, 0.2));
    }
  });
  const below = paint(half * 2, slope, (p, w, h) => p.rect(0, 0, w, h, 0xc87a40, 0.45));
  m.quad([-half, eave, Z + deep], [half, eave, Z + deep], [half, ridge, Z], [-half, ridge, Z], roof), m.quad([half, eave, Z - deep], [-half, eave, Z - deep], [-half, ridge, Z], [half, ridge, Z], roof);
  m.quad([-half, ridge - 0.05, Z], [half, ridge - 0.05, Z], [half, eave - 0.05, Z + deep], [-half, eave - 0.05, Z + deep], below), m.quad([half, ridge - 0.05, Z], [-half, ridge - 0.05, Z], [-half, eave - 0.05, Z - deep], [half, eave - 0.05, Z - deep], below);
  for (const s of [-1, 1]) m.box(half * 2, 0.06, 0.05, 0, eave - 0.05, Z + s * deep, 0xe0a848), m.face([[s * (half - 0.1), eave, Z + s * deep * 0.9], [s * (half - 0.1), eave, Z - s * deep * 0.9], [s * (half - 0.1), ridge - 0.04, Z]], [[0, 0], [1, 0], [0.5, 1]], [CREAM, 0.35]);
  m.box(half * 2 + 0.1, 0.1, 0.14, 0, ridge - 0.03, Z, 0x24394a);
  [...'オデン'].forEach((ch, k) => {
    const cloth = new Picture(12, 9);
    cloth.rect(0, 0, 12, 9, k % 2 ? 0x2f4a9a : 0x273f86, 0.14), cloth.rect(0, 0, 12, 1, 0x1a2a5c), cloth.rect(0, 8, 12, 1, 0x5f7ad0, 0.2);
    kana(cloth, 2, 1, ch, 0xffffff, 0.8);
    m.cutout(cloth, -0.8 + k * 0.8, eave - 0.6, Z + deep - 0.03);
  });
  m.box(2.5, 0.05, 0.05, 0, eave - 0.09, Z + deep - 0.03, WOODEN);
  lantern(m, -1.32, eave - 0.34, Z + deep - 0.04, 0.2, 0xff4a30), lantern(m, 1.32, eave - 0.34, Z + deep - 0.04, 0.2, 0xff4a30);
  m.box(1.6, 0.05, 0.1, 0, ridge - 0.24, Z, { all: IRON, bottom: [0xffe0a8, 1.8] });
  for (const [x, c] of [[-0.85, 0xe8483e], [0, 0xf8c030], [0.85, 0xe8483e]] as const) stool(m, x, 0.62, c, 0.5);
};

/** Behind every good soup there is a gas bottle. */
export const supplies: Maker = (m, color) => {
  const crate = crateSkin([color, 0], [darker(color, 0.35), 0]);
  m.box(0.48, 0.3, 0.36, -0.78, 0, 0, crate), m.place(-0.8, -0.02, 0.1, () => m.box(0.48, 0.3, 0.36, 0, 0, 0, crate), 0.3), m.place(-0.76, 0.02, -0.07, () => m.box(0.48, 0.3, 0.36, 0, 0, 0, crate), 0.6);
  m.box(0.48, 0.3, 0.36, -0.24, 0, 0.04, crate);
  const bottle = paint(1.1, 1.1, (p, w, h) => (p.rect(0, 0, w, h, 0x7a8aa0), p.rect(0, 0, w, 2, 0x4a5468), p.rect(0, 9, w, 3, 0x3fa85a), p.rect(4, 5, 4, 3, 0xf4f0e4), p.px(5, 6, 0xe8483e)));
  for (const [x, z] of [[0.28, -0.08], [0.62, -0.04]] as const) m.lathe([[0.15, 0], [0.16, 0.06], [0.16, 0.86], [0.09, 0.98], [0.07, 1.08]], x, z, bottle, STEEL, 9), m.box(0.08, 0.08, 0.08, x, 1.08, z, 0xe0a848);
  // Flour, and one sack of rice on top.
  const sack = (c: number, ink: number): Picture => {
    const p = new Picture(20, 9);
    p.rect(0, 0, 20, 9, c), p.rect(0, 0, 20, 2, darker(c, 0.25)), p.rect(8, 3, 5, 3, ink), p.rect(9, 4, 3, 1, c);
    return p;
  };
  m.blob(0.96, 0.14, 0.12, 0.27, 0.55, sack(0xe8dcc4, 0x2f7ad0), 0.1, lumps(3), 8, 4), m.blob(0.9, 0.38, 0.1, 0.24, 0.55, sack(0xf4ece0, 0xd8382c), 0.1, lumps(6), 8, 4);
  m.lathe([[0.12, 0], [0.16, 0.26], [0.17, 0.27]], 0.2, 0.3, 0x2f8ad8, 0x1a3a5c, 8);
};
