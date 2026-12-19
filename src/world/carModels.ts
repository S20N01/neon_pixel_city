/**
 * The cars: low-poly shells wearing hand-painted skins, 16 texels per metre
 * like the buildings around them. Every model faces −z and is one mesh, so a
 * whole kind of car is one instanced draw call with its windows, lights,
 * wheels and dirt included.
 *
 * A skin is a sheet of flat views (side, top, front, back, wheel). Each face
 * of the shell takes its texels from the view it faces.
 */
import * as THREE from 'three';
import { NEON } from '../config';
import { Rng } from '../core/rng';
import { darker, LIVE, lighter, PAINT, Picture } from '../render/picture';
import { FACADE } from './facade';

export type CarKind = 'sedan' | 'taxi' | 'van' | 'truck';

export interface CarModel {
  geometry: THREE.BufferGeometry;
  length: number;
  skin: Picture;
}

const TX = FACADE.texels;
const GLASS = 0x18203c;
const TRIM = 0x14141e;
const TYRE = 0x0c0c13;
/** Texels across the wheel view. */
const WHEEL_VIEW = 13;

/** The flat views of one kind of car. Views look at the car from outside; side and top have the front at the left. */
interface Views {
  side: Picture;
  top: Picture;
  front: Picture;
  back: Picture;
  wheel: Picture;
  /** Something extra: a taxi sign, a truck's advert. */
  extra: Picture;
}

type Point = readonly [x: number, y: number, z: number];
type ToTexel = (p: Point) => readonly [number, number];

/** Collects flat faces and their place on the skin. */
class Shell {
  private readonly position: number[] = [];
  private readonly uv: number[] = [];
  /** Wheel vertices: z of the axle and the wheel's radius. Zero elsewhere. */
  private readonly axle: number[] = [];
  private readonly sheet: Picture;
  private readonly at: Record<keyof Views, readonly [number, number]>;

  constructor(private readonly views: Views, private readonly length: number, private readonly width: number) {
    const { side, top, front, back, wheel, extra } = views;
    const gap = 2;
    const right = Math.max(side.width, top.width) + gap;
    const upper = Math.max(side.height, front.height, back.height) + gap;
    this.at = {
      side: [0, 0],
      top: [0, upper],
      front: [right, 0],
      back: [right + front.width + gap, 0],
      wheel: [right, upper],
      extra: [right + wheel.width + gap, upper],
    };
    this.sheet = new Picture(
      right + Math.max(front.width + gap + back.width, wheel.width + gap + extra.width),
      upper + Math.max(top.height, wheel.height, extra.height),
    );
    for (const k of Object.keys(this.at) as (keyof Views)[]) this.sheet.blit(this.at[k][0], this.at[k][1], views[k]);
  }

  /** A flat convex polygon, corners counter-clockwise seen from outside. */
  face(points: readonly Point[], view: keyof Views, toTexel: ToTexel, axle: readonly [number, number] = [0, 0]): void {
    const [ox, oy] = this.at[view];
    const v = this.views[view];
    for (let i = 2; i < points.length; i++) {
      for (const p of [points[0]!, points[i - 1]!, points[i]!]) {
        const [tx, ty] = toTexel(p);
        // A hair inside the view, so an edge never picks up its neighbour.
        const u = ox + Math.min(Math.max(tx, 0.02), v.width - 0.02);
        const w = oy + Math.min(Math.max(ty, 0.02), v.height - 0.02);
        this.position.push(...p);
        this.uv.push(u / this.sheet.width, w / this.sheet.height);
        this.axle.push(...axle);
      }
    }
  }

  private readonly fromSide: ToTexel = ([, y, z]) => [(z + this.length / 2) * TX, y * TX];
  private readonly fromTop: ToTexel = ([x, , z]) => [(z + this.length / 2) * TX, (x + this.width / 2) * TX];
  private readonly fromFront: ToTexel = ([x, y]) => [(this.width / 2 - x) * TX, y * TX];
  private readonly fromBack: ToTexel = ([x, y]) => [(this.width / 2 + x) * TX, y * TX];

