/** Beside Home / 08: the octopus everybody learned to slide on, and the garden the tenants look after. */
import { Rng } from '../../core/rng';
import { boards, paint, uprights } from '../../render/brushes';
import { lumps, smooth, type Modeller, type Vec } from '../../render/Modeller';
import { blink, darker, lighter, mixHex, Picture } from '../../render/picture';
import { INK } from '../../render/stamps';
import { flowing, hanging, IRON, lantern, PLANK, STEEL, type Maker } from '../parts';

const [TAKO, BELLY, WARM] = [0xe8402f, 0xff9a6a, 0xffc070];

// ── The playground ──────────────────────────────────────────────

/** An arm along a path: red on top, pale and full of suckers underneath, thin at its tip. */
function arm(m: Modeller, path: readonly Vec[], thick: number): void {
  const [around, long] = [20, 52];
  const skin = new Picture(around, long);
  for (let y = 0; y < long; y++) {
    for (let x = 0; x < around; x++) {
      // The picture meets itself underneath.
      const up = Math.min(x, around - 1 - x);
      skin.px(x, y, up < 4 ? BELLY : up > 7 ? lighter(TAKO, 0.14) : TAKO);
    }
    if (y % 5 > 2) continue;
    for (const x of [4, 13]) skin.rect(x, y, 3, 1, y % 5 === 1 ? 0xffe0c0 : 0xffc09a), y % 5 === 1 && skin.px(x + 1, y, 0xb04a3a);
  }
  m.hose(flowing(path, 2), t => thick * (1 - 0.7 * t), skin, 6);
}

