/**
 * What stands on the pavements: lamps, hydrants, bins, benches, bus shelters
 * and vending machines. Each builder returns one small painted model that
 * faces −z, the road, like everything on the street. Sizes are in metres,
 * pictures have 16 texels to the metre.
 */
import { Rng } from '../core/rng';
import { bevel, paint, panel } from '../render/brushes';
import { Modeller, type Model } from '../render/Modeller';
import { darker, GLOW_MAX, lighter, PAINT, Picture, textWidth } from '../render/picture';
import { BOWL, CRAB, INK, solid } from '../render/stamps';

const IRON = 0x3d4474;
const STEEL = 0x6a74a6;
const WOOD = 0xb0704a;
const WARM = 0xffcf8a;
const ICE = 0xd2ecff;

/** Underside of a lamp's head, and how far it reaches over the road. */
export const LAMP = { y: 5.25, reach: 1.1 } as const;
/** Half the width of a shelter, where its glass stands, and the height of its ceiling. */
const SHELTER = { half: 1.78, back: 0.5, ceiling: 2.36 } as const;

function facingRoad(build: (m: Modeller) => void): Model {
  const m = new Modeller();
  m.place(0, 0, Math.PI, () => build(m));
  return m.model();
}

export const lampModel = (): Model =>
  facingRoad(m => {
    const pole = paint(0.75, 4.9, (p, w, h) => {
      p.rect(0, 0, w, h, IRON);
      p.rect(0, 0, w, 2, darker(IRON, 0.5));
      p.rect(0, 12, w, 1, lighter(IRON, 0.35));
      p.rect(0, 14, w, 1, darker(IRON, 0.5));
      // Reflective warning band, so nobody walks into it.
      for (let j = 0; j < 6; j++) for (let i = 0; i < w; i++) if ((i + j) % 6 < 3) p.px(i, 5 + j, 0xf8c63a, 0.2);
      // A bill somebody posted, and the ring that says it is working.
      p.rect(1, 24, 4, 6, 0xece4d2);
      p.rect(2, 27, 2, 2, 0xd84a6a);
      p.rect(2, 25, 2, 1, 0x6a6478);
      p.rect(0, 40, w, 1, 0x42e8e0, 1.3);
    });
    m.lathe([[0.17, 0], [0.16, 0.12], [0.1, 0.18], [0.09, 0.84], [0.055, 0.9], [0.045, 4.9]], 0, 0, pole, null, 6);
    m.limb([0, 4.86, 0], [0, 5.27, 0.4], 0.05, 0.045, IRON, 5);
    m.limb([0, 5.27, 0.4], [0, 5.32, 0.72], 0.045, 0.04, IRON, 5);
    // A dark housing with a glowing lens: from above you see the fixture, from the street the light.
    const edge = (w: number): Picture =>
      paint(w, 0.12, (p, pw) => {
        p.rect(0, 1, pw, 1, STEEL);
        p.rect(0, 0, pw, 1, WARM, 1.5);
      });
    const lens = paint(0.34, 0.96, (p, w, h) => {
      p.rect(0, 0, w, h, IRON);
      p.rect(1, 1, w - 2, h - 2, WARM, 2.4);
    });
    const long = edge(0.96);
    m.box(0.34, 0.12, 0.96, 0, LAMP.y, LAMP.reach, { front: edge(0.34), back: edge(0.34), left: long, right: long, top: panel(0.34, 0.96, IRON), bottom: lens });
  });

export const hydrantModel = (): Model =>
  facingRoad(m => {
    const RED = 0xe8465a;
    const BRASS = 0xf8c84a;
    const side = paint(0.8, 0.8, (p, w, h) => {
      p.rect(0, 0, w, h, RED);
      p.rect(0, 0, w, 1, 0x8a2440);
      p.rect(0, 4, w, 1, 0xfff4e0, 0.35);
      p.rect(0, 8, w, 1, BRASS);
      p.rect(0, 11, w, 2, BRASS);
    });
    m.lathe([[0.19, 0], [0.19, 0.06], [0.13, 0.08], [0.13, 0.5], [0.17, 0.51], [0.17, 0.56], [0.13, 0.57], [0.1, 0.68], [0.045, 0.69], [0.045, 0.8]], 0, 0, side, BRASS, 8);
    m.limb([-0.24, 0.36, 0], [0.24, 0.36, 0], 0.065, 0.065, RED, 6);
    for (const x of [-0.26, 0.26]) m.box(0.05, 0.16, 0.16, x, 0.28, 0, BRASS);
    m.box(0.16, 0.16, 0.12, 0, 0.28, 0.15, RED);
    m.box(0.19, 0.19, 0.05, 0, 0.265, 0.225, { all: darker(BRASS, 0.2), front: paint(0.19, 0.19, p => p.rect(0, 0, 3, 3, BRASS)) });
  });

