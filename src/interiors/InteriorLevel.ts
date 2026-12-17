/**
 * Interiors: one shared room shell plus a small per-venue "set dresser".
 * Each venue gets props, its own lighting, and a couple of interactions.
 *
 * The rooms are dollhouses: the walls face inward, so the camera sees
 * through whichever walls it is behind. Anything mounted flat on those walls
 * (the exit door's frame, signs, screens, trims) is hidden with them, and a
 * glowing marker on the floor shows the way out even when the exit wall is cut away.
 */
import * as THREE from 'three';
import { CAMERA, LANDMARKS, NEON, NEON_KEYS, type LandmarkDef, type LandmarkId, type NeonKey } from '../config';
import { CollisionWorld } from '../core/Collision';
import { Rng } from '../core/rng';
import type { FrameContext, Interactable, Level } from '../game/Level';
import { createScreenMaterial } from '../render/materials';
import { checkerTexture, glowTexture, neonColor, neonSignTexture, skylineTexture } from '../render/textures';

export interface InteriorHooks {
  exit(): void;
  toast(text: string): void;
  sfx(kind: 'blip' | 'coin' | 'purr' | 'buy' | 'hack' | 'drop'): void;
  skipTime(hours: number): void;
}

const W = 18;
const D = 14;
const H = 5;

type Updater = (t: number, dt: number) => void;

/** The four walls: inward normal and distance from the room centre. Index 1 holds the exit. */
const WALLS = [
  { nx: 0, nz: 1, d: D / 2 }, // back, z = −D/2
  { nx: 0, nz: -1, d: D / 2 }, // front, z = +D/2 (exit)
  { nx: 1, nz: 0, d: W / 2 }, // left, x = −W/2
  { nx: -1, nz: 0, d: W / 2 }, // right, x = +W/2
] as const;
/** Objects reaching no further than this into the room count as mounted on the wall. */
const FIXTURE_DEPTH = 0.35;

/** Objects mounted flat on each wall (indexed like WALLS). */
function wallFixtures(scene: THREE.Scene): THREE.Object3D[][] {
  const out: THREE.Object3D[][] = WALLS.map(() => []);
  const box = new THREE.Box3();
  for (const o of scene.children) {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Group || o instanceof THREE.Sprite)) continue;
    box.setFromObject(o);
    if (box.isEmpty()) continue;
    WALLS.forEach((w, i) => {
      // How far into the room the object reaches from this wall.
      const reach = Math.max(box.min.x * w.nx, box.max.x * w.nx) + Math.max(box.min.z * w.nz, box.max.z * w.nz) + w.d;
      if (reach <= FIXTURE_DEPTH) out[i]!.push(o);
    });
  }
  return out;
}

class RoomBuilder {
  readonly updaters: Updater[] = [];
  readonly interactables: Interactable[] = [];
  constructor(readonly scene: THREE.Scene, readonly world: CollisionWorld) {}

  box(w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, collide = true): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y + h / 2, z);
    this.scene.add(m);
    if (collide) this.world.add({ minX: x - w / 2, minZ: z - d / 2, maxX: x + w / 2, maxZ: z + d / 2, maxY: y + h });
    return m;
  }

  glow(key: NeonKey, intensity = 3): THREE.MeshBasicMaterial {
    return new THREE.MeshBasicMaterial({ color: neonColor(key, intensity) });
  }

  sign(text: string, color: number, width: number, x: number, y: number, z: number, rotY = 0): THREE.Mesh {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(width, width * 0.19),
      new THREE.MeshBasicMaterial({ map: neonSignTexture(text, color), transparent: true, color: new THREE.Color().setScalar(2), depthWrite: false }),
    );
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    this.scene.add(m);
    return m;
  }

  screen(tint: NeonKey, w: number, h: number, x: number, y: number, z: number, rotY = 0): THREE.Mesh {
    const mat = createScreenMaterial(neonColor(tint, 1), 1.5);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    this.scene.add(m);
    this.updaters.push(t => (mat.uniforms.uTime.value = t));
    return m;
  }

  light(color: number, intensity: number, x: number, y: number, z: number, distance = 14): THREE.PointLight {
    const l = new THREE.PointLight(color, intensity, distance, 1.6);
    l.position.set(x, y, z);
    this.scene.add(l);
    return l;
  }

  interact(x: number, z: number, label: string, use: () => void, radius = 2): void {
    this.interactables.push({ x, z, radius, label, use });
  }
}

