/** 24/7 MART: full shelves, humming coolers, and a clerk who has seen it all. */
import { NEON } from '../../config';
import { Rng } from '../../core/rng';
import { bevel, cooler, corners, neonAcross, paint, panel, scuff, tiles, tx } from '../../render/brushes';
import { darker, lighter, Picture } from '../../render/picture';
import { LOOKS, type Look } from '../../render/sprites';
import { INK, ONIGIRI, poster, shelf } from '../../render/stamps';
import type { Room } from '../room';
import { BACK, LEFT, RIGHT, type RoomKit } from '../RoomKit';

const GOODS = [0xe8483e, 0xf8a53a, 0xf8df5b, 0x65d68a, 0x3fa8e0, 0xf07ab8, 0xfff6e0, 0x8a5ac8, 0x2f8f6a];
const YELLOW = 0xf8c53a;
const TEAL = 0x2fb8a8;
const WHITE = 0xc4c8d4;

const CLERK: Look = { skin: 0xe2a47c, hair: 0x2a1d1a, style: 'cap', top: 0x2f9a8a, longCoat: false, pants: 0x2a2d40, shoes: 0x1a1622, trim: 0xf8c53a, visor: false, backpack: false, mask: false, pose: 'stand' };

export const shop: Room = {
  shape: { w: 15, d: 10, h: 3.8, gloss: 0.75 },
  build(k, h) {
    const rng = new Rng(24);
    k.ambient(0x8c98b8, 0x40445c, 0.72);
    k.light(0xe4ecff, 1.7, -3.2, 3.5, 0.2, 8.5);
    k.light(0xe4ecff, 1.5, 2.4, 3.5, 1.6, 8);
    k.light(0xffd9a0, 1.5, 5.6, 2.6, 0.4, 4.5); // the till
    k.light(0x7fd8ff, 1.5, -0.5, 1.5, -3.4, 5); // coolers
    k.light(NEON.yellow, 0.8, -0.5, 3, -3.9, 5); // the sign
    k.light(NEON.magenta, 0.7, 0, 2, 5.2, 5);

    floorAndWalls(k, rng);
    gondola(k, rng, -2.9, -2.1, 5);
    gondola(k, rng, -2.9, 0.5, 5);
    coolers(k, rng);
    till(k, rng);
    entrance(k, rng);

    const goods = ['SYNTH COLA (CHERRY)', 'ONIGIRI, TUNA-MAYO', 'BATTERY PACK 9000', 'UMBRELLA, CLEAR', 'MOCHI ICE · 3 PACK', 'CAT TREATS (FOR LATER)'];
    k.interact(3.2, 0.5, 'BUY SOMETHING', () => {
      h.sfx('buy');
      h.toast(`BOUGHT: ${goods[Math.floor(Math.random() * goods.length)]}`);
    }, 1.9);
    k.interact(-0.5, -3.3, 'STARE INTO THE COOLER', () => h.toast('SO COLD. SO BRIGHT. SO MANY KINDS OF TEA.'), 1.6);
    k.interact(-6, 3, 'TURN THE CAPSULE MACHINE', () => {
      h.sfx('coin');
      h.toast(`CAPSULE: ${['TINY FROG IN A RAINCOAT', 'GLOW-IN-THE-DARK NOODLE BOWL', 'THE SAME FROG AGAIN', 'KEYCHAIN OF THIS EXACT SHOP'][Math.floor(Math.random() * 4)]}`);
    }, 1.6);
  },
};