/** Two slides, one den, and a lamp for the way home. Everybody calls it Mister Tako. */
export const octopus: Maker = m => {
  const Z = -0.5;
  // Round pictures meet themselves at +z, so the body is built facing backwards.
  m.place(0, Z, Math.PI, () => {
    const skirt = new Picture(120, 28);
    for (let y = 0; y < 28; y++) skirt.rect(0, y, 120, 1, mixHex(darker(TAKO, 0.34), TAKO, Math.min(1, y / 12)));
    for (let k = 0; k < 9; k++) skirt.tone(6 + k * 13, 0, 3, 20, 0x5a1020, 0.28), skirt.tone(9 + k * 13, 0, 2, 24, 0xffa080, 0.16);
    // A way in, two ways out, and portholes for looking who is coming.
    const lit = (x: number, y: number, w: number, h: number): void => {
      skirt.rect(x - 1, y, w + 2, h, 0xffd8b0), skirt.rect(x, y + h, w, 1, 0xffd8b0);
      for (let j = 0; j < h; j++) skirt.rect(x + (j === h - 1 ? 1 : 0), y + j, w - (j === h - 1 ? 2 : 0), 1, mixHex(0xe8783a, WARM, j / h), 0.75);
    };
    lit(54, 0, 12, 14), lit(40, 17, 11, 10), lit(69, 17, 11, 10);
    for (let j = 1; j < 13; j += 3) skirt.rect(57, j, 6, 1, 0x8a3418, 0.2);
    for (const x of [57, 62]) skirt.rect(x, 0, 1, 13, 0x8a3418, 0.2);
    for (const x of [24, 96]) skirt.disc(x, 15, 4, 0xffd8b0), skirt.disc(x, 15, 3, WARM, 0.75);
    m.lathe([[1.46, 0], [1.2, 0.42], [1.04, 1], [0.98, 1.75]], 0, 0, skirt, null, 14);

    const head = new Picture(108, 54);
    for (let y = 0; y < 54; y++) head.rect(0, y, 108, 1, mixHex(darker(TAKO, 0.3), lighter(TAKO, 0.1), Math.min(1, y / 34)));
    const rng = new Rng(8);
    for (let k = 0; k < 16; k++) head.disc(rng.int(0, 108), rng.int(30, 50), rng.range(1, 3.4), lighter(TAKO, rng.range(0.14, 0.26)));
    for (const x of [35, 68]) head.rect(x, 20, 6, 3, 0xff9a86), head.rect(x + 1, 19, 4, 5, 0xff9a86);
    for (const [x, w] of [[38, 9], [36, 3]] as const) head.rect(x, 42 - (w < 5 ? 3 : 0), w, 2, 0xffd8c8);
    m.blob(0, 2.62, 0, 1.08, 0.97, head, 0, smooth, 14, 9);
  });
  // Eyes that have seen a lot of children.
  const eye = new Picture(24, 12);
  eye.rect(0, 0, 24, 12, 0xfff8ec, 0.22), eye.rect(0, 8, 24, 4, darker(TAKO, 0.12)), eye.rect(0, 8, 24, 1, darker(TAKO, 0.5));
  eye.rect(9, 2, 6, 6, INK), eye.rect(10, 5, 2, 2, 0xffffff, 0.9), eye.px(13, 3, 0x8a7ab8, 0.4);
  for (const s of [-1, 1]) m.place(s * 0.45, Z + 0.93, Math.PI + s * 0.38, () => m.blob(0, 0, 0, 0.3, 1.12, eye, 0, smooth, 10, 6), 2.72);
  const spout = new Picture(8, 9);
  spout.rect(0, 0, 8, 9, darker(TAKO, 0.1)), spout.rect(0, 6, 8, 2, 0xffa088), spout.rect(0, 8, 8, 1, 0x4a1020);
  m.hose([[0, 2.3, Z + 0.9], [0, 2.25, Z + 1.14], [0, 2.24, Z + 1.34], [0, 2.24, Z + 1.38]], t => (t < 1 ? 0.16 + 0.08 * t : 0.15), spout, 8);
  // A twisted headband, because this is work.
  const cloth = new Picture(8, 92);
  for (let y = 0; y < 92; y++) for (let x = 0; x < 8; x++) cloth.px(x, y, (x + y) % 8 < 3 ? 0x3a78e0 : 0xf8f4ff);
  m.hose(Array.from({ length: 17 }, (_, k): Vec => {
    const a = (k / 16) * Math.PI * 2;
    return [Math.sin(a) * 0.93, 3.2 - Math.cos(a) * 0.06, Z + Math.cos(a) * 0.93];
  }), 0.085, cloth, 5);
  for (const [dx, dy] of [[-0.26, 0.2], [-0.32, -0.08]] as const) m.limb([-0.78, 3.2, Z + 0.56], [-0.78 + dx, 3.2 + dy, Z + 0.7], 0.05, 0.12, 0xf8f4ff, 5);

  const wide = 9;
  const slide = new Picture(8 * wide, 46);
  // Around the trough: underneath, outside, rim, inside, the way down, inside, rim, outside.
  [darker(TAKO, 0.4), TAKO, 0xffb488, darker(TAKO, 0.15), 0x9ab8e8, darker(TAKO, 0.3), 0xffb488, darker(TAKO, 0.1)].forEach((c, k) => slide.rect(k * wide, 0, wide, 46, c));
  for (const [x, y, long] of [[2, 1, 7], [5, 6, 5], [1, 15, 6], [6, 19, 8], [3, 28, 5], [6, 34, 6], [2, 37, 7]] as const) slide.rect(4 * wide + x, y, 1, long, 0xd8e8ff);
  slide.rect(4 * wide, 0, 1, 46, 0x6a86b8), slide.rect(5 * wide - 1, 0, 1, 46, 0xb8d0f4);
  for (let y = 2; y < 46; y += 5) for (const k of [1, 7]) slide.rect(k * wide + 3, y, 3, 2, 0xffc8a0);
  for (const s of [-1, 1]) {
    const way = flowing([[s * 0.55, 1.18, 0], [s * 0.98, 1.08, 0.5], [s * 1.36, 0.62, 1.02], [s * 1.58, 0.24, 1.54], [s * 1.64, 0.13, 2.04]], 2);
    m.sweep(way, () => [[-0.34, -0.1], [0.34, -0.1], [0.42, 0.24], [0.32, 0.26], [0.27, 0.02], [-0.27, 0.02], [-0.32, 0.26], [-0.42, 0.24]], slide, { ends: darker(TAKO, 0.12) });
    arm(m, [[s * 0.95, 0.52, -0.6], [s * 1.5, 0.26, -0.45], [s * 2.1, 0.2, -0.3], [s * 2.56, 0.4, -0.2], [s * 2.6, 0.86, -0.14], [s * 2.24, 0.98, -0.1], [s * 2.12, 0.76, -0.08]], 0.29);
    arm(m, [[s * 0.8, 0.5, -1.1], [s * 1.4, 0.24, -1.45], [s * 2, 0.22, -1.6], [s * 2.4, 0.5, -1.55], [s * 2.3, 0.84, -1.5]], 0.27);
  }
  // One arm waves, and one holds the light.
  arm(m, [[-0.85, 1.52, -0.5], [-1.5, 1.42, -0.4], [-2, 1.86, -0.3], [-2.06, 2.5, -0.2], [-1.74, 2.86, -0.15], [-1.5, 2.6, -0.12]], 0.22);
  arm(m, [[0.85, 1.52, -0.5], [1.5, 1.44, -0.38], [1.96, 1.9, -0.2], [2.06, 2.6, 0.02], [2.04, 3.12, 0.24], [2, 3.22, 0.6]], 0.22);
  m.limb([2, 3.2, 0.56], [2, 2.98, 0.56], 0.012, 0.012, INK, 3), lantern(m, 2, 2.7, 0.56, 0.22, 0xffa84a, 1.3);
};