  /**
   * A body given by its outline from the side: corners [z, y, half width]
   * from the front bumper over the top to the back.
   */
  hull(outline: readonly (readonly [z: number, y: number, half: number])[], sides = true): void {
    for (let i = 1; i < outline.length; i++) {
      const [z0, y0, h0] = outline[i - 1]!;
      const [z1, y1, h1] = outline[i]!;
      const quad: Point[] = [[-h0, y0, z0], [-h1, y1, z1], [h1, y1, z1], [h0, y0, z0]];
      const steep = Math.abs(y1 - y0) > Math.abs(z1 - z0) * 1.4;
      if (!steep) this.face(quad, 'top', this.fromTop);
      else if (y1 > y0) this.face(quad, 'front', this.fromFront);
      else this.face(quad, 'back', this.fromBack);
    }
    if (!sides) return;
    this.face(outline.map(([z, y, h]): Point => [h, y, z]), 'side', this.fromSide);
    this.face(outline.map(([z, y, h]): Point => [-h, y, z]).reverse(), 'side', this.fromSide);
  }

  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, view: keyof Views, toTexel: ToTexel): void {
    this.face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], view, toTexel);
    this.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], view, toTexel);
    this.face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], view, toTexel);
    this.face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], view, toTexel);
    this.face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], view, toTexel);
  }

  /** The dark underside, which puddles get to see. */
  belly(y: number, z0: number, z1: number, half: number, dark: readonly [number, number]): void {
    this.face([[-half, y, z0], [half, y, z0], [half, y, z1], [-half, y, z1]], 'side', () => dark);
  }

  /** A pair of wheels; `out` is how far their faces stand from the centre line. */
  wheels(z: number, radius: number, out: number, thick: number): void {
    const N = 10;
    const rim = (k: number): readonly [number, number] => {
      const a = ((k + 0.5) / N) * Math.PI * 2;
      return [radius + Math.sin(a) * radius, z + Math.cos(a) * radius];
    };
    const centre = WHEEL_VIEW / 2;
    const scale = (WHEEL_VIEW / 2 - 0.3) / radius;
    const onWheel: ToTexel = ([, y, pz]) => [centre + (pz - z) * scale, centre + (y - radius) * scale];
    const onTyre: ToTexel = () => [centre, 0.5];
    const ring = Array.from({ length: N }, (_, k) => rim(k));
    const axle = [z, radius] as const;
    for (const s of [-1, 1]) {
      const cap = ring.map(([y, pz]): Point => [s * out, y, pz]);
      this.face(s > 0 ? cap.slice().reverse() : cap, 'wheel', onWheel, axle);
      ring.forEach(([y0, pz0], k) => {
        const [y1, pz1] = ring[(k + 1) % N]!;
        const inner = s * (out - thick);
        const quad: Point[] = [[s * out, y0, pz0], [inner, y0, pz0], [inner, y1, pz1], [s * out, y1, pz1]];
        this.face(s > 0 ? quad.reverse() : quad, 'wheel', onTyre, axle);
      });
    }
  }

  finish(): CarModel {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geometry.setAttribute('aAxle', new THREE.Float32BufferAttribute(this.axle, 2));
    geometry.computeVertexNormals();
    return { geometry, length: this.length, skin: this.sheet };
  }
}

// ── Painting helpers ────────────────────────────────────────────

/** Panel work: the shoulder catches the light, the lower doors fall into shade. Greys, coloured by the car's paint. */
function panels(p: Picture, y0: number, y1: number): void {
  const tall = y1 - y0;
  for (let y = y0; y < y1; y++) {
    const t = (y - y0) / tall;
    const g = y >= y1 - 2 ? 0xff : y === y1 - 3 ? 0xb0 : t > 0.45 ? 0xdc : t > 0.2 ? 0xc0 : 0x98;
    p.rect(0, y, p.width, 1, (g << 16) | (g << 8) | g, PAINT);
  }
}

function glass(p: Picture, x: number, y: number, w: number, h: number): void {
  p.rect(x, y, w, h, GLASS);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const d = (x + i + y + j) % 17;
      if (d < 4) p.px(x + i, y + j, 0x34436e);
      else if (d === 5) p.px(x + i, y + j, 0x5068a0);
    }
  }
}

/** Beads of rain on the panels facing up. */
function beads(p: Picture, rng: Rng, n: number): void {
  for (let k = 0; k < n; k++) p.px(rng.int(1, p.width - 2), rng.int(1, p.height - 2), rng.chance(0.5) ? 0x8fa2d0 : 0x6a7cae);
}

