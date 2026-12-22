/**
 * What shopkeepers put out on the pavement. Every model stands on y = 0 with
 * its back to the wall at z = 0 and faces +z, the street. Parts painted with
 * PAINT take the colour of the instance.
 */
import { Rng } from '../core/rng';
import { bevel, paint } from '../render/brushes';
import { kana, kanaDown } from '../render/kana';
import { type Faces, lumps, Modeller, type Model, type Paint } from '../render/Modeller';
import { blink, darker, lighter, PAINT, Picture, type Swatch } from '../render/picture';
import { INK } from '../render/stamps';
import type { ClutterKind } from './clutterLayout';

/** Greys for painted parts: the instance's colour does the rest. */
const COAT = 0xe0e0e0;
const DARK_COAT = 0x9a9a9a;
const WOOD = 0xa8703f;
const METAL = 0x4a5078;

const build = (make: (m: Modeller) => void): Model => {
  const m = new Modeller();
  make(m);
  return m.model();
};

/** Leaves, seen from close enough to tell them apart, with a string of tiny lights among them. */
function leaves(seed: number, greens: readonly number[], blossoms: readonly number[] = [], lights = 0): Picture {
  const p = new Picture(30, 16);
  const rng = new Rng(seed);
  p.rect(0, 0, 30, 16, greens[0]!);
  for (let k = 0; k < 210; k++) {
    const [x, y] = [rng.int(0, 28), rng.int(0, 15)];
    const c = rng.pick(greens);
    p.rect(x, y, rng.int(1, 2), 1, y > 9 ? lighter(c, 0.12) : y < 5 ? darker(c, 0.3) : c);
  }
  for (let k = 0; k < blossoms.length * 7; k++) p.rect(rng.int(0, 28), rng.int(4, 14), 2, 1, blossoms[k % blossoms.length]!, 0.18);
  for (let k = 0; k < lights; k++) p.px(rng.int(1, 28), rng.int(3, 14), 0xffc860, blink((k % 4) as 0));
  return p;
}

/** A folding board with today's special in chalk. */
const menu = (): Model =>
  build(m => {
    const slate = (draw: (p: Picture) => void): Picture =>
      paint(0.7, 0.95, (p, w, h) => {
        p.rect(0, 0, w, h, COAT, PAINT), p.rect(0, 0, w, 1, DARK_COAT, PAINT);
        p.rect(1, 1, w - 2, h - 2, 0x18221f);
        draw(p);
      });
    const front = slate(p => {
      p.sprite(2, 7, ['.~..~..', '..~..~.', 'yyyyyy.', 'yyyyyyy', 'yyyyy.y', '.yyy.y.'], { y: [0xffe07a, 0.75], '~': [0xffffff, 0.5] });
      p.rect(2, 5, 7, 1, 0xffffff, 0.55), p.rect(2, 3, 4, 1, 0xff8ab8, 0.65), p.rect(7, 3, 2, 1, 0x8af0e0, 0.65);
    });
    const back = slate(p => {
      for (const [y, w, c] of [[11, 6, 0xffe07a], [9, 4, 0xffffff], [7, 7, 0xffffff], [5, 5, 0xff8ab8], [3, 6, 0x8af0e0]] as const) p.rect(2, y, w, 1, c, 0.55);
    });
    m.prism(0.7, [[0.58, 0], [0.38, 0.95], [0.32, 0.95], [0.12, 0]], [front, [COAT, PAINT], back, null], [DARK_COAT, PAINT]);
  });

