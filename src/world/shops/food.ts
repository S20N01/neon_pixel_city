/** Places to eat and drink. Pure module. */
import { darker, lighter } from '../../render/picture';
import { cat, COATS } from './cats';
import { lantern, noren, pendant, type Shop } from './kit';

/** Cats in the window, coffee behind them. */
export function catCafe(s: Shop): void {
  const { front, near, back, rng } = s;
  s.room(0xf2b774, { low: 13, skirt: 0xa0603c, floor: 0x5e3426, lamps: 0xffe2a8 });
  // Boards on the wall for the cats, and pictures of the regulars.
  for (const [x, y, w] of [[4, 27, 15], [18, 34, 12], [31, 25, 10]] as const) back.rect(x, y, w, 1, 0x7a4628, 0.35), back.rect(x + 1, y - 1, w - 2, 1, 0xc88a54, 0.4);
  cat(back, 6, 28, 'asleep', COATS.grey, 0.36);
  cat(back, 32, 26, 'sitting', COATS.black, 0.1);
  for (const [x, c] of [[6, 0x3fa8a0], [30, 0xd05a6a]] as const) back.rect(x, 37, 7, 7, 0xfff4e0, 0.4), back.rect(x + 1, 38, 5, 5, c, 0.42), back.rect(x + 2, 38, 3, 3, 0x2a2030, 0.2), back.px(x + 2, 41, 0x2a2030, 0.2), back.px(x + 4, 41, 0x2a2030, 0.2);
  // The menu in chalk, over the counter with its machine.
  back.rect(47, 28, 22, 14, 0x6a3e28, 0.35);
  back.rect(48, 29, 20, 12, 0x26302e, 0.3);
  for (let y = 31; y < 40; y += 2) back.rect(50, y, rng.int(6, 11), 1, 0xf4f0e0, 0.45), back.rect(64, y, 2, 1, 0xf8c86a, 0.5);
  back.rect(43, 2, 29, 14, 0x7c4a30, 0.36);
  for (let x = 45; x < 72; x += 5) back.rect(x, 3, 1, 12, 0x5e3624, 0.34);
  back.rect(42, 16, 30, 2, 0xf0d0a0, 0.5);
  back.rect(58, 18, 11, 8, 0xb8c0d0, 0.42);
  back.rect(58, 24, 11, 2, 0xe85a4a, 0.5);
  back.rect(60, 19, 7, 3, 0x2a2834, 0.2);
  for (let k = 0; k < 4; k++) back.rect(46 + k * 3, 18, 2, 2 + (k % 2), [0xfff6e8, 0x8ad8d0][k % 2]!, 0.5);
  s.guest(3, 12, { hair: 0x4a2a20, top: 0x3a7a6a, hat: 0xf4e8d0 });
  // The long cushion by the window.
  near.rect(0, 0, 48, 8, 0x8a5236, 0.3);
  near.rect(0, 8, 48, 3, 0xd05a62, 0.42);
  near.rect(0, 10, 48, 1, 0xf08a86, 0.45);
  for (const x of [15, 31]) near.rect(x, 8, 1, 3, 0x9a3a48, 0.36);
  cat(near, 4, 11, 'sitting', COATS.white, 0.5);
  cat(near, 17, 11, 'loaf', COATS.ginger, 0.48);
  cat(near, 34, 11, 'sitting', COATS.tuxedo, 0.24);
  for (const x of [11, 34]) pendant(near, x, 35, 0x3a8a80);

  const win = s.storefront({ riser: 9, bars: [21] });
  // Paw prints up the door.
  for (const [x, y] of [[55, 12], [59, 18], [55, 24], [59, 30]] as const) {
    front.rect(x, y, 3, 2, 0xfff4e0, 0.5);
    for (const [i, j] of [[-1, 2], [1, 3], [3, 2]] as const) front.px(x + i, y + j, 0xfff4e0, 0.5);
  }
  s.label(win.x + 25, 3 - 1, 'MEOW', 0x5e3426, 0xffe2b0, 0.4);
}