function floorAndWalls(k: RoomKit, rng: Rng): void {
  const f = k.floor;
  tiles(f, rng, 0, 0, f.width, f.height, 8, 0x8b90a6, 0.07, 0x646a82);
  // A lighter lane from the door to the coolers, worn by everyone's favourite route.
  for (let y = 0; y < f.height; y += 8) for (const x of [104, 112, 120, 128]) if (rng.chance(0.8)) f.tone(x, y, 7, 7, 0xf4f0e4, 0.16);
  // Where to queue.
  const [qx, qy] = k.on(3.3, 0.5);
  f.rect(qx - 12, qy - 22, 24, 1, YELLOW);
  f.rect(qx - 12, qy + 22, 24, 1, YELLOW);
  for (const y of [qy - 16, qy, qy + 14]) {
    f.rect(qx - 3, y, 2, 4, YELLOW);
    f.rect(qx + 1, y + 1, 2, 4, YELLOW);
  }
  scuff(f, rng, 220, 0.18);
  // Wet footprints from the door; everybody forgets the mat.
  for (let i = 0; i < 9; i++) {
    const [x, y] = k.on(-0.7 + (i % 2) * 0.35 - i * 0.2, 2 - i * 0.42);
    f.rect(x, y, 2, 3, 0x6a7290, -2);
    f.rect(x, y - 2, 2, 1, 0x6a7290, -2);
  }

  for (const wall of k.walls) {
    tiles(wall, rng, 0, 0, wall.width, wall.height, 6, 0x9a9eb4, 0.05);
    wall.rect(0, 0, wall.width, 3, 0x3a3f58);
    wall.rect(0, 40, wall.width, 5, YELLOW, 0.1);
    wall.rect(0, 45, wall.width, 2, TEAL, 0.1);
    wall.rect(0, 47, wall.width, wall.height, 0xa4a8bc);
    for (let x = 0; x < wall.width; x += 32) wall.rect(x, 47, 1, wall.height, 0x848aa4);
  }
  neonAcross(k.walls[BACK]!, 49, '24/7 MART', NEON.yellow, 2, 1.5);

  const l = k.walls[LEFT]!;
  poster(l, 100, 18, 26, 20, TEAL);
  l.rect(101, 19, 24, 12, 0xd8402f);
  l.sprite(106, 20, ONIGIRI, { w: [0xfffaf0, 0.1], n: [0x1d2a24, 0] });
  l.text(102, 32, '2 FOR1', 0xffffff, 0.1);
  poster(l, 18, 16, 22, 22, 0x2a1250, 0.1);
  l.disc(28.5, 28, 6, 0xf8df5b, 0.4);
  l.text(21, 17, 'MOTH', 0xff8ad0, 0.4);

  // Right, behind the till: a lit wall of small boxes.
  const r = k.walls[RIGHT]!;
  const from = tx(2.6);
  r.rect(from, 17, 66, 23, 0x2b3044);
  for (let row = 0; row < 3; row++) {
    const y = 18 + row * 7;
    r.rect(from + 1, y, 64, 6, 0xe8e2d0, 0.45);
    for (let x = from + 2; x < from + 64; x += 3) r.rect(x, y, 2, 4, rng.pick([0xd8402f, 0xfffaf0, 0x3979d8, 0x2f8f6a, YELLOW, 0x1d1a2a]), 0.35);
  }
  for (const wall of k.walls) corners(wall);

  const c = k.ceiling;
  c.rect(0, 0, c.width, c.height, 0x4a5068);
  for (let x = 0; x < c.width; x += 16) c.rect(x, 0, 1, c.height, 0x343a50);
  for (let y = 0; y < c.height; y += 16) c.rect(0, y, c.width, 1, 0x343a50);
  for (const y of [26, 66, 106]) for (const x of [18, 88, 158]) c.rect(x, y, 58, 4, 0xf4f8ff, 1.5);
}

/** What a product looks like from the front, at twice the density of the walls. */
function product(rng: Rng): Picture {
  const p = new Picture(5, 8);
  const c = rng.pick(GOODS);
  p.rect(0, 0, 5, 8, c, 0.06);
  p.rect(0, 0, 5, 1, darker(c, 0.45));
  p.rect(4, 0, 1, 8, darker(c, 0.3));
  p.rect(0, 7, 5, 1, lighter(c, 0.4), 0.06);
  const label = rng.chance(0.6) ? 0xfff6e8 : darker(c, 0.6);
  p.rect(0, 3, 4, 2, label, 0.06);
  p.px(1, 4, rng.pick(GOODS), 0.1);
  p.px(2, 3, rng.pick(GOODS), 0.1);
  return p;
}

