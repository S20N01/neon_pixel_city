/**
 * The big paintings on the side walls of the six venues: 13 × 7.6 metres
 * each, as wide as the windows they cover and two storeys high. Texels, 16
 * per metre, from the bottom-left corner. Pure module.
 *
 * Everybody paints with the entrance on the right. A wall where it is on the
 * left gets the same picture the other way around, and the words are written
 * afterwards.
 */
import type { LandmarkId } from '../../config';
import { Rng } from '../../core/rng';
import { kanaDown } from '../../render/kana';
import { darker, lighter, lookByte, mixHex, PLAIN, Picture, textWidth } from '../../render/picture';
import { beside, curve, oval, poly, stroke, type Point } from '../../render/shapes';
import { CRAB, SQUID } from '../../render/stamps';

export const MURAL = { w: 208, h: 122 } as const;
const { w: W, h: H } = MURAL;

/** Where something `w` wide starts that would start at `x` on a wall with its entrance on the right. */
type Side = (x: number, w: number) => number;

interface Mural {
  paint(p: Picture, rng: Rng): void;
  words?(p: Picture, at: Side): void;
}

/** Colour at `t` (0..1) of a row of colours, in steps. */
const ramp = (colors: readonly number[], t: number): number => colors[Math.min(colors.length - 1, Math.max(0, Math.floor(t * colors.length)))]!;

/** Letters with a hard shadow, the way they are sprayed. */
function sprayed(p: Picture, x: number, y: number, text: string, color: number, shadow: number, scale: number): void {
  for (const [dx, dy] of [[1, -1], [2, -2]] as const) p.text(x + dx, y + dy, text, shadow, 0, scale);
  p.text(x, y, text, color, 0, scale);
}

/** An arrow that points along `way`, its tip at (x, y). */
function arrow(p: Picture, x: number, y: number, way: 1 | -1, long: number, color: number): void {
  p.rect(way > 0 ? x - long : x + 6, y - 2, long - 6, 5, color);
  poly(p, [[x, y + 0.5], [x - way * 11, y + 10], [x - way * 11, y - 9]], color);
}

// ── Arcade ──────────────────────────────────────────────────────

/** `h` hood, `r` hair, `s` skin, `e` eye, `w` yoke, `j` jacket, `b` parcel, `d` its face, `c` its smile, `p` trousers, `o` shoes. */
const COURIER = [
  '.....hhhhh......',
  '....hhhhhhh.....',
  '...rrrhhhhhh....',
  '...sssrhhhhh....',
  '...esssrhhhh....',
  '...sssssrhhh....',
  '...ssssrhhh.....',
  '....sssrhh......',
  '...wwwwwwwbbbbb.',
  '..jjjjjjjjbbbbbb',
  'ssjjjjjjjjbdcdcb',
  'ssjjjjjjjjbdcdcb',
  '..jjjjjjjjbddddb',
  '....jjjjjjbcdddb',
  '....jjjjjjbdccdb',
  '....jjjjjjbbbbbb',
  '....pppppp......',
  '...pppppppp.....',
  '...ppp..pppp....',
  '..ppp.....ppp...',
  '.ooo.......ooo..',
  'oooo......oooo..',
];
const OUTFIT: Readonly<Record<string, number>> = {
  h: 0xac78ff, r: 0x35235c, s: 0xffb890, e: 0x1f1240, w: 0xf1eaff, j: 0x944fe0, b: 0xffb31f, d: 0x1c1440, c: 0x5ff0e8, p: 0x3f4688, o: 0xf6f2ff,
};

