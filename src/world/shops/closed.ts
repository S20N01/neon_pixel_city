/** What is shut for the night: painted shutters, a front door, a pair of machines in a corner. Pure module. */
import type { Rng } from '../../core/rng';
import { darker, lighter, mixHex } from '../../render/picture';
import { SKULL, solid } from '../../render/stamps';
import { cat, COATS } from './cats';
import { pot, type Shop } from './kit';

/** A rolling shutter in its frame, ready to be painted on. */
function shutter(s: Shop, frame: number, slats: number): void {
  const p = s.front;
  p.rect(0, 0, s.w, s.h, frame);
  p.rect(0, 0, 1, s.h, lighter(frame, 0.15));
  p.rect(s.w - 1, 0, 1, s.h, darker(frame, 0.35));
  p.rect(2, 0, s.w - 4, 43, darker(frame, 0.45));
  p.rect(3, 1, s.w - 6, 41, slats);
  p.rect(2, 43, s.w - 4, 4, lighter(frame, 0.12));
  p.rect(2, 43, s.w - 4, 1, darker(frame, 0.3));
}

/** Slats over whatever is painted: a light line and a dark one every three rows, dirt towards the bottom. */
function slats(s: Shop, rng: Rng): void {
  const p = s.front;
  for (let y = 1; y < 42; y += 3) p.tone(3, y, s.w - 6, 1, 0x05040c, 0.34), p.tone(3, y + 2, s.w - 6, 1, 0xffffff, 0.12);
  p.tone(3, 1, s.w - 6, 4, 0x05040c, 0.25);
  for (let k = 0; k < 14; k++) p.tone(rng.int(3, s.w - 5), rng.int(1, 30), rng.int(1, 3), rng.int(2, 10), 0x05040c, 0.16);
  p.rect(Math.floor(s.w / 2) - 4, 2, 8, 1, 0xd8dcea);
}

/** Two koi and a wave: somebody paid an artist instead of a cleaner. */
export function shutterKoi(s: Shop): void {
  const { front, rng } = s;
  shutter(s, 0x3a3858, 0x2f6a9a);
  for (let y = 1; y < 42; y++) front.rect(3, y, s.w - 6, 1, mixHex(0x1f3f78, 0x4ab0c8, y / 42));
  // Seigaiha: rows of scales for the water.
  for (let row = 0; row < 4; row++) for (let k = -1; k < 8; k++) {
    const cx = 3 + k * 10 + (row % 2 ? 5 : 0);
    for (const [r, c] of [[5.4, 0xe8f4ff], [4, 0x2f6ab0], [2.6, 0xe8f4ff], [1.4, 0x2f6ab0]] as const) {
      for (let y = 0; y <= r; y++) for (let x = -Math.floor(r); x <= r; x++) if (Math.hypot(x, y) <= r && cx + x > 2 && cx + x < s.w - 3) front.px(cx + x, 1 + row * 4 + y, c);
    }
  }
  const koi = (x: number, y: number, c: number, way: 1 | -1): void => {
    for (let i = 0; i < 24; i++) {
      const t = i / 23;
      const half = 4.6 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12)) * (1 - t * 0.55);
      const bend = Math.sin(t * 4) * 2.6;
      for (let j = -Math.round(half); j <= half; j++) {
        const spot = Math.sin(i * 0.7 + j * 0.5) > 0.15;
        front.px(x + way * i, Math.round(y + bend + j), spot ? c : 0xfff4ec);
      }
    }
    for (let k = 0; k < 6; k++) front.rect(x + way * (23 + k), Math.round(y + Math.sin(4) * 2.6 - k * 0.8), 1, Math.round(1 + k * 1.6), lighter(c, 0.35));
    front.px(x + way * 3, y + 2, 0x17121f), front.px(x + way * 3, y + 3, 0x17121f);
    front.rect(x + way * 8, y - 7, 3, 3, lighter(c, 0.35));
  };
  koi(8, 32, 0xf0502f, 1);
  koi(62, 21, 0xf8b03a, -1);
  front.disc(57, 36, 3.6, 0xfff0d0);
  slats(s, rng);
}