function arch(p: Picture, cx: number, r: number): void {
  p.disc(cx, r - 1, r, TRIM);
  p.rect(Math.floor(cx - r), 0, Math.ceil(r * 2), Math.floor(r * 0.7), TRIM);
}

function wheelView(rim: number, spokes: number): Picture {
  const p = new Picture(WHEEL_VIEW, WHEEL_VIEW);
  const c = (WHEEL_VIEW - 1) / 2;
  p.rect(0, 0, WHEEL_VIEW, WHEEL_VIEW, TYRE);
  p.disc(c, c, 4.3, darker(rim, 0.6));
  for (let k = 0; k < spokes; k++) {
    const a = (k / spokes) * Math.PI * 2 + 0.4;
    p.line(c, c, Math.round(c + Math.cos(a) * 3.6), Math.round(c + Math.sin(a) * 3.6), rim);
  }
  p.disc(c, c, 4.4, lighter(rim, 0.2), 0, 3.5);
  p.disc(c, c, 1, lighter(rim, 0.45));
  return p;
}

/** Digits in 2×3 texels, two bits per row from the top. */
const TINY: Record<string, readonly number[]> = { 1: [1, 1, 1], 2: [3, 1, 2], 4: [2, 3, 1], 5: [1, 2, 3], 7: [3, 1, 1] };

/** Number plate, 12 wide. */
function plate(p: Picture, x: number, y: number, digits: string): void {
  p.rect(x, y, 12, 5, 0xe8e6d8, 0.2);
  [...digits].forEach((d, k) => TINY[d]!.forEach((bits, row) => {
    for (const col of [0, 1]) if (bits & (2 >> col)) p.px(x + 1 + k * 3 - (k > 1 ? 0 : 1) + col, y + 3 - row, 0x1a2a52, 0.05);
  }));
}

const HEADLIGHT = 0xfff2d8;
const TAIL = 0xff2034;

// ── Sedan and taxi ──────────────────────────────────────────────