export const binModel = (): Model =>
  facingRoad(m => {
    const BODY = 0x3f8088;
    const SACK = 0x4a4f78;
    const front = paint(0.64, 0.86, (p, w, h) => {
      bevel(p, 0, 0, w, h, BODY);
      p.rect(0, 0, w, 1, INK);
      p.rect(5, 1, 1, h - 2, darker(BODY, 0.55));
      // Two flaps under their labels: cans and bottles, and everything else.
      for (const [x, label] of [[1, 0x7df0b4], [6, 0xffb45c]] as const) {
        p.rect(x, h - 6, 4, 3, INK);
        p.rect(x, h - 3, 4, 1, label, 1);
        p.rect(x + 1, 4, 2, 2, lighter(BODY, 0.45));
      }
    });
    m.box(0.64, 0.86, 0.42, 0, 0, 0, { front, sides: panel(0.42, 0.86, BODY), back: panel(0.64, 0.86, darker(BODY, 0.2)), top: null });
    m.box(0.72, 0.07, 0.5, 0, 0.86, 0, { all: darker(BODY, 0.35), top: panel(0.72, 0.5, lighter(BODY, 0.12)) });
    // Never quite empty enough: a cup left on the lid, a can beside it, a sack against its side.
    m.tube(0.04, 0.05, 0.14, 0.17, 0.93, 0.04, 0xf4ead8, 0x5a3424, 6);
    m.box(0.07, 0.12, 0.07, -0.14, 0.93, -0.06, { all: 0xe8483e, top: 0xd8dcea });
    m.blob(0.56, 0.18, 0.02, 0.22, 0.85, SACK, 0.16, (ring, side) => Math.sin(ring * 12.9 + side * 78.2), 7, 4);
    m.box(0.07, 0.1, 0.07, 0.56, 0.33, 0.02, lighter(SACK, 0.25));
  });

export const benchModel = (): Model =>
  facingRoad(m => {
    const rng = new Rng(8);
    const slat = (tall: number): Picture =>
      paint(1.7, tall, (p, w, h) => {
        p.rect(0, 0, w, h, WOOD);
        for (let i = 0; i < 7; i++) p.rect(rng.int(0, w - 4), rng.int(0, h - 1), rng.int(2, 6), 1, darker(WOOD, 0.18));
        p.rect(0, h - 1, w, 1, lighter(WOOD, 0.16));
        for (const x of [4, w - 5]) p.px(x, Math.floor(h / 2), darker(WOOD, 0.55));
      });
    for (const z of [-0.15, 0, 0.15]) m.box(1.7, 0.05, 0.12, 0, 0.43, z, { all: darker(WOOD, 0.3), top: slat(0.12), bottom: null });
    m.box(1.7, 0.13, 0.04, 0, 0.58, -0.22, slat(0.13));
    m.box(1.7, 0.13, 0.04, 0, 0.77, -0.25, slat(0.13));
    for (const x of [-0.72, 0.72]) {
      m.box(0.07, 0.43, 0.06, x, 0, 0.17, IRON);
      m.box(0.07, 0.92, 0.06, x, 0, -0.28, IRON);
      m.box(0.07, 0.05, 0.4, x, 0.38, -0.05, IRON);
      m.box(0.09, 0.05, 0.46, x, 0.63, -0.03, STEEL);
      m.box(0.07, 0.2, 0.05, x, 0.46, 0.16, IRON);
    }
    // A strip of light under the seat.
    m.box(1.3, 0.04, 0.04, 0, 0.385, 0.2, { all: [0x5ff0e8, 1.6], bottom: null, back: null });
  });