/** Goes nowhere, very fast. */
export const springKoi: Maker = m => {
  const turns = 2.5;
  m.lathe([[0.28, 0], [0.26, 0.05]], 0, 0, IRON, lighter(IRON, 0.12), 8);
  m.hose(Array.from({ length: 19 }, (_, k): Vec => {
    const a = (k / 18) * Math.PI * 2 * turns;
    return [Math.cos(a) * 0.13, 0.05 + (k / 18) * 0.42, Math.sin(a) * 0.13];
  }), 0.026, 0x42d8d0, 4);
  // Seen from underneath at the picture's edges, from above in its middle; the nose is at the top.
  const skin = new Picture(24, 20);
  skin.rect(0, 0, 24, 20, 0xfff4ea);
  for (const [x, y, w, h] of [[8, 2, 8, 4], [6, 8, 9, 4], [10, 13, 7, 3], [4, 5, 4, 3], [16, 10, 5, 3]] as const) skin.rect(x, y, w, h, 0xff6a2a), skin.rect(x, y, w, 1, 0xd84a1c);
  for (const x of [7, 16]) skin.rect(x, 15, 1, 2, INK);
  skin.rect(0, 19, 24, 1, 0xff9a8a), skin.rect(5, 16, 2, 1, 0xffb0a0), skin.rect(17, 16, 2, 1, 0xffb0a0);
  m.hose([[0, 0.66, -0.46], [0, 0.61, -0.24], [0, 0.6, 0], [0, 0.62, 0.24], [0, 0.66, 0.42], [0, 0.69, 0.54], [0, 0.7, 0.6]], t => 0.05 + 0.18 * Math.sin(Math.PI * (0.04 + 0.95 * t)) ** 0.75, skin, 8);
  const tail = new Picture(8, 9);
  for (let x = 0; x < 8; x++) {
    const half = 1 + Math.floor(x * 0.55);
    tail.rect(7 - x, 4 - half, 1, half * 2 + 1, x % 3 === 2 ? 0xff6a2a : 0xffc8a8);
  }
  tail.clear(0, 3, 2, 3);
  m.cutout(tail, 0, 0.4, -0.64, -Math.PI / 2);
  m.box(0.24, 0.06, 0.28, 0, 0.8, -0.06, { all: 0x2f6ad8, top: 0x4a8af0 });
  m.limb([-0.24, 0.92, 0.22], [0.24, 0.92, 0.22], 0.022, 0.022, STEEL, 5), m.limb([0, 0.76, 0.24], [0, 0.93, 0.22], 0.022, 0.022, STEEL, 5), m.limb([-0.27, 0.42, 0.04], [0.27, 0.42, 0.04], 0.022, 0.022, STEEL, 5);
  for (const s of [-1, 1]) m.box(0.12, 0.06, 0.06, s * 0.22, 0.89, 0.22, 0xf8c030);
};

