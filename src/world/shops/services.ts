/** Shops that do something for you. Pure module. */
import { darker, LIVE, lighter } from '../../render/picture';
import { cat, COATS } from './cats';
import { pot, rack, type Shop } from './kit';

/** Two rows of drums turning all night. They stand 14 texels apart, which the shader counts on. */
export function laundry(s: Shop): void {
  const { front, near, back } = s;
  s.room(0xc4e4f0, { low: 0, floor: 0x5a7a90, lamps: 0xffffff, glow: 0.5, every: 12 });
  for (const y of [3, 21]) {
    for (let k = 0; k < 5; k++) {
      const x = 1 + k * 14;
      back.rect(x, y, 13, 17, 0xf0f6fc, 0.5);
      back.rect(x + 12, y, 1, 17, 0x9ab4c8, 0.42);
      back.rect(x, y, 13, 1, 0x7a94ac, 0.4);
      back.rect(x + 1, y + 14, 5, 2, 0x2f4a68, 0.3);
      back.px(x + 2, y + 14, 0x65f090, 1.3);
      back.px(x + 9, y + 15, 0xf05d6c, 1), back.px(x + 11, y + 15, 0xf8c53a, 1);
      back.disc(x + 6, y + 7, 5.6, 0x8aa4bc, 0.45);
      back.disc(x + 6, y + 7, 4.3, 0x4a90c8, LIVE);
    }
  }
  back.rect(0, 39, s.w, 1, 0x3aa0d0, 0.9);
  back.rect(0, 41, s.w, 1, 0xf05a8a, 0.9);
  s.guest(1, 6, { hair: 0xf08ab8, top: 0x3a4a7a }, 0.42);
  // A bench, a basket, and somebody else's socks.
  near.rect(0, 0, 30, 2, 0x5a6a88, 0.3);
  near.rect(0, 7, 30, 2, 0xf8c53a, 0.45);
  for (const x of [3, 26]) near.rect(x, 0, 2, 7, 0x4a5a78, 0.3);
  near.rect(33, 0, 13, 8, 0x3fb0a8, 0.4);
  for (let x = 34; x < 45; x += 3) near.rect(x, 2, 1, 5, 0x2a7a78, 0.36);
  for (const [x, c] of [[34, 0xfff6e8], [38, 0xf05a8a], [42, 0xf8df5b]] as const) near.rect(x, 8, 4, 3, c, 0.46);
  const win = s.storefront({ riser: 6, riserColor: 0xe8f0f8, bars: [22] });
  front.rect(win.x - 1, 3, win.w + 2, 1, 0xf05a8a, 0.2);
  s.label(win.x + 2, 35, '24H', 0xf05a8a, 0xffffff, 0.6);
}

