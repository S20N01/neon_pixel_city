/** Voxel courier: built from boxes, animated procedurally (no rig, no assets). */
import * as THREE from 'three';
import { PLAYER } from '../config';
import type { CollisionWorld } from '../core/Collision';
import type { Input } from '../core/Input';

const box = (w: number, h: number, d: number, mat: THREE.Material, y = 0): THREE.Mesh => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, y, 0), mat);
  m.castShadow = false;
  return m;
};

export class Player {
  readonly root = new THREE.Group();
  readonly position = this.root.position;
  readonly velocity = new THREE.Vector3();
  yaw = 0;
  grounded = true;
  /** Distance walked; drives the step animation and footstep audio. */
  stride = 0;

  private readonly body = new THREE.Group();
  private readonly legL: THREE.Object3D;
  private readonly legR: THREE.Object3D;
  private readonly armL: THREE.Object3D;
  private readonly armR: THREE.Object3D;
  private readonly light: THREE.PointLight;

  constructor() {
    const hoodie = new THREE.MeshStandardMaterial({ color: 0x5b3c99, roughness: 0.8 });
    const pants = new THREE.MeshStandardMaterial({ color: 0x1b2142, roughness: 0.9 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xe7a77c, roughness: 0.9 });
    const visor = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x42e8e0).multiplyScalar(3) });
    const strip = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xf04fa8).multiplyScalar(3) });
    const dark = new THREE.MeshStandardMaterial({ color: 0x11152e, roughness: 0.6 });

    const limb = (w: number, h: number, mat: THREE.Material, x: number, y: number): THREE.Object3D => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, 0);
      pivot.add(box(w, h, w, mat, -h / 2));
      this.body.add(pivot);
      return pivot;
    };
    this.legL = limb(0.24, 0.8, pants, -0.14, 0.82);
    this.legR = limb(0.24, 0.8, pants, 0.14, 0.82);
    this.armL = limb(0.18, 0.66, hoodie, -0.36, 1.42);
    this.armR = limb(0.18, 0.66, hoodie, 0.36, 1.42);

    const torso = box(0.56, 0.66, 0.34, hoodie, 1.12);
    const head = box(0.42, 0.42, 0.42, skin, 1.68);
    const hood = box(0.48, 0.24, 0.48, hoodie, 1.86);
    const visorMesh = box(0.44, 0.09, 0.06, visor, 1.7);
    visorMesh.position.z = -0.22;
    const pack = box(0.4, 0.46, 0.2, dark, 1.16);
    pack.position.z = 0.27;
    const packStrip = box(0.06, 0.4, 0.02, strip, 1.16);
    packStrip.position.z = 0.38;
    this.body.add(torso, head, hood, visorMesh, pack, packStrip);

    // Soft glow so the courier stays readable in dark alleys.
    this.light = new THREE.PointLight(0x42e8e0, 3, 6, 2);
    this.light.position.set(0, 2.1, -0.4);
    this.root.add(this.body, this.light);
  }

  place(x: number, z: number, yaw: number): void {
    this.position.set(x, 0, z);
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.root.rotation.y = yaw;
  }

  update(dt: number, input: Input, cameraYaw: number, world: CollisionWorld): void {
    // Camera-relative intent → world direction.
    const fx = -Math.sin(cameraYaw);
    const fz = -Math.cos(cameraYaw);
    const rx = Math.cos(cameraYaw);
    const rz = -Math.sin(cameraYaw);
    const dx = fx * input.move.y + rx * input.move.x;
    const dz = fz * input.move.y + rz * input.move.x;
    const intent = Math.hypot(dx, dz);
    const speed = input.sprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;

    const tx = dx * speed;
    const tz = dz * speed;
    const k = 1 - Math.exp(-PLAYER.accel * dt * (this.grounded ? 1 : 0.25));
    this.velocity.x += (tx - this.velocity.x) * k;
    this.velocity.z += (tz - this.velocity.z) * k;

    if (this.grounded && input.consume('jump')) {
      this.velocity.y = PLAYER.jumpSpeed;
      this.grounded = false;
    }
    this.velocity.y -= PLAYER.gravity * dt;

    const prevX = this.position.x;
    const prevZ = this.position.z;
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    this.position.y += this.velocity.y * dt;
    if (this.position.y <= 0) {
      this.position.y = 0;
      this.velocity.y = 0;
      this.grounded = true;
    }
    world.resolveCircle(this.position, PLAYER.radius);

    const moved = Math.hypot(this.position.x - prevX, this.position.z - prevZ);
    if (intent > 0.05) {
      const target = Math.atan2(-dx, -dz);
      let d = target - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * (1 - Math.exp(-14 * dt));
      this.root.rotation.y = this.yaw;
    }
    this.animate(dt, moved / Math.max(dt, 1e-4));
  }

  private animate(dt: number, groundSpeed: number): void {
    if (this.grounded) this.stride += groundSpeed * dt;
    const amp = Math.min(1, groundSpeed / PLAYER.walkSpeed) * 0.75;
    const phase = this.stride * 2.1;
    const swing = Math.sin(phase) * amp;
    if (this.grounded) {
      this.legL.rotation.x = swing;
      this.legR.rotation.x = -swing;
      this.armL.rotation.x = -swing * 0.8;
      this.armR.rotation.x = swing * 0.8;
      this.body.position.y = Math.abs(Math.cos(phase)) * 0.06 * amp;
    } else {
      this.legL.rotation.x = 0.5;
      this.legR.rotation.x = -0.3;
      this.armL.rotation.x = this.armR.rotation.x = -2.4;
    }
  }
}
