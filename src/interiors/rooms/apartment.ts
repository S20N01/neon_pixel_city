/** HOME / 08: the courier's own place. A warm bed, a window full of rain, and the cat. */
import { NEON } from '../../config';
import { Rng } from '../../core/rng';
import { bevel, boards, books, corners, paint, panel, scuff, slips, tiles, tx } from '../../render/brushes';
import { darker, lighter, mixHex, Picture } from '../../render/picture';
import { LOOKS, type Look } from '../../render/sprites';
import { BOWL, INK, MOTH, plant, poster, solid } from '../../render/stamps';
import type { InteriorHooks, Room } from '../room';
import { BACK, LEFT, RIGHT, type RoomKit } from '../RoomKit';

const WOOD = 0x8a5a3a;
const CREAM = 0xe8dcc8;
const PLUM = 0x5a3f78;

const CAT: Look = { ...LOOKS[0]!, top: 0xf09a4a, hair: 0xb8602a, shoes: 0xfff2e0 };

export const apartment: Room = {
  shape: { w: 12, d: 9, h: 3.4, gloss: 0.28 },
  build(k, h) {
    const rng = new Rng(8);
    k.ambient(0x7a6490, 0x3c2a48, 0.72);
    k.light(0xffb877, 2.3, -2.6, 1.7, -3.4, 6.5); // bedside lamp
    k.light(0xffc488, 1.7, 0.4, 3, 1, 7.5); // ceiling lamp, low
    k.light(0x9a7cff, 1.5, -0.4, 2, -4, 5.5); // the city through the window
    k.light(0x7fc4ff, 1.4, 3.6, 1.5, -3.2, 4); // monitors
    k.light(0xffd29a, 1.4, 5, 2.2, 1.1, 3.8); // kitchen
    k.light(NEON.magenta, 0.8, -4.6, 1.1, 2.6, 3.6); // the console's TV

    floorAndWalls(k, rng);
    windowSill(k, rng);
    bed(k, rng);
    desk(k, rng);
    kitchen(k, rng);
    livingRoom(k, rng);
    hallway(k, rng);
    cat(k, h);

    k.interact(-3.1, -1.6, 'REST UNTIL LATER', () => {
      h.sfx('drop');
      h.skipTime(2);
      h.toast('YOU DOZE OFF. THE RAIN KEEPS TIME.');
    }, 1.5);
    k.interact(-0.6, -3.4, 'LOOK OUTSIDE', () => h.toast('THE CITY BLINKS BACK AT YOU.'), 1.5);
    k.interact(3.6, -2.6, 'CHECK YOUR MESSAGES', () => {
      h.sfx('blip');
      h.toast(['MOM: ARE YOU EATING PROPERLY?', 'DISPATCH: 3 NEW DELIVERIES. NO RUSH. (RUSH.)', 'UNKNOWN: NICE UMBRELLA.', 'MOTH: GUEST LIST TONIGHT. BRING THE CAT.'][Math.floor(Math.random() * 4)]!);
    }, 1.4);
    k.interact(4.2, 1.1, 'PUT THE KETTLE ON', () => h.toast('FOUR MINUTES OF PEACE.'), 1.2);
  },
};

