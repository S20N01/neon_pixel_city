/** Shops that sell things. Pure module. */
import { books } from '../../render/brushes';
import { darker, LIVE, lighter } from '../../render/picture';
import { cat, COATS } from './cats';
import { GOODS, pendant, rack, type Shop } from './kit';

/** Covers up to the ceiling, and one record that never stops. */
export function records(s: Shop): void {
  const { front, near, back, rng } = s;
  const covers = [0xf04fa8, 0x42e8e0, 0xf8df5b, 0xff955c, 0x9b5de5, 0x65d68a, 0xf05d6c, 0xf4ecf4, 0x3979d8, 0x2a2438];
  s.room(0x8a4a72, { low: 10, skirt: 0x4a2a4c, floor: 0x2e1c34, lamps: 0xffd0f0 });
  for (let row = 0; row < 4; row++) {
    for (let k = 0; k < 6; k++) {
      const x = 1 + k * 9;
      const y = 12 + row * 8;
      const c = rng.pick(covers);
      const d = rng.pick(covers);
      back.rect(x, y, 7, 7, c, GOODS);
      const kind = rng.int(0, 3);
      if (kind === 0) back.disc(x + 3, y + 3, 2.2, d, GOODS);
      else if (kind === 1) back.rect(x, y + 2, 7, 2, d, GOODS);
      else if (kind === 2) for (let i = 0; i < 7; i += 2) back.rect(x + i, y + 1, 1, 5, d, GOODS);
      else back.rect(x + 2, y + 1, 3, 4, d, GOODS), back.px(x + 3, y + 5, lighter(d, 0.6), GOODS);
      back.rect(x, y, 7, 1, darker(c, 0.35), 0.4);
    }
    back.rect(0, 11 + row * 8, s.w, 1, 0x3a2038, 0.3);
  }
  s.guest(2, 9, { hair: 0x42e8e0, top: 0x2a2438 }, 0.45);
  s.folk.rect(28, 21, 2, 4, 0xf05d6c, 0.8), s.folk.rect(39, 21, 2, 4, 0xf05d6c, 0.8), s.folk.rect(30, 27, 9, 1, 0xf05d6c, 0.8);
  // Crates to dig through.
  for (const x of [0, 17]) {
    near.rect(x, 0, 16, 10, 0xb07a48, 0.34);
    near.rect(x, 6, 16, 1, 0x7a4e2c, 0.3);
    near.rect(x, 2, 16, 1, 0x7a4e2c, 0.3);
    for (let i = 1; i < 15; i++) near.rect(x + i, 10, 1, rng.int(2, 5), rng.pick(covers), 0.46);
  }
  const win = s.storefront({ riser: 6, riserColor: 0xf0a04a });
  for (let x = win.x; x < win.x + win.w; x += 6) front.rect(x, 3, 3, 1, 0x5a2f62);
  // The big record on the glass.
  front.disc(12, 34, 6.4, 0x17121f, 0.05);
  front.disc(12, 34, 5.2, 0x2c2438, 0.1, 4.2);
  front.disc(12, 34, 2.4, 0xf04fa8, 1);
  front.px(12, 34, 0x17121f);
  front.rect(15, 38, 2, 1, 0x8a7aa0, 0.3), front.px(10, 38, 0x8a7aa0, 0.3);
}

