/** Small parts that several things in the street are made of, from umbrellas to steam. */
import * as THREE from 'three';
import { paint, TX } from '../render/brushes';
import { Modeller, smooth, type Model, type Vec } from '../render/Modeller';
import { darker, lighter, LIVE, Picture } from '../render/picture';

/** Builds a thing around its own middle. It stands on y = 0 and looks along +z, away from the wall. */
export type Maker = (m: Modeller, color: number) => void;

export const STEEL = 0x8a94b8;
export const IRON = 0x3d4468;
export const PLANK = 0xa8703f;

/** A model of its own that looks along −z, like everything that stands beside a road. */
export function facingRoad(build: (m: Modeller) => void): Model {
  const m = new Modeller();
  m.place(0, 0, Math.PI, () => build(m));
  return m.model();
}

/** Points on something that hangs between `a` and `b`, `sag` metres deep in the middle. */
export function hanging(a: Vec, b: Vec, sag: number, pieces = 6): Vec[] {
  return Array.from({ length: pieces + 1 }, (_, i): Vec => {
    const t = i / pieces;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  });
}

/** A smooth path through all the points, `steps` pieces between two of them. */
export function flowing(points: readonly Vec[], steps = 4): Vec[] {
  const spline = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  return spline.getPoints((points.length - 1) * steps).map(({ x, y, z }): Vec => [x, y, z]);
}

/** Window glass you can see through: just its reflections, painted on nothing. */
export const glass = (w: number, h: number, every = 19): Picture =>
  paint(w, h, (p, pw, ph) => {
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) if ((((x - y + 7) % every) + every) % every < (every > 12 ? 2 : 1)) p.px(x, y, 0xcfe8ff, 0.35);
  });

/** Wisps of steam over something hot, `[x, height, phase]` each, in texels. Needs a material whose live texels are steam. */
export const steam = (w: number, h: number, wisps: readonly (readonly [x: number, tall: number, phase: number])[]): Picture =>
  paint(w, h, (p, _, ph) => {
    for (const [from, tall, phase] of wisps) {
      for (let y = 0; y < Math.min(tall, ph); y++) if ((y + phase) % 6 !== 5) p.px(Math.round(from + Math.sin((y + phase) * 0.75) * 1.3), y, y < tall - 3 ? 0xb8a89c : 0x7a7088, LIVE);
    }
  });

/** An upright wheel that rolls along z, its middle at (x, y, z). */
export function wheel(m: Modeller, x: number, y: number, z: number, r: number, wide: number, hub: number, tyre = 0x1a1626): void {
  const size = Math.max(4, Math.round(r * 2 * TX));
  const face = new Picture(size, size);
  const mid = (size - 1) / 2;
  face.rect(0, 0, size, size, tyre), face.disc(mid, mid, size * 0.3, hub), face.disc(mid, mid, size * 0.3, darker(hub, 0.4), 0, size * 0.18), face.disc(mid, mid, 0.8, lighter(hub, 0.5));
  const sides = 10;
  const rim = Array.from({ length: sides }, (_, k) => {
    const a = (k / sides) * Math.PI * 2 - Math.PI / 2;
    return [z + Math.cos(a) * r, y + Math.sin(a) * r] as const;
  });
  m.prism(wide, rim, rim.map(() => lighter(tyre, 0.06)), face, x);
}

/** A paper lantern around (x, y, z). */
export function lantern(m: Modeller, x: number, y: number, z: number, r: number, color: number, glow = 1.05): void {
  const paper = new Picture(16, 8);
  for (let j = 0; j < 8; j++) paper.rect(0, j, 16, 1, j % 2 ? lighter(color, 0.12) : color, glow - Math.abs(j - 3.5) * 0.06);
  const dark = 0x1c1420;
  m.lathe([[r * 0.45, y - r * 1.15], [r, y - r * 0.55], [r, y + r * 0.55], [r * 0.45, y + r * 1.15]], x, z, paper, null, 7);
  m.lathe([[r * 0.5, y - r * 1.32], [r * 0.5, y - r * 1.12]], x, z, dark, null, 6);
  m.lathe([[r * 0.5, y + r * 1.12], [r * 0.5, y + r * 1.32]], x, z, dark, dark, 6);
}