/** The cat that owns the street, at work. */
export function shutterCat(s: Shop): void {
  const { front, rng } = s;
  shutter(s, 0x4a3a52, 0xf0a04a);
  for (let y = 1; y < 42; y++) front.rect(3, y, s.w - 6, 1, mixHex(0xf07a5a, 0xf8c860, y / 42));
  front.disc(28, 24, 15.5, 0xfff0c0);
  // A lucky cat with one paw up.
  const fur = 0xfff8f0;
  front.disc(27, 12, 10.6, 0x2a2038), front.disc(27, 12, 9.6, fur);
  front.disc(27, 26, 10.4, 0x2a2038), front.disc(27, 26, 9.4, fur);
  for (const [x, way] of [[18, 1], [36, -1]] as const) for (let k = 0; k < 7; k++) front.rect(Math.min(x, x + way * (6 - k)), 32 + k, 7 - k, 1, k < 2 ? fur : k === 6 ? 0x2a2038 : 0xf07a8a);
  front.rect(39, 20, 7, 16, 0x2a2038), front.rect(40, 20, 5, 15, fur), front.rect(41, 31, 3, 2, 0xf07a8a);
  for (const x of [21, 31]) front.rect(x, 26, 4, 1, 0x2a2038), front.px(x, 25, 0x2a2038), front.px(x + 3, 25, 0x2a2038);
  front.rect(27, 23, 2, 1, 0xf05a6a), front.rect(25, 21, 2, 1, 0x2a2038), front.rect(29, 21, 2, 1, 0x2a2038);
  for (const y of [22, 24]) front.rect(17, y, 4, 1, 0x2a2038), front.rect(35, y, 4, 1, 0x2a2038);
  front.rect(19, 16, 17, 2, 0xd0302f), front.disc(27.5, 14.5, 2.2, 0xf8c53a);
  front.rect(22, 3, 11, 8, 0xf8c53a), front.box(22, 3, 11, 8, 0xb07a1c), front.rect(27, 4, 1, 6, 0x7a4a14), front.rect(24, 7, 7, 1, 0x7a4a14);
  slats(s, rng);
}