/** A tall flag on a pole. It hangs to the +x side; the shader lets it sway. */
const flag = (text: string): Model =>
  build(m => {
    const cloth = new Picture(10, 34);
    cloth.rect(0, 0, 10, 34, COAT, PAINT);
    cloth.rect(0, 0, 10, 1, 0xffffff, 0.3), cloth.rect(0, 33, 10, 1, 0xffffff, 0.3);
    for (let y = 0; y < 34; y += 3) cloth.px(0, y, 0xffffff, 0.4);
    const gap = Math.floor((32 - [...text].length * 7) / Math.max(1, [...text].length - 1));
    kanaDown(cloth, 2, 32, text, 0xffffff, 0.85, 1, Math.min(3, gap));
    const [x0, x1, y0] = [0.03, 0.655, 0.38];
    // In strips, so that the cloth can bend.
    const strips = 4;
    for (let k = 0; k < strips; k++) {
      const [a, b] = [k / strips, (k + 1) / strips];
      const [xa, xb] = [x0 + (x1 - x0) * a, x0 + (x1 - x0) * b];
      m.face([[xa, y0, 0], [xb, y0, 0], [xb, y0 + 2.125, 0], [xa, y0 + 2.125, 0]], [[a, 0], [b, 0], [b, 1], [a, 1]], cloth);
      m.face([[xb, y0, 0], [xa, y0, 0], [xa, y0 + 2.125, 0], [xb, y0 + 2.125, 0]], [[1 - b, 0], [1 - a, 0], [1 - a, 1], [1 - b, 1]], cloth);
    }
    m.limb([0, 0.1, 0], [0, 2.62, 0], 0.022, 0.018, 0xd8dcea, 5);
    m.box(0.36, 0.12, 0.3, 0, 0, 0, { all: 0x3a3f5c, top: 0x565d84 });
  });

/** Somebody waters it, somebody else hung lights in it. */
const plant = (): Model =>
  build(m => {
    const pot = paint(1.3, 0.46, (p, w, h) => {
      p.rect(0, 0, w, h, COAT, PAINT), p.rect(0, h - 2, w, 2, 0xffffff, PAINT), p.rect(0, h - 3, w, 1, DARK_COAT, PAINT), p.rect(0, 0, w, 1, DARK_COAT, PAINT);
      for (let x = 2; x < w; x += 5) p.px(x, 3, DARK_COAT, PAINT), p.px(x + 1, 2, DARK_COAT, PAINT);
    });
    m.lathe([[0.14, 0], [0.2, 0.36], [0.23, 0.37], [0.23, 0.46]], 0, 0.3, pot, 0x3a2620, 8);
    const green = leaves(4, [0x2c7a50, 0x3f9a60, 0x1f5c46, 0x55b070], [], 10);
    m.limb([0, 0.42, 0.3], [0, 0.8, 0.3], 0.03, 0.025, 0x6a4a34, 5);
    m.blob(0, 0.82, 0.3, 0.31, 0.95, green, 0.16, lumps(1), 8, 5);
    m.blob(0.04, 1.2, 0.28, 0.2, 0.95, green, 0.18, lumps(5), 7, 4);
  });

/** A trough of flowers under a shop window. */
const flowers = (): Model =>
  build(m => {
    const side = paint(1, 0.36, (p, w, h) => {
      for (let y = 0; y < h; y += 3) p.rect(0, y, w, 3, COAT, PAINT), p.rect(0, y, w, 1, DARK_COAT, PAINT);
      p.rect(0, 0, 1, h, DARK_COAT, PAINT), p.rect(w - 1, 0, 1, h, DARK_COAT, PAINT);
    });
    m.box(1, 0.36, 0.34, 0, 0, 0.27, { sides: side, top: 0x3a2620, back: null });
    const bed = [leaves(9, [0x2f8a52, 0x44a060, 0x226848], [0xff8ac0, 0xffffff]), leaves(12, [0x2f8a52, 0x3a9458, 0x226848], [0xffd84a, 0xff9a4a])];
    [-0.36, -0.12, 0.13, 0.36].forEach((x, k) => m.blob(x, 0.42 + (k % 2) * 0.05, 0.27, 0.17, 0.95, bed[k % 2]!, 0.16, lumps(k), 7, 4));
  });

