/** NEON NOODLES: a long ramen counter, two cooks, and steam up to the lanterns. */
import { NEON } from '../../config';
import { Rng } from '../../core/rng';
import { bevel, boards, cooler, corners, neonAcross, paint, panel, scuff, slips, tiles, tx, uprights } from '../../render/brushes';
import { darker, lighter, mixHex, Picture } from '../../render/picture';
import { LOOKS, type Look } from '../../render/sprites';
import { BOWL, INK, plant, poster } from '../../render/stamps';
import { paintLantern } from '../../world/venueFronts';
import type { Room } from '../room';
import { BACK, LEFT, RIGHT, type RoomKit } from '../RoomKit';

const WOOD = 0x8a5230;
const RED = 0xc2362e;
const STEEL = 0x8f93a8;

const COOK: Look = { skin: 0xf0b48a, hair: 0x2a1d1a, style: 'short', top: 0xe4dccc, longCoat: false, pants: 0x2a2d40, shoes: 0x1a1622, trim: 0xe4dccc, visor: false, backpack: false, mask: false, pose: 'stand', apron: RED, headband: 0xfff6e8 };
const COOK2: Look = { ...COOK, skin: 0x9a6648, hair: 0x15121c, top: 0x2f5a6a, trim: 0x2f5a6a, apron: 0xe4dccc, headband: RED };

/** A bowl of ramen from above: broth, noodles, an egg, seaweed, a swirl of narutomaki. */
function ramen(): Picture {
  const p = new Picture(12, 12);
  p.rect(0, 0, 12, 12, 0xf4ece0);
  p.disc(5.5, 5.5, 5, 0xc8702a, 0.12);
  for (const y of [3, 5, 7]) p.rect(3, y, 5, 1, 0xf0c878, 0.1);
  p.disc(7.5, 7.5, 1.6, 0xfff6e8, 0.15);
  p.px(7, 7, 0xff9a2a, 0.3);
  p.px(8, 7, 0xff9a2a, 0.3);
  p.rect(2, 7, 2, 3, 0x1c3a2c);
  p.px(8, 3, 0xff8ac0, 0.3);
  p.px(9, 4, 0xfff6e8, 0.2);
  p.px(4, 2, 0x58b858, 0.2);
  p.px(6, 9, 0x58b858, 0.2);
  return p;
}

export const noodle: Room = {
  shape: { w: 15, d: 10, h: 4, gloss: 0.5 },
  build(k, h) {
    const rng = new Rng(31);
    k.ambient(0x8a6470, 0x4a2c3c, 0.75);
    k.light(0xffa860, 2.6, -0.8, 3.1, 0.2, 8.5); // lanterns over the counter
    k.light(0xffd2a0, 2, -0.6, 2.5, -3.2, 6.5); // kitchen
    k.light(0xff9a5c, 1.5, 5.2, 2.3, 0.9, 5); // table
    k.light(NEON.magenta, 0.9, 0, 2.2, 5, 6); // the street behind you
    k.light(0x6fd0ff, 1.3, 6, 1.6, -3.4, 4); // cooler
    k.light(0x4ab8e8, 1.2, 6.6, 1.5, 2.9, 3.6); // fish tank

    floorAndWalls(k, rng);
    kitchen(k, rng);
    counter(k, rng);
    corner(k, rng);

    // Two cooks: one minds the pots, one the counter, and now and then they swap sides.
    const front = k.person(COOK, -1.6, -2.45, Math.PI);
    const pots = k.person(COOK2, 1.7, -3.3, 0);
    k.every((t, dt) => {
      const goal = Math.sin(t * 0.21) > 0 ? -3.4 : 0.6;
      const step = Math.sign(goal - front.x) * Math.min(Math.abs(goal - front.x), dt * 0.9);
      front.x += step;
      const walking = Math.abs(step) > dt * 0.5;
      front.yaw = walking ? (step > 0 ? -Math.PI / 2 : Math.PI / 2) : Math.PI;
      front.frame = walking ? Math.floor(t * 5) % 2 : 2 + (Math.floor(t * 2.5) % 2);
      const turn = Math.sin(t * 0.33) > 0.75;
      pots.yaw = turn ? Math.PI : 0;
      pots.frame = turn ? Math.floor(t * 1.5) % 2 : 2 + (Math.floor(t * 3) % 2);
    });

    const broths = ['TONKOTSU', 'MISO', 'SHOYU', 'SPICY DRAGON', 'MIDNIGHT VEGGIE'];
    let n = 0;
    k.interact(-0.9, 0.1, 'ORDER A BOWL', () => {
      h.sfx('blip');
      h.toast(`${broths[n++ % broths.length]} BOWL. STEAMING. PERFECT.`);
    }, 3.2);
    k.interact(6.4, 2.9, 'WATCH THE KOI', () => h.toast('THEY HAVE SEEN EVERY ORDER. THEY JUDGE NOBODY.'), 1.7);
  },
};

