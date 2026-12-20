/**
 * The camera behind the title screen: a slow orbit around the koi pond, with
 * the courier beside it and the venues passing by in the back. When the game
 * starts it hands over to the camera rig, swinging around the pond and down
 * to the courier rather than cutting.
 */
import * as THREE from 'three';
import { TITLE_SHOT as T, type CameraView } from '../config';

const { clamp, degToRad, lerp, radToDeg, smootherstep } = THREE.MathUtils;

export class TitleShot {
  private progress = 0;
  private leaving = false;
  /** Angle from the orbit to the rig's place, followed so that it never flips to the other way around the pond. */
  private swing = 0;
  private readonly aim = new THREE.Vector3();

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly pond: { readonly x: number; readonly z: number },
    /** Hold the shot still and cut to the game (prefers-reduced-motion). */
    readonly still: boolean,
  ) {}

  /** 0 while the title is up, 1 once the rig has the camera to itself. */
  get landed(): number {
    return smootherstep(this.progress, 0, 1);
  }

  /** Starts the swing down to the courier. */
  leave(): void {
    this.leaving = true;
  }

  /** The rig has the camera from now on. */
  land(): void {
    this.progress = 1;
  }

  /** Call after the rig has placed the camera; this carries it there from the orbit. */
  update(dt: number, time: number, focus: THREE.Vector3, view: CameraView): void {
    // From the far side of the pond it's a longer way, so it takes longer.
    if (this.leaving) this.progress = Math.min(1, this.progress + dt / (T.handover * (1 + Math.abs(this.swing) / 6)));
    const k = this.landed;
    const cam = this.camera;
    const { x, z } = this.pond;
    const dx = cam.position.x - x;
    const dz = cam.position.z - z;
    const angle = T.from + (this.still ? 0 : time * T.turn);
    const gap = Math.atan2(dx, dz) - angle - this.swing;
    this.swing += Math.atan2(Math.sin(gap), Math.cos(gap));

    const a = angle + this.swing * k;
    const r = lerp(T.radius, Math.hypot(dx, dz), k);
    const y = lerp(T.height + (this.still ? 0 : Math.sin(time * 0.17) * T.bob), cam.position.y, k);
    cam.position.set(x + Math.sin(a) * r, y, z + Math.cos(a) * r);
    cam.lookAt(this.aim.set(x, T.lookHeight, z).lerp(focus, k));
    // An upright screen needs a wider lens to see all of the pond.
    const wide = clamp(1.15 / cam.aspect, 1, 1.6);
    cam.fov = lerp(radToDeg(2 * Math.atan(Math.tan(degToRad(T.fov / 2)) * wide)), view.fov, k);
    cam.near = lerp(T.near, cam.near, k);
    cam.updateProjectionMatrix();
  }
}