/** Somewhere dry to wait: a lit roof on three posts, a seat, the timetable and an advertisement. The glass is a model of its own. */
export const shelterModel = (): Model =>
  facingRoad(m => {
    const { half, back, ceiling } = SHELTER;
    const post = panel(0.08, ceiling, STEEL);
    for (const x of [-half, 0, half]) m.box(0.08, ceiling, 0.08, x, 0, -back, { sides: post, top: null });
    m.box(0.08, ceiling, 0.08, -half, 0, 0.44, { sides: post, top: null });
    // Rails that hold the glass.
    for (const y of [0.22, 2.02]) m.box(half * 2, 0.06, 0.05, 0, y, -back, STEEL);

    // Roof: ribbed metal on top, light underneath, a glowing edge to the road.
    const top = paint(3.8, 1.26, (p, w, h) => {
      bevel(p, 0, 0, w, h, IRON);
      for (let x = 7; x < w - 2; x += 8) {
        p.rect(x, 1, 1, h - 2, darker(IRON, 0.4));
        p.rect(x + 1, 1, 1, h - 2, lighter(IRON, 0.2));
      }
      // Leaves and puddles nobody sweeps.
      const rng = new Rng(5);
      for (let i = 0; i < 9; i++) p.tone(rng.int(2, w - 8), rng.int(2, h - 4), rng.int(2, 6), rng.int(1, 2), 0x9fb4e0, 0.3);
    });
    const under = paint(3.8, 1.26, (p, w, h) => {
      p.rect(0, 0, w, h, 0x4a5286);
      for (const x of [4, 24, 44]) p.rect(x, 8, 13, 3, ICE, 1.6);
    });
    const brow = (w: number): Picture =>
      paint(w, 0.14, (p, pw) => {
        p.rect(0, 0, pw, 2, STEEL);
        p.rect(0, 0, pw, 1, 0x42e8e0, 1.7);
      });
    m.box(3.8, 0.14, 1.26, 0, ceiling, 0.05, { front: brow(3.8), back: STEEL, left: brow(1.26), right: brow(1.26), top, bottom: under });
    const name = paint(2.25, 0.5, (p, w, h) => {
      bevel(p, 0, 0, w, h, 0x2450c8, 0.6);
      p.text(Math.round((w - textWidth('BUS STOP')) / 2), 1, 'BUS STOP', 0xffffff, 0.95);
    });
    m.box(2.25, 0.5, 0.1, 0, ceiling + 0.14, 0.58, { front: name, back: name, all: IRON });

    // The seat, with the night's newspaper on it.
    const seat = paint(2, 0.34, (p, w, h) => {
      bevel(p, 0, 0, w, h, WOOD);
      p.rect(1, 2, w - 2, 1, darker(WOOD, 0.35));
      p.rect(22, 1, 5, 3, 0xe8e4dc);
      p.rect(23, 2, 3, 1, 0x8a8698);
    });
    m.box(2, 0.06, 0.34, -0.45, 0.42, -0.27, { all: darker(WOOD, 0.35), top: seat });
    for (const x of [-1.25, 0.35]) m.box(0.07, 0.42, 0.26, x, 0, -0.27, IRON);

    // Timetable, lit from inside.
    const times = paint(0.5, 0.75, (p, w, h) => {
      p.rect(0, 0, w, h, IRON);
      p.rect(1, 1, w - 2, h - 2, 0xfff6e4, 0.75);
      p.rect(1, h - 4, w - 2, 3, 0x2a5ad8, 0.75);
      for (let y = 2; y < h - 5; y += 2) p.rect(2, y, 4, 1, 0x6a6478, 0.5);
    });
    m.box(0.5, 0.75, 0.04, 1.05, 1.05, -back + 0.05, { front: times, all: IRON, back: null });

    // The advertisement: tonight's soup inside, the arcade outside.
    const advert = (sky: number, ground: number, draw: (p: Picture) => void): Picture =>
      paint(0.86, 1.75, (p, w, h) => {
        p.rect(0, 0, w, h, INK);
        p.rect(1, 1, w - 2, h - 2, sky, 0.7);
        p.rect(1, 1, w - 2, 8, ground, 0.7);
        draw(p);
      });
    const soup = advert(0x6a1f54, 0xf04f78, p => {
      p.sprite(1, 6, BOWL, { w: [0xfff4e0, 1.2], r: [0xf8483e, 1], '/': [0xf8df5b, 1.2], '~': [0xffd8ec, 1] });
      p.text(2, 19, 'HOT', 0xf8df5b, 1.5);
    });
    const game = advert(0x1c2468, 0x3a2f9a, p => {
      p.sprite(2, 9, CRAB, solid(0x5ff0e8, 1.5));
      p.text(2, 20, '1UP', 0xff8ad0, 1.5);
      for (const x of [3, 6, 9]) p.rect(x, 4, 2, 2, 0xf8df5b, 1.3);
    });
    m.box(0.12, 1.9, 0.94, half, 0.14, -0.02, { left: soup, right: game, all: IRON });
    m.box(0.16, 0.14, 1, half, 0, -0.02, { all: darker(IRON, 0.4), top: null });
  });

