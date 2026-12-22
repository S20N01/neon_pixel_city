/** Beside the 24/7 Mart: a wall of parcel lockers, the trolley that fills them, and a shed full of bicycles. */
import { Rng } from '../../core/rng';
import { bevel, paint } from '../../render/brushes';
import type { Vec } from '../../render/Modeller';
import { blink, darker, textWidth } from '../../render/picture';
import { INK } from '../../render/stamps';
import { drawBicycle } from '../clutterModels';
import { carton, IRON, STEEL, wheel, type Maker } from '../parts';

const [YELLOW, CREAM, RED] = [0xf8c038, 0xfff2d4, 0xd8402f];

/** How each column of lockers is divided, from the bottom up, in texels. The machine that opens them stands where there is nothing. */
const COLUMNS: readonly (readonly number[])[] = [[10, 10, 9], [15, 7, 7], [6, 6, 6, 6, 5], [], [7, 7, 15], [6, 6, 11, 6], [15, 14], [10, 10, 9]];
/** Column and place of the locker that somebody left open. */
const OPEN = [5, 2] as const;

/** Whoever sends you something, it is in here. */
export const lockers: Maker = m => {
  const [W, H, D, col] = [5, 1.94, 0.56, 10];
  const rng = new Rng(24);
  let number = 0;
  const hole = { x: 0, y: 0, w: 0, h: 0 };
  const front = paint(W, H, (p, w, h) => {
    p.rect(0, 0, w, h, 0x5a4a38), p.rect(0, 0, w, 2, INK);
    COLUMNS.forEach((doors, i) => {
      let y = 2;
      doors.forEach((tall, k) => {
        const [x, door] = [i * col, (i + k) % 3 === 0 ? CREAM : YELLOW];
        number++;
        if (i === OPEN[0] && k === OPEN[1]) Object.assign(hole, { x, y, w: col - 1, h: tall - 1 }), p.clear(x, y, col - 1, tall - 1);
        else {
          bevel(p, x, y, col - 1, tall - 1, door, 0.12);
          if (tall > 6) p.text(x + Math.round((col - 1 - textWidth(`${number}`)) / 2), y + tall - 8 + (tall > 8 ? 0 : 1), `${number}`, darker(door, 0.6));
          p.px(x + 7, y + 1, 0x4a3a2a), p.px(x + 1, y + 1, rng.chance(0.3) ? 0xff5a4a : 0x5af090, rng.chance(0.2) ? blink(7) : 1.4);
        }
        y += tall;
      });
    });
    // The machine asks for a code and says something nice.
    const x = 3 * col;
    bevel(p, x, 2, col - 1, h - 2, RED, 0.12);
    p.rect(x + 1, 17, 7, 8, INK), p.rect(x + 1, 18, 7, 7, 0x2a6ae8, 0.75), p.rect(x + 2, 23, 5, 1, 0xffffff, 0.95), p.rect(x + 2, 21, 3, 1, 0xc8e0ff, 0.9), p.rect(x + 2, 19, 1, 1, 0xffffff, blink(7));
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) p.px(x + 2 + i * 2, 11 + j * 2, 0xf4f0e4, 0.35);
    p.rect(x + 2, 7, 5, 1, INK), p.px(x + 4, 27, 0x5af0e8, 1.4);
  });
  const side = paint(D, H, (p, w, h) => (bevel(p, 0, 0, w, h, YELLOW), p.rect(0, 12, w, 4, RED), p.rect(0, 12, w, 1, CREAM)));
  m.box(W, H, D, 0, 0, 0, { front, sides: side, back: null, top: 0xb8902a });
  // Behind the open door: a cactus, waiting to be picked up.
  const at = (tx: number): number => tx / 16 - W / 2;
  const [x0, x1, y0, y1, zf, zb] = [at(hole.x), at(hole.x + hole.w), hole.y / 16, (hole.y + hole.h) / 16, D / 2, -0.16];
  m.quad([x0, y0, zb], [x1, y0, zb], [x1, y1, zb], [x0, y1, zb], [0xc89a5a, 0.42]), m.quad([x0, y0, zf], [x1, y0, zf], [x1, y0, zb], [x0, y0, zb], [0xa87a42, 0.35]);
  m.quad([x0, y0, zf], [x0, y0, zb], [x0, y1, zb], [x0, y1, zf], [0x9a6e3c, 0.35]), m.quad([x1, y0, zb], [x1, y0, zf], [x1, y1, zf], [x1, y1, zb], [0x9a6e3c, 0.35]), m.quad([x0, y1, zb], [x1, y1, zb], [x1, y1, zf], [x0, y1, zf], [0xfff0d0, 1]);
  const mid = (x0 + x1) / 2;
  m.lathe([[0.07, y0], [0.1, y0 + 0.13]], mid, 0.08, 0xd8643a, 0x4a2a1c, 7), m.lathe([[0.06, y0 + 0.12], [0.085, y0 + 0.2], [0.08, y0 + 0.38], [0.03, y0 + 0.44]], mid, 0.08, [0x4aa85a, 0.2], [0xff8ab8, 0.6], 7);
  m.limb([mid + 0.06, y0 + 0.24, 0.08], [mid + 0.15, y0 + 0.27, 0.08], 0.03, 0.03, [0x4aa85a, 0.2], 5), m.limb([mid + 0.15, y0 + 0.25, 0.08], [mid + 0.15, y0 + 0.36, 0.08], 0.03, 0.02, [0x4aa85a, 0.2], 5);
  m.place(x0, zf, -1.25, () => m.box(x1 - x0, y1 - y0, 0.03, (x1 - x0) / 2, 0, 0, { all: YELLOW, back: CREAM }), y0);

  const board = paint(W + 0.2, 0.46, (p, w, h) => {
    p.rect(0, 0, w, h, RED, 0.45), p.rect(0, h - 1, w, 1, 0xffb08a, 0.7);
    for (const [text, x, c] of [['PARCELS', 13, 0xfffaf0], ['24/7', 60, 0xffe07a]] as const) p.text(x + 1, 0, text, 0x6a1a14), p.text(x, 1, text, c, 0.95);
    p.sprite(3, 1, ['bbbbb', 'bwbwb', 'bbbbb', 'bwwwb', 'bbbbb'], { b: [0xe0a860, 0.7], w: [INK, 0] }), p.sprite(46, 1, ['..#..', '...#.', '#####', '...#.', '..#..'], { '#': [0xffe07a, blink(4)] });
  });
  m.box(W + 0.2, 0.46, D + 0.5, 0, H, 0.24, { front: board, all: 0x9a2a20, back: null, top: 0xb8382a, bottom: [0xfff4d8, 1.1] });
};

