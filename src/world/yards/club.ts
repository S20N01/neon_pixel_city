/** Beside Afterglow: a wall of speakers with a rope in front of it, and the scooters of everybody inside. */
import { bevel, paint } from '../../render/brushes';
import type { Modeller } from '../../render/Modeller';
import { blink, darker, lighter, LIVE, Picture } from '../../render/picture';
import { INK, MOTH } from '../../render/stamps';
import { hanging, IRON, STEEL, wheel, type Maker } from '../parts';

const [CYAN, PINK, NIGHT] = [0x42e8e0, 0xff4fa0, 0x1c1c3c];

/** A loudspeaker, `r` texels from its middle to the rim. The ring around it beats with the music. */
function cone(p: Picture, x: number, y: number, r: number, color: number): void {
  p.disc(x, y, r, INK), p.disc(x, y, r - 0.6, color, LIVE, r - 2), p.disc(x, y, r - 2.4, 0x3a3a68), p.disc(x, y, r - 2.4, 0x56568c, 0, r - 3.6), p.disc(x, y, r * 0.3, 0x14142c), p.px(Math.floor(x - r * 0.35), Math.ceil(y + r * 0.35), 0x9a9ad0);
}

function cabinet(m: Modeller, w: number, h: number, d: number, y: number, z: number, draw: (p: Picture, w: number, h: number) => void): void {
  const side = paint(d, h, (p, pw, ph) => (bevel(p, 0, 0, pw, ph, NIGHT), p.rect(Math.floor(pw / 2) - 2, Math.floor(ph / 2), 4, 2, INK)));
  m.box(w, h, d, 0, y, z, { front: paint(w, h, (p, pw, ph) => (bevel(p, 0, 0, pw, ph, NIGHT), draw(p, pw, ph))), sides: side, top: lighter(NIGHT, 0.08), bottom: INK });
}