/** Somebody has to bend all those tubes. The dark is part of the show. */
export function neonWorkshop(s: Shop): void {
  const { front, near, folk, back, rng } = s;
  s.room(0x3a2a5a, { low: 12, skirt: 0x2a1e42, floor: 0x1c1430, lamps: 0x6a4a9a, glow: 0.3 });
  const tube = (p: typeof back, points: readonly (readonly [number, number])[], c: number, glow = 1.5): void => {
    // Its light on the wall first, then the tube.
    for (let i = 1; i < points.length; i++) {
      const [[x0, y0], [x1, y1]] = [points[i - 1]!, points[i]!];
      p.line(x0, y0, x1, y1, lighter(c, 0.3), glow);
    }
  };
  // Hung up to test: a heart, an arrow, a cactus, a star, a moon.
  back.tone(2, 24, 20, 20, 0xf04fa8, 0.3);
  tube(back, [[6, 34], [11, 28], [16, 34], [16, 37], [14, 39], [11, 36], [8, 39], [6, 37], [6, 34]], 0xf04fa8);
  back.tone(38, 24, 18, 20, 0x42e8e0, 0.25);
  tube(back, [[40, 34], [52, 34]], 0x42e8e0), tube(back, [[48, 38], [52, 34], [48, 30]], 0x42e8e0);
  back.tone(22, 16, 16, 26, 0x65d68a, 0.2);
  tube(back, [[30, 16], [30, 38]], 0x65d68a), tube(back, [[30, 24], [25, 24], [25, 31]], 0x65d68a), tube(back, [[30, 21], [35, 21], [35, 28]], 0x65d68a);
  // The bench and its burner.
  back.rect(0, 12, s.w, 2, 0x9a7a54, 0.35);
  for (let x = 3; x < s.w; x += rng.int(5, 8)) back.rect(x, 14, 2, rng.int(2, 5), rng.pick([0xf8df5b, 0xff955c, 0x9b5de5, 0xe8f0ff]), 0.7);
  s.guest(1, 8, { hair: 0xe8e4f0, top: 0x5a4a3a }, 0.3);
  folk.rect(17, 21, 4, 2, 0x42e8e0, 0.9), folk.rect(22, 21, 4, 2, 0x42e8e0, 0.9);
  folk.rect(27, 14, 2, 1, 0x3a7af0, 1.8), folk.rect(29, 14, 3, 1, 0xffffff, 2);
  // A finished one in the window: a cat, of course.
  const yellow = 0xf8df5b;
  tube(near, [[5, 9], [5, 24], [8, 21], [13, 21], [16, 24], [16, 9], [5, 9]], yellow, 1.7);
  tube(near, [[16, 9], [22, 9], [24, 12], [24, 17], [22, 18]], yellow, 1.7);
  near.px(8, 17, 0x42e8e0, 2), near.px(13, 17, 0x42e8e0, 2), near.rect(10, 14, 2, 1, 0xf04fa8, 1.8);
  near.rect(0, 0, 32, 6, 0x4a3a6a, 0.2);
  near.rect(0, 6, 32, 1, 0x7a62a8, 0.35);
  const win = s.storefront({ riser: 6, riserColor: 0x241a40 });
  front.box(win.x, win.y, win.w, win.h, 0xf04fa8, 1.4);
  front.box(39, 9, 12, 26, 0x42e8e0, 1.2);
  front.clear(40, 10, 10, 24);
}

/** Seen from the left, front wheel first: `l` headlight, `c` screen, `t` tail light. */
const BIKE = [
  '........cc...............................',
  '......cccrr..............................',
  '.....ccRRRRr...........................rr',
  '....RRRRrrrrr..kk....................rrrt',
  '...RRrrrrrrrrr..kRRRRRr..........RRRrrrrt',
  '..lRrrrwwrrrrrrrRRrrrrrrrkkkkkkkRrrrrrr..',
  '..lrrrrwwrrrrrrrrrrrrrrrrrkkkkkkkrrrr....',
  '...drrrrrrrrwwwwrrrrrrrrrrrrkkkrrrr......',
  '.....ddrrrrrrrrrrrrrrrrrrrrrrrrrr........',
  '......gddddrrrrrrrrrrrrrrrrdddd..........',
  '.....gg...dddgggggmmgggggddd.............',
  '.....g......ggmmggmmggmmggg..............',
  '....g.......gggmmgggggmmgggmmmmmmm.......',
  '.............gggggggggggmmmmmmmmmmmm.....',
];

