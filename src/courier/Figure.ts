/**
 * A Modeller for things that bend. Whatever is built inside `on(bone, …)`
 * moves with that bone, and everything ends up in one skinned mesh: one draw
 * call, however many parts there are.
 *
 * Its shapes are rounded and smoothly shaded, unlike the flat facets of the
 * street. Cloth in facets looks like armour.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { packPictures } from '../render/atlas';
import { Modeller, type Faces, type Paint, type Skin, type Vec } from '../render/Modeller';
import { Picture } from '../render/picture';

export interface Built {
  /** With skin indices and weights. */
  geometry: THREE.BufferGeometry;
  bones: THREE.Bone[];
  /** All pictures on one sheet, and where each one is, for repainting. */
  sheet: Picture;
  places: ReadonlyMap<Picture, readonly [x: number, y: number]>;
}

export interface Round {
  /** Depth of the cross-section as a share of its width. */
  flat?: number;
  sides?: number;
}

export class Figure extends Modeller {
  readonly bones: THREE.Bone[] = [];
  /** The bone each corner belongs to. */
  private readonly owners: number[] = [];

  bone(name: string, parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Bone {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    parent.add(b);
    this.bones.push(b);
    return b;
  }

  /** Builds something in the space of a bone. */
  on(bone: THREE.Bone, build: () => void): void {
    build();
    const owner = this.bones.indexOf(bone);
    while (this.owners.length < this.target.position.length / 3) this.owners.push(owner);
  }

  /** Builds something around its own origin, then turns it (radians, x before y before z) and puts it at (x, y, z). */
  at(x: number, y: number, z: number, build: () => void, turn: Vec = [0, 0, 0]): void {
    const before = this.frame.clone();
    this.frame.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn, 'ZYX')).setPosition(x, y, z));
    build();
    this.frame.copy(before);
  }

  /**
   * Something round and smooth: [radius, height] pairs from the bottom up,
   * turned around the y axis. Pairs that lead back down make an inside. A pair
   * given twice is a sharp edge. The picture wraps around once, its middle in front (−z).
   */
  turned(profile: readonly (readonly [r: number, y: number])[], paint: Paint, { flat = 1, sides = 12 }: Round = {}): void {
    const n = profile.length;
    const along = [0];
    for (let i = 1; i < n; i++) along.push(along[i - 1]! + Math.hypot(profile[i]![0] - profile[i - 1]![0], profile[i]![1] - profile[i - 1]![1]));
    const total = Math.max(along[n - 1]!, 1e-6);
    /** Which way the surface faces between two pairs: outwards, upwards. */
    const facing = (i: number): THREE.Vector2 => {
      const [a, b] = [profile[i - 1], profile[i]];
      if (!a || !b) return new THREE.Vector2();
      return new THREE.Vector2(b[1] - a[1], a[0] - b[0]).normalize();
    };
    const smooth = (i: number, own: number): Vec => {
      // At a sharp edge the neighbour has no length, and its direction no say.
      const f = facing(i).add(facing(i + 1));
      const v = f.lengthSq() > 1e-6 ? f.normalize() : facing(own);
      return [v.x, v.y, 0];
    };
    const corner = (i: number, k: number, own: number): { p: Vec; n: Vec } => {
      const a = (k / sides) * Math.PI * 2;
      const [r, y] = profile[i]!;
      const [out, up] = smooth(i, own);
      const normal = new THREE.Vector3(Math.sin(a) * out * flat, up * flat, Math.cos(a) * out).normalize();
      return { p: [Math.sin(a) * r, y, Math.cos(a) * r * flat], n: [normal.x, normal.y, normal.z] };
    };
    for (let i = 1; i < n; i++) {
      if (along[i]! - along[i - 1]! < 1e-6) continue;
      const [v0, v1] = [along[i - 1]! / total, along[i]! / total];
      for (let k = 0; k < sides; k++) {
        const c = [corner(i - 1, k, i), corner(i - 1, k + 1, i), corner(i, k + 1, i), corner(i, k, i)];
        const uv = [[k / sides, v0], [(k + 1) / sides, v0], [(k + 1) / sides, v1], [k / sides, v1]] as const;
        // Triangles where a pair sits on the axis.
        const keep = profile[i - 1]![0] < 1e-4 ? [0, 2, 3] : profile[i]![0] < 1e-4 ? [0, 1, 2] : [0, 1, 2, 3];
        this.face(keep.map(j => c[j]!.p), keep.map(j => uv[j]!), paint, keep.map(j => c[j]!.n));
      }
    }
  }

  /** An egg around the origin, given by its three radii. */
  ball([rx, ry, rz]: Vec, paint: Paint, sides = 12, rings = 8): void {
    const profile = Array.from({ length: rings + 1 }, (_, i) => {
      const a = (i / rings) * Math.PI;
      return [i === 0 || i === rings ? 0 : Math.sin(a) * rx, -Math.cos(a) * ry] as const;
    });
    this.turned(profile, paint, { flat: rz / rx, sides });
  }

  /** A tube bent to a ring around the y axis. */
  ring(radius: number, thick: number, paint: Paint, { flat = 1, sides = 16 }: Round = {}): void {
    const loop = Array.from({ length: 7 }, (_, i) => {
      const a = (i / 6 - 0.25) * Math.PI * 2;
      return [radius + Math.cos(a) * thick, Math.sin(a) * thick] as const;
    });
    this.turned(loop, paint, { flat, sides });
  }

  /** A box with rounded edges around the origin: a cushion, a shoe, a bag. Pictures cover a whole side each. */
  pad(w: number, h: number, d: number, r: number, skin: Skin): void {
    const plain = typeof skin === 'number' || Array.isArray(skin) || skin instanceof Picture;
    const f: Faces = plain ? { all: skin as Paint } : (skin as Faces);
    const side = f.sides ?? f.all;
    const wears = [f.right ?? side, f.left ?? side, f.top ?? f.all, f.bottom ?? f.all, f.front ?? side, f.back ?? side];
    // Nobody can count the steps in the corner of a buckle.
    const shape = new RoundedBoxGeometry(w, h, d, Math.max(w, h, d) > 0.2 ? 2 : 1, r);
    const [position, normal] = [shape.getAttribute('position'), shape.getAttribute('normal')];
    /** Texture coordinates by side: right, left, top, bottom, front (+z), back. */
    const flat = [
      (p: Vec) => [0.5 - p[2] / d, 0.5 + p[1] / h], (p: Vec) => [0.5 + p[2] / d, 0.5 + p[1] / h],
      (p: Vec) => [0.5 + p[0] / w, 0.5 - p[2] / d], (p: Vec) => [0.5 + p[0] / w, 0.5 + p[2] / d],
      (p: Vec) => [0.5 + p[0] / w, 0.5 + p[1] / h], (p: Vec) => [0.5 - p[0] / w, 0.5 + p[1] / h],
    ] as readonly ((p: Vec) => readonly [number, number])[];
    for (let i = 0; i < position.count; i += 3) {
      const which = Math.floor((i / position.count) * 6);
      const paint = wears[which];
      if (paint === null || paint === undefined) continue;
      const read = (from: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): Vec[] => [0, 1, 2].map((k): Vec => [from.getX(i + k), from.getY(i + k), from.getZ(i + k)]);
      const p = read(position);
      this.face(p, p.map(flat[which]!), paint, read(normal));
    }
    shape.dispose();
  }

  build(): Built {
    const { picture: sheet, at: places } = packPictures(this.target.picture);
    const geometry = this.target.geometry(sheet, places);
    const index = new Uint16Array(this.owners.length * 4);
    const weight = new Float32Array(this.owners.length * 4);
    this.owners.forEach((bone, i) => {
      index[i * 4] = bone;
      weight[i * 4] = 1;
    });
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
    return { geometry, bones: this.bones, sheet, places };
  }
}