function floorAndWalls(k: RoomKit, rng: Rng): void {
  const f = k.floor;
  boards(f, rng, 0, 0, f.width, f.height, 0x8a5c40, 6, 40);
  scuff(f, rng, 120, 0.16);
  // Kitchen corner: checkered lino.
  const [lx, ly] = k.on(3.9, 2.6);
  for (let y = ly; y < ly + 48; y += 6) for (let x = lx; x < f.width; x += 6) f.rect(x, y, 6, 6, ((x - lx + y - ly) / 6) % 2 ? 0xb8aca0 : 0x6f6a80);
  f.rect(lx - 1, ly, 1, 48, 0x4a3226);
  f.rect(lx, ly - 1, f.width, 1, 0x4a3226);
  // The rug: rings around a moth.
  const [rx, ry] = k.on(-0.5, 0.7);
  f.disc(rx + 1, ry - 2, 35, 0x3a2418);
  for (const [r, c] of [[35, 0xe8a04c], [33, 0x7a3a8a], [29, 0xf0c878], [28, 0x7a3a8a], [20, 0xd8607a], [18.5, 0x5a2a6a]] as const) f.disc(rx, ry, r, c);
  for (let a = 0; a < 24; a++) f.disc(rx + Math.cos((a / 24) * Math.PI * 2) * 24.5, ry + Math.sin((a / 24) * Math.PI * 2) * 24.5, 1.5, a % 2 ? 0xf0c878 : 0x42b8b0);
  for (let i = 0; i < 260; i++) f.tone(rx + rng.int(-35, 35), ry + rng.int(-35, 35), 1, 1, rng.chance(0.5) ? INK : 0xffffff, 0.08);

  for (const wall of k.walls) {
    // Wallpaper with little suns over a painted skirting.
    wall.rect(0, 0, wall.width, wall.height, PLUM);
    for (let y = 20; y < wall.height - 6; y += 8) {
      for (let x = (y >> 3) % 2 ? 4 : 0; x < wall.width; x += 8) {
        wall.px(x, y, 0x7a5a9c);
        wall.rect(x - 1, y + 1, 3, 1, 0x7a5a9c);
        wall.px(x, y + 2, 0x7a5a9c);
      }
    }
    wall.rect(0, 0, wall.width, 14, 0x7a6a90);
    for (let x = 0; x < wall.width; x += 10) wall.rect(x, 2, 1, 11, 0x5f5076);
    wall.rect(0, 13, wall.width, 2, 0x9a8ab0);
    wall.rect(0, 0, wall.width, 2, 0x4a3c5c);
  }
  // Fairy lights on a wire around three walls.
  for (const i of [BACK, LEFT, RIGHT]) {
    const wall = k.walls[i]!;
    for (let x = 0; x < wall.width; x++) {
      const y = wall.height - 5 - Math.round(Math.abs(Math.sin((x / 26) * Math.PI)) * 3);
      wall.px(x, y, 0x2a1d3a);
      if (x % 7 === 3) {
        const c = [0xffc86b, NEON.magenta, 0xffc86b, NEON.cyan][Math.floor(x / 7) % 4]!;
        wall.tone(x - 2, y - 4, 5, 5, c, 0.2);
        wall.rect(x, y - 2, 1, 2, c, 1.6);
      }
    }
  }

  const l = k.walls[LEFT]!;
  // Over the bed (the back end of this wall): posters and polaroids.
  poster(l, 96, 24, 22, 20, 0x2a1250);
  l.disc(106.5, 35, 6, 0xf8df5b, 0.3);
  l.sprite(101, 31, MOTH, solid(0x160a2c));
  l.text(97, 25, 'MOTH', 0xff8ad0, 0.3);
  poster(l, 74, 26, 16, 22, 0xd8402f);
  l.rect(75, 27, 14, 9, 0xfff0dc);
  l.text(76, 41, 'COL', 0xfff0dc);
  l.disc(81.5, 31, 3, 0x8a1f1c);
  for (const [x, y, c] of [[122, 34, 0x6fa8d8], [129, 30, 0xf0a0c0], [125, 25, 0xa0d8a0]] as const) {
    l.rect(x, y, 6, 7, 0xf4f0e8);
    l.rect(x + 1, y + 2, 4, 4, c);
  }
  const b = k.walls[BACK]!;
  // Notes around the desk, and a map with every delivery pinned on it.
  slips(b, rng, 182, 24, 2, 5, 6, [0xf8df5b, 0xff9ac8]);
  poster(b, 162, 38, 26, 12, 0x2a4a5a);
  for (let i = 0; i < 4; i++) b.rect(163 + i * 6, 38, 1, 12, 0x4a7a8a), b.rect(162, 40 + i * 3, 26, 1, 0x4a7a8a);
  for (const [x, y] of [[168, 41], [176, 46], [183, 43]] as const) b.rect(x, y, 2, 2, 0xff5a5a, 0.5);
  // Tiles behind the stove.
  const r = k.walls[RIGHT]!;
  tiles(r, rng, tx(4.4), 14, tx(3.5), 18, 4, 0x9fc4c0, 0.1);
  for (const wall of k.walls) corners(wall);

  k.ceiling.rect(0, 0, k.ceiling.width, k.ceiling.height, 0x3a2e4c);
  k.ceiling.disc(102, 56, 9, 0xffc890, 0.8);
}