/** A counter of pale wood, a chef, and tonight's fish. */
export function sushi(s: Shop): void {
  const { front, near, back, rng } = s;
  s.room(0xe8b47c, { low: 12, skirt: 0xb07848, floor: 0x5a3c30, lamps: 0xfff0d0 });
  for (let x = 0; x < s.w; x += 7) back.rect(x, 13, 1, 33, 0xc89058, 0.38);
  // Wooden plates with the prices, one per fish.
  for (let k = 0; k < 9; k++) {
    back.rect(3 + k * 6, 33, 4, 11, 0xfff0d4, 0.46);
    for (let y = 35; y < 43; y += 2) back.rect(4 + k * 6, y, 2, 1, k % 4 === 1 ? 0xd0402f : 0x3a2a24, 0.3);
  }
  back.rect(0, 28, s.w, 1, 0x8a5a38, 0.36);
  for (let x = 2; x < s.w - 4; x += rng.int(5, 8)) back.rect(x, 29, 3, rng.int(2, 3), rng.pick([0x3f6fa8, 0xfff6e8, 0x7a9a6a]), 0.42);
  s.guest(1, 14, { hair: 0x1d1826, top: 0xf8f4ec, hat: 0xffffff }, 0.5);
  s.guest(3, 14, { hair: 0x3a2a2a, top: 0xf8f4ec, hat: 0xffffff }, 0.5);
  // Glass case of fish on ice, the counter, and two backs.
  near.rect(0, 0, s.w, 12, 0xd8a468, 0.4);
  near.rect(0, 12, s.w, 1, 0xffe0a8, 0.55);
  for (let x = 0; x < s.w; x += 9) near.rect(x, 1, 1, 11, 0xb4824c, 0.36);
  near.rect(2, 13, 34, 5, 0xc8e8f4, 0.5);
  for (let x = 4; x < 34; x += 5) {
    const c = rng.pick([0xff8a6a, 0xf05a5a, 0xffd0c0, 0xfff0e8, 0xffb060]);
    near.rect(x, 14, 4, 2, 0xffffff, 0.55);
    near.rect(x, 15, 4, 2, c, 0.6);
    near.px(x + 1, 16, lighter(c, 0.5), 0.6);
  }
  const win = s.storefront({ riser: 6, riserColor: 0x8a6240 });
  noren(front, win.x, 34, win.w, 10, 4, 0xf4f0e8, 0.42);
  for (const x of [8, 24]) front.disc(x + 1.5, 39, 3.2, 0x3f6fc0, 0.4), front.px(x + 1, 39, 0xf4f0e8, 0.4);
  noren(front, 38, 32, 15, 6, 3, 0x2f4f98, 0.34);
  for (let x = win.x; x < win.x + win.w; x += 6) front.rect(x, win.y, 1, 27, 0xa87c50);
  lantern(front, 48, 36, 0xf0e4d0, 0.9);
}

/** Yellow all over, with a plate as big as the cook. */
export function curry(s: Shop): void {
  const { front, near, back, rng } = s;
  s.room(0xf8c04a, { low: 16, skirt: 0xc2462e, floor: 0x54281f, lamps: 0xffffff });
  back.rect(0, 16, s.w, 2, 0xfff0c8, 0.5);
  // Photos of the menu, all lit up.
  for (let k = 0; k < 4; k++) {
    const x = 3 + k * 13;
    back.rect(x, 31, 11, 12, 0x6a2a1c, 0.3);
    back.rect(x + 1, 34, 9, 8, 0xffe8b0, 0.6);
    back.disc(x + 5, 37.5, 3.4, 0xffffff, 0.62);
    back.rect(x + 2, 37, 4, 2, 0x9a5a24, 0.5);
    back.rect(x + 5, 37, 3, 2, [0xf8a83a, 0x65b04a, 0xe85a3a, 0xffd85a][k]!, 0.6);
    back.rect(x + 2, 32, 5, 1, 0xf8df5b, 0.6);
  }
  // Pots on the stove behind the counter.
  for (const [x, c] of [[6, 0x9aa0b4], [16, 0xd8dce8], [42, 0x9aa0b4]] as const) {
    back.rect(x, 18, 9, 7, darker(c, 0.1), 0.42);
    back.rect(x - 1, 24, 11, 1, lighter(c, 0.4), 0.5);
    back.rect(x + 6, 18, 2, 6, darker(c, 0.35), 0.36);
    for (let k = 0; k < 5; k++) back.rect(x + rng.int(0, 7), 26 + k, 2, 1, 0xfff4d8, 0.5);
  }
  s.guest(2, 15, { hair: 0x2a1d1a, top: 0xfff4e0, hat: 0xd0402f }, 0.5);
  // The counter, and people eating with their backs to us.
  near.rect(0, 0, 36, 11, 0xa03a28, 0.36);
  near.rect(0, 11, 36, 2, 0xffe0a0, 0.5);
  for (const [x, hair, top] of [[4, 0x2a2030, 0x3a5a8a], [20, 0xe8a0c8, 0x4a3a5a]] as const) {
    near.rect(x + 1, 4, 10, 10, top, 0.22);
    near.rect(x + 2, 14, 8, 1, top, 0.22);
    near.rect(x + 3, 15, 6, 7, hair, 0.24);
    near.rect(x + 2, 16, 8, 4, hair, 0.22);
    near.rect(x + 3, 0, 6, 4, 0xc0304a, 0.3);
  }
  s.storefront({ riser: 5, riserColor: 0xb0342a });
  noren(front, 38, 31, 15, 7, 3, 0xd0402f, 0.42);
  for (let k = 0; k < 4; k++) front.rect(6 + k * 7, 41, 5, 2, k % 2 ? 0xfff0c0 : 0xf8c04a, 0.5);
}