/** The night the invaders came, laid in tiles 12 centimetres wide. One umbrella was enough. */
const arcade: Mural = {
  paint(p, rng) {
    const [w, h] = [W / 2, H / 2];
    const g = new Picture(w, h);
    for (let y = 0; y < h; y++) g.rect(0, y, w, 1, ramp([0xd8489a, 0xb83a9a, 0x8a2c8a, 0x642488, 0x471d7c, 0x32176a, 0x241256], (y - 8) / (h - 8) + ((y % 3) - 1) * 0.02));
    for (let k = 0; k < 60; k++) g.px(rng.int(0, w), rng.int(26, h), rng.pick([0xffffff, 0x9a8af0, 0x42e8e0]));
    const enlarge = (rows: readonly string[], x: number, y: number, k: number, colors: Readonly<Record<string, number>>): void =>
      rows.forEach((row, j) => [...row].forEach((c, i) => colors[c] !== undefined && g.rect(x + i * k, y + (rows.length - 1 - j) * k, k, k, colors[c])));
    // Rooftops. The one on the right is taken.
    for (let x = 0; x < w; ) {
      const wide = rng.int(6, 11);
      const tall = rng.int(8, 17);
      g.rect(x, 0, wide, tall, x % 2 ? 0x2a1854 : 0x32206a);
      for (let j = 2; j < tall - 1; j += 3) for (let i = 1; i < wide - 1; i += 2) if (rng.chance(0.45)) g.px(x + i, j, rng.pick([0xffc870, 0x6ae0f0, 0xff8ac8]));
      x += wide;
    }
    const roof = 20;
    g.rect(62, 0, 36, roof, 0x1a0e3c), g.rect(61, roof - 2, 38, 2, 0x5a3a9a);
    for (let y = 3; y < roof - 4; y += 4) for (let x = 65; x < 96; x += 4) if (rng.chance(0.6)) g.rect(x, y, 2, 2, rng.pick([0xffc870, 0x6ae0f0, 0xff8ac8]));

    for (const [x, y, c] of [[47, 47, 0x65f0a0], [70, 46, 0x65f0a0], [82, 46, 0x65f0a0], [94, 46, 0x65f0a0], [92, 34, 0xf8df5b]] as const) enlarge(SQUID, x, y, 1, { '#': c });
    enlarge(CRAB, 5, 25, 3, { '#': 0xff4fa0 });
    for (const x of [14, 26]) g.rect(x, 37, 3, 3, 0xfff4a0);
    // It means business.
    const beam = 36;
    for (const [half, c] of [[4, 0xff9ad0], [3, 0xffe45b], [1, 0xffffff]] as const) g.rect(39, beam - half, 18, half * 2 + 1, c);
    for (let k = 0; k < 6; k++) g.rect(40 + k * 3, beam - (k % 2), 2, 1, 0xffe45b);
    // The umbrella from the side: a shield. What hits it runs off along its rim.
    for (let k = 0; k <= 12; k++) {
      const half = Math.round(14 * Math.sqrt(1 - (k / 12.6) ** 2));
      const x = 65 - k;
      g.rect(x, beam - half, 1, half * 2 + 1, k > 9 ? 0xc8fffa : 0x1fc8d0);
      for (const [from, to, c] of [[0.36, 0.7, 0x5ae8e8], [-0.8, -0.36, 0x128a9c]] as const) g.rect(x, beam + Math.round(half * from), 1, Math.max(1, Math.round(half * (to - from))), c);
    }
    for (const s of [-1, 1]) {
      for (let k = 0; k < 15; k++) {
        const x = Math.round(53 + 15 * (k / 15) ** 2.2);
        const y = beam + s * Math.round(4 + k * 1.1);
        g.rect(x - 1, y, 2, 1, k % 2 ? 0xffe45b : 0xffffff);
        if (k % 3 === 1) g.rect(x - 5 - (k % 5), y + s * 2, 2, 1, k % 2 ? 0xff9ad0 : 0xffe45b);
      }
    }
    g.rect(66, beam, 11, 1, 0xf0f0ff);
    enlarge(COURIER, 76, roof, 1, OUTFIT);
    g.rect(75, beam - 1, 2, 3, 0xffb890), g.rect(77, beam - 4, 4, 4, 0x944fe0);

    // Every tile is lit from above and has a joint around it.
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4;
        const c = (g.data[o]! << 16) | (g.data[o + 1]! << 8) | g.data[o + 2]!;
        const own = mixHex(darker(c, 0.1), lighter(c, 0.1), rng.next());
        p.rect(x * 2, y * 2, 2, 2, own);
        p.px(x * 2, y * 2 + 1, lighter(own, 0.16)), p.px(x * 2 + 1, y * 2, darker(own, 0.3));
      }
    }
  },
  words(p, at) {
    sprayed(p, at(8, textWidth('1UP 09800', 2)), 108, '1UP 09800', 0xffffff, 0x1a0c3a, 2);
    sprayed(p, at(150, textWidth('STAGE 7', 2)), 108, 'STAGE 7', 0xf8df5b, 0x1a0c3a, 2);
  },
};

// ── Noodle bar ──────────────────────────────────────────────────