/** The tide never comes, so this castle has been standing for years. */
export const sandbox: Maker = m => {
  const [SAND, WET] = [0xe0b878, 0xb88a50];
  const plank = (long: number): Picture => paint(long, 0.2, (p, w, h) => (p.rect(0, 0, w, h, PLANK), p.rect(0, 0, w, 1, darker(PLANK, 0.4)), p.rect(0, h - 1, w, 1, lighter(PLANK, 0.25))));
  for (const s of [-1, 1]) m.box(2, 0.2, 0.14, 0, 0, s * 0.68, { all: PLANK, sides: plank(2), top: lighter(PLANK, 0.16) }), m.box(0.14, 0.2, 1.22, s * 0.93, 0, 0, { all: PLANK, sides: plank(1.22), top: lighter(PLANK, 0.16) });
  const rng = new Rng(12);
  const sand = paint(1.72, 1.22, (p, w, h) => {
    p.rect(0, 0, w, h, SAND);
    for (let k = 0; k < 60; k++) p.px(rng.int(0, w), rng.int(0, h), rng.pick([lighter(SAND, 0.2), darker(SAND, 0.16), WET]));
    p.disc(10, 10, 7.2, WET, 0, 5.6);
  });
  m.quad([-0.86, 0.12, 0.61], [0.86, 0.12, 0.61], [0.86, 0.12, -0.61], [-0.86, 0.12, -0.61], sand);
  const wall = (w: number, h: number): Picture => {
    const p = paint(w, h, (q, pw, ph) => (q.rect(0, 0, pw, ph, lighter(SAND, 0.1)), q.rect(0, 0, pw, 1, WET)));
    for (let x = 1; x < p.width; x += 2) p.clear(x, p.height - 1, 1, 1);
    return p;
  };
  m.box(0.5, 0.26, 0.42, -0.26, 0.12, 0, { sides: wall(0.5, 0.26), top: SAND });
  for (const [x, z] of [[-0.5, 0.2], [-0.02, 0.2], [-0.5, -0.2], [-0.02, -0.2]] as const) m.lathe([[0.11, 0.12], [0.09, 0.44]], x, z, lighter(SAND, 0.16), lighter(SAND, 0.3), 7);
  m.lathe([[0.15, 0.36], [0.12, 0.66]], -0.26, 0, lighter(SAND, 0.2), lighter(SAND, 0.34), 7), m.box(0.12, 0.14, 0.03, -0.26, 0.12, 0.21, 0x7a5430);
  const pennant = new Picture(5, 4);
  pennant.rect(0, 0, 5, 4, 0xff4f8a, 0.3), pennant.clear(4, 0, 1, 1), pennant.clear(4, 3, 1, 1), pennant.clear(3, 1, 2, 2);
  m.limb([-0.26, 0.64, 0], [-0.26, 1, 0], 0.012, 0.012, 0xf4f0e4, 3), m.cutout(pennant, -0.09, 0.76, 0);
  m.lathe([[0.09, 0.12], [0.13, 0.33]], 0.42, 0.22, 0x2fb8d8, 0x1a5a70, 8), m.hose([[0.3, 0.32, 0.22], [0.34, 0.46, 0.22], [0.5, 0.46, 0.22], [0.54, 0.32, 0.22]], 0.012, 0xf4f0e4, 3);
  m.limb([0.56, 0.14, -0.3], [0.36, 0.42, -0.36], 0.02, 0.02, 0xe8483e, 4), m.box(0.13, 0.14, 0.03, 0.58, 0.1, -0.29, 0xe8483e);
};

// ── The garden ──────────────────────────────────────────────────

const PETALS = [0xff9ad0, 0xffb4de, 0xffcfea, 0xf582c0, 0xffa6d6];

/** Blossom, lit from inside by a string of lights: dark underneath, pale on top. */
function blossom(seed: number): Picture {
  const [w, h] = [44, 22];
  const p = new Picture(w, h);
  const rng = new Rng(seed);
  p.rect(0, 0, w, h, 0xd8609c, 0.1);
  for (let k = 0; k < 420; k++) {
    const y = rng.int(0, h);
    const c = rng.pick(PETALS);
    p.rect(rng.int(0, w), y, rng.int(1, 3), 1, y < 7 ? mixHex(c, 0x9a2a78, 0.5) : y > 14 ? lighter(c, 0.24) : c, 0.12 + (y / h) * 0.16);
  }
  for (let k = 0; k < 7; k++) p.px(rng.int(2, w - 2), rng.int(3, h - 3), 0xffe08a, blink((k % 4) as 0));
  return p;
}

