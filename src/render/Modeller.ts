/**
 * Builds painted low-poly things out of boxes, turned profiles, outlines and
 * limbs. Every face wears a picture, 16 texels per metre, and `model()` packs
 * those onto one sheet: whatever was built becomes a single mesh with a single
 * texture. Things stand on y = 0 and face +z unless turned.
 */
import * as THREE from 'three';
import { packPictures } from './atlas';
import { TX } from './brushes';
import { Picture, type Swatch } from './picture';

/** What a face wears: a picture, a flat colour, or a flat colour with a look (see picture.ts). */
export type Paint = Picture | Swatch | number;

/** Paints of a box. `sides` stands in for left, right, front and back, `all` for anything missing; `null` leaves a face out. */
export interface Faces {
  front?: Paint | null;
  back?: Paint | null;
  left?: Paint | null;
  right?: Paint | null;
  top?: Paint | null;
  bottom?: Paint | null;
  sides?: Paint | null;
  all?: Paint | null;
}
export type Skin = Paint | Faces;

export type Vec = readonly [x: number, y: number, z: number];

/** A finished thing: one geometry and the picture it wears. */
export interface Model {
  geometry: THREE.BufferGeometry;
  skin: Picture;
}

/** Triangles that end up in one mesh. */
export class Part {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly at: number[] = [];
  readonly picture: Picture[] = [];