/** Something soft that won a face at the funfair: ears up, eyes ahead. */
export function plush(m: Modeller, x: number, y: number, z: number, r: number, color: number, turn = 0, look = 0): void {
  const fur = new Picture(24, 12);
  fur.rect(0, 0, 24, 12, color, look), fur.rect(0, 0, 24, 3, darker(color, 0.2), look), fur.rect(0, 9, 24, 3, lighter(color, 0.2), look);
  // The picture meets itself at the back, so its middle looks at you.
  for (const at of [9, 14]) fur.rect(at, 6, 1, 2, 0x1a1024);
  fur.rect(10, 3, 4, 3, lighter(color, 0.55), look), fur.rect(11, 5, 2, 1, 0x1a1024);
  m.place(x, z, turn + Math.PI, () => {
    m.blob(0, 0, 0, r, 0.92, fur, 0, smooth, 8, 5);
    for (const s of [-1, 1]) m.box(r * 0.5, r * 0.6, r * 0.3, s * r * 0.58, r * 0.62, 0, { all: [color, look], bottom: null });
  }, y);
}

/** An open umbrella with its rim at height y. */
export function umbrella(m: Modeller, x: number, y: number, z: number, r: number, color: number, stick = 0.9): void {
  const top = new Picture(32, 8);
  for (let k = 0; k < 8; k++) top.rect(k * 4, 0, 4, 8, k % 2 ? color : lighter(color, 0.22)), top.rect(k * 4, 0, 1, 8, darker(color, 0.3)), top.rect(k * 4, 0, 4, 1, darker(color, 0.2));
  m.lathe([[r, y], [r * 0.72, y + r * 0.3], [r * 0.3, y + r * 0.46], [0.012, y + r * 0.52]], x, z, top, null, 8);
  m.lathe([[0.012, y + r * 0.5], [r * 0.72, y + r * 0.27], [r, y - 0.01]], x, z, darker(color, 0.5), null, 8);
  m.limb([x, y - stick, z], [x, y + r * 0.62, z], 0.018, 0.014, STEEL, 4);
}

/** A round stool on one leg. */
export function stool(m: Modeller, x: number, z: number, seat: number, h = 0.44): void {
  m.lathe([[0.15, 0], [0.13, 0.04], [0.04, 0.06], [0.04, h - 0.08]], x, z, STEEL, null, 6);
  const top = paint(0.34, 0.34, (p, w) => (p.rect(0, 0, w, w, seat), p.rect(1, 3, 2, 1, lighter(seat, 0.4))));
  m.lathe([[0.17, h - 0.08], [0.18, h]], x, z, darker(seat, 0.25), top, 8);
}

/** Somebody's potted plant, a crate, a carton: a box with one picture per side and another on top. */
export const carton = (w: number, h: number, d: number, label = 0xe0506a): { front: Picture; back: Picture; left: Picture; right: Picture; top: Picture } => {
  const CARD = 0xb88a52;
  const side = (wide: number): Picture =>
    paint(wide, h, (p, pw, ph) => {
      p.rect(0, 0, pw, ph, CARD), p.rect(0, 0, pw, 1, darker(CARD, 0.35)), p.rect(0, ph - 1, pw, 1, lighter(CARD, 0.2)), p.rect(Math.floor(pw / 2) - 1, 0, 2, ph, 0xe0c088);
    });
  const front = side(w);
  front.rect(1, 1, 3, 2, 0xf4f0e4), front.px(1, 1, label), front.px(3, 2, 0x4a4468);
  return { front, back: side(w), left: side(d), right: side(d), top: paint(w, d, (p, pw, ph) => (p.rect(0, 0, pw, ph, lighter(CARD, 0.1)), p.rect(0, Math.floor(ph / 2) - 1, pw, 2, 0xe8cc98))) };
};