/** Old sets in the window, all on a different channel. */
export function televisions(s: Shop): void {
  const { near, back, rng } = s;
  s.room(0x3f5570, { low: 8, skirt: 0x2a3a50, floor: 0x1c2636, lamps: 0xbfe0ff, glow: 0.36 });
  rack(back, rng, 1, 10, s.w - 2, 4, 9, [0x9aa8b8, 0x5a6a80, 0xc8a878, 0x3a4658, 0xf05d6c], 0x28384c, 0.42);
  for (let k = 0; k < 7; k++) back.line(rng.int(0, s.w), 45, rng.int(0, s.w), rng.int(24, 38), 0x18202e, 0.1);
  s.guest(2, 10, { hair: 0xb8b8c8, top: 0x6a5a3a }, 0.42);
  const set = (x: number, y: number, w: number, h: number, shell: number, c: number): void => {
    near.rect(x, y, w, h, shell, 0.28);
    near.rect(x, y + h - 1, w, 1, lighter(shell, 0.35), 0.34);
    near.rect(x + w - 1, y, 1, h, darker(shell, 0.4), 0.24);
    near.rect(x + 1, y + 2, w - 5, h - 4, 0x0a1018, 0.05);
    near.rect(x + 2, y + 3, w - 7, h - 6, c, LIVE);
    near.rect(x + w - 3, y + h - 4, 1, 1, 0xf8df5b, 0.9);
    near.rect(x + w - 3, y + 3, 1, 3, darker(shell, 0.5), 0.2);
  };
  set(1, 1, 17, 13, 0x9a6a44, 0x7ad8f0);
  set(19, 1, 14, 11, 0xd8d0c0, 0xf08ac0);
  set(3, 14, 13, 11, 0xd05a4a, 0xf8e890);
  set(17, 12, 16, 13, 0x5a6270, 0x8af0b0);
  set(6, 25, 11, 9, 0xb8c0cc, 0xf0a070);
  near.line(10, 34, 6, 40, 0xb8c0cc, 0.4), near.line(12, 34, 17, 41, 0xb8c0cc, 0.4);
  const win = s.storefront({ riser: 5, riserColor: 0x28485a });
  s.label(win.x + 8, 36, 'FIXED', 0xc0402f, 0xfff4d0, 0.5);
}

/** Second-hand, third-hand, and one that was never printed. */
export function bookshop(s: Shop): void {
  const { front, near, back, rng } = s;
  s.room(0xc89058, { low: 0, floor: 0x5a3a28, lamps: 0xffe8b8 });
  for (let row = 0; row < 5; row++) {
    const y = 2 + row * 9;
    back.rect(0, y, s.w, 8, 0x5e3a26, 0.32);
    back.rect(0, y, s.w, 1, 0x8a5a38, 0.36);
    for (const x of [1, 20, 39]) books(back, rng, x, y + 1, 16, 7, 0.46);
  }
  for (const x of [18, 37]) back.rect(x, 0, 1, s.h - 2, 0x8a5a38, 0.38);
  s.guest(1, 7, { hair: 0x8a5a3a, top: 0x6a4a7a, back: true }, 0.34);
  s.guest(2, 10, { hair: 0xe0dce8, top: 0x3a6a5a }, 0.44);
  s.folk.rect(31, 22, 3, 2, 0x2a2438, 0.2), s.folk.rect(36, 22, 3, 2, 0x2a2438, 0.2), s.folk.rect(34, 23, 2, 1, 0x2a2438, 0.2);
  // Piles nobody has sorted since spring, with the owner on top.
  near.rect(0, 0, 33, 3, 0x6a4228, 0.3);
  for (const [x, n] of [[1, 4], [11, 7], [21, 3]] as const) {
    for (let k = 0; k < n; k++) {
      const c = rng.pick([0x8a3a4a, 0x2f5a7a, 0xd8b060, 0x4a4f8a, 0x3d7a5a, 0xe4dcc8, 0xc8643c]);
      const shift = rng.int(0, 2);
      near.rect(x + shift, 3 + k * 2, 8, 2, c, 0.44);
      near.rect(x + shift, 3 + k * 2, 8, 1, darker(c, 0.35), 0.4);
      near.rect(x + shift + 7, 3 + k * 2, 1, 2, 0xf4ecd8, 0.46);
    }
  }
  cat(near, 21, 9, 'loaf', COATS.grey, 0.4);
  pendant(near, 6, 33, 0x2f6a50);
  const win = s.storefront({ riser: 6, riserColor: 0x24483a, bars: [9, 19] });
  front.rect(win.x, 36, win.w, 1, 0x24483a);
  front.rect(3, 45, 32, 1, 0xd8b060, 0.2);
  front.rect(40, 28, 11, 5, 0xf4ecd8, 0.4), front.rect(42, 30, 7, 1, 0x7a3a2a, 0.2);
}