/** A double-sided shelf, 1.35 m high: goods behind, and the front row standing on the boards. */
function gondola(k: RoomKit, rng: Rng, x: number, z: number, long: number): void {
  const kinds = Array.from({ length: 14 }, () => product(rng));
  const face = (): Picture => paint(long, 1.35, (p, w, h) => {
    p.rect(0, 0, w, h, 0x3a4058);
    for (const y of [2, 9, 16]) shelf(p, rng, 0, y, w, 4, GOODS.map(c => darker(c, 0.35)), 0.04);
  });
  const end = paint(0.5, 1.35, (p, w, h) => {
    bevel(p, 0, 0, w, h, YELLOW);
    p.rect(1, 2, w - 2, 9, 0xd8402f);
    p.rect(1, 13, w - 2, 5, 0xfff6e8);
    p.rect(2, 15, w - 5, 1, 0xd8402f);
  });
  k.box(long, 1.35, 0.5, x, 0, z, { front: face(), back: face(), sides: end, top: 0x8f96b2 });
  for (const y of [0.1, 0.53, 0.96]) {
    k.box(long, 0.035, 0.86, x, y, z, WHITE, false);
    for (const side of [-1, 1]) {
      // Price strip, then products in runs.
      k.box(long, 0.05, 0.015, x, y - 0.01, z + side * 0.44, [YELLOW, 0.2], false);
      let at = x - long / 2 + 0.06;
      while (at < x + long / 2 - 0.24) {
        const kind = rng.pick(kinds);
        const w = rng.pick([0.12, 0.15, 0.19]);
        const tall = rng.range(0.19, 0.32);
        for (let n = rng.int(2, 4); n > 0 && at + w < x + long / 2 - 0.05; n--, at += w + 0.015) {
          if (rng.chance(0.07)) continue; // sold out
          k.box(w, tall, 0.13, at + w / 2, y + 0.035, z + side * 0.34, { front: side > 0 ? kind : null, back: side < 0 ? kind : null, left: null, right: null, top: lighter(0x8f96b2, 0.2) }, false);
        }
        at += rng.chance(0.3) ? 0.08 : 0.02;
      }
    }
  }
  k.block(x - long / 2, x + long / 2, z - 0.43, z + 0.43, 1.35);
  // Special offers on top.
  for (let i = 0; i < 4; i++) {
    const px = x - long / 2 + 0.7 + i * 1.2;
    const c = rng.pick(GOODS);
    for (let n = 0; n < 5; n++) k.box(0.26, 0.2, 0.26, px + (n % 3) * 0.28 - (n > 2 ? -0.14 : 0), 1.35 + (n > 2 ? 0.2 : 0), z, { front: product(rng), all: c }, false);
  }
}

/** Coolers along the back wall, under a lit header. */
function coolers(k: RoomKit, rng: Rng): void {
  for (let i = 0; i < 5; i++) {
    const x = -5.2 + i * 2.05;
    const door = paint(2, 2.1, (p, w, h) => {
      p.rect(0, 0, w, h, 0x4a5578);
      cooler(p, rng, 2, 4, w - 4, h - 6, 0.46);
      p.rect(0, 0, w, 3, 0x2b3248);
      for (let j = 4; j < w; j += 4) p.rect(j, 1, 2, 1, 0x6a7496);
    });
    k.box(2, 2.1, 0.75, x, 0, -4.62, { front: door, all: 0x6a7496 });
  }
  const header = paint(10.2, 0.4, (p, w, h) => {
    p.rect(0, 0, w, h, TEAL, 0.5);
    p.rect(0, 0, w, 1, 0xffffff, 0.9);
    for (const [x, t] of [[10, 'COLD DRINKS'], [68, 'MILK TEA'], [114, 'ENERGY']] as const) p.text(x, 1, t, 0xffffff, 0.9);
  });
  k.box(10.2, 0.4, 0.6, -1.1, 2.1, -4.65, { front: header, all: 0x4a5578 });
  // Boxes nobody has unpacked.
  const carton = paint(0.6, 0.45, (p, w, h) => {
    bevel(p, 0, 0, w, h, 0xb08458);
    p.rect(4, 0, 2, h, 0xd8c094);
  });
  for (const [x, y, z] of [[5.9, 0, -4.5], [6.6, 0, -4.4], [6.2, 0.45, -4.5], [5.3, 0, -4.4]] as const) k.box(0.62, 0.45, 0.55, x, y, z, { all: carton, top: 0xc49a6c }, y === 0);
}