/** It blooms all year. Somebody plugged it in. */
export const tree: Maker = m => {
  // A round bench with light under its edge, and earth in the middle.
  const top = new Picture(44, 44);
  for (let y = 0; y < 44; y++) {
    for (let x = 0; x < 44; x++) {
      const [dx, dy] = [x - 21.5, y - 21.5];
      const plank = Math.floor((Math.atan2(dy, dx) / (Math.PI * 2) + 0.5) * 30);
      const edge = Math.abs(((Math.atan2(dy, dx) / (Math.PI * 2) + 0.5) * 30) % 1) < 0.16;
      if (Math.hypot(dx, dy) > 12) top.px(x, y, edge ? darker(PLANK, 0.45) : plank % 3 ? PLANK : lighter(PLANK, 0.14));
      else top.px(x, y, Math.hypot(dx, dy) > 11 ? darker(PLANK, 0.5) : 0x3a2830);
    }
  }
  const rng = new Rng(77);
  for (let k = 0; k < 34; k++) top.px(rng.int(4, 40), rng.int(4, 40), rng.pick(PETALS), 0.1);
  m.lathe([[1.12, 0], [1.12, 0.3]], 0, 0, paint(7, 0.3, (p, w, h) => (p.rect(0, 0, w, h, 0x4a4468), p.rect(0, h - 2, w, 1, 0xffc890, 0.7), p.rect(0, h - 1, w, 1, 0xffe0b0, 1.4))), null, 14);
  m.lathe([[1.36, 0.34], [1.36, 0.46]], 0, 0, darker(PLANK, 0.25), top, 14), m.lathe([[1.1, 0.33], [1.36, 0.34]].reverse() as [number, number][], 0, 0, darker(PLANK, 0.6), null, 14);

  const bark = new Picture(12, 30);
  uprights(bark, new Rng(3), 0, 0, 12, 30, 0x5a3848, 3);
  m.hose(flowing([[0, 0.4, 0], [0.12, 0.95, 0.04], [0.02, 1.6, 0], [-0.08, 2.2, -0.05], [0, 2.9, 0]], 2), t => 0.25 - 0.13 * t + (t < 0.05 ? 0.08 : 0), bark, 7);
  const crowns: readonly (readonly [x: number, y: number, z: number, r: number])[] = [
    [0, 3.72, 0, 0.92], [1.04, 3.1, 0.24, 0.76], [-1.02, 3, 0.3, 0.8], [0.34, 2.94, 1.02, 0.7], [-0.36, 3.12, -0.94, 0.78], [0.8, 3.7, -0.56, 0.62], [-0.66, 3.84, 0.42, 0.6],
  ];
  const skins = [blossom(5), blossom(19)];
  const sprig = new Picture(13, 9);
  for (let k = 0; k < 46; k++) {
    const [x, y] = [rng.range(0, 13), rng.range(0, 9)];
    if (Math.hypot((x - 6.5) / 6.5, (y - 4.5) / 4.5) < 1) sprig.rect(x, y, 2, 1, rng.pick(PETALS), 0.24);
  }
  // Some of it is on the ground by now.
  const carpet = new Picture(76, 76);
  for (let k = 0; k < 260; k++) {
    const [a, far] = [rng.range(0, Math.PI * 2), 21 + rng.next() ** 1.6 * 17];
    carpet.rect(38 + Math.cos(a) * far, 38 + Math.sin(a) * far, rng.int(1, 2), 1, rng.pick(PETALS), 0.1);
  }
  m.quad([-2.375, 0.02, 2.375], [2.375, 0.02, 2.375], [2.375, 0.02, -2.375], [-2.375, 0.02, -2.375], carpet);
  crowns.forEach(([x, y, z, r], i) => {
    if (i) m.limb([x * 0.02, 1.7 + (i % 3) * 0.3, z * 0.02], [x * 0.7, y - r * 0.4, z * 0.7], 0.085, 0.045, bark, 5);
    m.place(x, z, i * 1.3, () => m.blob(0, y, 0, r, 0.8, skins[i % 2]!, 0.13, lumps(i), 9, 6));
    // Twigs that stick out make it a tree again.
    for (let k = 0; k < 3; k++) {
      const a = Math.atan2(x, z) + (i ? (k - 1) * 0.9 : k * 2.1);
      m.cutout(sprig, x + Math.sin(a) * r * 0.98, y - 0.3 + rng.range(-0.3, 0.3) * r, z + Math.cos(a) * r * 0.98, a + rng.range(-0.5, 0.5));
    }
  });
  // Wishes, written on strips of paper.
  for (const [k, c] of [0xf8df5b, 0x8af0e0, 0xffffff, 0xff8a5a, 0xb8a0ff].entries()) {
    const a = 0.3 + k * 1.24;
    const slip = new Picture(3, 7);
    slip.rect(0, 0, 3, 7, c, 0.3), slip.rect(1, 1, 1, 2, darker(c, 0.6), 0.1), slip.rect(1, 4, 1, 1, darker(c, 0.6), 0.1);
    const [x, y, z] = [Math.sin(a) * 1.02, 2.02 + (k % 2) * 0.16, Math.cos(a) * 1.02];
    m.limb([x, y + 0.43, z], [x, y + 0.72, z], 0.006, 0.006, 0xf4e8ff, 3), m.cutout(slip, x, y, z, a);
  }
  // The plug.
  m.hose([[0.2, 0.47, -0.2], [0.5, 0.48, -0.8], [0.62, 0.46, -1.36], [0.64, 0.04, -1.44], [0.7, 0.03, -2.3]], 0.022, 0xf8c030, 4);
};