/** More flowers than street. */
export function flowers(s: Shop): void {
  const { front, near, folk, back, rng } = s;
  const petals = [0xf07ab8, 0xf8df5b, 0xff6a5a, 0xffffff, 0xb07af0, 0xff955c, 0x7ab8f8, 0xf04f7a];
  const greens = [0x2f7a4a, 0x3d9a5a, 0x5ab868, 0x246040];
  s.room(0x9ad0a8, { low: 8, skirt: 0x5a9a78, floor: 0x3a5a4c, lamps: 0xfff4f8, glow: 0.46 });
  const bunch = (p: typeof back, x: number, y: number, w: number, tall: number, glow: number): void => {
    for (let k = 0; k < w * tall * 0.55; k++) p.px(x + rng.int(0, w - 1), y + rng.int(0, tall - 1), rng.pick(greens), glow * 0.8);
    const c = rng.pick(petals);
    for (let k = 0; k < w * tall * 0.13 + 2; k++) {
      const [a, b] = [x + rng.int(0, w - 2), y + rng.int(Math.floor(tall * 0.35), tall - 2)];
      p.rect(a, b, 2, 2, c, glow), p.px(a + 1, b + 1, lighter(c, 0.55), glow * 1.1);
    }
  };
  for (const y of [14, 26]) {
    back.rect(0, y, s.w, 1, 0x5a7a5a, 0.4);
    for (let x = 1; x < s.w - 6; x += 9) back.rect(x + 1, y + 1, 6, 4, rng.pick([0xb0c0cc, 0xc87a4a, 0xe8e4f0]), 0.44), bunch(back, x, y + 5, 8, 7, 0.52);
  }
  s.guest(2, 11, { hair: 0xa85a2a, top: 0x4a8a5a, hat: 0xf4e8c0 }, 0.48);
  // Hanging down from the ceiling, and buckets on two steps up to the kerb.
  for (let x = 2; x < s.w; x += 8) for (let y = 47; y > 47 - rng.int(5, 11); y--) folk.rect(x + rng.int(-1, 1), y, 2, 1, rng.pick(greens), 0.36);
  near.rect(0, 0, s.w, 5, 0x8a6a4a, 0.34), near.rect(0, 5, s.w, 1, 0xb08a60, 0.4);
  for (let x = 1; x < s.w - 7; x += 9) near.rect(x + 1, 6, 6, 5, rng.pick([0x9ab0c0, 0x7a98ac]), 0.4), near.rect(x + 1, 10, 6, 1, 0xd0e0ec, 0.46), bunch(near, x, 11, 8, 8, 0.56);
  s.openFront(0xe8dce4, { head: 5, step: 1 });
  for (let x = 4; x < s.w - 8; x += 10) {
    front.rect(x, 1, 7, 5, rng.pick([0x8aa4b8, 0x6f8aa0]));
    front.rect(x, 5, 7, 1, 0xc8dae8);
    bunch(front, x - 1, 6, 9, 7, 0.34);
  }
}

