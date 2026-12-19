/**
 * The workshop the rooms are built in. A room is a floor picture, four walls
 * and things standing about; the kit turns that into a handful of draw calls:
 * every painted face shares one texture, every screen one mesh, every person
 * one sprite batch.
 *
 * Room coordinates: the origin is the middle of the floor, the back wall is
 * at −z and the exit at +z. Things face +z unless turned.
 */
import * as THREE from 'three';
import { NEON, type NeonKey } from '../config';
import type { CollisionWorld } from '../core/Collision';
import type { Interactable } from '../game/Level';
import { packPictures } from '../render/atlas';
import { createSteamMaterial } from '../render/materials';
import { Picture, type Swatch } from '../render/picture';
import { SpriteBatch } from '../render/SpriteBatch';
import { characterAtlas, FRAME_H, FRAME_W, FRAMES, SPRITE_PX_PER_M, type Look } from '../render/sprites';
import { MIRROR_LAYER, type StreetMirror } from '../render/wetGround';
import { TX, tx } from './roomArt';
import { createFloorMaterial, createRoomMaterial, createRoomUniforms, createScreensMaterial, createSurroundMaterial, ROOM_LIGHTS, SCREEN, type ScreenKind } from './roomMaterials';

/** What a face wears: a picture, a flat colour, or a flat colour with a look (see picture.ts). */
export type Paint = Picture | Swatch | number;

/** Paints of a box. `sides` stands in for left, right and back, `all` for anything missing; `null` leaves a face out. */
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

/** Walls, in the order of `RoomKit.walls`. */
export const BACK = 0;
export const FRONT = 1;
export const LEFT = 2;
export const RIGHT = 3;
export type Wall = typeof BACK | typeof FRONT | typeof LEFT | typeof RIGHT;
/** Parts after the four walls. */
const FURNITURE = 4;
const CEILING = 5;

/** Only this many lights reach the people; the rest just colour the set. Always the same number, so every room shares its shaders. */
const REAL_LIGHTS = 4;

type Vec = readonly [x: number, y: number, z: number];

/** Triangles that share a visibility: the furniture, one wall, or the ceiling. */
class Part {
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

export interface ScreenOptions {
  tint?: number;
  seed?: number;
  /** Leans the screen back by this angle. */
  tilt?: number;
  /** Texels per metre. Finer than the walls: small screens need the pixels. */
  texels?: number;
}

/** Somebody in the room. Move them or change their frame at any time. */
export interface Figure {
  x: number;
  z: number;
  yaw: number;
  frame: number;
  /** Height above the floor: on a bar stool, on the stage. */
  lift: number;
  visible: boolean;
}

/** Changes the colour and strength of a light, for the room and the people in it. */
export type Dimmer = (color: THREE.Color, strength: number) => void;

export interface RoomShape {
  /** Width (x), depth (z) and height in metres. */
  w: number;
  d: number;
  h: number;
  /** How much the floor mirrors, 0..1. */
  gloss: number;
}

export class RoomKit {
  /** The floor, seen from the entrance: x to the right, y toward the back wall. */
  readonly floor: Picture;
  /** Seen from below, like the floor of a room upside down. Only reflections show it. */
  readonly ceiling: Picture;
  /** Each wall as you face it from inside, from its bottom left. */
  readonly walls: readonly Picture[];
  readonly uniforms = createRoomUniforms();
  readonly interactables: Interactable[] = [];

  private readonly updaters: ((t: number, dt: number) => void)[] = [];
  private readonly parts: Part[] = Array.from({ length: 6 }, () => new Part());
  /** Part new faces go to: a wall, or the furniture. */
  private part: number = FURNITURE;
  private readonly frame = new THREE.Matrix4();
  private turn = 0;
  private readonly swatches = new Map<string, Picture>();
  private readonly screens = { position: [] as number[], uv: [] as number[], screen: [] as number[], tint: [] as number[] };
  private readonly lights: THREE.PointLight[] = [];
  private lightCount = 0;
  private readonly figures: { figure: Figure; look: Look }[] = [];
  private readonly puffs: { at: THREE.Vector3; spread: number; count: number }[] = [];
  private wallMeshes: THREE.Mesh[] = [];

  constructor(readonly shape: RoomShape, readonly scene: THREE.Scene, readonly world: CollisionWorld) {
    const { w, d, h } = shape;
    this.floor = new Picture(tx(w), tx(d));
    this.ceiling = new Picture(tx(w), tx(d));
    this.walls = [w, w, d, d].map(length => new Picture(tx(length), tx(h)));
    for (let i = 0; i < REAL_LIGHTS; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 10, 1);
      light.layers.enable(MIRROR_LAYER);
      this.lights.push(light);
      scene.add(light);
    }
  }