/** The shutter is half up, and the red bike is nearly done. */
export function garage(s: Shop): void {
  const { front, near, back } = s;
  s.room(0x7a7486, { low: 7, skirt: 0x4a4658, floor: 0x35323f, lamps: 0xffe0a8, glow: 0.4 });
  // Tools on the wall, each in its place.
  back.rect(4, 17, 40, 15, 0xc89a5a, 0.42);
  for (let y = 18; y < 32; y += 3) for (let x = 5; x < 43; x += 3) back.px(x, y, 0x8a6434, 0.36);
  for (const [x, y, w, h, c] of [[7, 20, 2, 9, 0xd8dcea], [11, 22, 6, 2, 0xf05d4a], [11, 26, 7, 2, 0x3fa8e0], [20, 19, 2, 11, 0xb0b4c8], [24, 23, 5, 5, 0x3a3848], [31, 20, 2, 8, 0xf8c53a], [35, 20, 2, 8, 0xd8dcea], [39, 24, 4, 4, 0x3a3848]] as const) back.rect(x, y, w, h, c, 0.46);
  for (const y of [2, 7, 12]) back.rect(52, y, 14, 5, 0x24222e, 0.2), back.rect(53, y + 2, 12, 1, 0x4a4858, 0.3), back.rect(57, y + 1, 4, 3, 0x14121c, 0.1);
  back.rect(50, 20, 18, 9, 0xd0402f, 0.42);
  for (const y of [22, 25]) back.rect(51, y, 16, 1, 0x8a2420, 0.36), back.rect(57, y + 1, 4, 1, 0xf4f0f8, 0.5);
  s.guest(3, 3, { hair: 0x3a2a2a, top: 0xe08a2a, hat: 0x3f6fc0 }, 0.42);
  // The bike: long, low, and very red.
  for (const cx of [8, 32]) {
    near.disc(cx, 5.5, 5.6, 0x16131f, 0.06);
    near.disc(cx, 5.5, 3.7, 0x6af0ff, 1.2, 2.6);
    near.disc(cx, 5.5, 1.2, 0xd8dcea, 0.5);
  }
  near.sprite(1, 5, BIKE, { r: [0xe8342f, 0.55], R: [0xff8a70, 0.62], d: [0xa01f26, 0.42], w: [0xfff4e0, 0.6], k: [0x2a2438, 0.2], g: [0x5a5868, 0.32], m: [0xb0b8cc, 0.45], c: [0x8ae8ff, 0.6], l: [0xfff4d0, 2.2], t: [0xff4040, 2] });
  near.rect(48, 0, 11, 7, 0x3f6fc0, 0.4), near.rect(48, 5, 11, 1, 0x2a4a88, 0.36), near.rect(52, 7, 3, 1, 0x2a4a88, 0.36);
  for (let k = 0; k < 3; k++) near.rect(61, k * 3, 8, 3, 0x1c1a26, 0.12), near.rect(61, k * 3 + 1, 8, 1, 0x3a3848, 0.2);
  s.openFront(0x4a4a5e, { head: 15 });
  for (let y = 33; y < 46; y += 2) front.rect(3, y, s.w - 6, 1, 0x8a8ea6), front.rect(3, y + 1, s.w - 6, 1, 0x5c5f76);
  front.rect(3, 32, s.w - 6, 1, 0xf8c53a, 0.1), front.rect(3, 33, s.w - 6, 1, 0x2a2838);
  for (let x = 3; x < s.w - 3; x += 6) front.rect(x, 0, 3, 2, 0xf8c53a), front.rect(x + 3, 0, 3, 2, 0x1c1a26);
}