/** Out since Monday. It has been raining since Sunday. */
export const laundry: Maker = m => {
  for (const x of [-1.78, 1.78]) m.limb([x, 0, 0], [x, 2.08, 0], 0.035, 0.03, 0xd8e0f0, 6), m.limb([x, 2.02, -0.16], [x, 2.02, 0.16], 0.022, 0.022, 0xd8e0f0, 4), m.lathe([[0.15, 0], [0.13, 0.08]], x, 0, 0x5a5f80, 0x6a7098, 8);
  const line = (z: number): Vec[] => hanging([-1.78, 2.02, z], [1.78, 2.02, z], 0.12, 8);
  for (const z of [-0.14, 0.14]) m.hose(line(z), 0.008, 0xf4f0ff, 3);

  /** Hangs from the line at x, `h` texels long, and may turn a little in the wind. */
  const hang = (p: Picture, x: number, z: number, turn: number): void => {
    const y = 2.02 - 0.12 * (1 - (x / 1.78) ** 2);
    m.cutout(p, x, y - p.height / 16, z, turn);
    for (const s of [-1, 1]) m.box(0.03, 0.09, 0.04, x + s * (p.width / 32 - 0.05), y - 0.05, z, 0xf8c030);
  };
  const shirt = (color: number, draw: (p: Picture) => void): Picture => {
    const p = new Picture(14, 13);
    p.rect(3, 0, 8, 13, color), p.rect(0, 8, 14, 5, color), p.rect(0, 8, 3, 1, darker(color, 0.25)), p.rect(11, 8, 3, 1, darker(color, 0.25)), p.clear(6, 12, 2, 1);
    draw(p), p.tone(3, 0, 1, 8, INK, 0.2), p.tone(3, 0, 8, 1, INK, 0.3);
    return p;
  };
  const sheet = paint(0.94, 0.94, (p, w, h) => {
    p.rect(0, 0, w, h, 0xb8a8ff);
    for (const [x, y] of [[2, 3], [9, 2], [5, 8], [12, 7], [1, 12], [10, 12]] as const) p.sprite(x, y, ['.#.', '###', '.#.'], { '#': [0xfff0b0, 0.15] });
    for (const x of [4, 11]) p.tone(x, 0, 1, h, INK, 0.16);
  });
  const towel = paint(0.56, 0.82, (p, w, h) => (p.rect(0, 0, w, h, 0x3a78e0), p.rect(0, 1, w, 1, 0xf8f4ff), p.rect(0, h - 2, w, 1, 0xf8f4ff), p.text(1, 4, '08', 0xf8f4ff)));
  const trousers = new Picture(9, 15);
  trousers.rect(0, 0, 4, 15, 0x4a62a8), trousers.rect(5, 0, 4, 15, 0x4a62a8), trousers.rect(4, 9, 1, 6, 0x3a4e8a), trousers.rect(0, 13, 9, 2, 0x35457c), trousers.rect(0, 0, 4, 1, 0x8a9cd8), trousers.rect(5, 0, 4, 1, 0x8a9cd8);
  const socks = new Picture(9, 6);
  for (const [x, c] of [[0, 0xff5a8a], [5, 0x5ad86a]] as const) socks.rect(x, 1, 2, 5, c), socks.rect(x, 0, 4, 2, c), socks.rect(x, 4, 2, 1, 0xffffff);
  hang(sheet, -1.18, 0.14, 0.08), hang(shirt(0xf4f0ff, p => p.sprite(4, 3, ['k...k', 'kk.kk', 'kkkkk', 'kykyk', 'kkkkk', '.kkk.'], { k: [0x3a2a50, 0], y: [0xf8df5b, 0.4] })), -0.12, 0.14, -0.12);
  hang(towel, 0.62, 0.14, 0.1), hang(socks, 1.24, 0.14, -0.1);
  hang(trousers, -0.55, -0.14, 0.14), hang(shirt(0xf8a53a, p => [2, 5, 8].forEach(y => p.rect(3, y, 8, 1, 0xfff4e0))), 0.98, -0.14, 0.1);
};

