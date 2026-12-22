/**
 * Third-person camera that orbits the courier. Each level supplies a view
 * preset (lens, framing, limits). It never pulls in front of walls: what is in
 * the way leaves the picture instead (see Stagehand and cutaway.ts), and rooms
 * are dollhouses.
 *
 * What makes it smooth: every value the player steers is a goal that the
 * camera eases toward, it looks a little ahead of a running courier, it steps
 * aside when a wall would fill half of the picture, and it slowly turns to
 * where the courier is going.
 */
import * as THREE from 'three';
import { CAMERA, PLAYER, type CameraView } from '../config';
import type { Input } from '../core/Input';
import { fieldOfView } from './lens';

const { clamp, damp, degToRad } = THREE.MathUtils;

/** How fast things settle, per second: 10 means about a tenth of a second. */
const EASE = { look: 24, zoom: 9, follow: 11, height: 5, ahead: 2.4, aside: 2.2, turn: 2.5, stretch: 1.6 } as const;
/** Seconds the camera looks ahead of the courier. */
const AHEAD = 0.24;
/** How much longer the boom gets at a sprint. */
const STRETCH = 0.12;
/** Share of a jump that the camera goes along with. */
const HOP = 0.3;
/** Seconds without turning after the player has turned the camera. */
const HANDS_OFF = 1.4;
/** Stepping aside: how far, in what steps, and the distance to a wall that is enough. */
const ASIDE = 3;
const ASIDE_STEP = 0.75;
const ENOUGH = 3.2;
/** Share of the step aside that the look-at point takes too; the rest turns the lens toward the wall. */
const ASIDE_LOOK = 0.45;

/** Who the camera follows. */
export interface Subject {
  readonly position: THREE.Vector3;
  readonly velocity: THREE.Vector3;
  /** Height of the floor. */
  readonly ground: number;
}

/** What the camera needs to know about the place it is in. */
export interface Surroundings {
  /** Hard box the camera must stay inside. */
  readonly cameraBox?: THREE.Box3;
  /** Metres from (x, z) to the nearest wall, for stepping aside. */
  clearance?(x: number, z: number): number;
}

export class CameraRig {
  /** Slowly turn to where the courier is going (Options → controls). */
  autoTurn = true;
  /** Where the camera is on its orbit. */
  yaw = 0;
  pitch: number = CAMERA.street.pitch;
  distance: number = CAMERA.street.distance;
  /** Where the player wants it. */
  private readonly goal = { yaw: 0, pitch: this.pitch, distance: this.distance };
  private view: CameraView = CAMERA.street;
  /** The courier, smoothed, and how far ahead of it the camera looks. */
  private readonly base = new THREE.Vector3();
  private readonly ahead = new THREE.Vector2();
  private readonly target = new THREE.Vector3();
  private aside = 0;
  private stretch = 0;
  private turn = 0;
  private handsOff = 0;

  constructor(private readonly camera: THREE.PerspectiveCamera) {}

  /** Switches lens and framing (on level change). Follow with `snap`. */
  setView(view: CameraView): void {
    this.view = view;
    this.goal.distance = view.distance;
    this.goal.pitch = view.pitch;
  }

  /** The point the camera looks at. */
  get focus(): THREE.Vector3 {
    return this.target;
  }

  /** Cuts to the courier. */
  snap(subject: Subject, yaw: number, place: Surroundings = {}): void {
    const { goal } = this;
    this.yaw = goal.yaw = yaw;
    this.pitch = goal.pitch;
    this.distance = goal.distance;
    this.base.copy(subject.position).setY(subject.ground);
    this.ahead.set(0, 0);
    this.stretch = this.turn = this.handsOff = this.aside = 0;
    this.aside = this.sidestep(place);
    this.apply(place);
  }