/** The neighbours signed a petition. The bass ate it. */
export const speakers: Maker = m => {
  for (const s of [-1, 1]) {
    const color = s > 0 ? PINK : CYAN;
    m.place(s * 1.52, 0, -s * 0.12, () => {
      cabinet(m, 1.36, 1.06, 0.9, 0, 0, (p, w, h) => {
        cone(p, 5, 11, 4.6, color), cone(p, w - 6, 11, 4.6, color), cone(p, 5, 4, 3, color), cone(p, w - 6, 4, 3, color);
        for (let x = 1; x < w - 1; x += 2) p.px(x, h - 1, STEEL);
      });
      cabinet(m, 1.24, 0.94, 0.78, 1.06, 0, (p, w, h) => cone(p, (w - 1) / 2, (h - 1) / 2, 6.6, color));
      cabinet(m, 1.36, 0.5, 0.7, 2, 0, (p, w) => {
        for (let k = 0; k < 3; k++) p.rect(2 + k * 7, 2, 5, 4, INK), p.rect(3 + k * 7, 3, 3, 2, color, LIVE);
        p.rect(0, 7, w, 1, lighter(NIGHT, 0.2));
      });
    });
  }
  // Between them the moth, and everything has plugs in it.
  const wall = paint(1.5, 1.44, (p, w, h) => {
    p.rect(0, 0, w, h, 0x0c0c20), p.box(0, 0, w, h, IRON);
    p.sprite(1, 7, MOTH.flatMap(r => [r, r]).map(r => [...r].flatMap(c => [c, c]).join('')), { '#': [0x8ff8f0, LIVE] });
    for (let k = 0; k < 10; k++) p.rect(2 + k * 2, 2, 1, 3, k < 6 ? CYAN : PINK, blink((k % 4) as 0));
  });
  m.box(1.5, 1.44, 0.2, 0, 0.62, -0.2, { front: wall, all: NIGHT });
  const flight = paint(1.4, 0.6, (p, w, h) => {
    bevel(p, 0, 0, w, h, 0x34345c), p.box(0, 0, w, h, STEEL), p.rect(11, 1, 1, h - 2, STEEL);
    p.rect(4, 4, 3, 2, 0xf8df5b), p.rect(15, 4, 4, 1, 0xf4f0e4), p.rect(15, 6, 3, 1, 0xf4f0e4);
  });
  m.box(1.4, 0.6, 0.6, 0, 0, 0, { front: flight, sides: 0x34345c, back: 0x34345c, top: 0x44446c });
  for (const [x, y, z, w] of [[-0.3, 0.6, 0.05, 0.5], [0.36, 0.6, 0.08, 0.44]] as const) m.box(w, 0.1, 0.34, x, y, z, { all: 0x2a2a48, front: paint(w, 0.1, (p, pw) => (p.rect(0, 0, pw, 2, 0x2a2a48), p.px(1, 1, 0x7dffb0, 1.6), p.px(3, 1, 0xff5a6a, blink(7)))) });

  // A truss over all of it, with four lamps that can't agree on a colour.
  const [top, reach] = [2.96, 2.26];
  for (const x of [-reach, reach]) for (const z of [-0.36, -0.14]) m.box(0.05, top, 0.05, x, 0, z, STEEL);
  for (const [y, z] of [[top, -0.36], [top, -0.14], [top - 0.22, -0.25]] as const) m.box(reach * 2 + 0.05, 0.05, 0.05, 0, y, z, STEEL);
  for (let k = 0; k < 12; k++) {
    const [a, b] = [-reach + (k / 12) * reach * 2, -reach + ((k + 1) / 12) * reach * 2];
    m.limb([a, k % 2 ? top - 0.2 : top + 0.02, -0.25], [b, k % 2 ? top + 0.02 : top - 0.2, -0.25], 0.016, 0.016, darker(STEEL, 0.2), 3);
  }
  for (const [k, c] of [CYAN, 0xf8df5b, 0xa878ff, PINK].entries()) {
    const x = -1.65 + k * 1.1;
    m.box(0.05, 0.16, 0.05, x, top - 0.34, -0.2, IRON), m.prism(0.26, [[0.16, top - 0.72], [0.2, top - 0.46], [-0.12, top - 0.36], [-0.16, top - 0.6]], [[c, blink((k % 4) as 0)], IRON, IRON, [lighter(c, 0.3), blink((k % 4) as 0)]], IRON, x);
  }
};

/** Red velvet, very serious. You can walk around it. */
export const queue: Maker = m => {
  const posts = [-2.4, -0.8, 0.8, 2.4];
  for (const x of posts) m.lathe([[0.16, 0], [0.15, 0.04], [0.03, 0.07], [0.03, 0.84], [0.055, 0.86], [0.055, 0.94], [0.02, 0.98]], x, 0, 0xd8c070, 0xfff0b0, 7);
  for (let k = 1; k < posts.length; k++) m.hose(hanging([posts[k - 1]! + 0.04, 0.82, 0], [posts[k]! - 0.04, 0.82, 0], 0.24, 8), 0.035, 0xd82a6a, 5);
};