function sedan(taxi: boolean): CarModel {
  const L = 4.4;
  const W = 1.875;
  const rng = new Rng(taxi ? 12 : 11);
  const side = new Picture(70, 25);
  panels(side, 4, 16);
  side.rect(0, 3, 70, 3, TRIM);
  // Doors: shut lines, handles, and a crease running through them.
  for (const x of [22, 38, 53]) side.rect(x, 6, 1, 10, 0x50505a, PAINT);
  side.rect(22, 6, 32, 1, 0x50505a, PAINT);
  for (const x of [33, 48]) side.rect(x, 12, 4, 1, 0xd8dcea), side.rect(x, 11, 4, 1, 0x50505a, PAINT);
  arch(side, 13.5, 7.2);
  arch(side, 56.5, 7.2);
  if (taxi) {
    for (let x = 22; x < 54; x++) for (let y = 8; y < 12; y++) if ((x >> 1) % 2 === (y >> 1) % 2) side.px(x, y, TRIM);
  }
  // Glasshouse: pillars in paint, and the people inside as silhouettes.
  glass(side, 12, 16, 50, 8);
  for (const x of [26, 45]) {
    side.rect(x, 16, 4, 3, 0x0b0e1c);
    if (x === 26) side.disc(x + 1.5, 20, 2, 0x0b0e1c);
  }
  side.rect(37, 16, 3, 9, 0x8a8a8a, PAINT);
  side.rect(20, 16, 2, 9, 0x8a8a8a, PAINT);
  side.rect(54, 16, 6, 9, 0xb8b8b8, PAINT);
  side.rect(0, 23, 70, 2, 0xd0d0d0, PAINT);
  side.rect(0, 11, 3, 3, HEADLIGHT, 1.4);
  side.rect(3, 12, 2, 1, 0xff955c, 1.2);
  side.rect(67, 12, 3, 2, TAIL, LIVE);

  const top = new Picture(70, 30);
  top.rect(0, 0, 70, 30, 0xe2e2e2, PAINT);
  // Bonnet with a raised middle, then the cowl.
  top.rect(0, 0, 2, 30, 0xa8a8a8, PAINT);
  for (const y of [6, 23]) top.rect(3, y, 16, 1, 0x9a9a9a, PAINT);
  top.rect(3, 7, 16, 16, 0xf4f4f4, PAINT);
  top.rect(8, 13, 5, 1, TRIM);
  top.rect(8, 16, 5, 1, TRIM);
  // Windscreen: sky at the top, dashboard glow at the bottom, wipers parked.
  glass(top, 20, 0, 13, 30);
  top.rect(20, 0, 2, 30, TRIM);
  top.rect(22, 4, 1, 10, 0x05070f);
  top.rect(22, 16, 1, 10, 0x05070f);
  top.rect(23, 20, 2, 3, 0x42e8e0, 0.7);
  top.disc(28, 21, 2, 0x0b0e1c);
  // Roof, sunroof, rear window, boot.
  top.rect(33, 0, 18, 30, 0xf2f2f2, PAINT);
  top.rect(33, 0, 1, 30, 0xffffff, PAINT);
  if (!taxi) top.rect(36, 8, 8, 14, 0x10152a), top.box(36, 8, 8, 14, 0x9a9a9a, PAINT), top.rect(38, 10, 1, 8, 0x34436e);
  glass(top, 51, 0, 9, 30);
  top.rect(59, 0, 1, 30, TRIM);
  for (let y = 4; y < 27; y += 4) top.rect(53, y, 4, 1, 0x2a3458);
  top.rect(60, 0, 10, 30, 0xd8d8d8, PAINT);
  top.rect(61, 2, 1, 26, 0x8a8a8a, PAINT);
  top.rect(67, 1, 3, 28, 0xffffff, PAINT);
  beads(top, rng, 70);

  const front = new Picture(30, 25);
  panels(front, 8, 16);
  front.rect(0, 3, 30, 6, TRIM);
  front.rect(8, 9, 14, 4, 0x1c1e2c);
  for (let x = 9; x < 21; x += 2) front.rect(x, 9, 1, 4, 0x3c4058);
  front.rect(0, 12, 30, 1, 0xd8dcea, 0.1);
  for (const x of [1, 22]) {
    front.rect(x, 9, 7, 4, 0x2a2e44);
    front.rect(x, 10, 7, 2, HEADLIGHT, 3);
    front.rect(x + 1, 12, 5, 1, 0xbfe4ff, 1.6);
  }
  plate(front, 9, 4, taxi ? '2417' : '7142');
  front.rect(3, 5, 3, 2, 0xff955c, 0.9);
  front.rect(24, 5, 3, 2, 0xff955c, 0.9);

  const back = new Picture(30, 25);
  panels(back, 6, 16);
  back.rect(0, 3, 30, 4, TRIM);
  // A light bar right across, the way every car has one now.
  back.rect(0, 11, 30, 4, 0x1a0a14);
  back.rect(1, 12, 28, 2, TAIL, LIVE);
  plate(back, 9, 6, taxi ? '2417' : '7142');
  back.rect(4, 4, 3, 1, 0x8f93a8);
  back.rect(23, 4, 3, 1, 0x8f93a8);

  const extra = new Picture(21, 9);
  if (taxi) {
    extra.rect(0, 0, 21, 9, 0xf8df5b, 0.95);
    extra.box(0, 0, 21, 9, TRIM);
    extra.text(3, 2, 'TAXI', 0x1a1408, 0.05);
  }

  const shell = new Shell({ side, top, front, back, wheel: wheelView(0xa8aec4, 5), extra }, L, W);
  shell.hull([[-2.18, 0.22, 0.86], [-2.2, 0.66, 0.92], [-2.06, 0.82, 0.92], [-0.95, 0.97, 0.92], [1.5, 0.99, 0.92], [2.12, 0.95, 0.92], [2.2, 0.8, 0.92], [2.17, 0.22, 0.86]]);
  shell.hull([[-0.95, 0.97, 0.86], [-0.16, 1.47, 0.68], [0.98, 1.47, 0.68], [1.52, 0.99, 0.84]]);
  shell.belly(0.22, -2.18, 2.17, 0.86, [35, 4]);
  for (const z of [-1.35, 1.35]) shell.wheels(z, 0.34, 0.95, 0.24);
  // Mirrors, painted like the shoulder line.
  for (const s of [-1, 1]) shell.box(s * 0.98 - 0.09, s * 0.98 + 0.09, 0.98, 1.12, -0.72, -0.6, 'side', () => [30, 14.5]);
  if (taxi) {
    const onSign: ToTexel = ([x, y, z]) => [(z < 0.35 ? -x : x) * TX + 10.5, (y - 1.46) * TX];
    shell.box(-0.62, 0.62, 1.46, 1.98, 0.26, 0.44, 'extra', onSign);
  }
  return shell.finish();
}