  // ── Placing things ─────────────────────────────────────────────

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

  /**
   * Hangs something on a wall, and hides it with that wall. Inside `build`
   * the origin is the middle of the wall at floor level, x runs to the right
   * as you face it, and z comes out of it.
   */
  hang(wall: Wall, build: () => void): void {
    const { w, d } = this.shape;
    this.part = wall;
    const [x, z, turn] = ([[0, -d / 2, 0], [0, d / 2, Math.PI], [-w / 2, 0, Math.PI / 2], [w / 2, 0, -Math.PI / 2]] as const)[wall];
    this.place(x, z, turn, build);
    this.part = FURNITURE;
  }

  /** Room position of a local point. */
  private point(p: Vec): THREE.Vector3 {
    return new THREE.Vector3(...p).applyMatrix4(this.frame);
  }

  // ── Shapes ─────────────────────────────────────────────────────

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

  /** A flat convex polygon, corners counter-clockwise seen from outside, each with its place on the picture (0..1). */
  face(corners: readonly Vec[], at: readonly (readonly [number, number])[], paint: Paint): void {
    const part = this.parts[this.part]!;
    const picture = this.pictureOf(paint);
    const p = corners.map(c => this.point(c));
    const normal = new THREE.Vector3().subVectors(p[1]!, p[0]!).cross(new THREE.Vector3().subVectors(p[2]!, p[0]!)).normalize();
    for (let i = 2; i < p.length; i++) {
      for (const k of [0, i - 1, i]) {
        part.position.push(p[k]!.x, p[k]!.y, p[k]!.z);
        part.normal.push(normal.x, normal.y, normal.z);
        part.at.push(...at[k]!);
        part.picture.push(picture);
      }
    }
  }

  quad(a: Vec, b: Vec, c: Vec, d: Vec, paint: Paint): void {
    this.face([a, b, c, d], [[0, 0], [1, 0], [1, 1], [0, 1]], paint);
  }