/** After a famous print. The wave is noodles, the sea is broth, and the boat is a bowl. */
const noodle: Mural = {
  paint(p, rng) {
    const [LINE, GOLD, PALE, DEEP] = [0x5a1c18, 0xf8c040, 0xffe69a, 0xd88a24];
    for (let y = 0; y < H; y++) p.rect(0, y, W, 1, mixHex(0xe88a50, 0xf8e0b0, Math.min(1, y / 70)));
    for (let k = 0; k < 90; k++) p.tone(rng.int(-20, W), rng.int(30, H), rng.int(14, 50), 1, 0xb86a40, 0.12);
    p.disc(146, 84, 25, 0xd8352a);
    // The mountain has seaweed around it.
    const peak: Point[] = curve([[150, 22], [164, 46], [174, 62], [182, 64], [190, 60], [200, 44], [216, 20]], 8);
    poly(p, [...peak, [216, 0], [150, 0]], 0xfffaf0);
    poly(p, [[186, 63], [190, 60], [200, 44], [216, 20], [216, 0], [196, 0]], 0xd8dcf0);
    p.rect(176, 20, 24, 21, 0x1f3f38), p.rect(176, 40, 24, 1, 0x3a6a58);

    const sea = (y: number, high: number, long: number, late: number, color: number, foam: number): void => {
      for (let x = 0; x < W; x++) {
        const top = Math.round(y + Math.sin(x / long + late) * high + Math.sin(x / long / 2.3 + late * 2) * high * 0.6);
        p.rect(x, 0, 1, top, color), p.rect(x, top - 2, 1, 2, foam);
      }
    };
    sea(26, 3, 15, 0.4, 0xd8622a, 0xffc070);
    bowlBoat(p, 146, 21);
    sea(15, 3, 12, 2.2, 0xb8431f, 0xf8a050);

    // Strands side by side along one path that climbs, tips over and curls in.
    const wave = curve([[-14, -6], [2, 26], [18, 58], [40, 86], [70, 99], [98, 94], [115, 77], [113, 60], [99, 53], [88, 61], [92, 72]], 16);
    const wide = (t: number): number => 5 + 24 * (1 - t) ** 1.2;
    stroke(p, wave, t => wide(t) + 3, LINE);
    const strands = 13;
    for (let k = 0; k < strands; k++) {
      const off = (k / (strands - 1)) * 2 - 1;
      stroke(p, beside(wave, t => off * wide(t)), t => 0.9 + 1.4 * (1 - t), [GOLD, PALE, GOLD, DEEP][k % 4]!);
    }
    // Loose ends where the foam would be.
    for (const [x, y, r, s] of [[60, 107, 7, 1], [80, 108, 6, 1], [100, 104, 7, 1], [115, 94, 6, 1], [123, 80, 6, 1], [124, 64, 5, 1], [42, 101, 6, 1]] as const) {
      const hook: Point[] = Array.from({ length: 22 }, (_, k) => {
        const a = 2.6 - (k / 21) * 5.4 * s;
        const far = r * (1 - (k / 21) * 0.62);
        return [x + Math.cos(a) * far, y + Math.sin(a) * far];
      });
      stroke(p, hook, 2.6, LINE), stroke(p, hook, 1.3, PALE);
    }
    for (let k = 0; k < 16; k++) p.disc(rng.int(70, 140), rng.int(44, 112), rng.pick([1, 1, 1.6]), PALE);
    // Afloat in front: fish cake, half an egg, spring onions.
    p.disc(104, 18, 10, LINE), p.disc(104, 18, 8.6, 0xfff8f4);
    stroke(p, Array.from({ length: 30 }, (_, k): Point => [104 + Math.cos(k * 0.36) * k * 0.2, 18 + Math.sin(k * 0.36) * k * 0.2]), 0.9, 0xf0649a);
    oval(p, 70, 13, 11, 8, LINE), oval(p, 70, 13, 9.5, 6.6, 0xfff8ec), oval(p, 71, 13, 5, 4, 0xff9a2a), oval(p, 72, 14, 2, 1.4, 0xffd070);
    for (const [x, y] of [[128, 10], [138, 16], [50, 8], [196, 11], [88, 7], [34, 14]] as const) p.disc(x, y, 3.6, 0x3a7a34), p.disc(x, y, 1.7, 0xc8e88a);
    for (let k = 0; k < 14; k++) p.disc(rng.int(4, W - 4), rng.int(2, 12), 1.6, 0xf0843a, 0, 0.8);
  },
  words(p, at) {
    // The artist's seal.
    const x = at(12, 19);
    p.rect(x, 52, 19, 62, 0xc82a20), p.box(x + 1, 53, 17, 60, 0xffe8c8);
    kanaDown(p, x + 3, 110, 'ラーメン', 0xfff0d8, 0, 2, 0);
  },
};

/** A red bowl with a captain, its keel at (x, y). */
function bowlBoat(p: Picture, x: number, y: number): void {
  const [LINE, RED] = [0x4a1418, 0xd8281f];
  // Chopsticks do for oars.
  for (const [dx, dy] of [[34, -9], [38, -4]] as const) stroke(p, [[x + 6, y + 27], [x + dx, y + 14 + dy]], 1.5, LINE), stroke(p, [[x + 6, y + 27], [x + dx, y + 14 + dy]], 0.6, 0xe8b070);
  catFace(p, x, y + 32, 11, { fur: 0xfff4e8, line: LINE, patch: 0xe08a3c });
  // A headband means business.
  p.rect(x - 9, y + 37, 19, 3, 0xffffff), p.rect(x - 2, y + 37, 5, 3, 0xd8281f);
  for (let j = 0; j < 20; j++) {
    const half = Math.round(8 + 16 * Math.sqrt(j / 19));
    p.rect(x - half - 1, y + j, half * 2 + 2, 1, LINE), p.rect(x - half + 1, y + j, half * 2 - 2, 1, j > 13 ? lighter(RED, 0.1) : RED);
  }
  p.rect(x - 27, y + 19, 54, 4, LINE), p.rect(x - 26, y + 20, 52, 2, 0xffe8c0);
  for (let k = -2; k <= 2; k++) p.box(x + k * 8 - 3, y + 12, 6, 5, 0xffd070), p.px(x + k * 8 - 1, y + 14, 0xffd070);
}

interface Face {
  fur: number;
  line: number;
  /** Colour of one ear and the cheek under it. */
  patch?: number;
  asleep?: boolean;
}

/** A cat's head around (x, y), `r` texels to each side. */
function catFace(p: Picture, x: number, y: number, r: number, { fur, line, patch = fur, asleep = false }: Face): void {
  for (const s of [-1, 1] as const) {
    const ear = (k: number, color: number): void => poly(p, [[x + s * r * 0.98 * k + s * (1 - k) * 0.4 * r, y + r * 0.2], [x + s * r * 0.86, y + r * (0.5 + 0.72 * k)], [x + s * r * 0.12 + s * (1 - k) * r * 0.3, y + r * 0.62]], color);
    ear(1.14, line), ear(0.92, s > 0 ? patch : fur), ear(0.5, 0xf08a9a);
  }
  oval(p, x, y, r + 1.4, r * 0.82 + 1.4, line), oval(p, x, y, r, r * 0.82, fur);
  if (patch !== fur) for (let j = 0; j < r; j++) for (let i = 0; i < r; i++) if (i * i + (j / 0.82) ** 2 < r * r && i + j > r * 0.62) p.px(Math.floor(x + i), Math.floor(y + j), patch);
  for (const s of [-1, 1]) {
    const ex = Math.round(x + s * r * 0.42);
    if (asleep) for (let i = -2; i <= 2; i++) p.px(ex + i, Math.round(y - 1 + (Math.abs(i) === 2 ? 1 : 0)), line);
    else p.rect(ex - 1, Math.round(y - 1), 3, Math.max(3, Math.round(r * 0.3)), line), p.px(ex, Math.round(y + r * 0.3 - 2), 0xffffff);
    for (const k of [0, 1]) p.rect(s > 0 ? Math.round(x + r * 0.72) : Math.round(x - r * 0.72 - r * 0.5), Math.round(y - r * 0.3 - k * r * 0.22), Math.round(r * 0.5), 1, line);
  }
  p.rect(Math.round(x - 1), Math.round(y - r * 0.24), 3, 2, 0xf0708a);
  for (const s of [-1, 1]) p.px(Math.round(x + s), Math.round(y - r * 0.24) - 1, line), p.px(Math.round(x + s * 2), Math.round(y - r * 0.24) - 2, line), p.px(Math.round(x + s * 3), Math.round(y - r * 0.24) - 1, line);
}

