/** Third-person orbit camera with smoothing and wall avoidance. */
import * as THREE from 'three';
import { CAMERA } from '../config';
import type { CollisionWorld } from '../core/Collision';
import type { Input } from '../core/Input';

export class CameraRig {
  yaw = 0;
  pitch: number = CAMERA.pitch;
  distance: number = CAMERA.distance;
  private readonly target = new THREE.Vector3();
  private readonly desired = new THREE.Vector3();
  private actualDistance: number = CAMERA.distance;
  private readonly boom = new THREE.Vector3();

  constructor(private readonly camera: THREE.PerspectiveCamera) {}

  snap(focus: THREE.Vector3, yaw: number): void {
    this.yaw = yaw;
    this.target.copy(focus).setY(focus.y + CAMERA.lookHeight);
    this.actualDistance = this.distance;
    this.apply();
  }

  update(dt: number, input: Input, focus: THREE.Vector3, world: CollisionWorld, box?: THREE.Box3): void {
    this.yaw += input.lookX;
    this.pitch = THREE.MathUtils.clamp(this.pitch + input.lookY, CAMERA.minPitch, CAMERA.maxPitch);
    this.distance = THREE.MathUtils.clamp(this.distance + input.zoom * 0.8, CAMERA.minDistance, CAMERA.maxDistance);

    const k = 1 - Math.exp(-12 * dt);
    this.target.lerp(this.desired.copy(focus).setY(focus.y + CAMERA.lookHeight), k);

    // Shorten the boom if a building is between player and camera.
    const ideal = this.offset(this.distance);
    const f = world.segmentFraction(
      this.target.x, this.target.y, this.target.z,
      this.target.x + ideal.x, this.target.y + ideal.y, this.target.z + ideal.z,
    );
    const wanted = Math.max(CAMERA.minDistance * 0.6, this.distance * f - 0.3);
    // Pull in fast, ease back out slowly so it never pops.
    const rate = wanted < this.actualDistance ? 20 : 3;
    this.actualDistance += (wanted - this.actualDistance) * (1 - Math.exp(-rate * dt));
    this.apply(box);
  }

  /** Boom vector from target to camera. Returns a shared scratch vector. */
  private offset(d: number): THREE.Vector3 {
    const c = Math.cos(this.pitch);
    return this.boom.set(Math.sin(this.yaw) * c * d, Math.sin(this.pitch) * d, Math.cos(this.yaw) * c * d);
  }

  private apply(box?: THREE.Box3): void {
    this.camera.position.copy(this.target).add(this.offset(this.actualDistance));
    if (this.camera.position.y < 0.3) this.camera.position.y = 0.3;
    if (box) box.clampPoint(this.camera.position, this.camera.position);
    this.camera.lookAt(this.target);
  }
}