/** So bright it wakes you up, which is half the cure. */
export function pharmacy(s: Shop): void {
  const { front, near, back, rng } = s;
  const boxes = [0xffffff, 0x3aa86a, 0x3f8ae0, 0xf05a6a, 0xf8d84a, 0xffffff, 0x8ad8c8, 0xf0a0c0];
  s.room(0xf0fff4, { low: 0, floor: 0x8ab8a0, lamps: 0xffffff, glow: 0.56, every: 9 });
  rack(back, rng, 0, 4, s.w, 4, 9, boxes, 0x7ac09a, 0.56);
  for (let y = 4; y < 40; y += 9) for (let x = 2; x < s.w; x += 7) back.rect(x, y, 4, 1, 0xf8e04a, 0.7);
  back.rect(2, 38, 22, 7, 0x2f9a5a, 0.8), back.text(4, 39, 'PILLS', 0xffffff, 1);
  s.guest(2, 11, { hair: 0x2a2438, top: 0xffffff }, 0.55);
  near.rect(0, 0, 32, 4, 0x2f9a5a, 0.5);
  rack(near, rng, 0, 4, 32, 1, 12, boxes, 0x2f9a5a, 0.56);
  for (let x = 1; x < 30; x += 8) near.rect(x, 1, 6, 2, 0xf8e04a, 0.7), near.rect(x + 1, 1, 3, 1, 0xd0302f, 0.6);
  const win = s.storefront({ riser: 5, riserColor: 0x2f9a5a });
  front.rect(3, 44, 31, 1, 0x2f9a5a, 0.6);
  // The green cross.
  const [cx, cy] = [win.x + win.w - 8, 37];
  front.rect(cx - 4, cy - 4, 9, 9, 0x123a24, 0.2);
  front.rect(cx - 1, cy - 3, 3, 7, 0x4af08a, 1.6), front.rect(cx - 3, cy - 1, 7, 3, 0x4af08a, 1.6);
}

/** Turn the knob, hope for the rare one. */
export function capsuleToys(s: Shop): void {
  const { front, near, back, rng } = s;
  const balls = [0xf05d6c, 0x42e8e0, 0xf8df5b, 0x65d68a, 0x9b5de5, 0xff955c, 0xf07ab8];
  s.room(0xc8b8f8, { low: 0, floor: 0x5a4a86, lamps: 0xffffff, glow: 0.5 });
  const machine = (p: typeof back, x: number, y: number, c: number, glow: number): void => {
    p.rect(x, y, 9, 14, c, glow);
    p.rect(x + 8, y, 1, 14, darker(c, 0.35), glow * 0.85);
    p.rect(x, y + 13, 9, 1, lighter(c, 0.5), glow * 1.1);
    p.rect(x + 1, y + 6, 7, 7, 0xeaf6ff, glow * 1.1);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if (j < 2 || rng.chance(0.5)) p.rect(x + 1 + i * 2 + (j % 2), y + 6 + j * 2, 2, 2, rng.pick(balls), glow * 1.15);
    p.rect(x + 3, y + 2, 3, 3, 0xffffff, glow * 1.2), p.px(x + 4, y + 3, 0x4a3a6a, glow);
    p.rect(x + 6, y + 1, 2, 2, 0x2a2040, 0.2);
  };
  for (let row = 0; row < 3; row++) for (let k = 0; k < 6; k++) machine(back, 1 + k * 9, 1 + row * 15, rng.pick([0xf05d8c, 0x3fb8d8, 0xf8c53a, 0x8a6ae0, 0x5ac88a]), 0.5);
  s.guest(1, 0, { hair: 0xf8df5b, top: 0xf04fa8, back: true }, 0.4);
  for (const [k, c] of [0xf05d8c, 0x3fb8d8].entries()) machine(near, 1 + k * 10, 1, c, 0.54);
  for (const [k, c] of [0xf8c53a, 0x8a6ae0].entries()) machine(near, 1 + k * 10, 16, c, 0.54);
  s.openFront(0x4a3a8a, { head: 6, step: 1 });
  for (let x = 2; x < s.w - 2; x += 4) front.rect(x, 44, 2, 2, balls[(x / 4) % balls.length | 0]!, 1.3);
}