// ── Club ────────────────────────────────────────────────────────

/** The resident. */
const club: Mural = {
  paint(p, rng) {
    const [cx, cy] = [104, 58];
    const hue = [0x1f9ac8, 0x2f6ad0, 0x5a4ad8, 0x8a3ad0, 0xc83ac0, 0xf04f98];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const a = Math.atan2(y - cy, x - cx) / (Math.PI * 2) + 0.5;
        const d = Math.hypot(x - cx, y - cy);
        const c = ramp(hue, x / W + ((x + y) % 2) * 0.03);
        p.px(x, y, Math.floor(a * 28) % 2 ? mixHex(0x120a34, c, 0.72 - d * 0.0024) : mixHex(0x120a34, c, 0.22));
      }
    }
    // Sound, in rings of dots.
    for (const [r, size, c] of [[62, 1.6, 0x9af4f0], [73, 2.1, 0xf8df5b], [86, 2.6, 0xff8ad0], [101, 3, 0x9af4f0]] as const) {
      const n = Math.round(r / 2.1);
      for (let k = 0; k < n; k++) p.disc(Math.round(cx + Math.cos((k / n) * Math.PI * 2) * r), Math.round(cy + Math.sin((k / n) * Math.PI * 2) * r), size, c);
    }
    // Levels on both sides.
    for (let k = 0; k < 9; k++) {
      for (const s of [-1, 1]) {
        const tall = rng.int(4, 9) + (8 - k);
        for (let j = 0; j < tall; j++) p.rect(s < 0 ? 4 + k * 7 : W - 9 - k * 7, 3 + j * 4, 5, 3, ramp([0x42e8e0, 0x42e8e0, 0x7a8aff, 0xc86af0, 0xff5ab0], j / 17));
      }
    }
    const [LINE, FUR] = [0x0c0824, 0x2c2460];
    // Shoulders in a tracksuit.
    poly(p, curve([[52, -6], [58, 14], [76, 25], [104, 28], [132, 25], [150, 14], [156, -6]], 8), LINE);
    poly(p, curve([[56, -6], [62, 12], [78, 22], [104, 25], [130, 22], [146, 12], [152, -6]], 8), 0xf04f98);
    poly(p, [[96, 25], [112, 25], [108, 0], [100, 0]], 0xfff4ff), p.rect(103, 0, 2, 25, 0x8a8ab0);
    for (const s of [-1, 1]) stroke(p, curve([[104 + s * 30, 22], [104 + s * 40, 8], [104 + s * 44, -4]], 6), 1.6, 0xfff4ff);
    // The head fills the wall.
    for (const s of [-1, 1]) {
      poly(p, [[cx + s * 45, 78], [cx + s * 37, 124], [cx + s * 7, 90]], LINE), poly(p, [[cx + s * 42, 80], [cx + s * 35, 119], [cx + s * 11, 90]], 0x3c3080), poly(p, [[cx + s * 37, 90], [cx + s * 33, 113], [cx + s * 19, 98]], 0xf07ab8);
    }
    oval(p, cx, cy + 2, 47, 38, LINE), oval(p, cx, cy + 2, 44, 35, FUR);
    for (const [y, half] of [[91, 3], [87, 6], [83, 9]] as const) p.rect(cx - half, y, half * 2, 2, 0x4a3c94);
    // Headphones.
    const band = Array.from({ length: 40 }, (_, k): Point => [cx + Math.cos((k / 39) * Math.PI) * 49, cy + 8 + Math.sin((k / 39) * Math.PI) * 40]);
    stroke(p, band, 4.6, LINE), stroke(p, band, 2.6, 0xfff4ff);
    for (const s of [-1, 1]) {
      oval(p, cx + s * 49, cy, 13, 20, LINE), oval(p, cx + s * 49, cy, 10.5, 17.5, 0xff5aa8), oval(p, cx + s * 50, cy, 6.5, 12, 0xffb0dc), oval(p, cx + s * 50, cy, 3, 6, 0x42e8e0);
    }
    // Sunglasses with tonight's sun going down in both of them.
    const dusk = [0x7a2ad0, 0xd83ab0, 0xff5a7a, 0xff9a4a, 0xffd84a, 0xfff6b0];
    for (const s of [-1, 1]) {
      const x = cx + s * 20;
      const lens = (k: number): Point[] => [[x - 16 * k, 71 * k + 62 * (1 - k)], [x + 16 * k, 71 * k + 62 * (1 - k)], [x + (s > 0 ? 14 : 11) * k, 62 - 11 * k], [x - (s > 0 ? 11 : 14) * k, 62 - 11 * k]];
      poly(p, lens(1.16), LINE);
      for (let y = 50; y < 73; y++) for (let i = -16; i <= 16; i++) if (inside(lens(1), x + i + 0.5, y + 0.5)) p.px(x + i, y, (y - 51) % 5 === 0 && y < 64 ? LINE : ramp(dusk, (y - 50) / 22), 0.42);
      for (const k of [0, 1, 4]) stroke(p, [[x - 9 + k, 69], [x - 15 + k, 60]], 0.5, 0xffffff);
    }
    p.rect(cx - 6, 68, 12, 4, LINE);
    poly(p, [[cx - 5, 47], [cx + 5, 47], [cx, 41]], 0xff8ab0);
    for (const s of [-1, 1]) stroke(p, curve([[cx, 41], [cx + s * 4, 36], [cx + s * 10, 37], [cx + s * 13, 41]], 6), 1, 0xe8d8ff);
    for (const s of [-1, 1]) for (const k of [-1, 0, 1]) stroke(p, [[cx + s * 20, 42 - k * 3], [cx + s * 37, 40 - k * 7]], 0.5, 0xe8d8ff);
    poly(p, [[cx - 3, 36], [cx + 3, 36], [cx, 32]], 0xfff4ff);
  },
};