/** New hands while you wait. */
export function mechanic(s: Shop): void {
  const { front, near, folk, back, rng } = s;
  const teal = 0x3fd8d0;
  s.room(0x3a6470, { low: 9, skirt: 0x24424e, floor: 0x1a2c36, lamps: 0xd0fff8, glow: 0.4 });
  // Arms on a rail, sorted by size.
  back.rect(0, 40, s.w, 2, 0x8a98a8, 0.4);
  for (let k = 0; k < 7; k++) {
    const x = 3 + k * 8;
    const c = [0xd8dcea, 0xe8a03a, 0xd8dcea, 0xf05d6c][k % 4]!;
    back.rect(x + 1, 33, 3, 7, c, 0.46);
    back.rect(x, 31, 5, 2, 0x4a5a6a, 0.36);
    back.rect(x + 1, 25, 3, 6, c, 0.46);
    for (const i of [0, 2, 4]) back.rect(x + i, 22, 1, 3, lighter(c, 0.2), 0.5);
  }
  rack(back, rng, 0, 10, s.w, 1, 11, [0xe8a03a, 0xd8dcea, 0x4a9ab0, 0xf05d6c], 0x1f3a46);
  s.guest(2, 8, { hair: 0xf08a3c, top: 0x2a4a5a }, 0.42);
  folk.rect(31, 20, 7, 2, 0xf8df5b, 0.9);
  // Somebody without a body yet, in the window.
  near.rect(4, 0, 24, 5, 0x5a6a7a, 0.3), near.rect(4, 5, 24, 1, teal, 1.1);
  near.rect(8, 6, 16, 12, 0xe4e8f0, 0.46), near.rect(8, 6, 16, 1, 0x9aa8b8, 0.4), near.rect(22, 7, 2, 11, 0xb0bccc, 0.4);
  near.rect(13, 9, 6, 6, 0x1c2c36, 0.2), near.disc(15.5, 11.5, 2, teal, 1.6);
  near.rect(5, 12, 3, 7, 0xe8a03a, 0.46), near.rect(24, 12, 3, 7, 0xe8a03a, 0.46);
  near.rect(14, 18, 4, 2, 0x5a6a7a, 0.3);
  near.rect(9, 20, 14, 10, 0xe4e8f0, 0.46), near.rect(9, 29, 14, 1, 0xffffff, 0.55), near.rect(21, 20, 2, 9, 0xb0bccc, 0.4);
  near.rect(11, 23, 10, 4, 0x14202a, 0.1);
  near.rect(12, 24, 2, 2, teal, 2), near.rect(18, 24, 2, 2, teal, 2);
  near.rect(15, 30, 1, 4, 0x9aa8b8, 0.4), near.px(15, 34, 0xf05d6c, 2);
  const win = s.storefront({ riser: 5, riserColor: 0xe08a2a });
  for (let x = win.x - 1; x < win.x + win.w; x += 6) front.rect(x, 2, 3, 1, 0x24323c);
}

/** Three floors of beds, one light each. */
export function capsules(s: Shop): void {
  const { front, near, back } = s;
  s.room(0x5a4a86, { low: 0, floor: 0x2a2240, lamps: 0xd8c8ff, glow: 0.4 });
  const lit = [0xffc070, 0x8ad8f0, 0xffc070, 0xf0a0d0, 0x3a2f58, 0xffc070, 0xffc070, 0x3a2f58, 0x8ad8f0];
  for (let row = 0; row < 3; row++) {
    for (let k = 0; k < 3; k++) {
      const [x, y] = [1 + k * 13, 4 + row * 14];
      const c = lit[row * 3 + k]!;
      const on = c !== 0x3a2f58;
      back.rect(x, y, 12, 12, 0xe8e0f4, 0.46);
      back.rect(x + 1, y + 1, 10, 10, c, on ? 0.8 : 0.2);
      for (const [i, j] of [[1, 1], [10, 1], [1, 10], [10, 10]] as const) back.px(x + i, y + j, 0xe8e0f4, 0.46);
      back.rect(x + 2, y + 1, 8, 2, on ? 0xfff8ec : 0x4a3f6a, on ? 0.8 : 0.24);
      if (on) back.rect(x + 7, y + 6, 3, 3, darker(c, 0.35), 0.5);
      back.rect(x, y - 1, 12, 1, 0x9b5de5, 0.9);
    }
  }
  // Somebody's feet, and somebody's cat.
  back.rect(3, 7, 2, 3, 0xf4d0b8, 0.6), back.rect(6, 7, 2, 3, 0xf4d0b8, 0.6);
  cat(back, 14, 35, 'asleep', COATS.ginger, 0.6);
  back.rect(38, 0, 1, s.h, 0x3a2f58, 0.3), back.rect(39, 0, 1, s.h, 0xb8a8d8, 0.4);
  for (let y = 4; y < 40; y += 5) back.rect(39, y, 3, 1, 0xb8a8d8, 0.4);
  s.guest(3, 11, { hair: 0x2a2038, top: 0x9b5de5 }, 0.46);
  near.rect(36, 0, 20, 12, 0x3a2f58, 0.3), near.rect(36, 12, 20, 1, 0xf04fa8, 1.3), near.rect(38, 4, 16, 1, 0x9b5de5, 1);
  pot(near, s.rng, 2, 0, 14, 0xe8e0f4, undefined, 0.36);
  s.storefront({ riser: 3, bars: [15], riserColor: 0x1c1634 });
  front.rect(3, 45, 31, 1, 0xf04fa8, 1.5);
  front.rect(38, 38, 15, 1, 0xf04fa8, 1.5);
}