/** All of them wrong, by different amounts. */
export function clocks(s: Shop): void {
  const { front, near, back, rng } = s;
  s.room(0xd89a54, { low: 11, skirt: 0x7a4a2c, floor: 0x3e2820, lamps: 0xffe0a0 });
  const clock = (p: typeof back, x: number, y: number, r: number, rim: number, h: number, m: number): void => {
    p.disc(x, y, r, rim, 0.4);
    p.disc(x, y, r - 1, 0xfff8e4, 0.62);
    p.line(x, y, Math.round(x + Math.cos(h) * (r - 2.4)), Math.round(y + Math.sin(h) * (r - 2.4)), 0x2a1d1a, 0.1);
    p.line(x, y, Math.round(x + Math.cos(m) * (r - 1.6)), Math.round(y + Math.sin(m) * (r - 1.6)), 0x2a1d1a, 0.1);
  };
  for (const [x, y, r, rim] of [[7, 38, 5, 0x6a3a24], [19, 40, 4, 0xc0402f], [30, 37, 6, 0x2f5a7a], [6, 26, 4, 0xd8b060], [17, 28, 5, 0x3a2a24], [28, 25, 4, 0x7a9a6a], [36, 27, 3.4, 0xe8e4f0], [12, 18, 3.6, 0x2f5a7a], [23, 17, 4, 0x6a3a24]] as const) clock(back, x, y, r, rim, rng.range(0, 6.28), rng.range(0, 6.28));
  s.guest(1, 8, { hair: 0xe8e4f0, top: 0x5a4434 }, 0.44);
  s.folk.rect(21, 20, 3, 3, 0xf8df5b, 0.8), s.folk.px(22, 21, 0x2a2438, 0.2);
  // A tall one that still has its pendulum.
  near.rect(2, 0, 11, 32, 0x7a4426, 0.36), near.rect(2, 31, 11, 2, 0xa8683c, 0.42), near.rect(12, 0, 1, 31, 0x4a2818, 0.3);
  near.rect(4, 3, 7, 14, 0x2a1a14, 0.12), near.rect(7, 7, 1, 10, 0xd8b060, 0.5), near.disc(7, 6, 1.6, 0xf8d878, 0.9);
  clock(near, 7, 24, 4, 0xd8b060, 1.2, 2.6);
  s.storefront({ riser: 4, riserColor: 0x32263f });
  front.rect(3, 45, 14, 1, 0xd8b060, 0.3);
}

/** Blue water all the way to the ceiling. */
export function aquarium(s: Shop): void {
  const { front, near, back, rng } = s;
  s.room(0x1f4a86, { low: 5, skirt: 0x16305a, floor: 0x122246, lamps: 0x9ae8ff, glow: 0.4 });
  const tank = (p: typeof back, x: number, y: number, w: number, h: number, glow: number): void => {
    p.rect(x, y, w, h, 0x16283f, 0.2);
    p.rect(x + 1, y + 1, w - 2, h - 3, 0x2a9ae8, LIVE);
    p.rect(x + 1, y + h - 2, w - 2, 1, 0xd8f8ff, 1.5);
    for (let i = x + 1; i < x + w - 1; i++) p.rect(i, y + 1, 1, rng.int(1, 2), rng.pick([0xf0d8a0, 0xd8b878, 0xf07ab8]), glow);
    for (let k = 0; k < w / 5; k++) {
      const at = x + 2 + rng.int(0, w - 5);
      const tall = rng.int(3, h - 6);
      const c = rng.pick([0x3ad08a, 0x2f9a6a, 0xf05a8a]);
      for (let j = 0; j < tall; j++) p.px(at + (j % 4 < 2 ? 0 : 1), y + 2 + j, c, glow);
    }
  };
  tank(back, 1, 27, 26, 16, 0.6), tank(back, 29, 27, 26, 16, 0.6), tank(back, 1, 8, 26, 16, 0.6), tank(back, 29, 8, 26, 16, 0.6);
  s.guest(2, 7, { hair: 0x17152a, top: 0xf8c53a, back: true }, 0.24);
  tank(near, 0, 5, 32, 20, 0.66);
  near.rect(0, 0, 32, 5, 0x1c2c50, 0.24);
  s.storefront({ riser: 5, riserColor: 0x18305a });
  front.rect(3, 45, 32, 1, 0x42e8e0, 1.4);
}