/** Warm loaves on every shelf, fresh at midnight. */
export function bakery(s: Shop): void {
  const { front, near, back, rng } = s;
  const crust = [0xd8883c, 0xc06a2c, 0xe8a858, 0xf0c078, 0xa8562a];
  s.room(0xffd89a, { low: 8, skirt: 0xc89060, floor: 0x7a5038, lamps: 0xfff0c8, glow: 0.48 });
  const loaves = (p: typeof back, x: number, y: number, w: number): void => {
    p.rect(x, y, w, 1, 0x8a5a38, 0.4);
    for (let at = x + 1; at < x + w - 4; ) {
      const c = rng.pick(crust);
      const long = rng.int(3, 7);
      p.rect(at, y + 1, long, 3, c, 0.55);
      p.rect(at + 1, y + 4, long - 2, 1, lighter(c, 0.3), 0.6);
      for (let i = at + 1; i < at + long - 1; i += 2) p.px(i, y + 3, lighter(c, 0.5), 0.6);
      at += long + 1;
    }
  };
  for (const y of [10, 18, 26, 34]) loaves(back, 2, y, 34);
  // The oven, open and glowing.
  back.rect(39, 9, 15, 24, 0xb4bccc, 0.4);
  for (const y of [12, 20]) back.rect(41, y, 11, 6, 0x3a1a14, 0.3), back.rect(42, y + 1, 9, 3, 0xff8a2a, 1);
  back.rect(41, 28, 11, 3, 0x3a4058, 0.3), back.px(43, 29, 0xff5a4a, 1.2), back.px(49, 29, 0x7af0a0, 1.2);
  s.guest(2, 9, { hair: 0x8a4a2a, top: 0xffffff, hat: 0xffffff }, 0.5);
  for (const [x, c] of [[1, 0x9a6a40], [18, 0x8a5a34]] as const) {
    near.rect(x, 0, 15, 8, c, 0.34);
    for (let k = 0; k < 15; k += 3) near.rect(x + k, 1, 1, 7, darker(c, 0.25), 0.3);
    for (let k = 0; k < 5; k++) near.rect(x + 1 + k * 3, 8, 2, rng.int(3, 7), rng.pick(crust), 0.55), near.px(x + 1 + k * 3, 10, 0xffe0a0, 0.6);
  }
  const win = s.storefront({ riser: 8, riserColor: 0x4a8a80 });
  for (let x = win.x; x < win.x + win.w; x += 4) front.rect(x, 3, 3, 3, (x / 4) % 2 < 1 ? 0xf4ead4 : 0x3a7a72);
  for (let x = win.x; x < win.x + win.w; x++) front.rect(x, 41 + (Math.floor(x / 4) % 2), 1, 4, Math.floor(x / 4) % 2 ? 0xfff4e0 : 0x3a8a80, 0.3);
}