  geometry(sheet: Picture, places: ReadonlyMap<Picture, readonly [number, number]>): THREE.BufferGeometry {
    const uv = new Float32Array(this.at.length);
    this.picture.forEach((p, i) => {
      const [x, y] = places.get(p)!;
      // A hair inside the picture, so an edge never picks up its neighbour.
      uv[i * 2] = (x + Math.min(Math.max(this.at[i * 2]! * p.width, 0.02), p.width - 0.02)) / sheet.width;
      uv[i * 2 + 1] = (y + Math.min(Math.max(this.at[i * 2 + 1]! * p.height, 0.02), p.height - 0.02)) / sheet.height;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
  }
}

export class Modeller {
  /** Where new faces go. */
  protected target = new Part();
  protected readonly frame = new THREE.Matrix4();
  protected turn = 0;
  private readonly swatches = new Map<string, Picture>();

  /** Everything built so far. */
  model(): Model {
    const { picture, at } = packPictures(this.target.picture);
    return { geometry: this.target.geometry(picture, at), skin: picture };
  }

  /** Builds something around its own origin, then puts it at (x, y, z), turned counter-clockwise by `turn`. */
  place(x: number, z: number, turn: number, build: () => void, y = 0): void {
    const frame = this.frame.clone();
    const before = this.turn;
    this.frame.multiply(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
    this.turn += turn;
    build();
    this.turn = before;
    this.frame.copy(frame);
  }

  /** Where a local point ends up. */
  protected point(p: Vec): THREE.Vector3 {
    return new THREE.Vector3(...p).applyMatrix4(this.frame);
  }

  private pictureOf(paint: Paint): Picture {
    if (paint instanceof Picture) return paint;
    const [color, look] = typeof paint === 'number' ? [paint, 0] : paint;
    const key = `${color}:${look}`;
    let p = this.swatches.get(key);
    if (!p) {
      p = new Picture(2, 2);
      p.rect(0, 0, 2, 2, color, look);
      this.swatches.set(key, p);
    }
    return p;
  }

  /**
   * A flat convex polygon, corners counter-clockwise seen from outside, each
   * with its place on the picture (0..1). It is shaded flat unless every
   * corner brings its own normal.
   */
  face(corners: readonly Vec[], at: readonly (readonly [number, number])[], paint: Paint, normals?: readonly Vec[]): void {
    const part = this.target;
    const picture = this.pictureOf(paint);
    const p = corners.map(c => this.point(c));
    const flat = new THREE.Vector3().subVectors(p[1]!, p[0]!).cross(new THREE.Vector3().subVectors(p[2]!, p[0]!)).normalize();
    const n = corners.map((_, i) => (normals ? new THREE.Vector3(...normals[i]!).transformDirection(this.frame) : flat));
    for (let i = 2; i < p.length; i++) {
      for (const k of [0, i - 1, i]) {
        part.position.push(p[k]!.x, p[k]!.y, p[k]!.z);
        part.normal.push(n[k]!.x, n[k]!.y, n[k]!.z);
        part.at.push(...at[k]!);
        part.picture.push(picture);
      }
    }
  }

  quad(a: Vec, b: Vec, c: Vec, d: Vec, paint: Paint): void {
    this.face([a, b, c, d], [[0, 0], [1, 0], [1, 1], [0, 1]], paint);
  }

  /** A box standing on (x, y, z). Undersides are left out near the ground, where nobody sees them. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, skin: Skin): void {
    const f: Faces = typeof skin === 'number' || Array.isArray(skin) || skin instanceof Picture ? { all: skin as Paint } : (skin as Faces);
    const pick = (own: Paint | null | undefined, side: boolean): Paint | null => {
      const paint = own !== undefined ? own : side && f.sides !== undefined ? f.sides : f.all;
      return paint ?? null;
    };
    const [x0, x1, y1, z0, z1] = [x - w / 2, x + w / 2, y + h, z - d / 2, z + d / 2];
    const front = pick(f.front, true);
    const back = pick(f.back, true);
    const right = pick(f.right, true);
    const left = pick(f.left, true);
    const top = pick(f.top, false);
    const bottom = y > 0.2 ? pick(f.bottom, false) : null;
    if (front !== null) this.quad([x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1], front);
    if (back !== null) this.quad([x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0], back);
    if (right !== null) this.quad([x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1], right);
    if (left !== null) this.quad([x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0], left);
    if (top !== null) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top);
    if (bottom !== null) this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], bottom);
  }

  /** Something round: a profile of [radius, height] pairs from the bottom up, turned around (x, z). The side's picture wraps around once. */
  lathe(profile: readonly (readonly [r: number, y: number])[], x: number, z: number, side: Paint, top: Paint | null = side, sides = 10): void {
    const at = (r: number, y: number, k: number): Vec => {
      const a = (k / sides) * Math.PI * 2;
      return [x + Math.sin(a) * r, y, z + Math.cos(a) * r];
    };
    const y0 = profile[0]![1];
    const tall = Math.max(profile.at(-1)![1] - y0, 1e-3);
    for (let i = 1; i < profile.length; i++) {
      const [r0, ya] = profile[i - 1]!;
      const [r1, yb] = profile[i]!;
      const v0 = (ya - y0) / tall;
      const v1 = (yb - y0) / tall;
      for (let k = 0; k < sides; k++) {
        this.face([at(r0, ya, k), at(r0, ya, k + 1), at(r1, yb, k + 1), at(r1, yb, k)], [[k / sides, v0], [(k + 1) / sides, v0], [(k + 1) / sides, v1], [k / sides, v1]], side);
      }
    }
    const [r, y] = profile.at(-1)!;
    if (top === null || r < 0.01) return;
    const rim = Array.from({ length: sides }, (_, k) => k);
    this.face(rim.map(k => at(r, y, k)), rim.map(k => [0.5 + Math.sin((k / sides) * Math.PI * 2) / 2, 0.5 - Math.cos((k / sides) * Math.PI * 2) / 2] as const), top);
  }

  /** An upright cylinder, or a cone when the radii differ. */
  tube(r0: number, r1: number, h: number, x: number, y: number, z: number, side: Paint, top: Paint | null = side, sides = 10): void {
    this.lathe([[r0, y], [r1, y + h]], x, z, side, top, sides);
  }

  /**
   * A shape given by its outline from the right, corners [z, y] from the
   * front bottom over the top to the back, `w` wide. One paint per edge (the
   * last one closes the outline), and one for the two ends.
   */
  prism(w: number, outline: readonly (readonly [z: number, y: number])[], edges: readonly (Paint | null)[], ends: Paint, x = 0): void {
    const n = outline.length;
    const x0 = x - w / 2;
    const x1 = x + w / 2;
    outline.forEach(([z0, y0], i) => {
      const [z1, y1] = outline[(i + 1) % n]!;
      const paint = edges[i];
      if (paint === null || paint === undefined) return;
      this.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1], paint);
    });
    const zs = outline.map(p => p[0]);
    const ys = outline.map(p => p[1]);
    const [za, zb, ya, yb] = [Math.min(...zs), Math.max(...zs), Math.min(...ys), Math.max(...ys)];
    // The ends may be concave: cut them into triangles, then give each the winding its side needs.
    const contour = outline.map(([z, y]) => new THREE.Vector2(z, y));
    for (const triangle of THREE.ShapeUtils.triangulateShape(contour, [])) {
      const [a, b, c] = triangle.map(i => outline[i]!) as [readonly [number, number], readonly [number, number], readonly [number, number]];
      const ccw = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0;
      const left = ccw ? [a, b, c] : [a, c, b];
      const u = (z: number): number => (z - za) / (zb - za);
      const v = (y: number): number => (y - ya) / (yb - ya);
      this.face(left.map(([z, y]): Vec => [x0, y, z]), left.map(([z, y]) => [u(z), v(y)] as const), ends);
      const right = [...left].reverse();
      this.face(right.map(([z, y]): Vec => [x1, y, z]), right.map(([z, y]) => [1 - u(z), v(y)] as const), ends);
    }
  }

  /** A flat picture with holes, standing on (x, y, z) and seen from both sides: leaves, a bicycle, a curtain. Sized by its texels. */
  cutout(picture: Picture, x: number, y: number, z: number, turn = 0): void {
    const half = picture.width / TX / 2;
    const tall = picture.height / TX;
    const [dx, dz] = [Math.cos(turn) * half, -Math.sin(turn) * half];
    const a: Vec = [x - dx, y, z - dz];
    const b: Vec = [x + dx, y, z + dz];
    const c: Vec = [x + dx, y + tall, z + dz];
    const d: Vec = [x - dx, y + tall, z - dz];
    this.quad(a, b, c, d, picture);
    this.face([b, a, d, c], [[1, 0], [0, 0], [0, 1], [1, 1]], picture);
  }

  /** A tapering rod from `a` to `b`: a branch, a strut. The picture wraps around it once. */
  limb(a: Vec, b: Vec, r0: number, r1: number, paint: Paint, sides = 6): void {
    const from = new THREE.Vector3(...a);
    const along = new THREE.Vector3(...b).sub(from);
    const u = new THREE.Vector3().crossVectors(along, Math.abs(along.y) > along.length() * 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
    const v = new THREE.Vector3().crossVectors(u, along).normalize();
    const at = (t: number, k: number): Vec => {
      const angle = (k / sides) * Math.PI * 2;
      const r = t ? r1 : r0;
      const p = from.clone().addScaledVector(along, t).addScaledVector(u, Math.cos(angle) * r).addScaledVector(v, Math.sin(angle) * r);
      return [p.x, p.y, p.z];
    };
    for (let k = 0; k < sides; k++) this.face([at(0, k + 1), at(0, k), at(1, k), at(1, k + 1)], [[(k + 1) / sides, 0], [k / sides, 0], [k / sides, 1], [(k + 1) / sides, 1]], paint);
  }

  /**
   * A lumpy ball, `squash` times as tall as it is wide: foliage, bags. `lump`
   * (0..1) pushes each corner in or out, given by `jitter(ring, side)` in
   * −1..1, which must always give a corner the same answer. Shaded round,
   * unlike everything else.
   */
  blob(x: number, y: number, z: number, r: number, squash: number, paint: Paint, lump: number, jitter: (ring: number, side: number) => number, sides = 9, rings = 5): void {
    const at = (i: number, k: number): { p: Vec; n: Vec } => {
      const polar = (i / rings) * Math.PI;
      const a = (k / sides) * Math.PI * 2;
      const n: Vec = [Math.sin(polar) * Math.sin(a), -Math.cos(polar), Math.sin(polar) * Math.cos(a)];
      const out = r * (1 + lump * (i === 0 || i === rings ? jitter(i, 0) : jitter(i, k % sides)));
      return { p: [x + n[0] * out, y + n[1] * out * squash, z + n[2] * out], n };
    };
    for (let i = 0; i < rings; i++) {
      for (let k = 0; k < sides; k++) {
        const c = [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)];
        const uv: (readonly [number, number])[] = [[k / sides, i / rings], [(k + 1) / sides, i / rings], [(k + 1) / sides, (i + 1) / rings], [k / sides, (i + 1) / rings]];
        // Triangles at the poles.
        const keep = i === 0 ? [0, 2, 3] : i === rings - 1 ? [0, 1, 2] : [0, 1, 2, 3];
        this.face(keep.map(j => c[j]!.p), keep.map(j => uv[j]!), paint, keep.map(j => c[j]!.n));
      }
    }
  }
}