function windowSill(k: RoomKit, rng: Rng): void {
  k.hang(BACK, () => {
    const X = -0.7;
    const frame = 0x3a2a50;
    k.screen('window', 4.9, 1.75, X, 1.9, 0.03, { texels: 20 });
    for (const y of [0.96, 2.76]) k.box(5.1, 0.1, 0.12, X, y, 0.06, frame);
    for (const x of [-2.5, -0.83, 0.83, 2.5]) k.box(0.09, 1.75, 0.12, X + x, 1.03, 0.06, frame);
    k.box(4.9, 0.05, 0.08, X, 2.2, 0.05, frame);
    k.box(5.4, 0.07, 0.42, X, 0.92, 0.2, { top: lighter(WOOD, 0.25), all: WOOD });
    // Curtains, held back.
    for (const s of [-1, 1]) {
      const cloth = paint(0.85, 2.15, (p, w, h) => {
        for (let y = 0; y < h; y++) {
          const pull = y < 14 ? 5 : y < 18 ? 6 : Math.max(0, 6 - Math.floor((y - 18) / 3));
          for (let x = 0; x < w - pull; x++) {
            const fold = (x + (y >> 3)) % 4;
            p.px(s < 0 ? x : w - 1 - x, y, fold === 0 ? 0x8a3a5c : fold === 3 ? 0xd0688c : 0xb04c70);
          }
        }
        p.rect(s < 0 ? 0 : 5, 15, w - 5, 2, 0xf0c878);
      });
      k.cutout(cloth, X + s * 2.7, 0.75, 0.16);
    }
    k.box(6.6, 0.05, 0.05, X, 2.92, 0.16, 0xd8a53e);
    // Things that live on the sill.
    for (const [x, seed] of [[-2.6, 3], [0.6, 9]] as const) {
      const leaves = new Picture(12, 18);
      plant(leaves, new Rng(seed), 1, 0);
      k.cutout(leaves, x, 0.99, 0.2);
      k.cutout(leaves, x, 0.99, 0.2, Math.PI / 2);
    }
    k.box(0.42, 0.26, 0.16, 1.3, 0.99, 0.2, { front: paint(0.42, 0.26, (p, w, h) => {
      p.rect(0, 0, w, h, 0xc8643c);
      p.rect(1, 1, 3, 2, INK);
      p.rect(4, 1, 2, 1, 0xffe08a, 1.2);
    }), all: 0x9a4a2c });
    for (let i = 0; i < 3; i++) k.tube(0.05, 0.05, 0.12, -1.6 + i * 0.16, 0.99, 0.22, rng.pick([0x9fe4e0, 0xf8df5b, 0xff9ac8]), 0xfff6e8, 8);
  });
}

function bed(k: RoomKit, rng: Rng): void {
  k.place(-4.75, -2.5, 0, () => {
    k.box(2.2, 0.34, 3.7, 0, 0, 0, { all: paint(2.2, 0.34, (p, w, h) => boards(p, rng, 0, 0, w, h, WOOD, 6, 30)) });
    k.box(2.2, 0.9, 0.12, 0, 0, -1.82, { all: paint(2.2, 0.9, (p, w, h) => bevel(p, 0, 0, w, h, WOOD)) }, false);
    k.box(2.05, 0.2, 3.5, 0, 0.34, 0.02, { all: CREAM }, false);
    // Blanket: thrown back on one side, with a border of little squares.
    const blanket = paint(2.14, 2.4, (p, w, h) => {
      p.rect(0, 0, w, h, 0x4a3a8a);
      for (let y = 0; y < h; y += 8) for (let x = (y >> 3) % 2 ? 4 : 0; x < w; x += 8) p.rect(x + 2, y + 2, 4, 4, [0xf04fa8, 0x42b8b0, 0xf0c878][((x >> 3) + (y >> 3)) % 3]!);
      p.rect(0, h - 5, w, 5, 0xf0d8e8);
      p.rect(0, h - 5, w, 1, 0xc8a8c8);
    });
    k.box(2.14, 0.13, 2.4, 0, 0.46, 0.6, { top: blanket, all: 0x4a3a8a }, false);
    for (const [x, c] of [[-0.5, 0xfff6ee], [0.5, 0xffc8dc]] as const) k.box(0.85, 0.17, 0.5, x, 0.54, -1.36, { all: c, top: panel(0.85, 0.5, c) }, false);
    // Somebody small already has a pillow.
    k.box(0.22, 0.2, 0.18, 0.5, 0.71, -1.36, { all: 0xb8e0f0, front: plushFace() }, false);
    k.box(0.06, 0.08, 0.05, 0.43, 0.9, -1.36, 0xb8e0f0, false);
    k.box(0.06, 0.08, 0.05, 0.57, 0.9, -1.36, 0xb8e0f0, false);
  });
  // Bedside table, lamp, tonight's book, a glass of water.
  k.box(0.6, 0.5, 0.5, -3.2, 0, -4.15, { front: paint(0.6, 0.5, (p, w, h) => (bevel(p, 0, 0, w, h, WOOD), p.rect(3, 4, 4, 1, 0xf0c878))), all: WOOD, top: lighter(WOOD, 0.2) });
  k.tube(0.1, 0.06, 0.06, -3.3, 0.5, -4.2, 0xd8a53e, null, 8);
  k.tube(0.02, 0.02, 0.22, -3.3, 0.56, -4.2, 0xd8a53e, null, 5);
  k.tube(0.2, 0.12, 0.24, -3.3, 0.76, -4.2, [0xffc88a, 1.1], [0xfff0d0, 1.5], 10);
  k.box(0.22, 0.05, 0.16, -3.08, 0.5, -4.02, 0x2f5a6a, false);
  k.hang(LEFT, () => {
    // A shelf of small treasures.
    k.box(1.6, 0.05, 0.24, 0.2, 1.75, 0.12, WOOD);
    k.box(0.5, 0.26, 0.16, -0.25, 1.8, 0.12, { front: paint(0.5, 0.26, (p, w, h) => books(p, rng, 0, 0, w, h)), all: 0x3a2a30 });
    k.tube(0.07, 0.07, 0.12, 0.3, 1.8, 0.12, NEON.yellow, 0xfff6e8, 8);
    k.box(0.12, 0.2, 0.12, 0.6, 1.8, 0.12, { all: 0xb0b8d8, front: [0x42e8e0, 0.4] });
  });
}

