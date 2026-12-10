import type * as THREE from 'three';
import type { CollisionWorld } from '../core/Collision';

export interface Interactable {
  x: number;
  z: number;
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
  camera: THREE.Camera;
}

/** A self-contained playable space (the street, or one interior). */
export interface Level {
  readonly id: string;
  readonly name: string;
  readonly scene: THREE.Scene;
  readonly world: CollisionWorld;
  readonly interactables: Interactable[];
  readonly spawn: { x: number; z: number; yaw: number };
  /** Optional hard box the camera must stay inside (interiors). */
  readonly cameraBox?: THREE.Box3;
  readonly bloom: { strength: number; radius: number; threshold: number };
  update(ctx: FrameContext): void;
}