function floorAndWalls(k: RoomKit, rng: Rng): void {
  const f = k.floor;
  boards(f, rng, 0, 0, f.width, f.height, 0x6a3f2c, 8, 44);
  // Kitchen side: small wet tiles.
  tiles(f, rng, 0, tx(6.3), tx(12.4), f.height - tx(6.3), 4, 0x5a6478, 0.14);
  scuff(f, rng, 260, 0.22);

  const plaster = 0x8a4a3c;
  for (const wall of k.walls) {
    uprights(wall, rng, 0, 0, wall.width, 22, 0x6b3f2a, 7);
    wall.rect(0, 22, wall.width, 2, 0x9a6238);
    wall.rect(0, 22, wall.width, 1, 0x3a2016);
    wall.rect(0, 24, wall.width, wall.height, plaster);
    scuff(wall, rng, 90, 0.12);
    // Beams.
    for (let x = 0; x < wall.width; x += tx(3)) wall.rect(x, 24, 3, wall.height, 0x4a2a1e), wall.rect(x, 24, 1, wall.height, 0x6b4230);
    wall.rect(0, wall.height - 6, wall.width, 4, 0x4a2a1e);
    wall.rect(0, wall.height - 3, wall.width, 1, 0x6b4230);
  }

  // Back wall: white tiles behind the stove, the sign, and the menu on paper strips.
  const b = k.walls[BACK]!;
  tiles(b, rng, tx(1.6), 12, tx(10.6), 26, 4, 0xc8c4cc, 0.08);
  b.rect(tx(1.6), 38, tx(10.6), 1, 0x9a6238);
  slips(b, rng, tx(1.8), 40, 12, 12);
  slips(b, rng, tx(9.2), 40, 9, 12);
  neonAcross(b, 45, 'NEON NOODLES', NEON.orange, 2, 1.7);
  b.rect(86, 41, 68, 1, 0xff6a5a, 1.4);

  // Left: posters and the specials board.
  const l = k.walls[LEFT]!;
  poster(l, 40, 28, 24, 30, 0xf4e4c4);
  l.rect(42, 30, 20, 14, RED);
  l.sprite(45, 33, BOWL, { w: [0xfff6e8, 0], r: [0xf8c53a, 0], '~': [0xfff6e8, 0], '/': [0xfff6e8, 0] });
  l.text(43, 50, 'RAMEN', RED);
  l.text(47, 45, '24H', 0x2a1d1a);
  poster(l, 96, 30, 34, 24, 0x1d2a26);
  l.text(99, 47, 'TODAY', 0xffe08a, 0.3);
  l.text(99, 40, 'MISO  9', 0xe4ece4, 0.15);
  l.text(99, 33, 'GYOZA 5', 0xe4ece4, 0.15);

  // Right: koi print between the cooler and the tank.
  const r = k.walls[RIGHT]!;
  poster(r, 62, 28, 30, 24, 0x1f3a5c);
  for (const [x, y, c] of [[68, 42, 0xff7a3c], [78, 34, 0xfff6e8], [74, 46, 0xf8c53a]] as const) {
    r.rect(x, y, 8, 3, c);
    r.rect(x + 1, y + 3, 5, 1, c);
    r.px(x + 9, y + 1, c);
    r.px(x + 8, y, c);
    r.px(x + 8, y + 2, c);
    r.px(x + 1, y + 1, INK);
  }
  for (const wall of k.walls) corners(wall);

  // Paper lamps on the ceiling, for the floor to mirror.
  k.ceiling.rect(0, 0, k.ceiling.width, k.ceiling.height, 0x2a1a18);
  for (let x = 0; x < k.ceiling.width; x += 24) k.ceiling.rect(x, 0, 3, k.ceiling.height, 0x1a100e);
  for (const x of [50, 100, 150]) k.ceiling.rect(x, 64, 20, 14, 0xffb070, 0.5);
}

