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
import { TX, tx } from '../render/brushes';
import { createSteamMaterial } from '../render/materials';
import { Modeller, Part, type Paint, type Skin } from '../render/Modeller';
import { Picture } from '../render/picture';
import { SpriteBatch } from '../render/SpriteBatch';
import { characterAtlas, FRAME_H, FRAME_W, FRAMES, SPRITE_PX_PER_M, type Look } from '../render/sprites';
import { MIRROR_LAYER, type StreetMirror } from '../render/wetGround';
import { createFloorMaterial, createRoomMaterial, createRoomUniforms, createScreensMaterial, createSurroundMaterial, ROOM_LIGHTS, SCREEN, type ScreenKind } from './roomMaterials';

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

export class RoomKit extends Modeller {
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
  private readonly screens = { position: [] as number[], uv: [] as number[], screen: [] as number[], tint: [] as number[] };
  private readonly lights: THREE.PointLight[] = [];
  private lightCount = 0;
  private readonly figures: { figure: Figure; look: Look }[] = [];
  private readonly puffs: { at: THREE.Vector3; spread: number; count: number }[] = [];
  private wallMeshes: THREE.Mesh[] = [];

  constructor(readonly shape: RoomShape, readonly scene: THREE.Scene, readonly world: CollisionWorld) {
    super();
    this.use(FURNITURE);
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

  /** Sends new faces to a wall, the furniture or the ceiling. */
  private use(part: number): void {
    this.part = part;
    this.target = this.parts[part]!;
  }

  /**
   * Hangs something on a wall, and hides it with that wall. Inside `build`
   * the origin is the middle of the wall at floor level, x runs to the right
   * as you face it, and z comes out of it.
   */
  hang(wall: Wall, build: () => void): void {
    const { w, d } = this.shape;
    this.use(wall);
    const [x, z, turn] = ([[0, -d / 2, 0], [0, d / 2, Math.PI], [-w / 2, 0, Math.PI / 2], [w / 2, 0, -Math.PI / 2]] as const)[wall];
    this.place(x, z, turn, build);
    this.use(FURNITURE);
  }

  // ── Shapes ─────────────────────────────────────────────────────

  /** Boxes on the floor are solid unless told otherwise, and shade the floor around them. */
  override box(w: number, h: number, d: number, x: number, y: number, z: number, skin: Skin, solid = y === 0 && this.part === FURNITURE): void {
    super.box(w, h, d, x, y, z, skin);
    if (solid) this.block(x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + h);
    if (y === 0 && h > 0.04) this.shade(x - w / 2, x + w / 2, z - d / 2, z + d / 2);
  }

  override prism(w: number, outline: readonly (readonly [z: number, y: number])[], edges: readonly (Paint | null)[], ends: Paint, x = 0): void {
    super.prism(w, outline, edges, ends, x);
    const zs = outline.map(p => p[0]);
    const ys = outline.map(p => p[1]);
    if (Math.min(...ys) !== 0 || this.part !== FURNITURE) return;
    this.block(x - w / 2, x + w / 2, Math.min(...zs), Math.max(...zs), Math.max(...ys));
    this.shade(x - w / 2, x + w / 2, Math.min(...zs), Math.max(...zs));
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
    this.use(CEILING);
    this.quad([-w / 2, h, -d / 2], [w / 2, h, -d / 2], [w / 2, h, d / 2], [-w / 2, h, d / 2], this.ceiling);
    this.use(FURNITURE);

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