/** What a crate of empties wears, 0.48 × 0.3 × 0.36 m. `coat` is its colour, `dark` the shade of it. */
export function crateSkin(coat: Swatch, dark: Swatch): Faces {
  const side = (w: number): Picture =>
    paint(w, 0.3, (p, pw, ph) => {
      p.rect(0, 0, pw, ph, ...coat), p.rect(0, 0, pw, 1, ...dark), p.rect(0, ph - 1, pw, 1, lighter(coat[0], 0.6), coat[1]);
      p.rect(Math.floor(pw / 2) - 1, ph - 2, 3, 1, INK), p.rect(1, 1, pw - 2, 1, 0xffffff, 0.12);
    });
  const top = paint(0.48, 0.36, (p, w, h) => {
    p.rect(0, 0, w, h, INK), p.box(0, 0, w, h, ...coat);
    for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) p.px(x, y, (x + y) % 3 ? 0x7a4a24 : 0xf0c84a, 0.1);
  });
  return { front: side(0.48), back: null, left: side(0.36), right: side(0.36), top };
}

/** Beer crates full of empties. */
const crates = (): Model =>
  build(m => {
    const crate = crateSkin([COAT, PAINT], [DARK_COAT, PAINT]);
    m.box(0.48, 0.3, 0.36, -0.26, 0, 0.26, crate), m.box(0.48, 0.3, 0.36, 0.25, 0, 0.25, crate);
    m.place(-0.2, 0.26, 0.12, () => m.box(0.48, 0.3, 0.36, 0, 0, 0, crate), 0.3);
  });

/** Yesterday's fish came in these. */
const boxes = (): Model =>
  build(m => {
    const side = (w: number): Picture =>
      paint(w, 0.22, (p, pw, ph) => {
        p.rect(0, 0, pw, ph, 0xdce6f0), p.rect(0, 0, pw, 1, 0x9fb0c8), p.rect(0, ph - 1, pw, 1, 0xffffff), p.rect(2, 1, 4, 1, 0x2f7ad0, 0.1);
      });
    const lid = paint(0.6, 0.4, (p, w, h) => {
      p.rect(0, 0, w, h, 0xeef4fa), p.box(0, 0, w, h, 0xb8c6d8), p.rect(2, 2, 3, 1, 0xe0506a);
    });
    const ice = paint(0.6, 0.4, (p, w, h) => {
      p.rect(0, 0, w, h, 0xeef4fa), p.rect(1, 1, w - 2, h - 2, 0x9fd8f0, 0.25);
      for (const x of [2, 4, 6]) p.rect(x, 1, 1, h - 2, 0x8a98b8, 0.1), p.px(x, h - 2, 0x3a4468), p.px(x, 2, 0xe8f0ff, 0.3);
    });
    const faces = { front: side(0.6), back: null, left: side(0.4), right: side(0.4) };
    m.box(0.6, 0.22, 0.4, 0, 0, 0.26, { ...faces, top: lid });
    m.place(0.03, 0.27, -0.14, () => m.box(0.6, 0.22, 0.4, 0, 0, 0, { ...faces, top: lid }), 0.22);
    m.place(-0.04, 0.26, 0.1, () => m.box(0.6, 0.22, 0.4, 0, 0, 0, { ...faces, top: ice }), 0.44);
  });