/** Three parcels, one of them heavier than it looks. */
export const trolley: Maker = m => {
  m.box(0.62, 0.05, 0.98, 0, 0.17, 0, { all: 0x3a4a78, top: 0x4a5c94, bottom: null });
  for (const x of [-0.24, 0.24]) for (const z of [-0.38, 0.38]) wheel(m, x, 0.085, z, 0.085, 0.05, STEEL);
  m.hose([[-0.27, 0.2, -0.47], [-0.27, 0.98, -0.56], [0.27, 0.98, -0.56], [0.27, 0.2, -0.47]], 0.02, YELLOW, 4);
  const [big, flat, small] = [carton(0.56, 0.44, 0.48), carton(0.5, 0.22, 0.4, 0x2f7ad0), carton(0.3, 0.26, 0.28, 0x3fa85a)];
  m.box(0.56, 0.44, 0.48, 0, 0.22, -0.2, big), m.place(0.02, 0.26, 0.12, () => m.box(0.5, 0.22, 0.4, 0, 0, 0, flat), 0.22), m.place(-0.08, -0.18, 0.25, () => m.box(0.3, 0.26, 0.28, 0, 0, 0, small), 0.66);
};

/** Dry since 2077. The bicycles are not sure what for. */
export const bikeShed: Maker = m => {
  const half = 3.05;
  const arch: readonly (readonly [z: number, y: number])[] = [[-0.92, 2.08], [-0.6, 2.34], [-0.05, 2.5], [0.55, 2.46], [1, 2.28]];
  for (let k = 1; k < arch.length; k++) {
    const [[z0, y0], [z1, y1]] = [arch[k - 1]!, arch[k]!];
    const cover = paint(half * 2, Math.hypot(z1 - z0, y1 - y0), (p, w, h) => {
      p.rect(0, 0, w, h, 0x7ab8e0, 0.28);
      for (let x = 0; x < w; x += 12) p.rect(x, 0, 1, h, 0x3a5a88);
      for (let x = 3; x < w; x += 12) p.rect(x + k, 1, 3, Math.max(1, h - 4), 0xb8e0f8, 0.34);
    });
    m.quad([-half, y1, z1], [half, y1, z1], [half, y0, z0], [-half, y0, z0], cover);
    m.quad([half, y1 - 0.02, z1], [-half, y1 - 0.02, z1], [-half, y0 - 0.02, z0], [half, y0 - 0.02, z0], [0x9ad0f0, 0.45]);
  }
  const rib = (x: number): Vec[] => [[x, 0, -0.92], [x, 2.02, -0.92], ...arch.map(([z, y]): Vec => [x, y - 0.03, z])];
  for (const x of [-half + 0.03, -1, 1, half - 0.03]) m.hose(rib(x), 0.045, 0xe8eef8, 5), m.box(0.22, 0.06, 0.22, x, 0, -0.92, IRON);
  m.box(half * 1.7, 0.06, 0.1, 0, 2.16, -0.42, { all: IRON, bottom: [0xe8f6ff, 2], front: [0xe8f6ff, 1.3] });
  // The rail with a loop for every front wheel.
  m.box(half * 2 - 0.1, 0.06, 0.06, 0, 0.42, -0.86, STEEL);
  const bikes: readonly (readonly [x: number, color: number, lean: number])[] = [[-2.5, 0xf04f78, 0.04], [-1.75, 0x42d8d0, -0.05], [-1, 0xf8c030, 0.03], [-0.25, 0xf4f0ff, 0.05], [1.25, 0x7a5af0, -0.06], [2, 0x65d67a, 0.02], [2.65, 0xff8a3a, -0.03]];
  for (const [x, color, lean] of bikes) {
    m.hose([[x - 0.09, 0.02, -0.66], [x - 0.09, 0.5, -0.66], [x + 0.09, 0.5, -0.66], [x + 0.09, 0.02, -0.66]], 0.016, STEEL, 3);
    // Nose to the wall; a bicycle stands 0.3 m out from its own back.
    m.place(x, 0.02, Math.PI / 2 + lean, () => m.place(0, -0.3, 0, () => drawBicycle(m, color)));
  }
  // Somebody's dinner is still in the basket.
  for (const dx of [-0.05, 0.02, 0.07]) m.limb([-0.25 + dx, 0.94, -0.56], [-0.25 + dx * 2.6, 1.34, -0.5], 0.026, 0.05, dx > 0.05 ? 0x3f9a4a : 0x5ac05a, 4);

  const board = paint(3.5, 0.44, (p, w, h) => {
    p.rect(0, 0, w, h, RED, 0.45), p.box(0, 0, w, h, CREAM, 0.5);
    p.sprite(2, 1, ['...##...##', '....#####.', '.##.#.#.##', '#..##..#..', '.##.....##'], { '#': [CREAM, 0.95] });
    p.text(15, 1, 'BIKES', 0xfffaf0, 0.95), p.text(38, 1, '24/7', 0xffe07a, 0.95);
  });
  m.box(3.5, 0.44, 0.08, 0, 2.2, 1.02, { front: board, back: RED, all: 0x9a2a20 });
};