export class InteriorLevel implements Level {
  readonly scene = new THREE.Scene();
  readonly world: CollisionWorld;
  readonly interactables: Interactable[];
  readonly spawn = { x: 0, z: D / 2 - 3.8, yaw: 0 };
  readonly bloom = { strength: 0.45, radius: 0.2, threshold: 1.0 };
  readonly view = CAMERA.interior;
  readonly id: LandmarkId;
  readonly name: string;
  readonly def: LandmarkDef;
  private readonly updaters: Updater[];
  private readonly fixtures: THREE.Object3D[][];

  groundAt(): number {
    return 0;
  }

  constructor(id: LandmarkId, hooks: InteriorHooks) {
    this.def = LANDMARKS.find(l => l.id === id)!;
    this.id = id;
    this.name = this.def.name;
    this.world = new CollisionWorld(4, { minX: -W / 2, minZ: -D / 2, maxX: W / 2, maxZ: D / 2 });
    const b = new RoomBuilder(this.scene, this.world);
    this.buildShell(b, hooks);
    DRESSERS[id](b, hooks);
    this.fixtures = wallFixtures(this.scene);
    this.buildExitMarker(b);
    this.updaters = b.updaters;
    this.interactables = b.interactables;
  }

  update(ctx: FrameContext): void {
    for (const u of this.updaters) u(ctx.time, ctx.dt);
    // Hide what hangs on the walls the camera looks through.
    const c = ctx.camera.position;
    WALLS.forEach((w, i) => {
      const seen = c.x * w.nx + c.z * w.nz + w.d > 0.2;
      for (const o of this.fixtures[i]!) o.visible = seen;
    });
  }

  /** Threshold strip, chevrons pulsing toward the door, and EXIT on the floor. */
  private buildExitMarker(b: RoomBuilder): void {
    const z = D / 2;
    b.box(2.3, 0.02, 0.08, 0, 0.01, z - 0.14, b.glow('cyan', 2.2), false);
    const chevrons = [0, 1, 2].map(i => {
      const mat = new THREE.MeshBasicMaterial({ color: neonColor('cyan', 1) });
      const g = new THREE.Group();
      for (const s of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.02, 0.07), mat);
        arm.position.set(s * 0.15, 0.02, 0.15);
        arm.rotation.y = s * (Math.PI / 4);
        g.add(arm);
      }
      g.position.set(0, 0, z - 1.55 + i * 0.4);
      b.scene.add(g);
      return mat;
    });
    // A pulse that runs toward the door, one chevron after another.
    const cyan = neonColor('cyan', 1);
    b.updaters.push(t => {
      chevrons.forEach((m, i) => {
        const pulse = Math.max(0, Math.sin(t * 3.2 - i * 0.9));
        m.color.copy(cyan).multiplyScalar(0.35 + 1.9 * pulse * pulse);
      });
    });
    // On a dark floor plate, so it reads even in a glossy floor's highlight.
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 0.62).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x07060d, transparent: true, opacity: 0.88, depthWrite: false }),
    );
    plate.position.set(0, 0.015, z - 2.3);
    plate.renderOrder = 1;
    b.scene.add(plate);
    const exit = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 2.1 * 0.19).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: neonSignTexture('EXIT', NEON.red), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color().setScalar(2.4) }),
    );
    exit.position.set(0, 0.02, z - 2.3);
    exit.renderOrder = 2;
    b.scene.add(exit);
  }

  private buildShell(b: RoomBuilder, hooks: InteriorHooks): void {
    const accent = NEON[this.def.color];
    this.scene.background = new THREE.Color(0x05060f);
    this.scene.fog = new THREE.Fog(0x05060f, 14, 40);
    this.scene.add(new THREE.HemisphereLight(0xa89ad8, 0x2a1830, 2.2));

    // Walls and ceiling as inward-facing planes (correct normals for lighting).
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x2c3060, roughness: 0.85 });
    const ceilMat = new THREE.MeshStandardMaterial({ color: 0x0c0d1c, roughness: 0.9 });
    const walls: [number, number, number, number, number, number, THREE.Material][] = [
      // w, h, x, y, z, rotY
      [W, H, 0, H / 2, -D / 2, 0, wallMat],
      [W, H, 0, H / 2, D / 2, Math.PI, wallMat],
      [D, H, -W / 2, H / 2, 0, Math.PI / 2, wallMat],
      [D, H, W / 2, H / 2, 0, -Math.PI / 2, wallMat],
    ];
    for (const [w, h, x, y, z, r, m] of walls) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
      p.position.set(x, y, z);
      p.rotation.y = r;
      this.scene.add(p);
    }
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(Math.PI / 2), ceilMat);
    ceil.position.y = H;
    this.scene.add(ceil);

    // Ceiling neon trim around the room.
    const trim = b.glow(this.def.color, 2.6);
    for (const [w, d, x, z] of [
      [W, 0.08, 0, -D / 2 + 0.05],
      [W, 0.08, 0, D / 2 - 0.05],
      [0.08, D, -W / 2 + 0.05, 0],
      [0.08, D, W / 2 - 0.05, 0],
    ] as const) {
      b.box(w, 0.08, d, x, H - 0.3, z, trim, false);
    }
    b.light(accent, 60, 0, H - 0.6, 0, 24);
    b.light(0xffffff, 18, 0, H - 0.6, D / 2 - 3, 14);

    // Exit door on the +z wall.
    const frame = b.glow('cyan', 3);
    b.box(0.12, 2.9, 0.12, -1.2, 0, D / 2 - 0.08, frame, false);
    b.box(0.12, 2.9, 0.12, 1.2, 0, D / 2 - 0.08, frame, false);
    b.box(2.52, 0.12, 0.12, 0, 2.9, D / 2 - 0.08, frame, false);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.9), new THREE.MeshBasicMaterial({ color: neonColor('cyan', 0.5) }));
    door.position.set(0, 1.45, D / 2 - 0.02);
    door.rotation.y = Math.PI;
    this.scene.add(door);
    b.sign('EXIT', NEON.red, 2.2, 0, 3.4, D / 2 - 0.05, Math.PI);
    b.interact(0, D / 2 - 0.8, 'LEAVE', () => hooks.exit(), 1.8);
  }
}