/** A bicycle along x, its frame in `coat`. It stands 0.3 m out from z = 0. */
export function drawBicycle(m: Modeller, coat: Paint): void {
  const wheel = new Picture(12, 12);
  wheel.disc(5.5, 5.5, 5.8, 0x1a1626, 0, 4.4), wheel.disc(5.5, 5.5, 0.8, 0xc8cce0);
  for (const [x0, y0, x1, y1] of [[2, 2, 9, 9], [2, 9, 9, 2]] as const) wheel.line(x0, y0, x1, y1, 0x787c98);
  const Z = 0.3;
  for (const x of [-0.52, 0.52]) m.cutout(wheel, x, 0, Z);
  const at = (x: number, y: number): readonly [number, number, number] => [x, y, Z];
  const [rear, front, pedals, seat, head] = [at(-0.52, 0.36), at(0.52, 0.36), at(-0.08, 0.32), at(-0.2, 0.78), at(0.38, 0.8)];
  for (const [a, b] of [[rear, pedals], [rear, seat], [pedals, seat], [pedals, head], [seat, head], [head, front]] as const) m.limb(a, b, 0.024, 0.024, coat, 4);
  m.limb(seat, at(-0.23, 0.9), 0.016, 0.016, METAL, 4), m.limb(head, at(0.35, 0.98), 0.016, 0.016, METAL, 4);
  m.box(0.26, 0.07, 0.14, -0.24, 0.88, Z, 0x2a1c1c);
  m.box(0.06, 0.05, 0.52, 0.34, 0.96, Z, METAL);
  for (const z of [-0.24, 0.24]) m.box(0.13, 0.05, 0.05, 0.28, 0.96, Z + z, 0x2a1c1c);
  const mesh = paint(0.34, 0.24, (p, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p.px(x, y, (x + y) % 2 ? 0xb8864a : 0x7a5228);
    p.rect(0, h - 1, w, 1, 0xd8a868);
  });
  m.box(0.32, 0.24, 0.34, 0.58, 0.72, Z, { sides: mesh, top: 0x3a2818 });
  m.box(0.05, 0.07, 0.07, -0.86, 0.5, Z, { all: METAL, left: [0xff3a4a, 1.6] });
  m.box(0.09, 0.09, 0.09, 0.8, 0.6, Z, { all: METAL, right: [0xfff0c0, 1.3] });
  m.box(0.12, 0.03, 0.24, -0.08, 0.3, Z, METAL);
}

/** Leaned against a shutter since spring. */
const bicycle = (): Model => build(m => drawBicycle(m, [COAT, PAINT]));

/** Room for two, and a crate for a table. */
const stools = (): Model =>
  build(m => {
    const leg = paint(1, 0.42, (p, w, h) => {
      p.rect(0, 0, w, h, 0x3a2028), p.rect(0, h - 3, w, 3, COAT, PAINT);
      for (let x = 1; x < w; x += 4) p.rect(x, 0, 2, h - 3, 0x8a90b0);
    });
    const seat = paint(0.34, 0.34, (p, w) => (p.rect(0, 0, w, w, COAT, PAINT), p.rect(1, 3, 2, 1, 0xffffff, PAINT)));
    for (const x of [-0.48, 0.48]) m.lathe([[0.16, 0], [0.14, 0.34], [0.18, 0.35], [0.18, 0.43]], x, 0.3, leg, seat, 8);
    const side = paint(0.44, 0.34, (p, w, h) => {
      p.rect(0, 0, w, h, 0xe8b830);
      p.rect(0, 0, w, 1, 0x8a6a1a), p.rect(1, 2, w - 2, 1, 0xb48a20), p.rect(2, 3, 3, 1, INK);
    });
    m.box(0.44, 0.34, 0.34, 0, 0, 0.28, { sides: side, back: null, top: null });
    m.box(0.56, 0.05, 0.42, 0, 0.34, 0.29, { all: WOOD, top: paint(0.56, 0.42, (p, w, h) => (bevel(p, 0, 0, w, h, WOOD), p.rect(1, 3, w - 2, 1, darker(WOOD, 0.3)))) });
    m.tube(0.035, 0.03, 0.2, -0.12, 0.39, 0.3, 0x3a7a4a, 0xf0d060, 6), m.tube(0.03, 0.03, 0.1, 0.1, 0.39, 0.22, [0xffd070, 0.5], 0xfff6e0, 6);
    m.box(0.14, 0.03, 0.1, 0.08, 0.39, 0.38, 0xe8e4dc);
  });

