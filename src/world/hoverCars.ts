/**
 * What flies over the city: cabs, private cars and the vans of the courier's
 * own company. From the pavement you mostly see their bellies, so that is
 * where a good part of the paint went. All of them face +z.
 */
import { NEON } from '../config';
import { FACES } from '../courier/PackFace';
import { bevel, paint } from '../render/brushes';
import { Modeller, type Model } from '../render/Modeller';
import { blink, darker, lighter, mixHex, PAINT, Picture, textWidth } from '../render/picture';
import { glare, INK } from '../render/stamps';

export type HoverKind = 'cab' | 'car' | 'van';

const TRIM = 0x1a1a2c;
const GLASS = 0x18203c;
const YELLOW = 0xf6b92c;
const VIOLET = 0x7a48c8;
const HEADLIGHT = 0xfff2d8;
const TAIL = 0xff2a40;
/** Half the length of a body, half its width. */
const LONG = 2.3;
const HALF = 0.95;

type Outline = readonly (readonly [z: number, y: number])[];

/** Turned upside down. Edges that lead down the back of a shape need it, or their picture stands on its head. */
function turned(p: Picture): Picture {
  const out = new Picture(p.width, p.height);
  for (let i = 0, n = p.width * p.height; i < n; i++) out.data.set(p.data.subarray(i * 4, i * 4 + 4), (n - 1 - i) * 4);
  return out;
}

/** Both flanks of a body. `at(x, w)` says where something `w` wide goes that is x from the tail. */
const flanks = (w: number, h: number, draw: (p: Picture, w: number, h: number, at: (x: number, w: number) => number) => void): { left: Picture; right: Picture } => ({
  left: paint(w, h, (p, pw, ph) => draw(p, pw, ph, x => x)),
  right: paint(w, h, (p, pw, ph) => draw(p, pw, ph, (x, wide) => pw - x - wide)),
});

/** One of the four rotors a car hangs on: a ring with blades in blue light. */
function rotor(): Picture {
  const p = new Picture(17, 17);
  p.disc(8, 8, 8.5, TRIM);
  p.disc(8, 8, 7, 0x1d6f9c, 0.5);
  p.disc(8, 8, 7, NEON.cyan, 1.3, 5.6);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    p.line(8, 8, Math.round(8 + Math.cos(a) * 5), Math.round(8 + Math.sin(a) * 5), INK);
  }
  p.disc(8, 8, 1.6, 0xd8fbff, 1.6);
  return p;
}

/** The underside, its front at the top of the picture. */
function belly(name: string, color: number): Picture {
  return paint(HALF * 2, LONG * 2 - 0.6, (p, w, h) => {
    // The rotors light it up from the sides.
    for (let x = 0; x < w; x++) p.rect(x, 0, 1, h, mixHex(0x3a4a86, 0x2a2c58, Math.min(x, w - 1 - x) / (w / 2)), 0.42 - (0.3 * Math.min(x, w - 1 - x)) / (w / 2));
    for (let y = 9; y < h; y += 13) p.rect(0, y, w, 1, 0x1a1c38, 0.1), p.rect(0, y + 1, w, 1, 0x5a68a8, 0.3);
    // Stripes to keep hands away from, at both ends.
    for (const y of [2, h - 6]) for (let x = 2; x < w - 2; x++) for (let j = 0; j < 4; j++) p.px(x, y + j, (x + j) % 8 < 4 ? 0xf8c83a : INK, (x + j) % 8 < 4 ? 0.25 : 0);
    const middle = Math.round(h / 2);
    const wide = textWidth(name);
    const x = Math.round((w - wide) / 2);
    p.rect(x - 3, middle - 6, wide + 6, 12, INK), p.box(x - 3, middle - 6, wide + 6, 12, darker(color, 0.4), 0.5);
    p.text(x, middle - 2, name, lighter(color, 0.3), 1.25);
    // Landing lights, and one that blinks for whoever flies below.
    for (const side of [5, w - 8]) p.rect(side, h - 12, 3, 2, HEADLIGHT, 1.3);
    p.rect(Math.floor(w / 2) - 1, 10, 3, 3, TAIL, blink(4));
  });
}

const lamps = (p: Picture, at: (x: number, w: number) => number, y: number): void => {
  p.rect(at(p.width - 4, 4), y, 4, 2, HEADLIGHT, 1.2), p.rect(at(0, 3), y, 3, 2, TAIL, 1.2);
};

const window = (w: number, h: number, post: number, look = 0): Picture =>
  paint(w, h, (p, pw, ph) => {
    p.rect(0, 0, pw, ph, GLASS, 0.1);
    glare(p, 0, 0, pw, ph, 0.3);
    p.box(0, 0, pw, ph, post, look);
  });