/** Along the back wall: stove, pots, sink, shelves of bowls and the hood. */
function kitchen(k: RoomKit, rng: Rng): void {
  const front = paint(9.4, 0.92, (p, w, hh) => {
    p.rect(0, 0, w, hh, STEEL);
    for (let x = 0, i = 0; x < w; x += 25, i++) {
      bevel(p, x, 1, 24, hh - 3, i % 2 ? 0x7c8098 : 0x8a8ea6);
      if (i % 2) {
        p.rect(x + 4, 3, 16, 6, 0x2a1a16);
        p.rect(x + 5, 4, 14, 4, 0xff8a3c, 0.7); // oven, on
        p.rect(x + 4, 10, 16, 1, 0xc8ccd8);
      } else {
        p.rect(x + 4, 9, 16, 1, 0xc8ccd8);
        p.rect(x + 4, 5, 16, 1, 0x5a5e74);
      }
    }
    p.rect(0, 0, w, 1, INK);
    for (let x = 30; x < w; x += 8) p.px(x, hh - 2, RED, 0.4);
  });
  const top = paint(9.4, 0.8, (p, w, hh) => {
    bevel(p, 0, 0, w, hh, 0xa4a8bc);
    scuff(p, rng, 40, 0.2);
  });
  k.box(9.4, 0.92, 0.8, -0.7, 0, -4.55, { front, top, all: STEEL });

  const pot = new Picture(24, 8);
  pot.rect(0, 0, 24, 8, STEEL);
  for (const x of [3, 4, 15, 16]) pot.rect(x, 1, 1, 6, 0xd4d8e4);
  pot.rect(0, 7, 24, 1, 0xd4d8e4);
  pot.rect(0, 0, 24, 1, 0x4a4e62);
  for (const [x, soup] of [[0.2, 0xd88a3c], [1.3, 0xf0dcb4], [2.4, 0xb04a24]] as const) {
    k.tube(0.43, 0.43, 0.06, x, 0.92, -4.5, 0x2a1a16, [0xff7a2a, 1]);
    k.tube(0.38, 0.38, 0.46, x, 0.98, -4.5, pot, STEEL, 12);
    k.tube(0.33, 0.33, 0.01, x, 1.44, -4.5, soup, [soup, 0.25], 12);
    k.steam(x, 1.5, -4.5, 0.26, 12);
    k.box(0.04, 0.5, 0.04, x + 0.2, 1.35, -4.6, 0xd8dcea);
  }
  // Chopping board with spring onions, a knife, stacked bowls and the rice cooker.
  k.box(0.9, 0.05, 0.45, -1.7, 0.92, -4.45, 0xd8a868);
  for (let i = 0; i < 6; i++) k.box(0.07, 0.05, 0.3, -2.0 + i * 0.09, 0.97, -4.45, i % 2 ? 0x58b858 : 0xe4f0d0);
  k.box(0.32, 0.02, 0.07, -1.4, 0.97, -4.4, 0xe8ecf8);
  for (const [x, n] of [[-2.8, 5], [-3.2, 4], [-2.8, 0]] as const) {
    for (let i = 0; i < n; i++) k.tube(0.11, 0.17, 0.07, x, 0.92 + i * 0.06, -4.55, i % 2 ? RED : 0xf4ece0, 0xf4ece0, 8);
  }
  k.tube(0.26, 0.28, 0.34, -4.3, 0.92, -4.5, 0xe4e0e8, 0xf4f0f8, 10);
  k.box(0.14, 0.06, 0.02, -4.3, 1.02, -4.21, [0xff5a3c, 1.4]);

  // The hood, with a strip light under its lip, and shelves beside it.
  const hood = paint(3.8, 0.6, (p, w, hh) => {
    bevel(p, 0, 0, w, hh, 0x9a9eb4);
    for (let x = 8; x < w - 8; x += 3) p.rect(x, 3, 1, hh - 6, 0x7c8098);
    p.rect(0, 0, w, 1, 0xffe8c0, 0.9);
  });
  k.prism(3.8, [[-4.05, 2.25], [-4.2, 2.85], [-5, 2.85], [-5, 2.25]], [hood, 0xb4b8cc, null, [0xfff0d0, 1.2]], 0x8a8ea6, 1.3);
  k.hang(BACK, () => {
    for (const y of [1.75, 2.3]) {
      k.box(3.4, 0.05, 0.36, -3.2, y, 0.18, 0x9a6238);
      for (let x = -4.7; x < -1.6; x += rng.range(0.34, 0.46)) {
        const c = rng.pick([0xf4ece0, 0x3f6fa8, RED, 0x2f6a4a]);
        if (rng.chance(0.55)) for (let i = rng.int(1, 3); i > 0; i--) k.tube(0.09, 0.14, 0.07, x, y + i * 0.065 - 0.015, 0.2, i % 2 ? c : lighter(c, 0.35), 0xf4ece0, 8);
        else k.tube(0.07, 0.05, 0.3, x, y + 0.05, 0.2, c, 0xfff0dc, 6);
      }
    }
    // The late news, over the cooler.
    k.box(1.5, 0.95, 0.1, 5.4, 2.6, 0.12, { front: 0x14121c, all: 0x14121c });
    k.screen('tv', 1.36, 0.8, 5.4, 3.08, 0.18);
  });

  // Cooler in the corner.
  k.box(1.5, 2.1, 0.75, 5.9, 0, -4.55, {
    front: paint(1.5, 2.1, (p, w, hh) => {
      bevel(p, 0, 0, w, hh, 0x2a3350);
      cooler(p, rng, 2, 4, w - 4, hh - 10, 0.42);
      p.rect(1, hh - 6, w - 2, 6, 0xc8382e, 0.5);
      p.text(3, hh - 6, 'DRINK', 0xffffff, 0.9);
    }),
    all: 0x2a3350,
  });
}