function plushFace(): Picture {
  const p = new Picture(5, 5);
  p.rect(0, 0, 5, 5, 0xb8e0f0);
  p.px(1, 3, INK);
  p.px(3, 3, INK);
  p.px(2, 2, 0xff8aa0);
  return p;
}

function desk(k: RoomKit, rng: Rng): void {
  k.place(3.7, -4, 0, () => {
    k.box(2.6, 0.06, 0.85, 0, 0.74, 0, { top: paint(2.6, 0.85, (p, w, h) => boards(p, rng, 0, 0, w, h, 0xb07a4c, 7, 50)), all: WOOD }, true);
    k.box(0.55, 0.74, 0.75, 0.95, 0, 0, { front: paint(0.55, 0.74, (p, w) => {
      for (const y of [0, 4, 8]) bevel(p, 0, y, w, 4, WOOD), p.rect(3, y + 2, 3, 1, 0xf0c878);
    }), all: WOOD });
    k.box(0.07, 0.74, 0.75, -1.24, 0, 0, WOOD);
    // Two monitors, a keyboard that has seen things, and the tower.
    k.box(1.02, 0.62, 0.06, -0.55, 0.98, -0.18, INK);
    k.screen('desktop', 0.94, 0.54, -0.55, 1.29, -0.145, { tint: NEON.purple, seed: 1, texels: 32 });
    k.box(0.1, 0.18, 0.1, -0.55, 0.8, -0.2, 0x3a3d55);
    k.place(0.42, -0.1, -0.35, () => {
      k.box(0.82, 0.54, 0.06, 0, 1.0, 0, INK);
      k.screen('code', 0.74, 0.46, 0, 1.27, 0.035, { tint: NEON.cyan, seed: 5, texels: 32 });
      k.box(0.1, 0.2, 0.1, 0, 0.8, -0.02, 0x3a3d55);
    });
    k.box(0.62, 0.03, 0.2, -0.5, 0.8, 0.22, { top: paint(0.62, 0.2, (p, w, h) => {
      for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) p.px(x, y, (x + y) % 2 ? [NEON.magenta, NEON.cyan, NEON.yellow][x % 3]! : 0x1a1626, (x + y) % 2 ? 0.7 : 0);
    }), all: 0x1a1626 });
    k.tube(0.06, 0.06, 0.12, 0.1, 0.8, 0.25, 0xf0ece0, 0x5a3320, 8);
    k.steam(0.1, 0.92, 0.25, 0.04, 4);
    k.box(0.28, 0.55, 0.5, -1.0, 0, 0.02, { front: paint(0.28, 0.55, (p, w, h) => {
      p.rect(0, 0, w, h, 0x14121f);
      p.disc(1.5, 6, 1.2, NEON.magenta, 1.3);
      p.disc(1.5, 2, 1.2, NEON.cyan, 1.3);
    }), all: 0x1c1a2c }, false);
    // Chair, pushed back.
    k.place(-0.5, 0.95, 0.5, () => {
      k.tube(0.26, 0.26, 0.04, 0, 0, 0, 0x2a2838, 0x3a3850, 5);
      k.tube(0.03, 0.03, 0.4, 0, 0.04, 0, 0x8f93a8, null, 6);
      k.box(0.5, 0.09, 0.5, 0, 0.44, 0, { all: 0x2f7a78, top: panel(0.5, 0.5, 0x3d9a94) });
      k.box(0.46, 0.55, 0.08, 0, 0.6, 0.25, { all: 0x2f7a78, back: panel(0.46, 0.55, 0x3d9a94) });
      k.block(-0.25, 0.25, -0.25, 0.25, 1);
    });
  });
  k.hang(BACK, () => {
    k.box(2.4, 0.05, 0.28, 3.7, 1.95, 0.14, WOOD);
    k.box(1.2, 0.36, 0.2, 3.2, 2, 0.14, { front: paint(1.2, 0.36, (p, w, h) => books(p, rng, 0, 0, w, h)), all: 0x3a2a30 });
    // Figures: a crab, a robot, a tiny cactus.
    k.box(0.2, 0.14, 0.12, 4.1, 2, 0.14, { all: NEON.red, front: paint(0.2, 0.14, (p) => (p.rect(0, 0, 3, 2, NEON.red), p.px(0, 1, INK), p.px(2, 1, INK))) });
    k.box(0.14, 0.22, 0.12, 4.4, 2, 0.14, 0xb0b8d8);
    k.box(0.1, 0.03, 0.02, 4.4, 2.15, 0.21, [NEON.cyan, 1.4]);
    k.tube(0.07, 0.08, 0.1, 4.7, 2, 0.14, 0xb4674a, 0x3a2416, 8);
    k.tube(0.05, 0.05, 0.16, 4.7, 2.1, 0.14, 0x3d9a68, 0x58b858, 6);
  });
}