/** Is the point inside the polygon? */
function inside(points: readonly Point[], x: number, y: number): boolean {
  let is = false;
  points.forEach(([x0, y0], i) => {
    const [x1, y1] = points[(i + 1) % points.length]!;
    if (y0 <= y !== y1 <= y && x < x0 + ((y - y0) / (y1 - y0)) * (x1 - x0)) is = !is;
  });
  return is;
}

// ── 24/7 Mart ───────────────────────────────────────────────────

const PRINT = 0x4a1c1c;

/** Eyes, a mouth and red cheeks: enough to sell anything. */
function smile(p: Picture, x: number, y: number, s = 1): void {
  for (const k of [-1, 1]) {
    p.rect(x + k * 7 * s - 1, y, 3 * s, 5 * s, PRINT), p.rect(x + k * 7 * s - 1, y + 3 * s, 1, 1, 0xffffff);
    oval(p, x + k * 11 * s + 0.5, y - 2 * s, 2.6 * s, 1.7 * s, 0xff8a7a);
  }
  poly(p, [[x - 3 * s, y - 1], [x + 4 * s, y - 1], [x + 0.5 * s, y - 5 * s]], PRINT), p.rect(x, y - 4 * s + 1, 1, 1, 0xff6a5a);
}

/** An arm or a leg with a glove or a boot at the end. */
function limb(p: Picture, path: readonly Point[], end: number): void {
  const bent = curve(path, 8);
  stroke(p, bent, 1.4, PRINT);
  const [x, y] = path.at(-1)!;
  p.disc(x, y, 4.6, PRINT), p.disc(x, y, 3.2, end);
}