/** The counter, its stools, and whoever is having dinner. */
function counter(k: RoomKit, rng: Rng): void {
  const L = 9.4;
  const X = -0.7;
  const front = paint(L, 1, (p, w, hh) => {
    uprights(p, rng, 0, 0, w, hh, WOOD, 5);
    p.rect(0, 0, w, 2, 0x2c1812);
    // Lattice panels with paper behind them, lit from inside.
    for (let x = 6; x + 22 < w; x += 30) {
      p.rect(x, 3, 22, 9, 0xffb868, 0.45);
      p.box(x, 3, 22, 9, 0x5a3320);
      for (let i = x + 5; i < x + 22; i += 5) p.rect(i, 3, 1, 9, 0x5a3320);
      p.rect(x, 7, 22, 1, 0x5a3320);
    }
    p.rect(0, hh - 2, w, 1, 0xff7a3c, 1.5);
    p.rect(0, hh - 1, w, 1, 0x3a2016);
  });
  const top = paint(L + 0.3, 1, (p, w, hh) => {
    boards(p, rng, 0, 0, w, hh, 0xc08048, 8, 60);
    p.rect(0, 0, w, 1, 0xe0a868);
    scuff(p, rng, 30, 0.15);
  });
  const side = paint(0.7, 1, (p, w, hh) => uprights(p, rng, 0, 0, w, hh, WOOD, 5));
  k.box(L, 1, 0.7, X, 0, -1.35, { front, back: 0x5a3320, all: side });
  k.box(L + 0.3, 0.08, 1, X, 1, -1.3, { top, front: 0xa8683c, all: 0x8a5230 });
  // The way behind the counter: a half door.
  k.box(0.1, 1, 1.5, X - L / 2 + 0.05, 0, -2.4, { all: paint(1.5, 1, (p, w, hh) => uprights(p, rng, 0, 0, w, hh, darker(WOOD, 0.2), 4)) });
  k.box(0.1, 1, 1.5, X + L / 2 - 0.05, 0, -2.4, { all: paint(1.5, 1, (p, w, hh) => uprights(p, rng, 0, 0, w, hh, darker(WOOD, 0.2), 4)) });
  k.block(X - L / 2, X - L / 2 + 0.1, -5, -1.3);
  k.block(X + L / 2 - 0.1, X + L / 2, -5, -1.3);

  const soup = ramen();
  const bowl = new Picture(16, 4);
  bowl.rect(0, 0, 16, 4, RED);
  bowl.rect(0, 3, 16, 1, 0xfff0dc);
  for (let x = 0; x < 16; x += 4) bowl.px(x, 1, 0xfff0dc), bowl.px(x + 1, 2, 0xfff0dc);

  const seats = [0, 1, 2, 3, 4, 5, 6].map(i => X - 3.9 + i * 1.3);
  const guests: readonly (readonly [seat: number, look: number])[] = [[0, 3], [1, 5], [3, 1], [6, 4]];
  seats.forEach((x, i) => {
    stool(k, x, -0.25);
    const guest = guests.find(g => g[0] === i);
    if (guest) {
      const who = k.person({ ...LOOKS[guest[1]]!, backpack: false, pose: 'sit' }, x, -0.28, 0, { lift: 0.18 });
      const pace = rng.range(0.5, 0.9);
      k.every(t => (who.frame = [0, 2, 3, 2, 1, 0][Math.floor(t * pace * 2 + i * 1.7) % 6]!));
    }
    if (!guest && i % 2) return;
    k.tube(0.1, 0.19, 0.13, x, 1.08, -1.05, bowl, soup, 12);
    if (guest) k.steam(x, 1.2, -1.05, 0.08, 5);
    k.box(0.3, 0.02, 0.02, x + 0.02, 1.22, -0.98, 0x7a3a24);
    k.box(0.02, 0.02, 0.34, x + 0.1, 1.22, -1.05, 0x7a3a24);
    const glass = rng.pick([0xf8b040, 0x9fe4e0, 0xf8b040]);
    k.tube(0.06, 0.07, 0.17, x + 0.34, 1.08, -1.15, [glass, 0.25], [0xfff6e0, 0.4], 8);
  });
  // Between the seats: soy sauce, chilli oil, chopsticks, napkins.
  for (let i = 0; i < 6; i += 2) {
    const x = seats[i]! + 0.66;
    k.tube(0.05, 0.04, 0.16, x - 0.1, 1.08, -1.45, 0x2a1410, RED, 6);
    k.tube(0.05, 0.04, 0.14, x + 0.04, 1.08, -1.45, 0xd8402f, 0xf8df5b, 6);
    k.tube(0.06, 0.07, 0.13, x + 0.2, 1.08, -1.45, 0x3f6fa8, 0xd8b078, 6);
    for (const a of [-0.03, 0, 0.03]) k.box(0.015, 0.16, 0.015, x + 0.2 + a, 1.16, -1.45 + a * 0.5, 0xe0b878);
    k.box(0.16, 0.1, 0.12, x + 0.42, 1.08, -1.45, 0xf4f0e8);
  }

  // Lanterns over the counter.
  const paper = paintLantern();
  for (let i = 0; i < 5; i++) {
    const x = X - 3.8 + i * 1.9;
    k.lathe([[0.1, 2.62], [0.27, 2.72], [0.34, 2.9], [0.34, 3.0], [0.27, 3.18], [0.1, 3.28]], x, -1.5, paper, 0x1a1626, 12);
    k.box(0.02, 0.72, 0.02, x, 3.28, -1.5, INK);
    k.box(0.05, 0.14, 0.05, x, 2.48, -1.5, RED);
  }
}

