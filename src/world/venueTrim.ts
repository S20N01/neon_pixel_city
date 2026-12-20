/**
 * What sticks out of each venue's painted front: the neon door frame, the
 * board its sign hangs on, and an awning that suits the place. One painted
 * model per venue, facing −z, with its origin at the foot of the wall.
 */
import type { LandmarkId } from '../config';
import { Rng } from '../core/rng';
import { paint } from '../render/brushes';
import { Modeller, type Model } from '../render/Modeller';
import { darker, lighter, mixHex, type Picture, textWidth } from '../render/picture';
import { INK, MOTH, solid } from '../render/stamps';

/** The awning: its width, how far it reaches over the pavement, and the heights of its front edge and of where it meets the wall. */
export const AWNING = { width: 12, reach: 2.2, front: 3.44, wall: 3.74, drop: 0.25 } as const;

/** Draws the top of an awning as seen from the street above: x to the right, y from the front edge toward the wall. */
type Cover = (p: Picture, w: number, h: number, rng: Rng) => void;
/** Draws the strip that hangs from the front edge. */
type Valance = (p: Picture, w: number, h: number) => void;

/** Canvas lets some of the light beneath it through. */
const CANVAS = 0.16;

const COVERS: Record<LandmarkId, [Cover, Valance]> = {
  /** Striped canvas in the chain's yellow. */
  shop: [
    (p, w, h) => {
      for (let x = 0; x < w; x++) {
        const c = Math.floor(x / 8) % 2 ? 0xfff2d4 : 0xf8c038;
        p.rect(x, 0, 1, h, x % 8 === 0 ? darker(c, 0.3) : c, CANVAS);
      }
      const tw = textWidth('24/7', 3);
      const x = Math.round((w - tw) / 2);
      p.rect(x - 8, 7, tw + 16, 21, 0xd8402f, CANVAS);
      p.box(x - 7, 8, tw + 14, 19, 0xfff2d4, CANVAS);
      p.text(x, 10, '24/7', 0xfffaf0, 0.5, 3);
    },
    (p, w, h) => {
      for (let x = 0; x < w; x += 8) p.rect(x, 0, 8, h, (x / 8) % 2 ? 0xfff2d4 : 0xf8c038, CANVAS);
    },
  ],
  /** A tiled eave, the kind every noodle bar has had forever. */
  noodle: [
    (p, w, h, rng) => {
      for (let y = 0, row = 0; y < h; y += 5, row++) {
        for (let x = row % 2 ? -4 : 0; x < w; x += 8) {
          const c = mixHex(0x8a3438, 0xb04a3c, rng.next());
          p.rect(x, y, 8, 5, c);
          p.rect(x, y, 8, 1, darker(c, 0.5));
          p.rect(x + 2, y + 1, 2, 4, lighter(c, 0.22));
          p.rect(x + 7, y + 1, 1, 4, darker(c, 0.35));
        }
      }
      p.rect(0, h - 4, w, 4, 0x5a2430);
      p.rect(0, h - 1, w, 1, 0x8a4448);
      // Round tile ends along the gutter.
      for (let x = 2; x < w; x += 8) p.rect(x, 0, 4, 2, 0xd87a4c);
    },
    (p, w, h) => {
      p.rect(0, 0, w, h, 0x8a4a2c);
      p.rect(0, h - 1, w, 1, 0xb46a40);
      for (let x = 6; x < w; x += 16) p.rect(x, 1, 2, 1, 0xf8c84a, 0.6);
    },
  ],
  /** A marquee with more bulbs than it needs. */
  arcade: [
    (p, w, h, rng) => {
      p.rect(0, 0, w, h, 0x30246c);
      for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) if ((x + Math.abs(y - h / 2) * 1) % 24 < 4) p.px(x, y, 0x4a2f94);
      for (let i = 0; i < 70; i++) p.px(rng.int(0, w), rng.int(3, h - 3), rng.pick([0xf04fa8, 0x42e8e0, 0xf8df5b]), 0.7);
      for (const [text, x, c] of [['INSERT', 26, 0x42e8e0], ['COIN', 120, 0xf8df5b]] as const) p.text(x, 12, text, c, 1, 3);
      for (let x = 1; x < w; x += 4) {
        p.rect(x, 2, 2, 2, 0xffe08a, (x >> 2) % 2 ? 1.7 : 0.5);
        p.rect(x, h - 4, 2, 2, 0xffe08a, (x >> 2) % 2 ? 0.5 : 1.7);
      }
    },
    (p, w, h) => {
      p.rect(0, 0, w, h, 0x8a1f64);
      for (let x = 1; x < w; x += 4) p.rect(x, 1, 2, 2, 0xffe08a, (x >> 2) % 2 ? 1.9 : 0.5);
    },
  ],
  /** Black steel, with moths drawn to it. */
  club: [
    (p, w, h) => {
      p.rect(0, 0, w, h, 0x1c2440);
      for (let x = 23; x < w; x += 24) p.rect(x, 0, 1, h, 0x0c1020), p.rect(x + 1, 0, 1, h, 0x2c3860);
      p.box(4, 5, w - 8, h - 9, 0x42e8e0, 1.1);
      p.box(7, 8, w - 14, h - 15, 0x1f8a94, 0.5);
      const light = solid(0x8ff8f0, 1.1);
      for (let x = 24; x < w - 20; x += 33) p.sprite(x, 13, MOTH, light);
    },
    (p, w, h) => {
      p.rect(0, 0, w, h, 0x141a30);
      p.rect(0, h - 1, w, 1, 0x2c3860);
    },
  ],
  /** Somebody's old violet sunshade, patched, with last autumn's leaves on it. */
  apartment: [
    (p, w, h, rng) => {
      for (let x = 0; x < w; x++) p.rect(x, 0, 1, h, x % 12 < 2 ? 0xb89ae8 : x % 12 === 7 ? 0x5f4298 : 0x7650b4, CANVAS);
      for (const [x, y] of [[31, 9], [118, 18], [160, 6]] as const) {
        p.rect(x, y, 9, 8, 0x8f6ad0, CANVAS);
        for (let i = 0; i < 9; i += 2) p.px(x + i, y, 0xe4d8f8), p.px(x + i, y + 7, 0xe4d8f8);
      }
      for (let i = 0; i < 26; i++) p.rect(rng.int(2, w - 3), rng.int(1, h - 3), 2, 1, rng.pick([0xd8803c, 0xb85a34, 0xe0a848]));
      p.tone(0, h - 4, w, 4, INK, 0.25);
    },
    (p, w, h) => {
      p.rect(0, 0, w, h, 0x7650b4, CANVAS);
      // Scallops: the gaps between them are in shadow.
      for (let x = 0; x < w; x += 8) p.rect(x, 1, 1, 2, 0x3c2a68), p.rect(x + 3, h - 1, 3, 1, 0xb89ae8, CANVAS);
    },
  ],
  /** Scrap sheet metal, and every cable that had nowhere else to go. */
  hacker: [
    (p, w, h, rng) => {
      for (let x = 0; x < w; x += 32) {
        const c = mixHex(0x3c5258, 0x5a6f6a, rng.next());
        for (let i = 0; i < 32; i++) p.rect(x + i, 0, 1, h, i === 0 ? darker(c, 0.5) : i % 4 < 2 ? c : darker(c, 0.24));
        for (let k = 0; k < 5; k++) p.rect(x + rng.int(2, 26), rng.int(1, h - 5), rng.int(2, 6), rng.int(1, 4), mixHex(c, 0x9a5230, 0.6));
        for (const y of [2, h - 4]) p.px(x + 3, y, 0xb4c4c0), p.px(x + 28, y, 0xb4c4c0);
      }
      for (const [from, c] of [[8, 0x14181c], [15, 0x1f7a4a], [24, 0x14181c]] as const) {
        for (let x = 0; x < w; x++) p.rect(x, Math.round(from + Math.sin(x * 0.045 + from) * 3.4 + Math.sin(x * 0.13) * 1.2), 1, 2, c);
      }
      // A box that blinks at nobody.
      p.rect(84, 12, 16, 11, 0x23302e);
      p.box(84, 12, 16, 11, 0x5f7a70);
      for (let i = 0; i < 4; i++) p.px(87 + i * 3, 19, i === 2 ? 0xff955c : 0x65f69a, 1.6);
    },
    (p, w, h) => {
      for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) p.px(x, y, (x + y) % 12 < 6 ? 0xe8bc3a : 0x1a1c20);
    },
  ],
};