/** The whole team, on its way to work. */
const shop: Mural = {
  paint(p) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) p.px(x, y, (x + y * 0.6) % 34 < 17 ? 0xf8bc2c : 0xffd050);
    for (let y = 40; y < H; y += 6) for (let x = (y / 6) % 2 ? 0 : 3; x < W; x += 6) p.disc(x, y, 0.4 + (y - 40) / 52, 0xfff0a8);
    p.rect(0, 0, W, 13, 0xd8301f), p.rect(0, 13, W, 3, 0xfff8e8), p.rect(0, 16, W, 3, 0x0f8a7a);

    // Milk carries the flag.
    limb(p, [[40, 42], [34, 30], [28, 22]], 0x2f7ad0), limb(p, [[54, 42], [60, 30], [56, 22]], 0x2f7ad0);
    limb(p, [[34, 62], [24, 72], [20, 86]], 0xffffff), limb(p, [[60, 60], [70, 54], [76, 60]], 0xffffff);
    poly(p, [[31, 37], [63, 37], [63, 76], [56, 90], [38, 90], [31, 76]], PRINT);
    poly(p, [[33, 39], [61, 39], [61, 75], [33, 75]], 0xf8fcff), poly(p, [[33, 77], [61, 77], [55, 87], [39, 87]], 0xc8dcf0);
    p.rect(39, 88, 17, 6, PRINT), p.rect(41, 89, 13, 3, 0xf8fcff);
    poly(p, [[33, 39], [61, 39], [61, 48], [54, 44], [47, 49], [40, 44], [33, 48]], 0x2f7ad0);
    smile(p, 46, 60);

    // Rice, in charge of morale.
    limb(p, [[90, 46], [86, 32], [78, 24]], 0xe8483e), limb(p, [[114, 46], [122, 34], [120, 22]], 0xe8483e);
    limb(p, [[80, 64], [70, 76], [74, 90]], 0xffffff), limb(p, [[126, 64], [136, 76], [134, 92]], 0xffffff);
    const rice = (k: number): Point[] => curve([[102, 60 + 48 * k], [112, 60 + 38 * k], [102 + 30 * k, 60 - 6 * k], [102 + 25 * k, 60 - 21 * k], [102, 60 - 23 * k], [102 - 25 * k, 60 - 21 * k], [102 - 30 * k, 60 - 6 * k], [92, 60 + 38 * k]], 8, true);
    poly(p, rice(1.07), PRINT), poly(p, rice(1), 0xfffcf6);
    for (const [x, y] of [[92, 86], [110, 82], [98, 95], [120, 58], [84, 56], [104, 90]] as const) p.rect(x, y, 3, 1, 0xe0d8d0);
    p.rect(88, 38, 28, 19, 0x1f3a30), p.rect(88, 55, 28, 1, 0x3f6a58);
    smile(p, 102, 68);

    // Pudding wobbles along behind the boss.
    limb(p, [[156, 42], [154, 30], [146, 22]], 0x0f8a7a), limb(p, [[172, 42], [180, 32], [178, 22]], 0x0f8a7a);
    limb(p, [[144, 54], [136, 48], [132, 54]], 0xffffff), limb(p, [[184, 54], [194, 64], [196, 78]], 0xffffff);
    poly(p, [[143, 37], [185, 37], [178, 80], [150, 80]], PRINT), poly(p, [[146, 40], [182, 40], [176, 77], [152, 77]], 0xffdc6a);
    poly(p, [[149, 62], [179, 62], [176, 77], [152, 77]], 0x9a4a1c);
    for (const [x, d] of [[151, 6], [158, 3], [165, 8], [172, 4], [177, 6]] as const) p.rect(x - 2, 62 - d, 5, d + 1, 0x9a4a1c), p.disc(x, 62 - d, 2.4, 0x9a4a1c);
    p.rect(154, 73, 12, 2, 0xd88a50);
    oval(p, 164, 81, 7, 4.4, PRINT), p.disc(164, 88, 6, PRINT), oval(p, 164, 81, 5.4, 3, 0xfffcf6), p.disc(164, 88, 4.4, 0xe8302a), p.disc(162, 90, 1.2, 0xffb0a0);
    smile(p, 164, 52);
  },
  words(p, at) {
    const way = at(0, 0) === 0 ? 1 : -1;
    const w = textWidth('24/7', 3);
    const tip = at(202, 0);
    // Where neither the lockers nor the bicycles hide it.
    p.text(at(108, textWidth('COME IN!', 2)), 2, 'COME IN!', 0xfff8e8, 0, 2);
    // The flag that Milk carries.
    const fx = at(6, w + 10);
    p.rect(at(19, 2), 86, 2, 34, PRINT);
    p.rect(fx, 96, w + 10, 23, PRINT), p.rect(fx + 1, 97, w + 8, 21, 0xd8301f), p.text(fx + 5, 100, '24/7', 0xfff8e8, 0, 3);
    arrow(p, tip, 106, way, 46, PRINT), arrow(p, tip - way * 2, 107, way, 42, 0xd8301f);
  },
};

// ── Apartment ───────────────────────────────────────────────────