  /** A box standing on (x, y, z). Boxes on the floor are solid unless told otherwise, and shade the floor around them. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, skin: Skin, solid = y === 0 && this.part === FURNITURE): void {
    const f: Faces = typeof skin === 'number' || Array.isArray(skin) || skin instanceof Picture ? { all: skin as Paint } : (skin as Faces);
    const pick = (own: Paint | null | undefined, side: boolean): Paint | null => {
      const paint = own !== undefined ? own : side && f.sides !== undefined ? f.sides : f.all;
      return paint ?? null;
    };
    const x0 = x - w / 2;
    const x1 = x + w / 2;
    const y1 = y + h;
    const z0 = z - d / 2;
    const z1 = z + d / 2;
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
    if (solid) this.block(x0, x1, z0, z1, y1);
    if (y === 0 && h > 0.04) this.shade(x0, x1, z0, z1);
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
    if (ya === 0 && this.part === FURNITURE) {
      this.block(x0, x1, za, zb, yb);
      this.shade(x0, x1, za, zb);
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

  /** Keeps the courier out of a footprint. */
  block(x0: number, x1: number, z0: number, z1: number, top = 2): void {
    const c = ([[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as const).map(([x, z]) => this.point([x, 0, z]));
    const xs = c.map(p => p.x);
    const zs = c.map(p => p.z);
    this.world.add({ minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs), maxY: top });
  }

  /** Floor texel under a local point. */
  on(x: number, z: number): readonly [number, number] {
    const p = this.point([x, 0, z]);
    return [Math.round((p.x + this.shape.w / 2) * TX), Math.round((this.shape.d / 2 - p.z) * TX)];
  }

  private readonly shades: { minX: number; maxX: number; minY: number; maxY: number }[] = [];

  /** Remembers a footprint for the soft shadow painted around it once the floor is finished. */
  private shade(x0: number, x1: number, z0: number, z1: number): void {
    const c = ([[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as const).map(([x, z]) => this.on(x, z));
    this.shades.push({ minX: Math.min(...c.map(p => p[0])), maxX: Math.max(...c.map(p => p[0])), minY: Math.min(...c.map(p => p[1])), maxY: Math.max(...c.map(p => p[1])) });
  }

  /** Contact shadows: dark against the furniture, then a dithered step, like everything else that fades here. */
  private paintShades(): void {
    const { width, height } = this.floor;
    const depth = new Uint8Array(width * height);
    for (const s of this.shades) {
      for (let y = Math.max(0, s.minY - 5); y < Math.min(height, s.maxY + 5); y++) {
        for (let x = Math.max(0, s.minX - 5); x < Math.min(width, s.maxX + 5); x++) {
          const d = Math.hypot(Math.max(s.minX - x - 1, x - s.maxX, 0), Math.max(s.minY - y - 1, y - s.maxY, 0));
          const k = d < 2 ? 3 : d < 3.5 ? 2 : d < 5 && (x + y) % 2 === 0 ? 1 : 0;
          const i = y * width + x;
          if (k > depth[i]!) depth[i] = k;
        }
      }
    }
    depth.forEach((k, i) => {
      if (k) this.floor.tone(i % width, Math.floor(i / width), 1, 1, 0x05040c, [0, 0.22, 0.34, 0.5][k]!);
    });
  }

  // ── Things that live ───────────────────────────────────────────

  /** A flat screen centred on (x, y, z), facing +z, running one of the SCREEN programs. */
  screen(kind: ScreenKind, w: number, h: number, x: number, y: number, z: number, { tint = NEON.cyan, seed = 0, tilt = 0, texels = 24 }: ScreenOptions = {}): void {
    const up = [Math.cos(tilt) * (h / 2), -Math.sin(tilt) * (h / 2)] as const;
    const corner = (u: number, v: number): THREE.Vector3 => this.point([x + u * (w / 2), y + v * up[0], z + v * up[1]]);
    const c = new THREE.Color(tint);
    const s = this.screens;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) {
      const p = corner(u, v);
      s.position.push(p.x, p.y, p.z);
      s.uv.push(u * 0.5 + 0.5, v * 0.5 + 0.5);
      s.screen.push(Math.round(w * texels), Math.round(h * texels), SCREEN[kind], seed);
      s.tint.push(c.r, c.g, c.b);
    }
  }

  /** The first four lights of a room also fall on the people in it. */
  light(color: number, strength: number, x: number, y: number, z: number, range: number): Dimmer {
    const i = this.lightCount++;
    if (i >= ROOM_LIGHTS) throw new Error(`RoomKit: more than ${ROOM_LIGHTS} lights`);
    const at = this.point([x, y, z]);
    const u = this.uniforms;
    u.uLightPos.value[i]!.copy(at);
    u.uLightRange.value[i] = range;
    const glow = u.uLightColor.value[i]!;
    const real = this.lights[i];
    if (real) {
      real.distance = range * 1.15;
      real.position.copy(at);
    }
    const set: Dimmer = (c, s) => {
      glow.copy(c).multiplyScalar(s);
      real?.color.copy(c);
      if (real) real.intensity = s * 4.6;
    };
    set(new THREE.Color(color), strength);
    return set;
  }

  /** Ambient light from above and below. */
  ambient(up: number, down: number, strength = 1): void {
    this.uniforms.uUp.value.set(up).multiplyScalar(strength);
    this.uniforms.uDown.value.set(down).multiplyScalar(strength);
    const sky = new THREE.HemisphereLight(up, down, strength * 2.4);
    sky.layers.enable(MIRROR_LAYER);
    this.scene.add(sky);
  }

  /** Adds somebody; yaw 0 looks at the back wall (−z). `solid` keeps the courier from walking through them. */
  person(look: Look, x: number, z: number, yaw: number, { lift = 0, frame = 0, solid = true }: { lift?: number; frame?: number; solid?: boolean } = {}): Figure {
    const p = this.point([x, 0, z]);
    const figure: Figure = { x: p.x, z: p.z, yaw: yaw + this.turn, frame, lift: lift + p.y, visible: true };
    this.figures.push({ figure, look });
    if (solid) this.world.add({ minX: p.x - 0.25, maxX: p.x + 0.25, minZ: p.z - 0.25, maxZ: p.z + 0.25, maxY: 1.7 });
    return figure;
  }

  /** Steam rising from a pot. */
  steam(x: number, y: number, z: number, spread = 0.3, count = 10): void {
    this.puffs.push({ at: this.point([x, y, z]), spread, count });
  }

  interact(x: number, z: number, label: string, use: () => void, radius = 1.8): Interactable {
    const p = this.point([x, 0, z]);
    const it: Interactable = { x: p.x, z: p.z, radius, label, use };
    this.interactables.push(it);
    return it;
  }

  /** Runs every frame while somebody is in the room. */
  every(update: (t: number, dt: number) => void): void {
    this.updaters.push(update);
  }

  /** A glowing colour for the few meshes that bring their own material. */
  neon(key: NeonKey, strength: number): THREE.Color {
    return new THREE.Color(NEON[key]).multiplyScalar(strength);
  }

  // ── Finishing ──────────────────────────────────────────────────

  /** Turns everything placed so far into meshes. Call once, last. `accent` is the venue's colour. */
  finish(mirror: StreetMirror, accent: number): void {
    const { w, d, h, gloss } = this.shape;
    this.paintShades();

    // The shell: each wall with its own picture, and the ceiling, which only the mirror ever sees.
    ([BACK, FRONT, LEFT, RIGHT] as const).forEach(wall => {
      this.hang(wall, () => {
        const half = (wall === BACK || wall === FRONT ? w : d) / 2;
        this.quad([-half, 0, 0], [half, 0, 0], [half, h, 0], [-half, h, 0], this.walls[wall]!);
        // The cut edge of the wall, with a lit line along the inside.
        this.box(half * 2 + 0.36, 0.1, 0.18, 0, h, -0.09, { all: 0x14121f, top: 0x1c1a2c, front: [0x8a86a8, 0.35], back: null });
      });
    });
    this.part = CEILING;
    this.quad([-w / 2, h, -d / 2], [w / 2, h, -d / 2], [w / 2, h, d / 2], [-w / 2, h, d / 2], this.ceiling);
    this.part = FURNITURE;

    const { picture, at } = packPictures(this.parts.flatMap(p => p.picture));
    const material = createRoomMaterial(picture, this.uniforms);
    this.parts.forEach((part, i) => {
      if (!part.position.length) return;
      const mesh = new THREE.Mesh(part.geometry(picture, at), material);
      mesh.matrixAutoUpdate = false;
      if (i === CEILING) mesh.layers.set(MIRROR_LAYER);
      else mesh.layers.enable(MIRROR_LAYER);
      if (i < FURNITURE) this.wallMeshes[i] = mesh;
      this.scene.add(mesh);
    });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), createFloorMaterial(this.floor, this.uniforms, mirror, gloss));
    floor.matrixAutoUpdate = false;
    const around = new THREE.Mesh(
      new THREE.PlaneGeometry(w + 12, d + 12).rotateX(-Math.PI / 2).translate(0, -0.02, 0),
      createSurroundMaterial(this.uniforms, new THREE.Vector2(w / 2, d / 2), new THREE.Color(accent)),
    );
    around.matrixAutoUpdate = false;
    this.scene.add(floor, around);

    this.addScreens();
    this.addFigures();
    this.addSteam();
  }