/** Fifty cubic centimetres of freedom. */
export const scooter: Maker = (m, color) => {
  const [DARK, light] = [darker(color, 0.4), lighter(color, 0.35)];
  wheel(m, 0, 0.24, -0.52, 0.24, 0.12, 0xc8d0e4), wheel(m, 0, 0.24, 0.6, 0.24, 0.11, 0xc8d0e4);
  // Engine cover, the board for your feet, and the shield that keeps the puddles off your knees.
  const cover = paint(0.86, 0.5, (p, w, h) => {
    p.rect(0, 0, w, h, color), p.rect(0, 0, w, 2, DARK), p.rect(0, h - 1, w, 1, light), p.rect(3, 4, 7, 1, light), p.rect(5, 2, 1, 2, INK), p.rect(7, 2, 1, 2, INK);
  });
  m.prism(0.36, [[-0.1, 0.26], [-0.08, 0.6], [-0.2, 0.7], [-0.74, 0.72], [-0.88, 0.62], [-0.84, 0.44], [-0.66, 0.34]], [color, color, null, light, color, DARK, null], cover);
  m.box(0.12, 0.06, 0.04, 0, 0.56, -0.89, [0xff3a4a, 1.2]), m.box(0.2, 0.12, 0.03, 0, 0.4, -0.88, { all: 0xf4f0e4, back: paint(0.2, 0.12, p => (p.rect(0, 0, 4, 2, 0xf4f0e4), p.rect(1, 0, 1, 1, 0x3f9a5a), p.rect(2, 1, 1, 1, 0x3f9a5a))) });
  m.box(0.34, 0.07, 0.52, 0, 0.22, 0.14, { all: DARK, top: 0x3a3450 });
  m.prism(0.42, [[0.44, 0.24], [0.4, 0.66], [0.3, 0.98], [0.24, 0.98], [0.32, 0.66], [0.36, 0.24]], [color, paint(0.42, 0.34, (p, w, h) => (p.rect(0, 0, w, h, color), p.rect(3, 1, 1, h - 1, light), p.rect(1, h - 1, w - 2, 1, light))), light, darker(color, 0.2), darker(color, 0.2), null], color);
  m.box(0.3, 0.11, 0.64, 0, 0.7, -0.46, { all: 0x2a1c2c, top: paint(0.3, 0.64, (p, w, h) => (p.rect(0, 0, w, h, 0x4a3040), p.rect(0, 5, w, 1, 0x2a1c2c), p.rect(1, h - 2, 2, 1, 0x7a5868))) });
  m.limb([0, 0.24, 0.6], [0, 0.98, 0.32], 0.035, 0.035, STEEL, 5);
  m.prism(0.17, [[0.9, 0.3], [0.8, 0.48], [0.6, 0.55], [0.4, 0.46], [0.42, 0.42], [0.6, 0.5], [0.76, 0.44], [0.85, 0.28]], [color, color, light, null, null, null, null, null], color);
  m.box(0.22, 0.17, 0.18, 0, 0.96, 0.32, { all: color, top: light, front: paint(0.22, 0.17, p => (p.rect(0, 0, 4, 3, color), p.rect(1, 0, 2, 2, 0xfff2cc, 1.2))) });
  m.limb([-0.3, 1.08, 0.26], [0.3, 1.08, 0.26], 0.02, 0.02, STEEL, 4);
  for (const s of [-1, 1]) m.box(0.11, 0.05, 0.05, s * 0.27, 1.055, 0.26, 0x1c1628), m.limb([s * 0.2, 1.08, 0.26], [s * 0.27, 1.27, 0.24], 0.012, 0.012, STEEL, 3), m.box(0.12, 0.08, 0.03, s * 0.28, 1.25, 0.24, { all: 0x1c1628, back: 0xb8d8f0 });
  m.limb([0.16, 0.24, -0.16], [0.24, 0, -0.1], 0.016, 0.016, STEEL, 3);
};

/** Please. */
export const noParking: Maker = m => {
  const sign = new Picture(12, 12);
  sign.disc(5.5, 5.5, 5.9, 0xf4f4ff, 0.3), sign.disc(5.5, 5.5, 5.4, 0xe0282a, 0.45), sign.disc(5.5, 5.5, 3.6, 0x2450c8, 0.45);
  for (let k = -3; k <= 3; k++) sign.rect(5 + k, 5 - k, 2, 1, 0xe0282a, 0.45);
  m.lathe([[0.2, 0], [0.18, 0.12], [0.05, 0.16]], 0, 0, 0xd0a83a, 0xd0a83a, 8), m.tube(0.025, 0.025, 1.6, 0, 0.14, 0, 0xe8ecf8, null, 5);
  m.cutout(sign, 0, 1.52, 0.05), m.box(0.66, 0.24, 0.03, 0, 1.24, 0.04, { all: 0xf4f0e4, front: paint(0.66, 0.24, (p, w, h) => (p.rect(0, 0, w, h, 0xf4f0e4, 0.2), p.rect(1, 2, 3, 1, 0x3a3450), p.rect(5, 2, 4, 1, 0x3a3450), p.rect(1, 1, 6, 1, 0x8a84a8))) });
};