function kitchen(k: RoomKit, rng: Rng): void {
  k.place(5.62, 1.05, -Math.PI / 2, () => {
    const L = 2.5;
    k.box(L, 0.88, 0.7, 0, 0, 0, { front: paint(L, 0.88, (p, w, h) => {
      for (let x = 0; x < w; x += 13) bevel(p, x, 2, 13, h - 2, 0x5f9a94), p.rect(x + 4, h - 4, 5, 1, 0xf0ece0);
      p.rect(0, 0, w, 2, INK);
    }), all: 0x4a7a76 });
    k.box(L + 0.06, 0.06, 0.74, 0, 0.88, 0, { top: paint(L, 0.74, (p, w, h) => {
      p.rect(0, 0, w, h, 0xc8bcb0);
      scuff(p, rng, 40, 0.15);
      // Sink, and the ring of the stove.
      bevel(p, 25, 2, 11, 8, 0x9aa0b4);
      p.rect(27, 3, 7, 5, 0x6a7088);
      p.rect(3, 1, 10, 10, 0x1a1626);
      p.disc(7.5, 5.5, 3.6, 0xff6a2a, 1.1, 2.2);
    }), all: 0xe0d4c4 });
    k.tube(0.14, 0.1, 0.18, -0.77, 0.94, 0, 0xe8584a, 0xc03a30, 10);
    k.tube(0.03, 0.02, 0.05, -0.77, 1.12, 0, INK, INK, 6);
    k.box(0.14, 0.04, 0.04, -0.62, 1.04, 0, 0xe8584a);
    k.steam(-0.6, 1.1, 0, 0.04, 6);
    k.tube(0.02, 0.02, 0.26, 0.65, 0.94, -0.24, 0xd8dcea, null, 6);
    k.box(0.03, 0.03, 0.2, 0.65, 1.18, -0.16, 0xd8dcea);
    for (let i = 0; i < 4; i++) k.tube(0.09, 0.09, 0.02, 1.05, 0.95 + i * 0.03, 0.05, [0xf4ece0, 0x3f6fa8, 0xf4ece0, 0xd8607a][i]!, 0xf4ece0, 8);
    k.tube(0.05, 0.05, 0.16, 0.2, 0.94, -0.2, 0xd8a868, 0x8a5a3a, 6);
    // Fridge, as a notice board.
    k.box(0.85, 1.75, 0.72, 1.75, 0, 0, { front: paint(0.85, 1.75, (p, w, h) => {
      bevel(p, 0, 0, w, h, 0xe0d8cc);
      p.rect(0, 17, w, 1, 0x8a8478);
      p.rect(2, 10, 1, 5, 0x8a8478);
      p.rect(2, 19, 1, 4, 0x8a8478);
      p.rect(6, 19, 5, 6, 0xf8df5b);
      for (const y of [20, 22]) p.rect(7, y, 3, 1, 0x8a6a1c);
      p.rect(7, 9, 4, 5, 0x6fa8d8);
      p.px(8, 25, 0xff5a5a);
      p.px(9, 14, 0x58b858);
      p.px(5, 12, NEON.magenta);
    }), all: 0xb8b0a4, top: 0xc8c0b4 });
    k.box(0.5, 0.3, 0.4, 1.75, 1.75, 0, { front: paint(0.5, 0.3, (p, w, h) => (p.rect(0, 0, w, h, 0x3a3d55), p.rect(1, 1, 4, 3, 0xffc46a, 0.5), p.px(6, 3, 0x65f090, 1.5))), all: 0x3a3d55 });
  });
  k.hang(RIGHT, () => {
    k.box(2.5, 0.7, 0.36, 1.05, 2.15, 0.18, { front: paint(2.5, 0.7, (p, w, h) => {
      for (let x = 0; x < w; x += 13) bevel(p, x, 0, 13, h, 0x5f9a94), p.rect(x + 9, 3, 1, 3, 0xf0ece0);
    }), all: 0x4a7a76, bottom: [0xffe8c0, 1] });
  });
}