// ── Delivery van ────────────────────────────────────────────────

const CAT_FACE = [
  '.#.......#.',
  '.##.....##.',
  '.#########.',
  '###########',
  '##o##.##o##',
  '##o#####o##',
  '####.#.####',
  '.####.####.',
  '..#######..',
];

function van(): CarModel {
  const L = 4.4;
  const W = 1.875;
  const rng = new Rng(13);
  const side = new Picture(70, 31);
  panels(side, 4, 31);
  side.rect(0, 3, 70, 3, TRIM);
  side.rect(0, 28, 70, 3, 0xffffff, PAINT);
  // Two stripes and the company's cat.
  side.rect(0, 12, 70, 2, NEON.yellow);
  side.rect(0, 10, 70, 1, 0x2f9a8a);
  side.disc(50.5, 20, 7.6, 0xf8df5b);
  side.sprite(45, 16, CAT_FACE, { '#': [0x1a1626, 0], o: [0xf8df5b, 0] });
  for (const x of [13, 27, 43]) side.rect(x, 6, 1, 23, 0x50505a, PAINT);
  side.rect(28, 25, 42, 1, 0x70707a, PAINT);
  side.rect(22, 15, 4, 1, 0xd8dcea);
  side.rect(29, 15, 4, 1, 0xd8dcea);
  glass(side, 14, 17, 12, 10);
  side.rect(18, 17, 4, 4, 0x0b0e1c);
  side.disc(19.5, 22, 2, 0x0b0e1c);
  arch(side, 12.5, 7);
  arch(side, 56.5, 7);
  side.rect(0, 9, 2, 4, HEADLIGHT, 1.4);
  side.rect(68, 8, 2, 8, TAIL, LIVE);

  const top = new Picture(70, 30);
  top.rect(0, 0, 70, 30, 0xeaeaea, PAINT);
  glass(top, 3, 0, 10, 30);
  top.rect(3, 4, 1, 10, 0x05070f);
  top.rect(3, 16, 1, 10, 0x05070f);
  for (let x = 18; x < 68; x += 8) top.rect(x, 1, 1, 28, 0xb4b4b4, PAINT);
  // Roof rack with a ladder on it.
  for (const y of [5, 24]) top.rect(16, y, 50, 1, 0x3a3e54);
  for (const y of [10, 15]) top.rect(20, y, 42, 1, 0xb8bccc);
  for (let x = 21; x < 62; x += 4) top.rect(x, 10, 1, 6, 0x9a9eb0);
  beads(top, rng, 80);

  const front = new Picture(30, 31);
  panels(front, 7, 31);
  front.rect(0, 3, 30, 5, TRIM);
  glass(front, 2, 17, 26, 11);
  front.rect(2, 16, 26, 1, TRIM);
  front.rect(6, 17, 5, 5, 0x0b0e1c);
  front.disc(8.5, 23, 2.2, 0x0b0e1c);
  front.rect(17, 17, 3, 2, 0x42e8e0, 0.6);
  front.rect(10, 11, 10, 2, 0x1c1e2c);
  for (const x of [2, 23]) {
    front.rect(x, 9, 5, 5, 0x2a2e44);
    front.disc(x + 2, 11, 2.1, HEADLIGHT, 2.8);
  }
  plate(front, 9, 4, '4271');

  const back = new Picture(30, 31);
  panels(back, 6, 31);
  back.rect(0, 3, 30, 4, TRIM);
  back.rect(15, 7, 1, 22, 0x50505a, PAINT);
  glass(back, 4, 19, 9, 7);
  glass(back, 18, 19, 9, 7);
  back.rect(0, 12, 30, 2, NEON.yellow);
  for (const x of [1, 26]) back.rect(x, 8, 3, 8, TAIL, LIVE), back.rect(x, 8, 3, 2, 0xff955c, 0.7);
  plate(back, 9, 6, '4271');

  const shell = new Shell({ side, top, front, back, wheel: wheelView(0x8f93a8, 8), extra: new Picture(1, 1) }, L, W);
  shell.hull([[-2.14, 0.22, 0.86], [-2.2, 0.95, 0.92], [-2.02, 1.12, 0.92], [-1.42, 1.78, 0.84], [-1.2, 1.88, 0.82], [2.08, 1.9, 0.84], [2.18, 1.78, 0.88], [2.2, 0.8, 0.92], [2.17, 0.22, 0.86]]);
  shell.belly(0.22, -2.14, 2.17, 0.86, [35, 4]);
  for (const z of [-1.42, 1.35]) shell.wheels(z, 0.33, 0.95, 0.24);
  for (const s of [-1, 1]) shell.box(s * 1.02 - 0.08, s * 1.02 + 0.08, 1.05, 1.35, -1.72, -1.62, 'side', () => [2, 2]);
  return shell.finish();
}