/** The shelter's glass. Looks are read as opacity here: `GLOW_MAX` would be solid. */
export const shelterGlass = (): Model =>
  facingRoad(m => {
    const { half, back } = SHELTER;
    const pane = (w: number): Picture =>
      paint(w, 1.8, (p, pw, ph) => {
        const clear = 0.12 * GLOW_MAX;
        p.rect(0, 0, pw, ph, 0x7fa4e8, clear);
        for (let y = 0; y < ph; y++) {
          for (let x = 0; x < pw; x++) {
            const d = (((x - y) % 23) + 23) % 23;
            if (d < 3 || d === 5) p.px(x, y, 0xd8ecff, 0.3 * GLOW_MAX);
          }
        }
        // A frosted band at eye height keeps people from walking into it.
        p.rect(0, 18, pw, 1, 0xeaf4ff, 0.55 * GLOW_MAX);
        for (let x = 0; x < pw; x += 2) p.px(x, 20, 0xeaf4ff, 0.5 * GLOW_MAX);
      });
    const wide = pane(half - 0.08);
    for (const x of [-half / 2, half / 2]) m.quad([x - half / 2, 0.25, -back], [x + half / 2, 0.25, -back], [x + half / 2, 2.05, -back], [x - half / 2, 2.05, -back], wide);
    m.quad([-half, 0.25, -back], [-half, 0.25, 0.44], [-half, 2.05, 0.44], [-half, 2.05, -back], pane(0.9));
  });

/** A paper lantern around its own middle, in greys for the instance to colour. */
export function paperLantern(): Model {
  const m = new Modeller();
  const side = paint(0.9, 0.5, (p, w, h) => {
    for (let y = 0; y < h; y++) p.rect(0, y, w, 1, y === 0 || y === h - 1 ? 0x30303a : y % 2 ? 0xffffff : 0xb4b4b4);
  });
  m.lathe([[0.07, -0.25], [0.15, -0.2], [0.19, -0.07], [0.19, 0.07], [0.15, 0.2], [0.07, 0.25]], 0, 0, side, 0x30303a, 8);
  return m.model();
}

/** A cast-iron manhole cover from above, light coming up through its slots. */
export function coverPicture(): Picture {
  const p = new Picture(24, 24);
  const CAST = 0x4c5070;
  p.rect(0, 0, 24, 24, darker(CAST, 0.6));
  p.disc(11.5, 11.5, 11, CAST);
  p.disc(11.5, 11.5, 11, lighter(CAST, 0.3), 0, 10);
  for (let y = 4; y < 20; y++) for (let x = 4; x < 20; x++) if ((x + y) % 4 === 0 && Math.hypot(x - 11.5, y - 11.5) < 8.5) p.px(x, y, darker(CAST, 0.45));
  for (const [x, y, w, h] of [[8, 11, 8, 2], [11, 8, 2, 8], [4, 15, 3, 1], [17, 8, 3, 1], [15, 17, 1, 3], [8, 4, 1, 3]] as const) p.rect(x, y, w, h, 0xff9a4c, 1.4);
  return p;
}

const CANS = [0xe8382e, 0x2f8fe0, 0xf89a2a, 0x3fc070, 0xf4e04a, 0x9a4ae0];