function stool(k: RoomKit, x: number, z: number): void {
  k.tube(0.2, 0.2, 0.04, x, 0, z, 0x3a3d55, 0x55597a, 10);
  k.tube(0.04, 0.04, 0.6, x, 0.04, z, 0x8f93a8, null, 6);
  k.tube(0.13, 0.13, 0.03, x, 0.24, z, 0x8f93a8, null, 10);
  k.tube(0.23, 0.25, 0.1, x, 0.62, z, 0xc2362e, 0xe8584a, 12);
  k.block(x - 0.2, x + 0.2, z - 0.2, z + 0.2, 0.7);
  const [fx, fy] = k.on(x, z);
  k.floor.disc(fx, fy, 5, 0x3a2218);
}

/** The table by the window, the fish tank, the ticket machine. */
function corner(k: RoomKit, rng: Rng): void {
  const seat = paint(1.9, 0.42, (p, w, hh) => {
    uprights(p, rng, 0, 0, w, hh, darker(WOOD, 0.25), 6);
    p.rect(0, hh - 2, w, 2, RED);
  });
  const cushion = paint(1.9, 0.5, (p, w, hh) => {
    bevel(p, 0, 0, w, hh, RED);
    p.rect(Math.floor(w / 2), 0, 1, hh, darker(RED, 0.4));
  });
  k.place(5.2, 0.9, 0, () => {
    for (const z of [-0.95, 0.95]) k.box(1.9, 0.42, 0.5, 0, 0, z, { front: seat, back: seat, top: cushion, all: 0x5a3320 });
    k.box(0.12, 0.68, 0.5, 0, 0, 0, 0x4a2a1e);
    k.box(1.8, 0.07, 1, 0, 0.68, 0, { top: paint(1.8, 1, (p, w, hh) => (boards(p, rng, 0, 0, w, hh, 0xb87840, 8, 40), p.box(0, 0, w, hh, 0x8a5230))), all: 0x8a5230 });
    const soup = ramen();
    for (const [x, z, c] of [[-0.45, -0.24, 0x3f6fa8], [0.4, 0.22, 0x2f6a4a]] as const) {
      k.tube(0.1, 0.19, 0.13, x, 0.75, z, c, soup, 12);
      k.steam(x, 0.88, z, 0.08, 5);
    }
    // Gyoza to share.
    k.tube(0.2, 0.24, 0.03, 0.02, 0.75, 0, 0xe4ece8, 0xf4f8f4, 12);
    for (let i = 0; i < 5; i++) k.box(0.08, 0.06, 0.14, -0.14 + i * 0.08, 0.78, 0, i % 2 ? 0xe8b878 : 0xd89a58);
    const a = k.person({ ...LOOKS[6]!, mask: false, pose: 'sit' }, -0.45, -0.95, Math.PI, { lift: -0.05 });
    const b = k.person({ ...LOOKS[7]!, pose: 'sit' }, 0.4, 0.95, 0, { lift: -0.05 });
    k.every(t => {
      a.frame = [0, 1, 2, 3, 0, 1][Math.floor(t * 1.3) % 6]!;
      b.frame = [0, 0, 1, 2, 3, 2][Math.floor(t * 1.1 + 2) % 6]!;
    });
  });

  // Fish tank on a lacquered stand.
  k.place(7.1, 2.9, -Math.PI / 2, () => {
    k.box(1.9, 0.7, 0.6, 0, 0, 0, { front: paint(1.9, 0.7, (p, w, hh) => (bevel(p, 0, 0, w, hh, 0x5a1c20), p.box(3, 2, w - 6, hh - 4, 0xc8963c))), all: 0x5a1c20 });
    k.box(1.9, 0.9, 0.55, 0, 0.7, 0, { front: null, top: [0xc8f4ff, 0.8], all: [0x2a88b8, 0.5] });
    k.screen('tank', 1.8, 0.82, 0, 1.15, 0.28);
    k.box(1.9, 0.05, 0.58, 0, 1.6, 0, 0x1a1626);
    for (const x of [-0.94, 0.94]) k.box(0.04, 0.9, 0.58, x, 0.7, 0, 0x1a1626);
  });

  // Ticket machine: press a picture, get a bowl.
  k.place(-7.15, 1.7, Math.PI / 2, () => {
    const face = paint(1, 1.8, (p, w, hh) => {
      bevel(p, 0, 0, w, hh, RED);
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          const x = 2 + col * 4;
          const y = 9 + row * 5;
          p.rect(x, y, 3, 4, 0xfff0dc, 0.8);
          p.rect(x, y + 1, 3, 2, rng.pick([0xd88a3c, 0xb04a24, 0xe8b878, 0x58b858]), 0.7);
        }
      }
      p.rect(2, 25, w - 4, 3, 0xffe08a, 1.2);
      p.rect(3, 3, 6, 3, INK);
      p.rect(11, 4, 2, 2, 0x65d68a, 1.4);
    });
    k.box(1, 1.8, 0.55, 0, 0, 0, { front: face, top: 0xe8584a, all: 0x8a2420 });
  });
  k.hang(LEFT, () => {
    k.box(0.5, 0.06, 0.06, -3.6, 1.7, 0.05, 0x3a2016);
    k.box(0.4, 0.75, 0.14, -3.6, 0.95, 0.1, { front: panel(0.4, 0.75, 0x2f5a6a), all: 0x23465a });
  });
  // Umbrella stand by the door, and a plant that survives on broth.
  k.tube(0.2, 0.22, 0.45, -2.1, 0, 4.5, 0x3a3d55, INK, 8);
  for (const [x, z, c] of [[-0.08, 0.04, NEON.magenta], [0.07, 0.07, NEON.cyan], [0.02, -0.09, NEON.yellow]] as const) {
    k.tube(0.05, 0.02, 0.55, -2.1 + x, 0.3, 4.5 + z, mixHex(c, INK, 0.2), [c, 0.3], 6);
  }
  const green = new Picture(12, 18);
  plant(green, rng, 1, 1);
  k.box(0.5, 0.4, 0.5, -6.9, 0, -0.4, { all: panel(0.5, 0.4, 0x9a5238), top: 0x2a1a16 });
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4;
    const r = 0.12 + (i % 4) * 0.07;
    k.box(0.16, 0.05, 0.16, -6.9 + Math.cos(a) * r, 0.5 + i * 0.05, -0.4 + Math.sin(a) * r, rng.pick([0x2f7a56, 0x3d9a68, 0x58b858]), false);
  }
}