/** Four rotors on short arms, their light shining down. */
function rotors(m: Modeller, picture: Picture, body: number): void {
  const r = 0.46;
  for (const x of [-1.12, 1.12]) {
    for (const z of [-1.45, 1.4]) {
      m.lathe([[r * 0.86, 0], [r, 0.07], [r, 0.2], [r * 0.8, 0.27]], x, z, body, TRIM, 9);
      const rim = Array.from({ length: 9 }, (_, k) => (-k / 9) * Math.PI * 2);
      m.face(rim.map(a => [x + Math.sin(a) * r * 0.86, 0.005, z + Math.cos(a) * r * 0.86] as const), rim.map(a => [0.5 + Math.sin(a) / 2, 0.5 + Math.cos(a) / 2] as const), picture);
      m.box(0.5, 0.1, 0.34, x * 0.72, 0.21, z, TRIM);
    }
  }
}

const NOSE: Outline = [[1.95, 0.12], [2.3, 0.36], [2.18, 0.56], [1.05, 0.78], [-1.6, 0.8], [-2.2, 0.72], [-2.3, 0.4], [-1.95, 0.12]];
const CABIN: Outline = [[1.2, 0.76], [0.4, 1.26], [-0.8, 1.28], [-1.6, 0.78]];

function car(m: Modeller, cab: boolean): void {
  const [body, look] = cab ? [YELLOW, 0] : [0xe2e2e2, PAINT];
  const flat = (k: number): readonly [number, number] => [cab ? darker(body, k) : 0x010101 * Math.round(226 * (1 - k)), look];

  const front = paint(HALF * 2, 0.22, (p, w, h) => (p.rect(0, 0, w, h, TRIM), p.rect(1, 1, 8, 2, HEADLIGHT, 1.5), p.rect(w - 9, 1, 8, 2, HEADLIGHT, 1.5)));
  const back = paint(HALF * 2, 0.32, (p, w, h) => (p.rect(0, 0, w, h, TRIM), p.rect(1, 1, w - 2, 2, TAIL, 1.5)));
  const bonnet = paint(HALF * 2, 1.15, (p, w, h) => {
    p.rect(0, 0, w, h, flat(0)[0], look);
    for (const x of [6, w - 7]) p.rect(x, 1, 1, h - 2, flat(0.3)[0], look);
    if (cab) for (let x = 0; x < w; x += 4) p.rect(x + (x % 8 ? 0 : 2), 2, 2, 2, INK);
  });
  const boot = paint(HALF * 2, 0.6, (p, w, h) => (p.rect(0, 0, w, h, flat(0.08)[0], look), p.rect(3, 2, w - 6, 1, flat(0.4)[0], look)));
  const flank = flanks(LONG * 2, 0.68, (p, w, h, at) => {
    p.rect(0, 0, w, h, flat(0.2)[0], look), p.rect(0, h - 3, w, 2, flat(0)[0], look);
    p.rect(0, 0, w, 3, TRIM), p.rect(0, 4, w, 1, cab ? 0xfff0c0 : NEON.cyan, 0.9);
    if (cab) for (let x = 18; x < 56; x++) for (let y = 6; y < 9; y++) if (((x >> 1) + y) % 2) p.px(x, y, INK);
    // Doors.
    for (const x of [22, 38, 53]) p.rect(at(x, 1), 5, 1, h - 6, flat(0.5)[0], look);
    lamps(p, at, h - 5);
  });
  m.prism(HALF * 2, NOSE, [front, flat(0.1), bonnet, flat(0.05), boot, back, TRIM, belly(cab ? 'TAXI' : '042', cab ? 0xf8df5b : NEON.magenta)], flank);

  const roof = paint(1.5, 1.2, (p, w, h) => (bevel(p, 0, 0, w, h, flat(0)[0], look), p.rect(2, 2, w - 4, 1, flat(0.25)[0], look)));
  const glasshouse = flanks(2.8, 0.52, (p, w, h, at) => {
    p.rect(0, 0, w, h, GLASS, 0.15);
    glare(p, 0, 0, w, h, 0.35);
    p.disc(at(25, 5) + 2, 4, 2, INK), p.rect(at(25, 5), 0, 5, 3, INK);
    p.rect(at(20, 2), 0, 2, h, flat(0.2)[0], look), p.rect(0, h - 1, w, 1, flat(0)[0], look);
  });
  m.prism(1.5, CABIN, [window(1.5, 0.94, TRIM), roof, window(1.5, 0.94, TRIM), null], glasshouse);

  // Fins with lights at the tips: red on one side, green on the other, like on every plane.
  for (const s of [-1, 1]) {
    m.prism(0.09, [[-1.35, 0.78], [-1.95, 1.2], [-2.38, 1.2], [-2.18, 0.74]], [flat(0.15), flat(0), flat(0.3), null], flat(0.2), s * 0.84);
    m.box(0.12, 0.08, 0.2, s * 0.84, 1.18, -2.2, [s > 0 ? 0xff3048 : 0x40ff80, blink(s > 0 ? 4 : 5)]);
  }
  if (cab) {
    const sign = paint(1.15, 0.46, (p, w, h) => (p.rect(0, 0, w, h, 0xf8df5b, 1), p.box(0, 0, w, h, INK), p.text(Math.round((w - textWidth('TAXI')) / 2), 1, 'TAXI', 0x2a1c08, 0.05)));
    m.box(1.15, 0.46, 0.24, 0, 1.27, -0.2, { all: YELLOW, front: sign, back: sign });
  }
}