/** A red door and a porthole; the bottles do the rest. */
export function bar(s: Shop): void {
  const { front, back, rng } = s;
  s.room(0x8a4428, { low: 12, skirt: 0x4a2020, floor: 0x2a1418, lamps: 0xffb060, glow: 0.4 });
  for (const y of [13, 23, 33]) {
    back.rect(0, y, s.w, 9, 0xe08a3c, 0.6);
    back.rect(0, y, s.w, 1, 0x5a2c1c, 0.3);
    for (let x = 1; x < s.w - 1; x += 3) {
      const c = rng.pick([0x2f8a5a, 0xf8c05a, 0xc0402f, 0x4a8ac8, 0xf4e8d0, 0x7a3a8a]);
      const tall = rng.int(4, 5);
      back.rect(x, y + 1, 2, tall, c, 0.62);
      back.px(x, y + 1 + tall, lighter(c, 0.3), 0.62);
      back.px(x, y + 2, lighter(c, 0.6), 0.8);
    }
  }
  s.guest(0, 11, { hair: 0x2a1d2a, top: 0xf4f0f8 }, 0.42);
  s.guest(1, 9, { hair: 0xd84a7a, top: 0x3a2a5a, back: true }, 0.3);
  const wall = 0x33264e;
  front.rect(0, 0, s.w, s.h, wall);
  for (let x = 0; x < s.w; x += 5) front.rect(x, 0, 1, s.h, darker(wall, 0.35)), front.rect(x + 1, 0, 1, s.h, lighter(wall, 0.07));
  front.rect(0, 0, s.w, 9, 0x241a38);
  front.rect(0, 9, s.w, 1, 0x7a5a9a);
  s.porthole(11, 22, 7.2, 0xc8903c);
  // Cocktail hour, always.
  front.sprite(6, 35, ['#########', '.#.....#.', '..#oo.#..', '...#o#...', '....#....', '....#....', '..#####..'], { '#': [0x42e8e0, 1.5], o: [0xf04fa8, 1.7] });
  // The door is padded, with brass studs.
  front.rect(22, 0, 16, 40, 0x1c1430);
  front.rect(23, 1, 14, 38, 0xa02c3c);
  for (let y = 5; y < 26; y += 5) for (let x = 25; x < 37; x += 5) front.px(x + ((y / 5) % 2 ? 0 : 2), y, 0xf8d070, 0.5);
  front.rect(23, 38, 14, 1, 0xd05a62);
  front.rect(26, 28, 8, 7, 0xc8903c);
  front.clear(27, 29, 6, 5);
  front.rect(35, 14, 1, 7, 0xf8d070, 0.4);
  front.rect(21, 42, 18, 1, 0xf04fa8, 1.6);
}

/** Tubs in every colour there is. */
export function iceCream(s: Shop): void {
  const { front, near, back } = s;
  s.room(0xffc4dc, { low: 10, skirt: 0x8ae0d0, floor: 0xb87a98, lamps: 0xffffff, glow: 0.5 });
  for (let y = 14; y < 44; y += 6) for (let x = (y / 6) % 2 < 1 ? 2 : 6; x < s.w; x += 8) back.rect(x, y, 2, 2, 0xffffff, 0.6);
  back.rect(4, 26, 32, 12, 0xffffff, 0.56);
  for (let k = 0; k < 5; k++) back.rect(6 + k * 6, 28, 4, 5, [0xf07ab8, 0x8ae0d0, 0xf8df5b, 0x9b5de5, 0xff955c][k]!, 0.6), back.rect(7 + k * 6, 33, 2, 2, 0xfff0e0, 0.6);
  s.guest(1, 12, { hair: 0x6a3a8a, top: 0xffffff, hat: 0xf07ab8 }, 0.5);
  near.rect(0, 0, s.w, 10, 0xffffff, 0.45);
  for (let x = 0; x < s.w; x += 6) near.rect(x, 0, 3, 10, 0xf07ab8, 0.45);
  near.rect(0, 10, s.w, 1, 0x8ae0d0, 0.8);
  for (let k = 0; k < 6; k++) {
    const c = [0xfff0c8, 0xf07ab8, 0x8ae0a8, 0x7a4a34, 0x8ac8f8, 0xf8a05a][k]!;
    near.rect(2 + k * 6, 11, 5, 3, c, 0.6);
    near.rect(3 + k * 6, 14, 3, 1, lighter(c, 0.4), 0.66);
  }
  s.openFront(0xf8a8c8, { head: 12, side: 3 });
  for (let x = 0; x < s.w; x += 8) front.rect(x, 37, 4, 8, 0xfff4fa, 0.3), front.rect(x + 4, 37, 4, 8, 0x7ad8c8, 0.3);
  for (let x = 0; x < s.w; x += 4) front.rect(x + 1, 36, 2, 1, (x / 4) % 2 ? 0x7ad8c8 : 0xfff4fa, 0.3);
}