/** Up the stairs, second door, bring your own voice. */
export function karaoke(s: Shop): void {
  const { front, back } = s;
  s.room(0xa03a9a, { low: 0, floor: 0x3a1a4a, lamps: 0xff9ae0, glow: 0.5 });
  // Steps going up, a light under each.
  for (let k = 0; k < 9; k++) {
    const y = 2 + k * 4;
    const inset = k;
    back.rect(inset, y, s.w - inset * 2, 4, darker(0x7a3a9a, k * 0.05), 0.4);
    back.rect(inset, y + 3, s.w - inset * 2, 1, k % 2 ? 0x42e8e0 : 0xf04fa8, 1.3);
  }
  back.rect(9, 38, 22, 8, 0xffe0f8, 0.9);
  front.rect(0, 0, s.w, s.h, 0x2a1a48);
  for (let y = 0; y < s.h; y += 6) front.rect(0, y, s.w, 1, 0x1c1034);
  s.opening(11, 0, 18, 40, 0x9b5de5);
  front.clear(11, 0, 18, 1);
  front.box(10, -1, 20, 42, 0xf04fa8, 1.6);
  // Prices per hour, and a microphone.
  front.rect(31, 12, 8, 24, 0xf8df5b, 0.5);
  for (let y = 14; y < 34; y += 4) front.rect(32, y, 3, 2, 0x7a2a6a, 0.3), front.rect(36, y, 2, 2, 0xd0402f, 0.4);
  front.sprite(1, 16, ['..##..', '.####.', '.#wwo.', '.####.', '..##..', '..kk..', '..kk..', '..kk..', '..kk..', '...k..', '...kk.', '....k.'], { '#': [0x42e8e0, 1.4], w: [0xffffff, 1.8], o: [0x42e8e0, 1.4], k: [0xf8df5b, 1.2] });
  front.rect(1, 42, s.w - 2, 1, 0x42e8e0, 1.3);
}

/** Eyes, ears, new firmware. */
export function clinic(s: Shop): void {
  const { front, near, back } = s;
  s.room(0x8ad8d0, { low: 12, skirt: 0x4a9aa0, floor: 0x2f5a68, lamps: 0xffffff, glow: 0.5 });
  back.rect(4, 20, 14, 20, 0xf4fffc, 0.6);
  for (const [y, w] of [[36, 6], [32, 8], [28, 10], [25, 10], [22, 10]] as const) for (let x = 0; x < w; x += 3) back.rect(11 - w / 2 + x, y, 2, y > 30 ? 2 : 1, 0x1f3a4a, 0.3);
  back.rect(24, 24, 12, 10, 0x17303c, 0.2), back.rect(25, 25, 10, 8, 0x42e8e0, 0.9), back.disc(29.5, 28.5, 3, 0x17303c, 0.2), back.disc(29.5, 28.5, 1.4, 0xf04fa8, 1.6);
  s.guest(1, 9, { hair: 0xe8e4f0, top: 0xffffff }, 0.52);
  // The chair, and the arm over it.
  near.rect(4, 0, 4, 5, 0x5a7a88, 0.34), near.rect(1, 5, 17, 4, 0xf04fa8, 0.46), near.rect(1, 9, 4, 9, 0xf04fa8, 0.46), near.rect(1, 17, 4, 3, 0xffa0d0, 0.5);
  near.rect(20, 0, 2, 26, 0xc8dce4, 0.46), near.rect(10, 26, 12, 2, 0xc8dce4, 0.46), near.rect(10, 22, 2, 4, 0xc8dce4, 0.46), near.rect(9, 20, 4, 2, 0xfff8e0, 1.6);
  s.storefront({ riser: 5, riserColor: 0x3aa8a0 });
  // Frosted up to the shoulder.
  front.rect(4, 5, 15, 8, 0xb8e8e4, 0.4);
  front.rect(8, 7, 7, 1, 0x3aa8a0, 0.4), front.rect(11, 5, 1, 5, 0x3aa8a0, 0.4);
}