/** The low table on the rug, and the corner where the evenings go. */
function livingRoom(k: RoomKit, rng: Rng): void {
  k.place(-0.5, 0.7, 0, () => {
    const quilt = paint(1.9, 0.3, (p, w, h) => {
      for (let x = 0; x < w; x += 5) p.rect(x, 0, 5, h, [0xd8607a, 0xe8a04c, 0x42908a, 0xb04c70][(x / 5) % 4]!);
      p.rect(0, 0, w, 1, 0xf0d8c0);
    });
    k.box(1.9, 0.3, 1.5, 0, 0, 0, { sides: quilt, front: quilt, top: paint(1.9, 1.5, (p, w, h) => {
      for (let x = 0; x < w; x += 5) for (let y = 0; y < h; y += 5) p.rect(x, y, 5, 5, [0xd8607a, 0xe8a04c, 0x42908a, 0xb04c70][((x + y) / 5) % 4]!);
    }) });
    k.box(1.3, 0.07, 1, 0, 0.32, 0, { top: paint(1.3, 1, (p, w, h) => (boards(p, rng, 0, 0, w, h, 0xb07a4c, 8, 30), p.box(0, 0, w, h, WOOD))), all: WOOD });
    // Cup noodles, mandarins, a handheld left on.
    k.tube(0.08, 0.1, 0.16, -0.35, 0.39, 0.1, 0xf4ece0, 0xe8a04c, 10);
    k.steam(-0.35, 0.56, 0.1, 0.05, 5);
    k.tube(0.1, 0.18, 0.08, 0.3, 0.39, -0.15, 0x6f9ac8, 0x4a6a98, 10);
    for (const [x, z] of [[0.24, -0.18], [0.36, -0.18], [0.3, -0.08]] as const) k.tube(0.06, 0.05, 0.09, x, 0.43, z, 0xf08a2a, 0xf8a84a, 8);
    k.box(0.3, 0.03, 0.14, 0.2, 0.39, 0.28, { top: paint(0.3, 0.14, (p) => {
      p.rect(0, 0, 5, 3, 0x42b8b0);
      p.rect(1, 0, 3, 2, 0xc8ffd8, 1.2);
    }), all: 0x2f7a78 });
    for (const [x, z, c] of [[-1.4, 0.1, 0xe8a04c], [1.35, 0.3, 0x42908a]] as const) k.box(0.65, 0.12, 0.65, x, 0, z, { all: darker(c, 0.2), top: panel(0.65, 0.65, c) }, false);
  });
  // TV and console against the left wall.
  k.place(-5.5, 2.5, Math.PI / 2, () => {
    k.box(2.1, 0.42, 0.55, 0, 0, 0, { front: paint(2.1, 0.42, (p, w, h) => {
      bevel(p, 0, 0, w, h, WOOD);
      p.rect(2, 1, 12, 4, INK);
      p.rect(4, 1, 6, 2, 0xd8dcea);
      p.px(9, 2, 0xff4a4a, 1.5);
      books(p, rng, 17, 1, 14, 5);
    }), all: WOOD });
    k.box(1.5, 0.9, 0.08, 0, 0.46, -0.05, INK);
    k.screen('duel', 1.4, 0.8, 0, 0.91, 0, { tint: NEON.cyan, seed: 2 });
    for (const s of [-1, 1]) k.box(0.16, 0.42, 0.18, s * 0.92, 0.42, 0, { front: paint(0.16, 0.42, (p) => (p.rect(0, 0, 3, 7, 0x2a2838), p.disc(1, 2, 1, 0x6a6888), p.disc(1, 5, 1, 0x6a6888))), all: 0x2a2838 });
  });
  // A cat's furniture.
  k.box(0.6, 0.06, 0.6, 1.7, 0, -3.9, 0xc8a878);
  k.tube(0.07, 0.07, 0.8, 1.7, 0.06, -3.9, mixHex(0xc8a878, WOOD, 0.4), null, 8);
  k.box(0.55, 0.1, 0.5, 1.7, 0.86, -3.9, { all: 0xe8d4b0, top: panel(0.55, 0.5, 0xd8607a) });
  k.tube(0.12, 0.14, 0.05, 2.1, 0, -3.1, 0x42b8b0, 0x8a5a3a, 8);
}