/** Who owns the moon, and has for years. */
const apartment: Mural = {
  paint(p, rng) {
    const sky = [0x6a2f8a, 0x552a88, 0x43267e, 0x332272, 0x271d64, 0x1e1856, 0x181448];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) p.px(x, y, ramp(sky, y / H + (((x + y * 2) % 4) - 1.5) * 0.012));
    for (let k = 0; k < 70; k++) p.px(rng.int(0, W), rng.int(30, H), rng.pick([0xffffff, 0xc8b0ff, 0xffe8b0]));
    for (const [x, y, r] of [[24, 98, 5], [178, 104, 6], [194, 70, 4], [44, 70, 3], [160, 60, 3], [12, 56, 3], [70, 112, 3]] as const) {
      p.rect(x - r, y, r * 2 + 1, 1, 0xfff4d0), p.rect(x, y - r, 1, r * 2 + 1, 0xfff4d0), p.rect(x - 1, y - 1, 3, 3, 0xffffff);
    }
    // The moon, and the night that takes a bite out of it.
    const [mx, my] = [100, 68];
    for (const [r, k] of [[56, 0.1], [51, 0.16]] as const) for (let y = my - r; y <= my + r; y++) for (let x = mx - r; x <= mx + r; x++) if (Math.hypot(x - mx, y - my) < r) p.tone(x, y, 1, 1, 0xffd890, k);
    const bite: Point = [118, 84];
    for (let y = my - 46; y <= my + 46; y++) {
      for (let x = mx - 46; x <= mx + 46; x++) {
        const d = Math.hypot(x - mx, y - my);
        const b = Math.hypot(x - bite[0], y - bite[1]);
        if (d > 46 || b < 40) continue;
        p.px(x, y, d > 44.4 ? 0xc8883a : b < 42 ? 0xfffae0 : ramp([0xe8b058, 0xf8cc70, 0xffe08a, 0xffeca8], (x - mx + 60 + (y - my) * 0.5 + ((x + y) % 2) * 3) / 92));
      }
    }
    for (const [x, y, r] of [[66, 66, 5], [74, 44, 4], [60, 84, 3], [92, 30, 3.4], [116, 26, 2.4], [80, 56, 2]] as const) p.disc(x, y, r, 0xe0a650), p.disc(x + 1, y + 1, r - 1, 0xeebc64);

    // Curled up where it is softest.
    const [LINE, FUR, STRIPE] = [0x3a1a2c, 0xf08a34, 0xc85a1c];
    const tail = curve([[128, 44], [142, 38], [148, 24], [140, 12], [148, 6]], 10);
    stroke(p, tail, 5, LINE), stroke(p, tail, 3.4, FUR);
    for (const k of [12, 20, 28, 36]) p.disc(tail[k]![0], tail[k]![1], 3.2, STRIPE);
    oval(p, 108, 50, 32, 17, LINE, 0, 0.08), oval(p, 108, 50, 30, 15, FUR, 0, 0.08);
    for (const x of [106, 114, 122, 129]) stroke(p, curve([[x - 1, 65 - (x - 106) * 0.12], [x + 3, 58], [x + 1, 52]], 5), 1.4, STRIPE);
    oval(p, 104, 40, 20, 5, 0xffd8a8, 0, 0.05);
    oval(p, 84, 38, 9, 4.6, LINE), oval(p, 84, 38, 7.4, 3.2, 0xfff0dc);
    catFace(p, 82, 50, 15, { fur: FUR, line: LINE, asleep: true });
    for (const x of [77, 81, 85]) p.rect(x, 58, 2, 4, STRIPE);
    oval(p, 82, 44, 6, 3.4, 0xfff0dc), p.rect(81, 46, 3, 2, 0xe0607a), p.px(81, 44, LINE), p.px(83, 44, LINE), p.px(80, 43, LINE), p.px(84, 43, LINE), p.px(82, 45, LINE);
    // Clouds, the way they are drawn on screens and kimonos.
    const cloud = (x: number, y: number, k: number, color: number): void => {
      for (const [dx, dy, w] of [[0, 0, 62], [10, 8, 44], [-12, -8, 50]] as const) {
        const [cx, cy, half] = [x + dx * k, y + dy * k, (w * k) / 2];
        for (const [r, c] of [[5.4, 0xf0d8ff], [4, color]] as const) stroke(p, [[cx - half, cy], [cx + half, cy]], r * k, c);
      }
    };
    cloud(30, 34, 0.9, 0x7a4ab0), cloud(182, 38, 0.8, 0x8a4fb8);
    // Home.
    for (const [shade, low, high] of [[0x2a1a54, 14, 24], [0x170f38, 6, 15]] as const) {
      for (let x = 0; x < W; ) {
        const [w, h] = [rng.int(12, 26), rng.int(low, high)];
        p.rect(x, 0, w, h, shade), p.rect(x, h, w, 1, lighter(shade, 0.25));
        if (rng.chance(0.4)) poly(p, [[x - 1, h], [x + w + 1, h], [x + w / 2, h + 7]], lighter(shade, 0.12));
        for (let j = 3; j < h - 4; j += 6) for (let i = 3; i < w - 3; i += 5) if (rng.chance(0.5)) p.rect(x + i, j, 2, 3, rng.pick([0xffc870, 0xffc870, 0xff9a6a, 0x9ad8ff]));
        x += w;
      }
    }
  },
  words(p, at) {
    for (const [x, y, k] of [[100, 70, 2], [109, 80, 3], [122, 94, 3]] as const) sprayed(p, at(x, 3 * k), y, 'Z', 0xffffff, 0x3a2470, k);
  },
};

// ── Null Space ──────────────────────────────────────────────────