/** The till, the hot food, the clerk, and the wall behind them. */
function till(k: RoomKit, rng: Rng): void {
  k.place(4.9, 0.4, -Math.PI / 2, () => {
    const L = 4.4;
    const front = paint(L, 1, (p, w, h) => {
      bevel(p, 0, 0, w, h, 0xe4e0d4);
      p.rect(0, 8, w, 4, YELLOW);
      p.rect(0, 6, w, 2, TEAL);
      p.rect(0, 0, w, 2, 0x3a3f58);
      p.rect(Math.floor(w / 2) - 10, 5, 20, 9, 0xd8402f);
      p.text(Math.floor(w / 2) - 7, 7, '24/7', 0xffffff, 0.15);
    });
    k.box(L, 1, 0.75, 0, 0, 0, { front, all: 0xd0ccc4 });
    k.box(L + 0.1, 0.06, 0.85, 0, 1, 0, { top: 0xf0ece0, all: 0x8f96b2 });
    // Till and card reader.
    k.box(0.5, 0.12, 0.45, 0.3, 1.06, -0.05, 0x2b3044);
    k.box(0.46, 0.32, 0.06, 0.3, 1.2, -0.12, 0x1a1d2c);
    k.screen('desktop', 0.4, 0.26, 0.3, 1.36, -0.155 + 0.07, { tint: 0x65d68a, texels: 34 });
    k.box(0.12, 0.05, 0.2, 0.75, 1.06, 0.2, 0x14161f);
    k.box(0.1, 0.01, 0.06, 0.75, 1.11, 0.16, [0x65f090, 1.2]);
    // Hot food, glowing.
    k.box(1.2, 0.62, 0.55, -1.35, 1.06, 0, {
      front: paint(1.2, 0.62, (p, w, h) => {
        p.rect(0, 0, w, h, 0xffc46a, 0.75);
        for (const y of [1, 5]) {
          p.rect(1, y, w - 2, 1, 0x8a5a3a, 0.2);
          for (let x = 2; x < w - 3; x += 3) p.rect(x, y + 1, 2, 2, rng.pick([0xd8843c, 0xfff0d0, 0xb0642c, 0xe8a04c]), 0.5);
        }
        p.box(0, 0, w, h, 0x8f96b2);
      }),
      all: 0x8f96b2,
      top: 0xd8402f,
    });
    // A lucky cat, paw up.
    const cat = new Picture(10, 12);
    cat.sprite(0, 0, ['.r.....r..', '.ww...ww.w', '.wwwwwww.w', '.wkwwwkw.w', '.wwwpwww.w', '..wwwww.ww', '.rryyyrrw.', '.wwwwwwww.', 'wwwggwwww.', 'wwwggwwww.', 'wwwwwwwww.', '.wwwwwww..'], { w: [0xfff6e8, 0.12], r: [0xe8483e, 0.1], k: [INK, 0], p: [0xff8a8a, 0.1], y: [YELLOW, 0.4], g: [YELLOW, 0.5] });
    k.cutout(cat, 1.6, 1.06, 0.1);
    for (let i = 0; i < 5; i++) k.tube(0.05, 0.05, 0.14, 1.15 + (i % 3) * 0.11 - 0.1, 1.06, 0.25 - Math.floor(i / 3) * 0.12, rng.pick(GOODS), 0xfff6e8, 6);

    const clerk = k.person(CLERK, 0.2, -1, Math.PI);
    k.every(t => {
      // Works the till for a while, then just stands there.
      const busy = Math.sin(t * 0.27) > -0.2;
      clerk.frame = busy ? 2 + (Math.floor(t * 2.2) % 2) : Math.floor(t * 1.1) % 2;
    });
    k.block(-L / 2, L / 2, -2.1, 0.4);

    // Back counter: coffee machine and microwave.
    k.box(L, 0.95, 0.6, 0, 0, -2.3, { front: paint(L, 0.95, (p, w, h) => {
      for (let x = 0; x < w; x += 14) bevel(p, x, 0, 13, h, 0x8f96b2), p.rect(x + 5, h - 4, 4, 1, 0x3a3f58);
    }), all: 0xb4b8c8 }, false);
    k.box(0.6, 0.7, 0.45, -1.6, 0.95, -2.25, { front: paint(0.6, 0.7, (p, w, h) => {
      bevel(p, 0, 0, w, h, 0x2b3044);
      p.rect(1, h - 4, w - 2, 2, 0x8fe4ff, 0.9);
      p.rect(3, 1, 4, 3, 0xd8dcea);
      p.px(2, 6, 0xff5a3c, 1.5);
      p.px(7, 6, 0x65f090, 1.5);
    }), all: 0x2b3044 }, false);
    k.box(0.7, 0.4, 0.45, -0.6, 0.95, -2.25, { front: paint(0.7, 0.4, (p, w, h) => {
      bevel(p, 0, 0, w, h, 0x3a3f58);
      p.rect(1, 1, w - 5, h - 2, 0xffb45a, 0.6);
      p.px(w - 2, 3, 0x65f090, 1.5);
    }), all: 0x3a3f58 }, false);
  });
}

