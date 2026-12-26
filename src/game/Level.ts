import type * as THREE from 'three';
import type { CameraView } from '../config';
import type { CollisionWorld } from '../core/Collision';

export interface Interactable {
  x: number;
  z: number;
  /** Height of what the courier looks at. Eye level if left out. */
  y?: number;
  radius: number;
  /** Shown in the prompt, e.g. "ENTER NEON NOODLES". */
  label: string;
  use(): void;
}

export interface FrameContext {
  dt: number;
  time: number;
  /** 0..1 position in the night cycle. */
  night: number;
  rain: number;
  player: THREE.Vector3;
  /** Which way the courier faces. Yaw 0 looks along -z. */
  heading: number;
  /** The light the courier carries. */
  lamp: THREE.Color;
  camera: THREE.PerspectiveCamera;
  /** Height of the render target in pixels (for point-sprite sizing). */
  viewHeight: number;
}

/** A self-contained playable space (the street, or one interior). */
export interface Level {
  readonly id: string;
  readonly name: string;
  readonly scene: THREE.Scene;
  /** Things in front of the picture that the lens leaves alone, such as rain. */
  readonly air?: THREE.Scene;
  readonly world: CollisionWorld;
  readonly interactables: Interactable[];
  readonly spawn: { x: number; z: number; yaw: number };
  /** Optional hard box the camera must stay inside. */
  readonly cameraBox?: THREE.Box3;
  readonly bloom: { strength: number; threshold: number };
  /** Camera lens and framing for this space. */
  readonly view: CameraView;
  /** Floor height at (x, z), e.g. raised sidewalks. */
  groundAt(x: number, z: number): number;
  /** Metres from (x, z) to the nearest wall the camera should keep away from. */
  clearance?(x: number, z: number): number;
  /** The courier's foot came down at (x, z); `force` 0..1. Returns whether it splashed. */
  footfall?(x: number, z: number, force: number): boolean;
  update(ctx: FrameContext): void;
  /** Draws what the frame itself needs first, such as reflections. Called once everything has moved. */
  prepass?(gl: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera): void;
}