/** A stencil that appeared overnight. Part of it is still loading. */
const hacker: Mural = {
  paint(p, rng) {
    for (let y = 0; y < H; y++) p.rect(0, y, W, 1, ramp([0x10281f, 0x0d231c, 0x0a1d19, 0x081816], y / H));
    // What the wall says when nobody reads it.
    for (let x = 2; x < W; x += 6) {
      const head = rng.int(0, H);
      for (let y = H - 8, k = 0; y > 0; y -= 7, k++) {
        const far = (((head - y) % H) + H) % H;
        if (rng.chance(0.82)) p.text(x, y, rng.pick([...'0110100174A7EF']), far < 7 ? 0xa8ffd0 : mixHex(0x123a2a, 0x2fae70, Math.max(0, 1 - far / 70)));
      }
    }
    const [WHITE, SHADE, DARK] = [0xf2fff6, 0x8ac8a8, 0x0c241c];
    const r = new Picture(W, H);
    const both = (draw: (grow: number, color: number) => void): void => (draw(2, DARK), draw(0, WHITE));
    both((g, c) => {
      // Ears up: it has heard you.
      oval(r, 92, 92, 9 + g, 28 + g, c, 0, 0.5), oval(r, 113, 95, 9 + g, 27 + g, c, 0, 0.14);
      // Chest, shoulder and back.
      poly(r, curve([[54 - g, -8], [58 - g, 18 + g], [76, 40 + g], [98, 52], [124 + g, 44], [140 + g, 20], [142 + g, -8]], 10), c);
    });
    both((g, c) => {
      oval(r, 119, 59, 25 + g, 21 + g, c, 0, -0.12), oval(r, 136, 53, 14 + g, 14 + g, c), oval(r, 126, 46, 17 + g, 13 + g, c);
    });
    oval(r, 91, 90, 4, 21, 0xf07aa0, 0, 0.5), oval(r, 113, 93, 4, 20, 0xf07aa0, 0, 0.14);
    // Shadows, cut out with a knife.
    poly(r, curve([[100, 48], [108, 38], [122, 33], [138, 36], [128, 28], [110, 27], [98, 36]], 8, true), SHADE);
    poly(r, curve([[58, 16], [74, 34], [92, 40], [80, 20], [72, -6], [56, -6]], 8, true), SHADE);
    for (const [x, y, l] of [[108, 20, 12], [114, 13, 14], [106, 7, 10], [122, 22, 8], [126, 12, 9]] as const) stroke(r, [[x, y], [x + l, y - 3]], 1, SHADE);
    // Eye, nose, whiskers.
    r.disc(131, 63, 6.4, DARK), r.disc(131, 63, 4.8, 0xff2f55, 0.85), r.disc(130, 65, 1.4, 0xffffff, 0.8);
    stroke(r, curve([[121, 66], [126, 71], [134, 72], [140, 68]], 6), 1, DARK);
    oval(r, 149, 57, 3.4, 2.6, 0xf0608a), stroke(r, curve([[148, 54], [146, 49], [138, 46], [131, 48]], 6), 0.9, DARK);
    r.rect(142, 42, 5, 6, WHITE), r.box(142, 41, 6, 7, DARK), r.rect(145, 42, 1, 5, DARK);
    for (const k of [-1, 0, 1]) stroke(r, [[144, 53 + k * 2], [169, 51 + k * 8]], 0.5, k ? WHITE : SHADE);
    // The far side falls apart into bits, and the bits fly off.
    for (let y = 0; y < H; y += 3) {
      for (let x = 0; x < 100; x += 3) {
        const gone = Math.max(0, (100 - x) / 52 + (rng.next() - 0.5) * 0.9 - 0.32);
        if (gone < 0.45 || !r.has(x + 1, y + 1)) continue;
        const o = ((y + 1) * W + x + 1) * 4;
        const c = (r.data[o]! << 16) | (r.data[o + 1]! << 8) | r.data[o + 2]!;
        r.clear(x, y, 3, 3);
        const [tx, ty] = [x - Math.round(gone * rng.range(6, 40)), y + Math.round(gone * rng.range(-2, 16))];
        if (rng.chance(0.62)) p.rect(tx, ty, rng.chance(0.5) ? 3 : 2, 3, rng.chance(0.25) ? 0x65f69a : c);
      }
    }
    p.blit(0, 0, r);
  },
  words(p, at) {
    const way = at(0, 0) === 0 ? 1 : -1;
    const w = textWidth('KNOCK', 2);
    const x = at(161, w);
    p.rect(x - 4, 66, w + 8, 53, 0x081816);
    for (const [y, l] of [[105, [3, 21, 30]], [91, [9, 35]]] as const) {
      sprayed(p, x, y, 'KNOCK', 0x65f69a, 0x0f4a34, 2);
      // Paint runs when you are in a hurry.
      for (const dx of l) p.rect(x + dx, y - 5, 1, 5, 0x65f69a);
    }
    arrow(p, at(202, 0), 77, way, 40, 0x65f69a);
  },
};

const MURALS: Record<LandmarkId, Mural> = { arcade, noodle, club, shop, apartment, hacker };

// ── The wall ────────────────────────────────────────────────────

function flipped(p: Picture): Picture {
  const q = new Picture(p.width, p.height);
  for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) q.texels[y * p.width + x] = p.texels[y * p.width + p.width - 1 - x]!;
  return q;
}

/** Middles of the lamps along the top. */
export const LAMPS = [1 / 6, 1 / 2, 5 / 6] as const;

/** Paint on a real wall: joints and grit show through, weather has been at it, and lamps light it from above. */
function weather(p: Picture, rng: Rng): void {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (rng.chance(0.3)) p.tone(x, y, 1, 1, rng.chance(0.6) ? 0x0a0618 : 0xffffff, 0.07);
  for (let y = 15; y < H; y += 16) p.tone(0, y, W, 1, 0x0a0618, 0.14);
  for (let x = 25; x < W; x += 26) p.tone(x, 0, 1, H, 0x0a0618, 0.12);
  for (let k = 0; k < 26; k++) p.tone(rng.int(0, W), rng.int(0, 40), 1, rng.int(6, 30), 0x0a0618, 0.1);
  const [data, row] = [p.data, W * 4];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const o = y * row + x * 4 + 3;
      if (data[o] !== PLAIN) continue;
      const cone = LAMPS.reduce((most, at) => Math.max(most, 1 - Math.abs(x - at * W) / (18 + (H - y) * 0.34)), 0);
      const k = 0.1 + 0.36 * Math.min(1, cone * 1.5) * (0.3 + 0.7 * (y / H)) ** 1.1;
      // Five steps, ragged where they meet.
      data[o] = lookByte(Math.floor(k * 12 + (((x + y * 2) % 4) + 0.5) / 4) / 12);
    }
  }
  // The edge, as the roller left it.
  for (const from of [0, 1]) {
    for (let y = 0, d = 0; y < H; y++) {
      if (rng.chance(0.3)) d = rng.int(0, 2);
      p.clear(from ? W - d : 0, y, d, 1);
    }
    for (let x = 0, d = 0; x < W; x++) {
      if (rng.chance(0.2)) d = rng.int(0, 2);
      p.clear(x, from ? H - d : 0, 1, from ? d : 0);
    }
  }
}

/** `entrance`: which side of the picture the venue's front is on, 1 for the right. */
export function paintMural(id: LandmarkId, entrance: 1 | -1): Picture {
  const rng = new Rng(id.length * 131 + id.charCodeAt(1));
  const { paint, words } = MURALS[id];
  let p = new Picture(W, H);
  paint(p, rng);
  if (entrance < 0) p = flipped(p);
  words?.(p, (x, w) => (entrance > 0 ? x : W - x - w));
  weather(p, rng);
  return p;
}