/** Between the door and the shelves. */
function entrance(k: RoomKit, rng: Rng): void {
  // Magazines along the left wall, and somebody reading them in the dry.
  k.place(-7.1, -1, Math.PI / 2, () => {
    const rack = paint(3.4, 1.5, (p, w, h) => {
      p.rect(0, 0, w, h, 0x3a4258);
      for (const y of [2, 9, 16]) {
        for (let x = 1; x + 5 < w; x += 6) {
          const c = rng.pick(GOODS);
          p.rect(x, y, 5, 6, c, 0.05);
          p.rect(x, y + 4, 5, 2, lighter(c, 0.7), 0.05);
          p.rect(x + 1, y + 1, 2, 2, darker(c, 0.4));
        }
        p.rect(0, y - 1, w, 1, 0x7d88a4);
      }
    });
    k.prism(3.4, [[0.35, 0], [0.35, 0.15], [-0.15, 1.5], [-0.35, 1.5], [-0.35, 0]], [0x2b3248, rack, 0x7d88a4, 0x3a4258, null], 0x55607c);
    const reader = k.person({ ...LOOKS[1]!, pose: 'stand' }, 0.5, 0.85, 0);
    k.every(t => (reader.frame = Math.floor(t * 0.4) % 5 === 0 ? 3 : 2));
  });
  // Somebody who cannot decide.
  const shopper = k.person({ ...LOOKS[7]!, pose: 'stand' }, -1.7, -0.85, Math.PI);
  k.every(t => {
    const mulling = Math.floor(t * 0.25) % 3;
    shopper.yaw = mulling === 1 ? 0 : Math.PI;
    shopper.frame = mulling === 2 ? 2 + (Math.floor(t * 1.4) % 2) : Math.floor(t) % 2;
  });

  // Capsule machines: three globes of surprises.
  k.place(-7.1, 3, Math.PI / 2, () => {
    [NEON.magenta, NEON.yellow, NEON.cyan].forEach((c, i) => {
      const x = -0.7 + i * 0.7;
      k.box(0.6, 0.6, 0.5, x, 0, 0, { front: paint(0.6, 0.6, (p, w, h) => {
        bevel(p, 0, 0, w, h, darker(c, 0.15));
        p.disc(4.5, 5, 2, 0xe8ecf8);
        p.rect(3, 1, 4, 2, INK);
      }), all: darker(c, 0.3) });
      const globe = new Picture(10, 9);
      globe.rect(0, 0, 10, 9, 0xbfe8ff, 0.35);
      for (let n = 0; n < 18; n++) globe.rect(rng.int(0, 8), rng.int(0, 5), 2, 2, rng.pick(GOODS), 0.35);
      k.box(0.52, 0.5, 0.42, x, 0.6, 0, { all: globe, top: c }, false);
      k.box(0.6, 0.1, 0.5, x, 1.1, 0, [c, 0.5], false);
    });
  });

  // Baskets, the umbrella stand, and a sign nobody reads.
  for (let i = 0; i < 6; i++) k.box(0.5, 0.09, 0.36, 1.9, i * 0.09, 4.35, { all: i % 2 ? 0xd8402f : 0xb0302a, top: 0x6a1c1a }, i === 0);
  k.tube(0.2, 0.22, 0.5, 2.7, 0, 4.4, 0x3a3f58, INK, 8);
  for (const [x, z] of [[-0.07, 0.03], [0.07, 0.06], [0, -0.08]] as const) k.tube(0.05, 0.02, 0.6, 2.7 + x, 0.3, 4.4 + z, 0xbfe8ff, [0xeaf8ff, 0.3], 6);
  const sign = paint(0.5, 0.75, (p, w, h) => {
    bevel(p, 0, 0, w, h, YELLOW);
    p.rect(3, 4, 2, 4, INK);
    p.rect(2, 2, 4, 1, INK);
    p.px(4, 9, INK);
    p.line(1, 2, 6, 8, INK);
  });
  k.place(-1.9, 2.9, 0.5, () => k.prism(0.5, [[0.22, 0], [0.02, 0.75], [-0.02, 0.75], [-0.22, 0]], [sign, YELLOW, sign, null], darker(YELLOW, 0.4)));

  // Cash machine in the corner.
  k.place(7.1, 4, -Math.PI / 2, () => {
    k.box(0.8, 1.6, 0.6, 0, 0, 0, { front: paint(0.8, 1.6, (p, w, h) => {
      bevel(p, 0, 0, w, h, 0x2f4a8a);
      p.rect(2, 6, w - 4, 2, INK);
      p.rect(2, 10, 5, 4, 0x8f96b2);
      p.rect(0, h - 5, w, 4, 0x6fa8ff, 0.8);
      p.rect(3, h - 4, 7, 2, 0xffffff, 1.2);
    }), all: 0x24386a });
    k.screen('desktop', 0.5, 0.36, 0, 1.12, 0.31, { tint: 0x6fa8ff, seed: 2, texels: 32 });
  });
  k.hang(LEFT, () => k.box(0.9, 0.5, 0.06, 3.4, 2.1, 0.04, panel(0.9, 0.5, 0x2b3044)));
}