  update(dt: number, input: Input, subject: Subject, place: Surroundings): void {
    const { goal, view: v } = this;
    const { position: p, velocity } = subject;
    const speed = Math.hypot(velocity.x, velocity.z);

    this.handsOff = input.lookX || input.lookY ? HANDS_OFF : Math.max(0, this.handsOff - dt);
    this.turn = damp(this.turn, this.handsOff > 0 ? 0 : this.wantedTurn(velocity, speed), EASE.turn, dt);
    goal.yaw += input.lookX + this.turn * dt;
    goal.pitch = clamp(goal.pitch + input.lookY, v.minPitch, v.maxPitch);
    goal.distance = clamp(goal.distance + input.zoom * 0.8, v.minDistance, v.maxDistance);

    this.yaw = damp(this.yaw, goal.yaw, EASE.look, dt);
    this.pitch = damp(this.pitch, goal.pitch, EASE.look, dt);
    this.distance = damp(this.distance, goal.distance, EASE.zoom, dt);
    this.stretch = damp(this.stretch, clamp((speed - PLAYER.walkSpeed) / (PLAYER.sprintSpeed - PLAYER.walkSpeed), 0, 1) * STRETCH, EASE.stretch, dt);

    const { base, ahead } = this;
    base.x = damp(base.x, p.x, EASE.follow, dt);
    base.z = damp(base.z, p.z, EASE.follow, dt);
    base.y = damp(base.y, subject.ground + p.y * HOP, EASE.height, dt);
    ahead.x = damp(ahead.x, velocity.x * AHEAD, EASE.ahead, dt);
    ahead.y = damp(ahead.y, velocity.z * AHEAD, EASE.ahead, dt);
    this.aside = damp(this.aside, this.sidestep(place), EASE.aside, dt);
    this.apply(place);
  }

  /**
   * Turn rate that keeps the lens on the courier as if it stood still, so it
   * ends up behind them. Walking straight at the lens turns nothing: nobody
   * wants to be spun around.
   */
  private wantedTurn(velocity: THREE.Vector3, speed: number): number {
    if (!this.autoTurn || speed < 1) return 0;
    return (Math.sin(Math.atan2(-velocity.x, -velocity.z) - this.yaw) * speed) / this.distance;
  }

  /** Metres to the right (negative: left) at which the walls leave the view open. */
  private sidestep(place: Surroundings): number {
    if (!place.clearance) return 0;
    const back = Math.cos(this.pitch) * this.distance;
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    let best = 0;
    let least = Infinity;
    for (let s = -ASIDE; s <= ASIDE; s += ASIDE_STEP) {
      const x = this.base.x + cos * s;
      const z = this.base.z - sin * s;
      const atLens = place.clearance(x + sin * back, z + cos * back);
      const halfway = place.clearance(x + sin * back * 0.5, z + cos * back * 0.5);
      // Staying put is worth a little, or two equally good sides would take turns.
      const cost = Math.max(0, ENOUGH - atLens) + 0.6 * Math.max(0, ENOUGH - halfway) + 0.14 * Math.abs(s) + 0.05 * Math.abs(s - this.aside);
      if (cost >= least) continue;
      least = cost;
      best = s;
    }
    return best;
  }

  private apply({ cameraBox }: Surroundings): void {
    const { camera, target, base, ahead, aside, view: v } = this;
    const boom = this.distance * (1 + this.stretch);
    const flat = Math.cos(this.pitch) * boom;
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    target.set(base.x + ahead.x, base.y + v.lookHeight + v.lookRise * this.distance, base.z + ahead.y);
    camera.position.set(target.x + sin * flat + cos * aside, target.y + Math.sin(this.pitch) * boom, target.z + cos * flat - sin * aside);
    target.x += cos * aside * ASIDE_LOOK;
    target.z -= sin * aside * ASIDE_LOOK;

    const fov = fieldOfView(v.fov, camera.aspect);
    let near = v.near;
    if (v.clipAhead !== undefined) {
      // Never cut into the floor: stay short of where the frame's bottom edge meets it.
      const down = this.pitch + degToRad(fov / 2);
      const floor = down > 0.05 ? camera.position.y / Math.sin(down) : Infinity;
      near = Math.max(near, Math.min(boom - v.clipAhead, floor * 0.9));
    }
    if (Math.abs(near - camera.near) > 0.05 || camera.fov !== fov) {
      camera.near = near;
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    if (cameraBox) cameraBox.clampPoint(camera.position, camera.position);
    camera.lookAt(target);
  }
}