/** Barrels in straw, and a ball of cedar over the door that says the new sake is ready. */
export function sake(s: Shop): void {
  const { front, near, back, rng } = s;
  s.room(0xc88a50, { low: 9, skirt: 0x7a4a2c, floor: 0x3e2820, lamps: 0xffe0a0 });
  for (const y of [10, 21, 32]) {
    back.rect(0, y, s.w, 1, 0x5a3420, 0.34);
    for (let x = 1; x < s.w - 2; x += 4) {
      const c = rng.pick([0x2a6a44, 0x6a3a1c, 0x2f4f7a, 0x9ac0a8]);
      back.rect(x, y + 1, 3, 6, c, 0.42);
      back.rect(x + 1, y + 7, 1, 2, c, 0.42);
      back.rect(x, y + 2, 3, 3, 0xfff4e0, 0.52);
      back.px(x + 1, y + 3, 0xc0302f, 0.4);
    }
  }
  s.guest(2, 10, { hair: 0xd8d4e0, top: 0x2f4f7a, hat: 0xf4ecd8 }, 0.44);
  const barrel = (x: number, y: number, c: number): void => {
    near.rect(x, y, 14, 12, 0xf0e4c4, 0.46);
    near.rect(x, y, 1, 12, 0xc0a878, 0.4), near.rect(x + 13, y, 1, 12, 0xa88c5c, 0.36);
    for (const j of [1, 10]) near.rect(x, y + j, 14, 1, 0xb08a4a, 0.4);
    near.rect(x + 3, y + 3, 8, 6, c, 0.46);
    near.rect(x + 6, y + 3, 2, 6, 0xfff4e0, 0.55), near.rect(x + 4, y + 5, 6, 1, 0xfff4e0, 0.55);
  };
  barrel(1, 0, 0xc0302f), barrel(16, 0, 0x2f4f98), barrel(8, 12, 0x2a7a54);
  const win = s.storefront({ riser: 4, riserColor: 0x3a241c });
  for (let x = win.x + 6; x < win.x + win.w; x += 8) front.rect(x, win.y, 1, win.h, 0x4a2e20);
  noren(front, 38, 30, 15, 8, 3, 0x2f4478, 0.34);
  front.disc(13, 38, 5.4, 0x5a6a34, 0.12);
  for (let k = 0; k < 26; k++) front.px(13 + rng.int(-4, 4), 38 + rng.int(-4, 4), rng.pick([0x8a8a44, 0x3e4a24, 0x7a7a3a]), 0.14);
  front.rect(13, 43, 1, 4, 0x2a1a14);
}

/** Smoke, red light, and meat on the grill. */
export function grill(s: Shop): void {
  const { front, near, folk, back, rng } = s;
  s.room(0xb04a30, { low: 12, skirt: 0x5a241c, floor: 0x2e1614, lamps: 0xffa050, glow: 0.44 });
  for (let k = 0; k < 6; k++) {
    const c = rng.pick([0xfff0d0, 0xffd860, 0xfff0d0, 0xff9a80]);
    back.rect(3 + k * 9, 29, 6, 13, c, 0.5);
    for (let y = 31; y < 41; y += 3) back.rect(4 + k * 9, y, rng.int(2, 4), 1, 0x8a1f1c, 0.3);
  }
  // Beer, cold.
  back.rect(38, 13, 14, 14, 0xf8c04a, 0.7);
  back.rect(41, 14, 7, 9, 0xffa020, 0.8), back.rect(41, 22, 7, 3, 0xffffff, 0.8), back.rect(48, 16, 2, 5, 0xffa020, 0.7);
  s.guest(0, 11, { hair: 0x1d1826, top: 0x2a2438, hat: 0xf4ecd8 }, 0.44);
  s.guest(2, 9, { hair: 0xf8df5b, top: 0x3a7a6a, back: true }, 0.34);
  for (let k = 0; k < 22; k++) folk.rect(rng.int(2, 34), rng.int(20, 42), rng.int(2, 4), 1, 0xffc8a0, 0.36);
  near.rect(0, 0, 35, 10, 0x6a2a20, 0.3);
  near.rect(0, 10, 35, 2, 0x3a3a48, 0.2);
  near.rect(2, 11, 30, 1, 0xff6a2a, 1.6);
  for (let x = 3; x < 31; x += 4) near.rect(x, 12, 3, 2, rng.pick([0xc05a4a, 0xa8402f, 0xe08a6a]), 0.55), near.rect(x + 1, 14, 1, 2, 0xe8c890, 0.5);
  s.storefront({ riser: 6, riserColor: 0x8a2f26 });
  noren(front, 4, 35, 30, 8, 4, 0xc0302f, 0.42);
  noren(front, 38, 32, 15, 6, 3, 0xc0302f, 0.42);
  for (const x of [5, 15, 25]) lantern(front, x, 26, 0xf0483a, 1);
}