/** Collection is on Thursdays. */
const bags = (): Model =>
  build(m => {
    const skin = (c: number, seed: number): Picture => {
      const p = new Picture(20, 10);
      const rng = new Rng(seed);
      p.rect(0, 0, 20, 10, c);
      for (let k = 0; k < 16; k++) p.rect(rng.int(0, 18), rng.int(0, 9), rng.int(1, 3), 1, rng.chance(0.5) ? lighter(c, 0.24) : darker(c, 0.35));
      return p;
    };
    for (const [x, z, r, c, seed] of [[-0.3, 0.32, 0.27, 0x2e3454, 3], [0.2, 0.3, 0.3, 0x3a3f66, 8], [-0.02, 0.44, 0.2, 0x8aa0c8, 5]] as const) {
      m.blob(x, r * 0.72, z, r, 0.85, skin(c, seed), 0.18, lumps(seed), 7, 4);
      m.box(0.08, 0.1, 0.08, x, r * 1.42, z, lighter(c, 0.25));
    }
    const carton = paint(0.4, 0.3, (p, w, h) => (bevel(p, 0, 0, w, h, 0xb08850), p.rect(Math.floor(w / 2), 0, 1, h, 0xd8b878)));
    m.place(0.46, 0.24, 0.3, () => m.box(0.4, 0.3, 0.3, 0, 0, 0, { sides: carton, top: carton }));
  });

/** TAKE ONE, BRING ONE BACK. Nobody does the second part. */
const umbrellas = (): Model =>
  build(m => {
    for (const y of [0.06, 0.46]) for (const [w, d, x, z] of [[0.42, 0.03, 0, 0.42], [0.42, 0.03, 0, 0.14], [0.03, 0.28, -0.2, 0.28], [0.03, 0.28, 0.2, 0.28]] as const) m.box(w, 0.035, d, x, y, z, 0xb8c0d8);
    for (const x of [-0.2, 0.2]) for (const z of [0.14, 0.42]) m.box(0.03, 0.5, 0.03, x, 0, z, 0x8a94b4);
    for (const [x, z, lean, c] of [[-0.11, 0.22, 0.05, 0xf04f78], [0.02, 0.34, -0.04, 0x42d8d0], [0.12, 0.2, 0.03, 0xf8d04a], [-0.06, 0.36, 0.07, 0xe8f0ff]] as const) {
      m.limb([x, 0.08, z], [x + lean, 0.72, z], 0.02, 0.055, c, 6);
      m.limb([x + lean, 0.72, z], [x + lean * 1.3, 0.92, z], 0.014, 0.014, 0x3a2a2a, 4);
      m.box(0.09, 0.035, 0.035, x + lean * 1.3 + 0.03, 0.92, z, 0x3a2a2a);
    }
  });

/** A red paper lantern on a hook. Its middle hangs on y = 0, a little way out from the wall. */
const lantern = (): Model =>
  build(m => {
    const [w, h] = [32, 11];
    const paper = new Picture(w, h);
    for (let y = 0; y < h; y++) paper.rect(0, y, w, 1, y % 2 ? 0xff4a30 : 0xe03222, 1.05 - Math.abs(y - 5) * 0.07);
    // The picture meets itself at the front, so the character is painted in two halves.
    const sign = new Picture(w * 2, h);
    kana(sign, w - 6, 0, '酒', 0x2a0a10, 0.05);
    for (let y = 0; y < h; y++) for (let x = 0; x < w * 2; x++) if (sign.has(x, y)) paper.px(x % w, y, 0x2a0a10, 0.05);
    const cap = paint(1, 0.08, (p, pw, ph) => p.rect(0, 0, pw, ph, 0x1c1420));
    const z = 0.36;
    m.lathe([[0.15, -0.34], [0.26, -0.22], [0.3, 0], [0.26, 0.22], [0.15, 0.34]], 0, z, paper, null, 10);
    m.lathe([[0.16, -0.4], [0.16, -0.33]], 0, z, cap, null, 8), m.lathe([[0.16, 0.33], [0.16, 0.4]], 0, z, cap, 0x1c1420, 8);
    m.limb([0, 0.4, z], [0, 0.56, z], 0.014, 0.014, 0x1c1420, 4), m.box(0.05, 0.05, z, 0, 0.55, z / 2, 0x1c1420);
    m.box(0.03, 0.16, 0.03, 0, -0.56, z, 0xf8c84a);
  });

export const CLUTTER_MODELS: Record<ClutterKind, () => Model> = {
  menu, plant, flowers, crates, boxes, bicycle, stools, bags, umbrellas, lantern,
  curryFlag: () => flag('カレー'),
  beerFlag: () => flag('ビール'),
  saleFlag: () => flag('セール'),
};
