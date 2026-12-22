/**
 * Interiors: the inside of a venue as a playable level. Each venue brings a
 * room (see rooms/); this adds what they share, the way out.
 *
 * The rooms are dollhouses: the walls face inward, so the camera sees
 * through whichever walls it is behind, and what hangs on those disappears
 * with them. A glowing marker on the floor shows the way out even when the
 * exit wall is cut away.
 */
import * as THREE from 'three';
import { CAMERA, LANDMARKS, NEON, type LandmarkDef, type LandmarkId } from '../config';
import { CollisionWorld } from '../core/Collision';
import type { FrameContext, Interactable, Level } from '../game/Level';
import { neon, tx } from '../render/brushes';
import { darker } from '../render/picture';
import { INK } from '../render/stamps';
import type { StreetMirror } from '../render/StreetMirror';
import type { InteriorHooks, Room } from './room';
import { FRONT, RoomKit } from './RoomKit';
import { apartment } from './rooms/apartment';
import { arcade } from './rooms/arcade';
import { club } from './rooms/club';
import { hacker } from './rooms/hacker';
import { noodle } from './rooms/noodle';
import { shop } from './rooms/shop';

export type { InteriorHooks } from './room';

const ROOMS: Record<LandmarkId, Room> = { shop, arcade, noodle, club, apartment, hacker };

/** The exit, in the middle of the front wall. */
const DOOR = { w: 2.2, h: 2.8 } as const;

export class InteriorLevel implements Level {
  readonly scene = new THREE.Scene();
  readonly world: CollisionWorld;
  readonly interactables: Interactable[];
  readonly spawn: { x: number; z: number; yaw: number };
  readonly bloom = { strength: 0.55, threshold: 1.0 };
  readonly view = CAMERA.interior;
  readonly id: LandmarkId;
  readonly name: string;
  readonly def: LandmarkDef;
  private readonly kit: RoomKit;

  constructor(id: LandmarkId, hooks: InteriorHooks, private readonly mirror: StreetMirror) {
    this.def = LANDMARKS.find(l => l.id === id)!;
    this.id = id;
    this.name = this.def.name;
    const room = ROOMS[id];
    const { w, d } = room.shape;
    this.spawn = { x: 0, z: d / 2 - 2.6, yaw: 0 };
    this.world = new CollisionWorld(4, { minX: -w / 2, minZ: -d / 2, maxX: w / 2, maxZ: d / 2 });
    this.scene.background = new THREE.Color(0x04050d);
    this.kit = new RoomKit(room.shape, this.scene, this.world);
    room.build(this.kit, hooks);
    this.buildExit(hooks);
    this.kit.finish(mirror, NEON[this.def.color]);
    this.interactables = this.kit.interactables;
  }

  groundAt(): number {
    return 0;
  }

  update(ctx: FrameContext): void {
    this.kit.update(ctx.time, ctx.dt, ctx.camera.position);
  }

  prepass(gl: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera): void {
    this.mirror.render(gl, this.scene, camera);
  }

  /** The door, EXIT on the floor in front of it, and chevrons pulsing toward it. */
  private buildExit(hooks: InteriorHooks): void {
    const k = this.kit;
    const z = k.shape.d / 2;

    const wall = k.walls[FRONT]!;
    const [dw, dh] = [tx(DOOR.w), tx(DOOR.h)];
    const x0 = Math.round((wall.width - dw) / 2);
    wall.rect(x0, 0, dw, dh, 0x1a3a48, 0.35);
    for (let y = 3; y < dh - 3; y += 4) wall.rect(x0 + 2, y, dw - 4, 1, 0x42e8e0, 0.25);
    wall.rect(x0 + Math.floor(dw / 2), 0, 1, dh, INK);
    wall.rect(x0 + Math.floor(dw / 2) - 4, 18, 2, 7, 0xdff8ff, 0.8);
    wall.rect(x0 + Math.floor(dw / 2) + 3, 18, 2, 7, 0xdff8ff, 0.8);
    neon(wall, Math.round(wall.width / 2) - 15, dh + 4, 'EXIT', NEON.red, 2, 1.6);
    k.hang(FRONT, () => {
      for (const s of [-1, 1]) k.box(0.1, DOOR.h, 0.1, s * (DOOR.w / 2 + 0.03), 0, 0.05, [NEON.cyan, 1.8]);
      k.box(DOOR.w + 0.16, 0.1, 0.1, 0, DOOR.h, 0.05, [NEON.cyan, 1.8]);
    });

    // A rubber mat with the word on it.
    const [cx, cy] = k.on(0, z - 1.9);
    const f = k.floor;
    f.rect(cx - 15, cy - 5, 30, 11, 0x1a1824);
    for (let x = cx - 14; x < cx + 14; x += 2) f.rect(x, cy - 4, 1, 9, 0x262334);
    f.box(cx - 15, cy - 5, 30, 11, darker(NEON.red, 0.5));
    f.text(cx - 7, cy - 2, 'EXIT', NEON.red, 1.1);
    f.rect(cx - dw / 2, 1, dw, 1, NEON.cyan, 1.4);

    const cyan = new THREE.Color(NEON.cyan);
    const chevrons = [0, 1, 2].map(i => {
      const material = new THREE.MeshBasicMaterial({ color: cyan });
      for (const s of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.02, 0.08), material);
        arm.position.set(s * 0.15, 0.02, z - 1.15 + i * 0.36);
        arm.rotation.y = s * (Math.PI / 4);
        this.scene.add(arm);
      }
      return material;
    });
    // A pulse that runs toward the door, one chevron after another.
    k.every(t => {
      chevrons.forEach((m, i) => {
        const pulse = Math.max(0, Math.sin(t * 3.2 - i * 0.9));
        m.color.copy(cyan).multiplyScalar(0.3 + 1.5 * pulse * pulse);
      });
    });
    k.interact(0, z - 0.8, 'LEAVE', () => hooks.exit(), 1.6);
  }
}