  private addScreens(): void {
    const s = this.screens;
    if (!s.position.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(s.position, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(s.uv, 2));
    g.setAttribute('aScreen', new THREE.Float32BufferAttribute(s.screen, 4));
    g.setAttribute('aTint', new THREE.Float32BufferAttribute(s.tint, 3));
    const mesh = new THREE.Mesh(g, createScreensMaterial(this.uniforms));
    mesh.matrixAutoUpdate = false;
    mesh.layers.enable(MIRROR_LAYER);
    this.scene.add(mesh);
  }

  private addFigures(): void {
    const all = this.figures;
    if (!all.length) return;
    const looks = [...new Set(all.map(f => f.look))];
    const batch = new SpriteBatch({
      atlas: characterAtlas(looks),
      capacity: all.length,
      width: FRAME_W / SPRITE_PX_PER_M,
      height: FRAME_H / SPRITE_PX_PER_M,
      frames: FRAMES,
      directional: true,
      glow: 1.3,
      shadow: 0.42,
      lift: 0.26,
    });
    batch.mesh.layers.enable(MIRROR_LAYER);
    this.scene.add(batch.group);
    const rows = all.map(f => looks.indexOf(f.look));
    this.every(() => {
      let n = 0;
      all.forEach(({ figure: f }, i) => {
        if (f.visible) batch.set(n++, f.x, 0, f.z, f.yaw, rows[i]!, f.frame, 1, f.lift);
      });
      batch.commit(n);
    });
  }

  private addSteam(): void {
    if (!this.puffs.length) return;
    const position: number[] = [];
    const phase: number[] = [];
    this.puffs.forEach(({ at, spread, count }, k) => {
      for (let i = 0; i < count; i++) {
        const a = i * 2.4 + k;
        const r = spread * Math.sqrt((i + 0.5) / count);
        position.push(at.x + Math.cos(a) * r, at.y, at.z + Math.sin(a) * r);
        phase.push((i * 0.618 + k * 0.31) % 1);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
    const material = createSteamMaterial(1.3, 0.38);
    material.uniforms.uTime = this.uniforms.uTime;
    material.uniforms.uScale!.value = 420;
    const points = new THREE.Points(g, material);
    points.frustumCulled = false;
    points.renderOrder = 3;
    this.scene.add(points);
  }

  update(t: number, dt: number, camera: THREE.Vector3): void {
    this.uniforms.uTime.value = t;
    for (const u of this.updaters) u(t, dt);
    // A wall the camera looks through takes what hangs on it along.
    const { w, d } = this.shape;
    const behind = [camera.z + d / 2, d / 2 - camera.z, camera.x + w / 2, w / 2 - camera.x];
    this.wallMeshes.forEach((m, i) => (m.visible = behind[i]! > 0.2));
  }
}