/** Tags over tags, and bills nobody reads. */
export function shutterTags(s: Shop): void {
  const { front, rng } = s;
  shutter(s, 0x3c4258, 0x747c94);
  const spray = (rows: readonly string[], x: number, y: number, c: number): void => {
    front.sprite(x + 1, y - 1, rows, solid(darker(c, 0.6)));
    front.sprite(x, y, rows, solid(c));
  };
  // Fat letters, then a skull with a crown.
  spray(['.####.', '##..##', '##....', '.####.', '....##', '##..##', '.####.'], 6, 22, 0xf04fa8);
  spray(['##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '.####.'], 13, 23, 0x42e8e0);
  spray(['#####.', '##..##', '##..##', '#####.', '##.##.', '##..##', '##..##'], 20, 22, 0xf8df5b);
  for (const [x, n, c] of [[8, 6, 0xf04fa8], [16, 9, 0x42e8e0], [23, 5, 0xf8df5b]] as const) front.rect(x, 22 - n, 1, n, c);
  front.sprite(32, 13, SKULL, solid(0x65f090, 0.25));
  front.sprite(35, 30, ['#..#..#..#', '##.#..#.##', '##########'], solid(0xf8df5b));
  // Posters.
  for (const [x, y, w, h, c] of [[5, 4, 9, 12, 0xf4ecd8], [15, 3, 8, 11, 0xf05d6c], [24, 5, 7, 10, 0xf8df5b], [52 - 6, 5, 6, 9, 0xb8f0e0]] as const) {
    front.rect(x, y, w, h, c), front.rect(x + 1, y + h - 5, w - 2, 3, darker(c, 0.55));
    for (let j = 1; j < h - 6; j += 2) front.rect(x + 1, y + j, rng.int(2, w - 2), 1, darker(c, 0.4));
    if (rng.chance(0.6)) front.rect(x + w - 2, y, 2, 2, 0x747c94);
  }
  slats(s, rng);
}

/** Four flats, one light, somebody's bicycle. */
export function houseDoor(s: Shop): void {
  const { front, near, back, rng } = s;
  s.room(0xf0b070, { low: 0, floor: 0x6a4a3a, lamps: 0xfff0c0, glow: 0.46 });
  for (let k = 0; k < 8; k++) back.rect(12 + k * 3, 2 + k * 4, s.w - 12 - k * 3, 4, darker(0xb0683c, k * 0.04), 0.4), back.rect(12 + k * 3, 5 + k * 4, s.w - 12 - k * 3, 1, 0xf0c088, 0.5);
  back.rect(4, 30, 5, 7, 0x6a3a5a, 0.3), back.rect(5, 31, 3, 5, 0xfff0d8, 0.5);
  pot(near, rng, 14, 0, 13, 0x3f6fa8, undefined, 0.3);
  const brick = 0x7a4a56;
  front.rect(0, 0, s.w, s.h, darker(brick, 0.4));
  for (let y = 0, row = 0; y < s.h; y += 3, row++) for (let x = row % 2 ? -4 : 0; x < s.w; x += 8) front.rect(x, y + 1, 7, 2, mixHex(darker(brick, 0.14), lighter(brick, 0.08), rng.next()));
  front.rect(12, 0, 18, 42, 0x2a2038);
  s.opening(14, 1, 14, 36, 0x4a7a72);
  front.rect(13, 0, 1, 38, 0x4a7a72), front.rect(28, 0, 1, 38, 0x3a5f5a), front.rect(20, 1, 1, 36, 0x4a7a72);
  front.rect(14, 1, 14, 9, 0x3f6a62), front.rect(14, 10, 14, 1, 0x5f9a90);
  front.rect(22, 15, 1, 6, 0xf8d878, 0.4);
  front.rect(17, 38, 8, 3, 0xfff0c0, 1.5);
  // Letter boxes and bells.
  for (let k = 0; k < 4; k++) front.rect(31, 14 + k * 5, 8, 4, 0x9aa4b8), front.rect(31, 17 + k * 5, 8, 1, 0xc8d0e0), front.rect(32, 16 + k * 5, 5, 1, 0x2a2c40), front.px(37, 14 + k * 5, 0x2a2c40);
  front.rect(33, 17, 3, 1, 0xfff6e0), front.rect(4, 20, 5, 10, 0xb0b8c8);
  for (let k = 0; k < 3; k++) front.rect(6, 22 + k * 3, 1, 1, k === 1 ? 0xff6a5a : 0xffe0a0, 1.2);
  front.text(3, 34, '12', 0xf4ecd8, 0.1);
  pot(front, rng, 1, 0, 14);
}

/** Hot, cold, and something called soup. The hum never stops. */
export function machines(s: Shop): void {
  const { front, near, rng } = s;
  s.room(0x4a4a6a, { low: 0, floor: 0x2a2a3c, lamps: 0xb0c4f0, glow: 0.3 });
  const vend = (x: number, shell: number, door: number): void => {
    near.rect(x, 1, 16, 36, shell, 0.4);
    near.rect(x + 15, 1, 1, 36, darker(shell, 0.4), 0.34), near.rect(x, 36, 16, 1, lighter(shell, 0.4), 0.46);
    near.rect(x + 1, 16, 12, 18, door, 0.62);
    for (let row = 0; row < 3; row++) {
      near.rect(x + 1, 16 + row * 6, 12, 1, 0x7a88a0, 0.5);
      for (let i = 0; i < 4; i++) {
        const c = rng.pick([0xf05d4a, 0x3f8ae0, 0x65b04a, 0xf8c53a, 0xfff6e0, 0x6a3a24]);
        near.rect(x + 1 + i * 3, 17 + row * 6, 2, 4, c, 0.72), near.px(x + 1 + i * 3, 19 + row * 6, lighter(c, 0.6), 0.8);
      }
    }
    near.rect(x + 1, 34, 12, 1, 0xffffff, 0.9);
    near.rect(x + 13, 22, 1, 5, 0x1c2030, 0.1), near.px(x + 13, 28, 0x65f090, 1.6), near.rect(x + 2, 11, 10, 3, 0xf8df5b, 0.8);
    near.rect(x + 2, 4, 10, 4, 0x1c2030, 0.1), near.rect(x + 2, 8, 10, 1, lighter(shell, 0.3), 0.4);
  };
  vend(3, 0xd0383a, 0xe8f4ff), vend(21, 0x3a70c8, 0xfff4e0);
  s.openFront(0x4e4a66, { head: 9, side: 2, step: 1 });
  const tiles = 0x5e5a78;
  for (let y = 40; y < 47; y += 3) for (let x = 0; x < s.w; x += 6) front.rect(x, y, 5, 2, mixHex(darker(tiles, 0.1), lighter(tiles, 0.1), rng.next()));
}

/** Where the kitchens put their bins, and a cat its feet. */
export function backDoor(s: Shop): void {
  const { front, rng } = s;
  const wall = 0x565d72;
  front.rect(0, 0, s.w, s.h, wall);
  for (let k = 0; k < 160; k++) front.tone(rng.int(0, s.w), rng.int(0, s.h), rng.int(1, 3), 1, rng.chance(0.6) ? 0x1c2030 : 0xa8b0c8, 0.2);
  for (let k = 0; k < 6; k++) front.tone(rng.int(0, s.w), rng.int(18, 26), rng.int(1, 3), 24, 0x1c2030, 0.22);
  front.rect(13, 0, 17, 39, 0x23283a), front.rect(14, 0, 15, 38, 0x3f6a72), front.rect(14, 37, 15, 1, 0x6a9aa0), front.rect(28, 0, 1, 38, 0x2c4c54);
  for (const [y, h] of [[4, 12], [20, 13]] as const) front.box(16, y, 11, h, 0x2f525a);
  front.rect(26, 17, 1, 4, 0xd8dcea), front.rect(17, 24, 9, 5, 0xf8c53a), front.rect(18, 26, 7, 1, 0x3a2a14);
  front.rect(18, 41, 7, 3, 0x2a2c3c), front.rect(19, 40, 5, 2, 0xff5a4a, 2);
  // Meters, and pipes that know where they are going.
  for (const x of [2, 7]) front.rect(x, 18, 4, 8, 0xb0b8c8), front.rect(x, 18, 4, 1, 0x6a7288), front.disc(x + 1.5, 23, 1.2, 0x23283a);
  front.rect(3, 26, 1, 22, 0x8a93a8), front.rect(8, 26, 1, 22, 0x8a93a8), front.rect(34, 0, 3, 48, 0x7a8398), front.rect(34, 0, 1, 48, 0xa8b0c4), front.rect(33, 15, 5, 2, 0x4a5268), front.rect(33, 34, 5, 2, 0x4a5268);
  // Crates.
  for (const [x, y, c] of [[0, 0, 0x3a7ac0], [0, 6, 0xd0a03a]] as const) front.rect(x, y, 12, 6, c), front.rect(x, y + 5, 12, 1, lighter(c, 0.3)), front.rect(x + 2, y + 2, 8, 2, darker(c, 0.5));
  cat(front, 1, 12, 'sitting', COATS.black, 0.02);
}