/** Cold drinks in the owner's colour, snacks next to them, and a bin for the bottles. */
export const vendingModel = (): Model =>
  facingRoad(m => {
    const rng = new Rng(23);
    const TALL = 1.9;
    /** The instance colours whatever is left in PAINT; the greys shade it. */
    const COAT = 0xd0d0d0;
    const DARK = 0x3b4170;

    const drinks = paint(1, TALL, (p, w, h) => {
      bevel(p, 0, 0, w, h, COAT, PAINT);
      p.rect(0, 0, w, 1, INK);
      p.rect(1, 22, 14, 7, 0xfff6e0, 0.95);
      p.text(3, 23, 'ZAP', 0xc81f4a, 0.5);
      // Three lit shelves, a price under every can.
      p.rect(1, 8, 14, 13, 0xb8dcf4, 0.42);
      p.rect(1, 20, 14, 1, 0xffffff, 1.02);
      for (let y = 8; y < 20; y += 4) {
        p.rect(1, y, 14, 1, 0x4a5a80, 0.4);
        for (let x = 2; x < 14; x += 3) {
          const can = rng.pick(CANS);
          p.rect(x, y + 1, 2, 3, can, 0.75);
          p.px(x, y + 2, lighter(can, 0.6), 0.9);
          p.px(x, y, rng.chance(0.5) ? 0xff5a6a : 0x7fd0ff, 1.5);
        }
      }
      // Flap, coins and the display.
      p.rect(1, 2, 8, 4, INK);
      p.rect(1, 6, 8, 1, 0x8a8a8a, PAINT);
      p.rect(10, 2, 5, 5, 0x20243f);
      p.rect(11, 5, 3, 1, 0x7dffb0, 1.5);
      p.px(11, 3, 0xe4e8f4);
      p.px(13, 3, 0x42e8e0, 1.3);
    });
    const snacks = paint(0.94, TALL, (p, w, h) => {
      bevel(p, 0, 0, w, h, DARK);
      p.rect(0, 0, w, 1, INK);
      p.rect(1, 22, 13, 7, 0xff9a4c, 0.95);
      p.text(2, 23, 'EAT', 0x3a1030, 0.2);
      p.rect(1, 5, 9, 16, 0xf8dcb0, 0.34);
      for (let y = 5; y < 21; y += 4) {
        p.rect(1, y, 9, 1, 0x8a7a94, 0.4);
        for (let x = 1; x < 10; x += 3) {
          const bag = rng.pick(CANS);
          p.rect(x, y + 1, 2, 3, bag, 0.65);
          p.rect(x, y + 2, 2, 1, lighter(bag, 0.55), 0.7);
        }
      }
      p.rect(11, 16, 3, 3, 0x7dffb0, 1.1);
      for (let y = 10; y < 15; y += 2) for (let x = 11; x < 14; x++) p.px(x, y, x === 12 ? 0x8f9ac8 : 0xd8e0ff, 0.5);
      p.rect(12, 7, 1, 2, INK);
      p.rect(2, 1, 8, 3, INK);
      p.rect(2, 4, 8, 1, lighter(DARK, 0.4));
    });
    const side = (color: number, look: number): Picture =>
      paint(0.72, TALL, (p, w, h) => {
        bevel(p, 0, 0, w, h, color, look);
        for (let y = 3; y < 10; y += 2) p.rect(2, y, w - 4, 1, darker(color, 0.5), look);
      });
    const coat = side(COAT, PAINT);
    const dark = side(DARK, 0);
    m.box(1, TALL, 0.72, -0.69, 0, 0, { front: drinks, back: coat, sides: coat, top: [darker(COAT, 0.35), PAINT] });
    m.box(0.94, TALL, 0.72, 0.3, 0, 0, { front: snacks, back: dark, sides: dark, top: darker(DARK, 0.2) });
    const holes = paint(0.38, 0.9, (p, w, h) => {
      bevel(p, 0, 0, w, h, 0x3f8ad0);
      p.rect(1, 9, 4, 3, INK);
      p.rect(1, 3, 4, 4, 0xf4f0e4);
      p.rect(2, 4, 2, 2, 0x3d9a4a);
    });
    m.box(0.38, 0.9, 0.5, 0.99, 0, -0.06, { front: holes, all: panel(0.5, 0.9, 0x3674b4), top: 0x2c5c92 });
    m.box(0.07, 0.13, 0.07, 0.94, 0.9, 0, { all: 0x65d68a, top: 0xd8dcea });
  });