// ── Set dressers ───────────────────────────────────────────────────────────

const floor = (b: RoomBuilder, mat: THREE.Material): void => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), mat);
  m.position.y = 0.01;
  b.scene.add(m);
};

const DRESSERS: Record<LandmarkId, (b: RoomBuilder, h: InteriorHooks) => void> = {
  noodle(b, h) {
    floor(b, new THREE.MeshStandardMaterial({ color: 0x3a2418, roughness: 0.7 }));
    const wood = new THREE.MeshStandardMaterial({ color: 0x8a3b2a, roughness: 0.6 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x55587a, roughness: 0.3, metalness: 0.7 });
    b.box(12, 1.1, 1.3, 0, 0, -3.6, wood);
    b.box(12.4, 0.08, 1.5, 0, 1.1, -3.6, steel, false);
    b.box(16, 2.6, 0.8, 0, 0, -6.5, steel);
    for (let i = 0; i < 6; i++) {
      const x = -5 + i * 2;
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.25, 0.75, 10), new THREE.MeshStandardMaterial({ color: 0xf05d6c, roughness: 0.5 }));
      stool.position.set(x, 0.38, -2.4);
      b.scene.add(stool);
      b.world.add({ minX: x - 0.3, minZ: -2.7, maxX: x + 0.3, maxZ: -2.1, maxY: 0.75 });
      // Bowls with rising steam.
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.18, 0.18, 10), new THREE.MeshStandardMaterial({ color: 0xe4e6f5 }));
      bowl.position.set(x, 1.27, -3.4);
      b.scene.add(bowl);
    }
    const steamMat = new THREE.MeshBasicMaterial({ map: glowTexture(), color: new THREE.Color(0.5, 0.5, 0.55), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const puffs: THREE.Mesh[] = [];
    for (let i = 0; i < 18; i++) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), steamMat);
      p.userData.x = -5 + (i % 6) * 2;
      p.userData.o = i * 0.37;
      puffs.push(p);
      b.scene.add(p);
    }
    b.updaters.push(t => {
      for (const p of puffs) {
        const k = (t * 0.4 + p.userData.o) % 1;
        p.position.set(p.userData.x + Math.sin(t + p.userData.o * 9) * 0.15, 1.4 + k * 1.6, -3.4);
        p.scale.setScalar(0.5 + k);
        p.lookAt(p.position.x, p.position.y, 10);
      }
    });
    const lanterns: THREE.Mesh[] = [];
    for (let i = 0; i < 7; i++) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.6, 8), b.glow(i % 2 ? 'red' : 'orange', 2.6));
      l.position.set(-6 + i * 2, 3.9, -1.2);
      b.scene.add(l);
      lanterns.push(l);
    }
    b.updaters.push(t => lanterns.forEach((l, i) => (l.rotation.z = Math.sin(t * 1.4 + i) * 0.1)));
    b.light(0xff955c, 26, 0, 3, -2.5);
    b.sign('NEON NOODLES', NEON.orange, 7, 0, 3.4, -6.05);
    const broths = ['TONKOTSU', 'MISO', 'SHOYU', 'SPICY DRAGON', 'MIDNIGHT VEGGIE'];
    let n = 0;
    b.interact(0, -2.6, 'ORDER A BOWL', () => {
      h.sfx('blip');
      h.toast(`${broths[n++ % broths.length]} BOWL. STEAMING. PERFECT.`);
    }, 3.4);
  },

  arcade(b, h) {
    const checker = checkerTexture(0x1b1e3c, 0x2a1238, 8);
    checker.repeat.set(9, 7);
    floor(b, new THREE.MeshStandardMaterial({ map: checker, roughness: 0.4 }));
    const cab = new THREE.MeshStandardMaterial({ color: 0x23264a, roughness: 0.5 });
    const keys: NeonKey[] = ['magenta', 'cyan', 'yellow', 'purple', 'green', 'orange'];
    const cabinets: { x: number; z: number }[] = [];
    for (let i = 0; i < 6; i++) {
      for (const side of [-1, 1]) {
        const x = side * (W / 2 - 0.7);
        const z = -5 + i * 1.6;
        b.box(1, 2.1, 1.1, x, 0, z, cab);
        b.screen(keys[(i + (side > 0 ? 3 : 0)) % keys.length]!, 0.85, 0.7, x - side * 0.56, 1.45, z, side > 0 ? -Math.PI / 2 : Math.PI / 2);
        b.box(0.08, 0.3, 1.0, x - side * 0.5, 2.1, z, b.glow(keys[i % keys.length]!, 2.5), false);
        cabinets.push({ x, z });
      }
    }
    // Centre "big screen" cabinet.
    b.box(3, 2.6, 1.2, 0, 0, -6.2, cab);
    b.screen('magenta', 2.6, 1.6, 0, 1.6, -5.58);
    b.sign('PIXEL PALACE', NEON.magenta, 7, 0, 3.9, -6.9);
    b.light(NEON.magenta, 20, -5, 3, 0);
    b.light(NEON.cyan, 20, 5, 3, 0);
    let best = 41_230;
    const play = (): void => {
      const score = Math.floor(Math.random() * 60_000);
      h.sfx('coin');
      if (score > best) {
        best = score;
        h.toast(`SCORE ${score.toLocaleString('en-US')}  NEW HIGH SCORE!`);
      } else h.toast(`SCORE ${score.toLocaleString('en-US')}  BEST ${best.toLocaleString('en-US')}`);
    };
    b.interact(0, -4.6, 'INSERT COIN', play, 2.2);
    for (const c of cabinets) b.interact(c.x - Math.sign(c.x) * 1.4, c.z, 'INSERT COIN', play, 1);
  },

  hacker(b, h) {
    floor(b, new THREE.MeshStandardMaterial({ color: 0x0c1418, roughness: 0.35, metalness: 0.4 }));
    const rack = new THREE.MeshStandardMaterial({ color: 0x15182c, roughness: 0.4, metalness: 0.5 });
    const leds: { x: number; y: number; z: number; face: number }[] = [];
    const rng = new Rng(4);
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 4; i++) {
        const x = -7 + i * 1.4;
        const z = -5 + row * 3;
        b.box(1.2, 2.8, 0.9, x, 0, z, rack);
        for (let k = 0; k < 14; k++) leds.push({ x: x + rng.range(-0.45, 0.45), y: rng.range(0.3, 2.6), z: z + 0.46, face: 0 });
      }
    }
    const ledMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.05, 0.02), new THREE.MeshBasicMaterial(), leds.length);
    const o = new THREE.Object3D();
    const on = new THREE.Color(0.4, 4, 0.8);
    const alt = new THREE.Color(0.4, 2, 4);
    const off = new THREE.Color(0.05, 0.1, 0.05);
    leds.forEach((l, i) => {
      o.position.set(l.x, l.y, l.z);
      o.updateMatrix();
      ledMesh.setMatrixAt(i, o.matrix);
      ledMesh.setColorAt(i, on);
    });
    b.scene.add(ledMesh);
    b.updaters.push(() => {
      for (let k = 0; k < 12; k++) ledMesh.setColorAt(rng.int(0, leds.length - 1), rng.chance(0.5) ? off : rng.chance(0.8) ? on : alt);
      ledMesh.instanceColor!.needsUpdate = true;
    });
    // Desk with three monitors.
    const desk = new THREE.MeshStandardMaterial({ color: 0x22253f, roughness: 0.6 });
    b.box(5, 0.9, 1.4, 4.5, 0, -4.8, desk);
    for (let i = -1; i <= 1; i++) {
      b.screen('green', 1.3, 0.8, 4.5 + i * 1.45, 1.55, -5.1, i * -0.25);
    }
    b.light(NEON.green, 26, 4.5, 2.5, -3.5);
    b.sign('NULL SPACE', NEON.green, 6, 4.5, 3.8, -6.9);
    const lines = [
      'ACCESS GRANTED: city.grid/pulse',
      'DECRYPTING RAIN... 98% WET',
      'TRACE ROUTE: 127.0.0.1 → HOME',
      'FOUND: 1 STRAY CAT IN SECTOR 7',
      'sudo make me a sandwich → OK',
      'UPLINK STABLE. THE CITY HUMS.',
    ];
    let n = 0;
    b.interact(4.5, -3.4, 'JACK IN', () => {
      h.sfx('hack');
      h.toast(lines[n++ % lines.length]!);
    }, 2.4);
  },

  shop(b, h) {
    floor(b, new THREE.MeshStandardMaterial({ color: 0x5a5c78, roughness: 0.35 }));
    const shelf = new THREE.MeshStandardMaterial({ color: 0x6a6d8e, roughness: 0.6 });
    const items: { x: number; y: number; z: number; c: THREE.Color }[] = [];
    const rng = new Rng(24);
    for (let a = 0; a < 3; a++) {
      const x = -6 + a * 4;
      b.box(1, 1.8, 7, x, 0, -1.5, shelf);
      for (let lvl = 0; lvl < 3; lvl++)
        for (let k = 0; k < 14; k++)
          for (const side of [-1, 1]) items.push({ x: x + side * 0.42, y: 0.45 + lvl * 0.55, z: -4.7 + k * 0.46, c: new THREE.Color(NEON[rng.pick(NEON_KEYS)]).multiplyScalar(0.9) });
    }
    const prod = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.32, 0.3), new THREE.MeshStandardMaterial({ roughness: 0.5 }), items.length);
    const o = new THREE.Object3D();
    items.forEach((it, i) => {
      o.position.set(it.x, it.y, it.z);
      o.updateMatrix();
      prod.setMatrixAt(i, o.matrix);
      prod.setColorAt(i, it.c);
    });
    b.scene.add(prod);
    // Fridge wall.
    b.box(W - 4, 2.6, 0.8, 0, 0, -6.6, new THREE.MeshStandardMaterial({ color: 0x4a4f70, metalness: 0.5, roughness: 0.3 }));
    const fridgeGlow = new THREE.Mesh(new THREE.PlaneGeometry(W - 4.4, 2.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.9, 1.3) }));
    fridgeGlow.position.set(0, 1.3, -6.19);
    b.scene.add(fridgeGlow);
    // Counter + register.
    b.box(3, 1, 1.2, 6, 0, 3, new THREE.MeshStandardMaterial({ color: 0xf8df5b, roughness: 0.5 }));
    b.screen('yellow', 0.5, 0.35, 6, 1.3, 2.6, Math.PI);
    b.light(0xdfe8ff, 8, 0, 4, 0, 20);
    b.sign('24/7 MART', NEON.yellow, 5, 0, 3.9, -6.9);
    const goods = ['SYNTH COLA (CHERRY)', 'ONIGIRI, TUNA-MAYO', 'BATTERY PACK 9000', 'UMBRELLA, CLEAR', 'MOCHI ICE · 3 PACK', 'CAT TREATS (FOR LATER)'];
    b.interact(6, 4.2, 'BUY SOMETHING', () => {
      h.sfx('buy');
      h.toast(`BOUGHT: ${goods[Math.floor(Math.random() * goods.length)]}`);
    }, 2.2);
  },

  apartment(b, h) {
    floor(b, new THREE.MeshStandardMaterial({ color: 0x3b2c4a, roughness: 0.8 }));
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(5, 3.5).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9b5de5, roughness: 1 }));
    rug.position.set(0, 0.02, 0);
    b.scene.add(rug);
    // Big window with the skyline outside, rain streaking down it.
    const win = new THREE.Mesh(new THREE.PlaneGeometry(10, 3.2), new THREE.MeshBasicMaterial({ map: skylineTexture(), color: new THREE.Color().setScalar(1.3) }));
    win.position.set(0, 2.3, -D / 2 + 0.03);
    b.scene.add(win);
    const mull = new THREE.MeshStandardMaterial({ color: 0x0c0d1c });
    for (const x of [-5, -1.7, 1.7, 5]) b.box(0.12, 3.3, 0.1, x, 0.65, -D / 2 + 0.06, mull, false);
    b.box(10.2, 0.12, 0.1, 0, 2.2, -D / 2 + 0.06, mull, false);
    // Bed, desk, plant.
    b.box(2.4, 0.5, 4, -6.6, 0, -1.2, new THREE.MeshStandardMaterial({ color: 0x2a2d52 }));
    b.box(2.2, 0.2, 3.6, -6.6, 0.5, -1.0, new THREE.MeshStandardMaterial({ color: 0x9aa6d8 }), false);
    b.box(1.6, 0.25, 0.7, -6.6, 0.7, -2.7, new THREE.MeshStandardMaterial({ color: 0xe4e6f5 }), false);
    b.box(2.6, 0.9, 1.1, 6.2, 0, -4.8, new THREE.MeshStandardMaterial({ color: 0x5a3c2a }));
    b.screen('purple', 1.4, 0.85, 6.2, 1.6, -5.1);
    b.box(0.6, 0.6, 0.6, 7.6, 0, 3.6, new THREE.MeshStandardMaterial({ color: 0xb05a3c }));
    const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 0), new THREE.MeshStandardMaterial({ color: 0x2f8a5a, flatShading: true }));
    leaves.position.set(7.6, 1.1, 3.6);
    b.scene.add(leaves);
    b.light(NEON.purple, 24, 0, 3.5, 0);
    b.light(0xffc86b, 10, 6.2, 2.4, -3.6, 8);

    // A voxel cat that wanders around the rug.
    const cat = new THREE.Group();
    const fur = new THREE.MeshStandardMaterial({ color: 0xff955c, roughness: 0.9 });
    const part = (w: number, hh: number, d: number, x: number, y: number, z: number): void => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), fur);
      m.position.set(x, y, z);
      cat.add(m);
    };
    part(0.3, 0.25, 0.55, 0, 0.25, 0);
    part(0.26, 0.24, 0.24, 0, 0.42, -0.34);
    part(0.07, 0.1, 0.06, -0.08, 0.58, -0.36);
    part(0.07, 0.1, 0.06, 0.08, 0.58, -0.36);
    part(0.06, 0.06, 0.4, 0, 0.42, 0.42);
    for (const [x, z] of [[-0.1, -0.2], [0.1, -0.2], [-0.1, 0.2], [0.1, 0.2]] as const) part(0.07, 0.14, 0.07, x, 0.07, z);
    const eyes = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.02), b.glow('green', 3));
    eyes.position.set(0, 0.45, -0.47);
    cat.add(eyes);
    b.scene.add(cat);
    const catPos = { x: 1, z: 1 };
    const catTarget = { x: 0, z: 0 };
    let wait = 0;
    b.updaters.push((t, dt) => {
      if (wait > 0) wait -= dt;
      const dx = catTarget.x - catPos.x;
      const dz = catTarget.z - catPos.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.1) {
        if (wait <= 0) {
          catTarget.x = (Math.random() - 0.5) * 8;
          catTarget.z = (Math.random() - 0.5) * 6 + 1;
          wait = 2 + Math.random() * 3;
        }
      } else if (wait <= 0) {
        catPos.x += (dx / d) * dt * 0.9;
        catPos.z += (dz / d) * dt * 0.9;
        cat.rotation.y = Math.atan2(-dx, -dz);
      }
      cat.position.set(catPos.x, Math.abs(Math.sin(t * 9)) * 0.02, catPos.z);
      catInteract.x = catPos.x;
      catInteract.z = catPos.z;
    });
    b.interact(catPos.x, catPos.z, 'PET THE CAT', () => {
      h.sfx('purr');
      h.toast('PRRRRRRR. THE CAT APPROVES.');
    }, 1.4);
    const catInteract = b.interactables.at(-1)!;
    b.interact(-6.6, 1.4, 'REST UNTIL LATER', () => {
      h.sfx('drop');
      h.skipTime(2);
      h.toast('YOU DOZE OFF. THE RAIN KEEPS TIME.');
    }, 1.6);
    b.interact(0, -D / 2 + 1.2, 'LOOK OUTSIDE', () => h.toast('THE CITY BLINKS BACK AT YOU.'), 2.4);
  },

  club(b, h) {
    floor(b, new THREE.MeshStandardMaterial({ color: 0x08080f, roughness: 0.2, metalness: 0.6 }));
    // Dance floor tiles: colour driven per frame.
    const n = 7;
    const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(0.95, 0.06, 0.95), new THREE.MeshBasicMaterial(), n * n);
    const o = new THREE.Object3D();
    for (let i = 0; i < n * n; i++) {
      o.position.set((i % n) - (n - 1) / 2, 0.04, Math.floor(i / n) - (n - 1) / 2);
      o.updateMatrix();
      tiles.setMatrixAt(i, o.matrix);
      tiles.setColorAt(i, new THREE.Color());
    }
    b.scene.add(tiles);
    const palette = (['cyan', 'magenta', 'purple', 'blue', 'yellow'] as const).map(k => neonColor(k, 1.8));
    const c = new THREE.Color();
    let drop = 0;
    b.updaters.push(t => {
      const beat = Math.floor(t * 2.1);
      for (let i = 0; i < n * n; i++) {
        const x = (i % n) - 3;
        const z = Math.floor(i / n) - 3;
        const wave = Math.sin(Math.hypot(x, z) * 0.9 - t * 4.2) * 0.5 + 0.5;
        c.copy(palette[(beat + ((x + z + 99) % 3)) % palette.length]!).multiplyScalar(0.15 + wave * (drop > 0 ? 1.6 : 0.85));
        tiles.setColorAt(i, c);
      }
      tiles.instanceColor!.needsUpdate = true;
      if (drop > 0) drop -= 1 / 60;
    });
    // DJ booth.
    b.box(4, 1.2, 1.4, 0, 0, -5.6, new THREE.MeshStandardMaterial({ color: 0x15182c, metalness: 0.6, roughness: 0.3 }));
    b.box(4.1, 0.08, 0.08, 0, 1.2, -4.88, b.glow('cyan', 3), false);
    b.screen('cyan', 6, 2.2, 0, 3.1, -6.95);
    b.sign('AFTERGLOW', NEON.cyan, 5, 0, 4.5, -6.9);
    // Disco ball and sweeping lasers.
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.1, flatShading: true }));
    ball.position.set(0, 4.2, 0);
    b.scene.add(ball);
    const lasers: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 16).translate(0, 0, 8), b.glow(i % 2 ? 'magenta' : 'green', 4));
      l.position.set(i < 3 ? -8.5 : 8.5, 4.6, -6 + (i % 3) * 0.5);
      lasers.push(l);
      b.scene.add(l);
    }
    const spot = b.light(NEON.magenta, 40, 0, 4, 0, 20);
    b.light(NEON.cyan, 25, 0, 3, -5, 14);
    b.updaters.push(t => {
      ball.rotation.y = t * 0.8;
      lasers.forEach((l, i) => l.rotation.set(-0.35 + Math.sin(t * 1.3 + i) * 0.2, (i < 3 ? 1 : -1) * (0.6 + Math.sin(t * 0.9 + i * 1.7) * 0.5), 0));
      spot.color.setHSL((t * 0.07) % 1, 0.9, 0.55);
    });
    b.interact(0, -4.2, 'DROP THE BASS', () => {
      drop = 4;
      h.sfx('drop');
      h.toast('THE FLOOR ERUPTS. EVERYONE SCREAMS YOUR NAME.');
    }, 2.4);
  },
};