/** The courier's company: a big box with the same face on it. */
function van(m: Modeller): void {
  /** The box's face, `k` texels per LED. */
  const face = (p: Picture, x: number, y: number, k = 1): void => {
    p.rect(x, y, 10 * k + 4, 8 * k + 4, 0x191630), p.box(x, y, 10 * k + 4, 8 * k + 4, 0x0f0c20);
    FACES.calm[0]!.forEach((row, j) => [...row].forEach((ch, i) => {
      if (ch === '#') p.rect(x + 2 + i * k, y + 2 + (7 - j) * k, k, k, 0x2eeadf, 1.2);
    }));
  };
  const flank = flanks(LONG * 2, 1.46, (p, w, h, at) => {
    p.rect(0, 0, w, h, VIOLET);
    p.rect(0, 0, w, 3, TRIM), p.rect(0, 4, w, 1, 0xff5fae, 1);
    p.rect(0, h - 2, w, 2, lighter(VIOLET, 0.35));
    // The load behind yellow walls, the driver in front.
    const load = at(2, 47);
    p.rect(load, 6, 47, h - 9, 0xffb31f), p.box(load, 6, 47, h - 9, darker(0xffb31f, 0.3));
    face(p, load + 4, 7);
    p.text(load + 23, 14, 'NEKO', 0x3a1c5e), p.text(load + 23, 8, 'POST', 0x3a1c5e);
    const cab = at(54, 12);
    p.rect(cab, 11, 12, 9, GLASS, 0.15), glare(p, cab, 11, 12, 9, 0.35), p.disc(cab + 5.5, 15, 2, INK), p.rect(cab + 3, 11, 5, 3, INK);
    p.rect(at(51, 1), 5, 1, h - 7, darker(VIOLET, 0.5));
    lamps(p, at, 5);
  });
  const front = paint(HALF * 2, 0.34, (p, w, h) => (p.rect(0, 0, w, h, TRIM), p.rect(1, 1, 7, 3, HEADLIGHT, 1.5), p.rect(w - 8, 1, 7, 3, HEADLIGHT, 1.5)));
  const back = paint(HALF * 2, 1.2, (p, w, h) => {
    bevel(p, 0, 0, w, h, 0xffb31f);
    face(p, Math.round((w - 14) / 2), 5);
    p.rect(1, 1, 6, 2, TAIL, 1.5), p.rect(w - 7, 1, 6, 2, TAIL, 1.5);
  });
  const roof = paint(HALF * 2, 3.1, (p, w, h) => {
    p.rect(0, 0, w, h, 0xffb31f);
    for (let y = 6; y < h; y += 8) p.rect(0, y, w, 1, darker(0xffb31f, 0.2));
    p.rect(0, 0, w, 2, 0xff5fae, 0.9);
  });
  m.prism(HALF * 2, [[1.95, 0.12], [2.3, 0.4], [2.2, 0.72], [1.35, 1.5], [-2.2, 1.56], [-2.3, 0.4], [-1.95, 0.12]], [front, darker(VIOLET, 0.1), window(HALF * 2, 1.15, VIOLET), roof, turned(back), TRIM, belly('NEKO', 0xffb31f)], flank);
  for (const s of [-1, 1]) m.box(0.1, 0.1, 0.24, s * 0.86, 1.56, -2.05, [s > 0 ? 0xff3048 : 0x40ff80, blink(s > 0 ? 4 : 5)]);
}

export function hoverCarModel(kind: HoverKind): Model {
  const m = new Modeller();
  rotors(m, rotor(), kind === 'van' ? VIOLET : TRIM);
  if (kind === 'van') van(m);
  else car(m, kind === 'cab');
  return m.model();
}
