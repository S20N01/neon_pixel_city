/**
 * Third-person orbit camera with smoothing. Each level supplies a view
 * preset (lens, framing, limits). Diorama views never collide: the street
 * dissolves what is in the way (see CUTAWAY) and interiors are dollhouses.
 * A view with `collide` shortens the boom in front of walls instead.
 */
import * as THREE from 'three';
import { CAMERA, type CameraView } from '../config';
import type { CollisionWorld } from '../core/Collision';
import type { Input } from '../core/Input';

export class CameraRig {
  yaw = 0;
  pitch: number = CAMERA.street.pitch;
  distance: number = CAMERA.street.distance;
  private view: CameraView = CAMERA.street;
  private readonly target = new THREE.Vector3();
  private readonly desired = new THREE.Vector3();
  private actualDistance: number = CAMERA.street.distance;
  private readonly boom = new THREE.Vector3();

  constructor(private readonly camera: THREE.PerspectiveCamera) {}

  /** Switches lens and framing (on level change). */
  setView(view: CameraView): void {
    this.view = view;
    this.distance = this.actualDistance = view.distance;
    this.pitch = view.pitch;
    this.camera.fov = view.fov;
    this.camera.near = view.near;
    this.camera.updateProjectionMatrix();
  }

  /** The point the camera looks at (player + look height). */
  get focus(): THREE.Vector3 {
    return this.target;
  }

  snap(focus: THREE.Vector3, yaw: number): void {
    this.yaw = yaw;
    this.target.copy(focus).setY(focus.y + this.view.lookHeight);
    this.actualDistance = this.distance;
    this.apply();
  }

  update(dt: number, input: Input, focus: THREE.Vector3, world: CollisionWorld, box?: THREE.Box3): void {
    const v = this.view;
    this.yaw += input.lookX;
    this.pitch = THREE.MathUtils.clamp(this.pitch + input.lookY, v.minPitch, v.maxPitch);
    this.distance = THREE.MathUtils.clamp(this.distance + input.zoom * 0.8, v.minDistance, v.maxDistance);

    const k = 1 - Math.exp(-10 * dt);
    this.target.lerp(this.desired.copy(focus).setY(focus.y + v.lookHeight), k);

    let wanted = this.distance;
    if (v.collide) {
      // Shorten the boom if a wall is between the player and the camera.
      const ideal = this.offset(this.distance);
      const f = world.segmentFraction(
        this.target.x, this.target.y, this.target.z,
        this.target.x + ideal.x, this.target.y + ideal.y, this.target.z + ideal.z,
      );
      wanted = Math.max(v.minDistance * 0.6, this.distance * f - 0.3);
    }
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
    if (!this.view.collide) {
      // Diorama cross-section: clip everything more than `clipAhead` metres in
      // front of the player, so towers, neon strips, cables (street) and the
      // near wall's fixtures (interiors) never fill the frame. Walls closer to
      // the player are handled by CUTAWAY.
      // Never clip the street itself: stay short of where the frame's bottom edge meets the ground.
      const down = this.pitch + THREE.MathUtils.degToRad(this.camera.fov / 2);
      const height = this.target.y + Math.sin(this.pitch) * this.actualDistance;
      const groundHit = down > 0.05 ? height / Math.sin(down) : Infinity;
      const near = Math.max(this.view.near, Math.min(this.actualDistance - this.view.clipAhead, groundHit * 0.9));
      if (Math.abs(near - this.camera.near) > 0.05) {
        this.camera.near = near;
        this.camera.updateProjectionMatrix();
      }
    }
    this.camera.position.copy(this.target).add(this.offset(this.actualDistance));
    if (this.camera.position.y < 0.3) this.camera.position.y = 0.3;
    if (box) box.clampPoint(this.camera.position, this.camera.position);
    this.camera.lookAt(this.target);
  }
}