/** By the door: shoes, raincoat, the delivery bag, the bicycle. */
function hallway(k: RoomKit, rng: Rng): void {
  k.box(1, 0.3, 0.34, 1.95, 0, 4.2, { front: paint(1, 0.3, (p, w, h) => (bevel(p, 0, 0, w, h, WOOD), p.rect(1, 1, w - 2, 3, INK))), back: paint(1, 0.3, (p, w, h) => (bevel(p, 0, 0, w, h, WOOD), p.rect(1, 1, w - 2, 3, INK))), all: WOOD });
  for (const [x, c] of [[1.62, 0xe8e6f0], [1.8, 0xe8e6f0], [2.1, 0xd8607a], [2.28, 0xd8607a]] as const) k.box(0.12, 0.1, 0.27, x, 0.3, 4.2, { all: c, top: darker(c, 0.5) });
  // Coat stand with the yellow raincoat.
  k.tube(0.2, 0.2, 0.04, 2.9, 0, 4.1, WOOD, WOOD, 8);
  k.tube(0.03, 0.03, 1.7, 2.9, 0.04, 4.1, WOOD, null, 6);
  const coat = new Picture(12, 19);
  coat.sprite(0, 0, ['....yyyy....', '...yyYYyy...', '..yyyyyyyy..', '.yyyyyyyyyy.', '.yyyyyyyyyy.', 'yyyyyydyyyyy', 'yy.yyydyy.yy', 'yy.yyydyy.yy', 'yy.yyydyy.yy', 'yy.wwwwww.yy', 'yy.yyydyy.yy', 'yy.yyydyy.yy', '.y.yyydyy.y.', '...yyydyy...', '...wwwwww...', '..yyyydyyy..', '..yyyydyyy..', '..yyyydyyy..', '..yyyyyyyy..'], { y: [0xf0c030, 0], Y: [0xfff0a0, 0], d: [0xb08818, 0], w: [0xf4f4ff, 0.4] });
  k.cutout(coat, 2.9, 0.5, 4.18);
  // The delivery bag, logo still lit.
  k.box(0.5, 0.5, 0.4, -1.9, 0, 4.1, { all: panel(0.5, 0.5, 0x23264a), top: 0x343a6a });
  for (const side of [-1, 1]) k.box(0.2, 0.16, 0.01, -1.9, 0.18, 4.1 + side * 0.21, [NEON.magenta, 1.1]);
  // The bicycle, against the right wall.
  const bike = new Picture(34, 24);
  for (const x of [7, 26]) bike.disc(x, 7, 6.6, 0x14111f, 0, 5), bike.disc(x, 7, 1, 0xd8d4ea), bike.line(x - 4, 7, x + 4, 7, 0x6f6a8a), bike.line(x, 3, x, 11, 0x6f6a8a);
  for (const [x0, y0, x1, y1] of [[7, 7, 12, 15], [12, 15, 23, 15], [15, 7, 23, 15], [7, 7, 15, 7], [12, 17, 15, 7], [26, 7, 23, 19]] as const) {
    bike.line(x0, y0, x1, y1, 0x3fb8b0);
    bike.line(x0, y0 + 1, x1, y1 + 1, 0x2f8a84);
  }
  bike.rect(9, 18, 6, 2, 0x1b1424);
  bike.rect(21, 20, 6, 1, 0x1b1424);
  bevel(bike, 23, 14, 9, 5, 0xa8763c);
  bike.px(4, 12, 0xff4a4a, 1.6);
  k.cutout(bike, 5.8, 0, 3.3, Math.PI / 2);
  k.block(5.5, 6, 2.3, 4.4, 1);
  // Lunch from yesterday.
  const box = paint(0.4, 0.3, (p, w, h) => (p.rect(0, 0, w, h, 0xfff0dc), p.rect(1, 1, w - 2, 2, 0xd8402f)));
  if (rng.chance(1)) k.box(0.3, 0.26, 0.3, 4.9, 0, 4, { all: box, top: BOWL.length ? 0xfff6e8 : CREAM });
}