// ── Box truck ───────────────────────────────────────────────────

const KOI = [
  '......oooo..............',
  '....ooooooooo.......o...',
  '..wwwwooooooowww...oo...',
  '.wkwwwwoooowwwwwwwooo...',
  'wwwwwwwwwwwwwooowwooo...',
  '.wwwwwwwwwwwoooooww.oo..',
  '..wwwooowwwwwooww....o..',
  '....ooo...wwww..........',
  '.....oo.....oo..........',
];

function truck(): CarModel {
  const L = 6;
  const W = 2;
  const rng = new Rng(14);
  const side = new Picture(96, 43);
  side.rect(0, 0, 96, 43, TRIM);
  // Cab.
  const cab = new Picture(27, 34);
  panels(cab, 6, 34);
  cab.rect(0, 5, 27, 2, TRIM);
  glass(cab, 6, 20, 14, 10);
  cab.rect(9, 20, 4, 4, 0x0b0e1c);
  cab.disc(10.5, 25, 2.2, 0x0b0e1c);
  cab.rect(4, 8, 1, 23, 0x50505a, PAINT);
  cab.rect(21, 8, 1, 23, 0x50505a, PAINT);
  cab.rect(17, 17, 4, 1, 0xd8dcea);
  cab.rect(0, 11, 2, 4, HEADLIGHT, 1.4);
  side.blit(0, 0, cab);
  arch(side, 13.5, 8.6);
  // Underneath the box: tank, side guard, mudflap.
  side.rect(28, 5, 14, 6, 0x4a4e64);
  side.rect(28, 9, 14, 1, 0x747a94);
  for (let x = 44; x < 62; x += 3) side.rect(x, 6, 2, 4, 0x6a5a20);
  side.rect(93, 4, 2, 6, 0x2a2c3a);

  const top = new Picture(96, 32);
  top.rect(0, 0, 96, 32, 0xe8e8e8, PAINT);
  glass(top, 0, 0, 5, 32);
  top.rect(8, 9, 8, 14, 0xb4b4b4, PAINT);
  top.rect(27, 0, 69, 32, 0xb9bdd0);
  for (let x = 30; x < 96; x += 9) top.rect(x, 0, 1, 32, 0x8f94ac);
  top.rect(27, 0, 69, 1, 0xe4e7f4);
  top.rect(27, 31, 69, 1, 0xe4e7f4);
  top.rect(27, 8, 7, 16, 0x6a6f88); // the cooling unit
  for (let y = 10; y < 23; y += 2) top.rect(28, y, 5, 1, 0x3c4058);
  beads(top, rng, 110);

  const front = new Picture(32, 43);
  panels(front, 8, 34);
  front.rect(0, 4, 32, 5, TRIM);
  glass(front, 2, 20, 28, 11);
  front.rect(2, 19, 28, 1, TRIM);
  front.rect(7, 20, 5, 4, 0x0b0e1c);
  front.disc(9.5, 25, 2.4, 0x0b0e1c);
  front.rect(9, 13, 14, 3, 0x1c1e2c);
  for (const x of [1, 25]) front.rect(x, 10, 6, 5, 0x2a2e44), front.rect(x, 11, 6, 3, HEADLIGHT, 2.8);
  plate(front, 10, 5, '1574');
  // The front of the box shows above the cab, with running lights.
  front.rect(0, 33, 32, 10, 0xb9bdd0);
  front.rect(0, 33, 32, 2, 0x8f94ac);
  for (const x of [1, 7, 15, 23, 29]) front.rect(x, 40, 2, 1, 0xff955c, 2.4);

  const back = new Picture(32, 43);
  back.rect(0, 0, 32, 43, 0xb9bdd0);
  back.rect(0, 4, 32, 7, TRIM);
  back.box(0, 11, 32, 32, 0x8f94ac);
  back.rect(15, 12, 2, 30, 0x6a6f88);
  for (const x of [11, 20]) back.rect(x, 13, 1, 28, 0xe4e7f4), back.rect(x - 1, 20, 3, 2, 0x4a4e64);
  for (let x = 1; x < 31; x += 4) back.rect(x, 12, 2, 2, 0xff4030, 0.5);
  for (const x of [1, 26]) back.rect(x, 6, 5, 3, TAIL, LIVE);
  for (const x of [2, 15, 28]) back.rect(x, 41, 2, 1, TAIL, 1.6);
  plate(back, 10, 5, '1574');

  // The box's flank, readable on both sides: koi over waves.
  const extra = new Picture(68, 30);
  extra.rect(0, 0, 68, 30, 0x20356a, 0.12);
  for (let x = 0; x < 68; x++) {
    const y = 6 + Math.round(Math.sin(x * 0.46) * 1.6);
    extra.rect(x, 0, 1, y, 0x2f6fb0, 0.14);
    extra.px(x, y, 0x9fe4f0, 0.4);
    const low = 3 + Math.round(Math.sin(x * 0.46 + 2) * 1.2);
    extra.px(x, low, 0x6fc0e0, 0.3);
  }
  extra.sprite(5, 13, KOI, { o: [0xff7a3c, 0.5], w: [0xfff4ea, 0.45], k: [0x10142a, 0] });
  extra.text(33, 17, 'KOI', 0xffffff, 0.9, 2);
  extra.text(33, 10, 'EXPRESS', 0xf8df5b, 0.9);
  extra.box(0, 0, 68, 30, 0xb9bdd0);
  for (let x = 4; x < 66; x += 12) extra.rect(x, 28, 2, 1, 0xff955c, 2.4);

  const shell = new Shell({ side, top, front, back, wheel: wheelView(0xb8bccc, 6), extra }, L, W);
  shell.hull([[-2.96, 0.35, 0.92], [-3, 1.2, 0.95], [-2.72, 2.04, 0.9], [-1.34, 2.1, 0.92], [-1.33, 0.35, 0.92]]);
  // Chassis, then the box with its own flank pictures.
  shell.hull([[-1.33, 0.42, 0.7], [-1.33, 0.75, 0.7], [2.98, 0.75, 0.7], [2.98, 0.42, 0.7]]);
  const z0 = -1.26;
  const z1 = 2.99;
  shell.hull([[z0, 0.75, 1], [z0, 2.64, 1], [z1, 2.64, 1], [z1, 0.75, 1]], false);
  const flank: ToTexel = ([x, y, z]) => [x < 0 ? (z - z0) * TX : (z1 - z) * TX, (y - 0.75) * TX];
  shell.face([[1, 0.75, z0], [1, 2.64, z0], [1, 2.64, z1], [1, 0.75, z1]], 'extra', flank);
  shell.face([[-1, 0.75, z1], [-1, 2.64, z1], [-1, 2.64, z0], [-1, 0.75, z0]], 'extra', flank);
  shell.belly(0.35, -2.96, -1.33, 0.92, [40, 2]);
  shell.belly(0.74, -1.26, 2.99, 1, [40, 2]);
  for (const z of [-2.15, 1.55, 2.4]) shell.wheels(z, 0.4, z < 0 ? 0.98 : 1, 0.28);
  for (const s of [-1, 1]) shell.box(s * 1.08 - 0.08, s * 1.08 + 0.08, 1.35, 1.8, -2.92, -2.8, 'side', () => [40, 2]);
  return shell.finish();
}

export const buildCarModel = (kind: CarKind): CarModel => (kind === 'van' ? van() : kind === 'truck' ? truck() : sedan(kind === 'taxi'));