/**
 * @param color the venue's neon colour
 * @param board width, height and centre height of the board behind the sign
 */
export function venueTrim(id: LandmarkId, color: number, board: { w: number; h: number; y: number }): Model {
  const m = new Modeller();
  const rng = new Rng(id.length * 7 + 3);
  const { width, reach, front, wall, drop } = AWNING;
  const [cover, valance] = COVERS[id];

  m.place(0, 0, Math.PI, () => {
    // Door frame: neon tubes.
    for (const x of [-1.3, 1.3]) m.box(0.15, 3.2, 0.15, x, 0, 0.08, { all: [color, 2], back: null, top: null });
    m.box(2.75, 0.15, 0.15, 0, 3.125, 0.08, { all: [color, 2], back: null });

    const top = paint(width, Math.hypot(reach, wall - front), (p, w, h) => cover(p, w, h, rng));
    const hem = paint(width, drop, (p, w, h) => {
      valance(p, w, h);
      p.rect(0, 0, w, 1, color, 2);
    });
    const under = paint(width, reach, (p, w, h) => {
      p.rect(0, 0, w, h, mixHex(INK, color, 0.22));
      for (let x = 12; x < w; x += 24) p.rect(x, Math.round(h / 2) - 1, 3, 3, lighter(color, 0.5), 1.6);
    });
    const low = front - drop;
    m.prism(
      width,
      [[reach, low], [reach, front], [0, wall], [0, wall - 0.14], [reach - 0.08, front - 0.1], [reach - 0.08, low]],
      [hem, top, null, under, darker(color, 0.75), [color, 2]],
      mixHex(INK, color, 0.3),
    );

    const face = paint(board.w, board.h, (p, w, h) => {
      p.rect(0, 0, w, h, 0x15183a);
      for (let y = 7; y < h; y += 8) p.rect(0, y, w, 1, 0x0f1230);
      for (let x = 47; x < w - 2; x += 48) p.rect(x, 0, 1, h, 0x090a1c), p.rect(x + 1, 0, 1, h, 0x242956);
      p.box(0, 0, w, h, 0x2c3266);
      // A tube all around, with its corners cut.
      p.box(3, 3, w - 6, h - 6, color, 1.3);
      p.box(4, 4, w - 8, h - 8, darker(color, 0.65), 0.2);
      for (const x of [3, w - 7]) for (const y of [3, h - 7]) p.rect(x, y, 4, 4, 0x2c3266), p.rect(x + 1, y + 1, 2, 2, 0x6a74a6);
    });
    m.box(board.w, board.h, 0.25, 0, board.y - board.h / 2, 0.15, { front: face, back: null, all: 0x15183a, top: 0x2c3266 });
  });
  return m.model();
}