/** Wanders about, sits down to stare at nothing, and sleeps on the cushion by the table. */
function cat(k: RoomKit, h: InteriorHooks): void {
  const options = { solid: false } as const;
  const poses = {
    walk: k.person({ ...CAT, cat: 'walk' }, 1, 1.9, 0, options),
    sit: k.person({ ...CAT, cat: 'sit' }, 1, 1.9, 0, options),
    sleep: k.person({ ...CAT, cat: 'sleep' }, 1, 1.9, 0, options),
  };
  const spots: readonly (readonly [x: number, z: number, then: 'sit' | 'sleep'])[] = [[-1.9, 0.8, 'sleep'], [0.9, 2.4, 'sit'], [1.2, -2.9, 'sit'], [-2.6, 2.6, 'sit'], [0.85, 1, 'sleep'], [2.6, 2.2, 'sit']];
  const at = { x: 0.9, z: 2.4, yaw: Math.PI };
  let goal = 1;
  let wait = 3;
  let mode: keyof typeof poses = 'sit';
  const pet = k.interact(at.x, at.z, 'PET THE CAT', () => {
    h.sfx('purr');
    h.toast('PRRRRRRR. THE CAT APPROVES.');
    if (mode !== 'sleep') mode = 'sit';
    wait = Math.max(wait, 4);
  }, 1.1);
  k.every((t, dt) => {
    if (wait > 0) wait -= dt;
    else if (mode !== 'walk') {
      goal = (goal + 1 + Math.floor(Math.random() * (spots.length - 1))) % spots.length;
      mode = 'walk';
    }
    if (mode === 'walk') {
      const [gx, gz, then] = spots[goal]!;
      const dx = gx - at.x;
      const dz = gz - at.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.06) {
        mode = then;
        wait = then === 'sleep' ? 14 : 5 + Math.random() * 4;
        if (then === 'sit') at.yaw = Math.PI;
      } else {
        // Around the table rather than through it.
        const step = Math.min(dt * 1.1, d);
        let vx = dx / d;
        let vz = dz / d;
        const tx_ = at.x + 0.5;
        const tz = at.z - 0.7;
        const near = Math.hypot(tx_ / 1.35, tz / 1.15);
        if (near < 1.05) {
          vx += (tx_ / 1.35) * 1.6;
          vz += (tz / 1.15) * 1.6;
          const n = Math.hypot(vx, vz) || 1;
          vx /= n;
          vz /= n;
        }
        at.x += vx * step;
        at.z += vz * step;
        at.yaw = Math.atan2(-vx, -vz);
      }
    }
    for (const [name, figure] of Object.entries(poses)) {
      figure.visible = name === mode;
      figure.x = at.x;
      figure.z = at.z;
      figure.yaw = at.yaw;
      figure.lift = mode === 'sleep' ? 0.14 : 0; // on a cushion
      figure.frame = Math.floor(t * (mode === 'walk' ? 7 : mode === 'sit' ? 2 : 1)) % 4;
    }
    pet.x = at.x;
    pet.z = at.z;
  });
}