/** A box of earth that somebody waters although it rains every night. */
function raisedBed(m: Modeller): void {
  const front = paint(1.7, 0.42, (p, w, h) => (boards(p, new Rng(7), 0, 0, w, h, PLANK, 3, 40), p.rect(0, 0, 1, h, darker(PLANK, 0.4)), p.rect(w - 1, 0, 1, h, darker(PLANK, 0.4)), p.rect(3, 3, 6, 3, 0xf4f0e4), p.rect(4, 4, 4, 1, 0x3f8a4a)));
  const end = paint(0.8, 0.42, (p, w, h) => boards(p, new Rng(9), 0, 0, w, h, PLANK, 3, 30));
  const rng = new Rng(2);
  const earth = paint(1.7, 0.8, (p, w, h) => {
    p.rect(0, 0, w, h, 0x35242c), p.box(0, 0, w, h, lighter(PLANK, 0.12));
    for (let k = 0; k < 70; k++) p.px(rng.int(1, w - 1), rng.int(1, h - 1), rng.pick([0x4a3238, 0x4a8a3c, 0x2a1c24, 0x5aa04a]));
  });
  m.box(1.7, 0.42, 0.8, 0, 0, 0, { front, back: front, sides: end, top: earth });
}

export const sunflowers: Maker = m => {
  raisedBed(m);
  const flower = new Picture(11, 11);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    flower.disc(5 + Math.cos(a) * 3.6, 5 + Math.sin(a) * 3.6, 1.2, k % 2 ? 0xffc42e : 0xffd85a, 0.22);
  }
  flower.disc(5, 5, 2.7, 0x6a3a1c), flower.disc(5, 5, 1.4, 0x8a5428);
  const leaf = new Picture(8, 4);
  leaf.sprite(0, 0, ['.gg..gg.', 'gggggggg', '.gggggg.', '...gg...'], { g: [0x4a9a44, 0] });
  for (const [x, z, h, turn] of [[-0.6, -0.1, 1.24, 0.2], [-0.18, 0.12, 0.98, -0.15], [0.24, -0.12, 1.42, 0.1], [0.62, 0.08, 1.1, -0.3]] as const) {
    m.hose([[x, 0.4, z], [x + 0.03, 0.4 + h * 0.6, z], [x, 0.42 + h, z + 0.04]], 0.026, 0x3f8a3c, 4);
    for (const [k, t] of [0.35, 0.62].entries()) m.cutout(leaf, x, 0.38 + h * t, z, turn + (k ? 1.4 : 0.2));
    m.place(x, z, turn, () => (m.cutout(flower, 0, 0.1 + h, 0.1), m.box(0.2, 0.2, 0.05, 0, 0.34 + h, 0.05, 0x3f8a3c)));
  }
};

export const tomatoes: Maker = m => {
  raisedBed(m);
  const vine = new Picture(12, 16);
  const rng = new Rng(4);
  for (let k = 0; k < 74; k++) vine.rect(rng.int(1, 9), rng.int(0, 15), 2, 1, rng.pick([0x3f8a3c, 0x57a84a, 0x2f6e38]));
  for (const x of [-0.56, 0, 0.56]) {
    for (const turn of [0.4, 0.4 + Math.PI / 2]) m.cutout(vine, x, 0.4, 0, turn);
    m.limb([x, 0.4, 0], [x, 1.5, 0], 0.018, 0.018, 0xd8b070, 4);
    for (const [dx, y, dz, c] of [[0.16, 0.68, 0.2, 0xff4a30], [-0.14, 0.92, 0.18, 0xff5a38], [0.05, 1.16, 0.17, 0xff9a3a], [-0.2, 0.62, 0.1, 0x9ac84a]] as const) m.blob(x + dx, y, dz, 0.062, 0.92, [c, 0.16], 0, smooth, 5, 3);
  }
  // Lettuce along the front.
  for (const x of [-0.3, 0.28]) m.blob(x, 0.47, 0.24, 0.13, 0.7, 0x7ac85a, 0.2, lumps(x * 10), 7, 3);
};
