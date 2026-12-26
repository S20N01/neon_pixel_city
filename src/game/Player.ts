/**
 * The courier: camera-relative movement and collision. It is drawn either as
 * a 3D model (pixelated-3D look) or as the HD-2D pixel sprite (atlas row 0);
 * both keep the blob shadow and open an umbrella in the rain.
 */
import * as THREE from 'three';
import { NEON, PLAYER } from '../config';
import type { CollisionWorld } from '../core/Collision';
import type { Input } from '../core/Input';
import { CourierModel } from '../courier/CourierModel';
import { setCourierExposure } from '../courier/courierMaterial';
import { standing, type CourierState, type Reaction } from '../courier/Motion';
import { SpriteBatch } from '../render/SpriteBatch';
import { MIRROR_LAYER } from '../render/StreetMirror';
import { FRAME_H, FRAME_W, FRAMES, SPRITE_PX_PER_M, UMBRELLA_H, UMBRELLA_W, type SpriteAtlas } from '../render/sprites';
import { NeonSteps } from './NeonSteps';

/** Metres walked per animation frame (4 frames = one two-step cycle). */
const STRIDE_PER_FRAME = 0.55;
/**
 * Auto exposure of the 3D courier: the summed light gain at its chest is
 * brought down to this (never up). Street light sits below it, so the street
 * look is untouched; bright interiors are scaled down until the toon bands
 * show again.
 */
const EXPOSURE_TARGET = 1.2;
/** Hop for joy. */
const CHEER_SPEED = 3.6;
const LUMA = [0.299, 0.587, 0.114] as const;
const luma = (c: THREE.Color): number => c.r * LUMA[0] + c.g * LUMA[1] + c.b * LUMA[2];
const lightPos = new THREE.Vector3();
const chest = new THREE.Vector3();
export const PLAYER_UMBRELLA = 0;

export type CourierStyle = 'model' | 'sprite';

export class Player {
  /** Scene node: add it to the active level's scene. Its children are in world space. */
  readonly root = new THREE.Group();
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  yaw = 0;
  grounded = true;
  /** Distance walked; drives the walk cycle and footstep audio. */
  stride = 0;
  /** Height of the floor under the player (sidewalks are raised). */
  ground = 0;
  /** Smoothed horizontal speed actually covered (0 when pushing into a wall). */
  speed = 0;

  /** Something in reach that can be used. */
  interest: { readonly x: number; readonly y?: number; readonly z: number } | null = null;
  /** Where the parcel in the box has to go: the box points there. */
  goal: { readonly x: number; readonly z: number } | null = null;

  private readonly sprite: SpriteBatch;
  private readonly umbrella: SpriteBatch;
  private readonly model = new CourierModel();
  /** What the model gets to know every frame. */
  private readonly state: CourierState = { ...standing };
  private readonly gaze = new THREE.Vector3();
  private style: CourierStyle = 'model';
  private readonly light = new THREE.PointLight(NEON.cyan, 2.4, 6, 2);
  private readonly shoes = new NeonSteps();
  private umbrellaOpen = 0;
  /** Called when a foot comes down: where, and how hard (0..1). */
  onFootfall: ((x: number, z: number, force: number) => void) | null = null;
  private steps = 0;
  private moving = false;
  /** Lights of the current level that can reach the courier, and its smoothed exposure. */
  private lights: THREE.Light[] = [];
  private exposure = 1;

  constructor(characters: SpriteAtlas, umbrellas: SpriteAtlas) {
    this.sprite = new SpriteBatch({
      atlas: characters,
      capacity: 1,
      width: FRAME_W / SPRITE_PX_PER_M,
      height: FRAME_H / SPRITE_PX_PER_M,
      frames: FRAMES,
      directional: true,
      glow: 1.5,
      lift: 0.36,
      shadow: 0.5,
    });
    this.umbrella = new SpriteBatch({
      atlas: umbrellas,
      capacity: 1,
      width: UMBRELLA_W / SPRITE_PX_PER_M,
      height: UMBRELLA_H / SPRITE_PX_PER_M,
      frames: 1,
      directional: false,
      glow: 1,
      // The courier's light hangs right under the canopy.
      lit: false,
      lift: 0.72,
      depthBias: -0.06,
    });
    this.root.add(this.sprite.group, this.umbrella.group, this.model.root, this.light, this.shoes.mesh);
    for (const o of [this.sprite.mesh, this.umbrella.mesh, this.model.mesh, this.light]) o.layers.enable(MIRROR_LAYER);
    this.setStyle(this.style);
  }

  /** The light of the umbrella. */
  get lamp(): THREE.Color {
    return this.light.color;
  }

  /** Does something because of what happened, facing `at` if that is somewhere. */
  react(to: Reaction, at?: { readonly x: number; readonly z: number }): void {
    if (at) this.yaw = Math.atan2(this.position.x - at.x, this.position.z - at.z);
    if (to === 'cheer' && this.grounded) this.jump(CHEER_SPEED);
    this.model.react(to);
  }

  /** What the courier has earned: a kitten on the box, an umbrella like a sunset with light to match, and shoes that light up the ground. */
  setRewards({ kitten, sunset, shoes }: { kitten: boolean; sunset: boolean; shoes: boolean }): void {
    this.model.kitten = kitten;
    this.model.sunset = sunset;
    this.shoes.on = shoes;
    this.light.color.setHex(sunset ? 0xff6a5a : NEON.cyan);
  }

  setStyle(style: CourierStyle): void {
    this.style = style;
    const model = style === 'model';
    this.model.root.visible = model;
    this.sprite.mesh.visible = !model;
    this.umbrella.group.visible = !model;
    this.sync();
  }

  /** Collects the lights of a level for the courier's auto exposure. Call on every level change. */
  useLights(scene: THREE.Scene): void {
    this.lights = [];
    scene.traverse(o => {
      if ((o as THREE.Light).isLight) this.lights.push(o as THREE.Light);
    });
    this.exposure = this.targetExposure();
    setCourierExposure(this.exposure);
  }

  /** Exposure that brings the light at the courier's chest down to EXPOSURE_TARGET. */
  private targetExposure(): number {
    chest.set(this.position.x, this.ground + this.position.y + 1.2, this.position.z);
    let gain = 0;
    for (const l of this.lights) {
      if (!l.visible || l.intensity <= 0) continue;
      if (l instanceof THREE.PointLight || l instanceof THREE.SpotLight) {
        // three.js's physically based point-light falloff.
        const d = l.getWorldPosition(lightPos).distanceTo(chest);
        let falloff = 1 / Math.max(Math.pow(d, l.decay), 0.01);
        if (l.distance > 0) falloff *= Math.max(0, 1 - (d / l.distance) ** 4) ** 2;
        gain += l.intensity * falloff * luma(l.color);
      } else if (l instanceof THREE.HemisphereLight) {
        gain += l.intensity * (luma(l.color) * 0.75 + luma(l.groundColor) * 0.25);
      } else gain += l.intensity * luma(l.color);
    }
    // Lambert diffuse divides irradiance by π.
    return Math.min(1, EXPOSURE_TARGET / Math.max(gain / Math.PI, 1e-3));
  }

  /** 0..1; eases the umbrella open/closed. Pass 0 indoors. */
  setRain(amount: number, dt: number): void {
    const target = amount > 0.3 ? 1 : 0;
    this.umbrellaOpen += (target - this.umbrellaOpen) * (1 - Math.exp(-6 * dt));
  }

  place(x: number, z: number, yaw: number): void {
    this.position.set(x, 0, z);
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.speed = 0;
    this.model.snap(yaw);
    this.sync();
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

    const k = 1 - Math.exp(-PLAYER.accel * dt * (this.grounded ? 1 : 0.25));
    this.velocity.x += (dx * speed - this.velocity.x) * k;
    this.velocity.z += (dz * speed - this.velocity.z) * k;

    // Pressed in the air, it waits for the ground.
    if (this.grounded && input.consume('jump')) this.jump(PLAYER.jumpSpeed);
    this.velocity.y -= PLAYER.gravity * dt;

    const prevX = this.position.x;
    const prevZ = this.position.z;
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    this.position.y += this.velocity.y * dt;
    if (this.position.y <= 0) {
      if (!this.grounded) this.land(this.position.x, this.position.z, 1);
      this.position.y = 0;
      this.velocity.y = 0;
      this.grounded = true;
    }
    world.resolveCircle(this.position, PLAYER.radius);

    const moved = Math.hypot(this.position.x - prevX, this.position.z - prevZ);
    if (intent > 0.05) {
      // The target facing; the sprite snaps to it, the 3D model turns toward it.
      this.yaw = Math.atan2(-dx, -dz);
    }
    const actual = moved / Math.max(dt, 1e-4);
    this.speed += (actual - this.speed) * (1 - Math.exp(-12 * dt));
    this.moving = actual > 0.4;
    if (this.grounded) this.stride += moved;
  }

  private jump(speed: number): void {
    this.velocity.y = speed;
    this.grounded = false;
  }

  /** Reports steps in time with the visible gait: the model's own, or every other sprite frame. */
  private checkFootfall(dt: number): void {
    const model = this.style === 'model';
    const steps = model ? this.model.steps : Math.floor(this.stride / (STRIDE_PER_FRAME * 2));
    if (steps === this.steps) return;
    this.steps = steps;
    if (dt === 0 || !this.grounded || !this.moving) return;
    const at = model ? this.model.foot : this.position;
    this.land(at.x, at.z, Math.min(1, this.speed / PLAYER.sprintSpeed));
  }

  /** A foot came down, or both. */
  private land(x: number, z: number, force: number): void {
    this.onFootfall?.(x, z, force);
    this.shoes.step(x, this.ground, z);
  }

  private describe(): CourierState {
    const { state: s, position: p, interest } = this;
    s.x = p.x;
    s.z = p.z;
    s.floor = this.ground;
    s.jump = p.y;
    s.yaw = this.yaw;
    s.speed = this.speed;
    s.grounded = this.grounded;
    s.umbrella = this.umbrellaOpen;
    s.gaze = interest && this.gaze.set(interest.x, interest.y ?? this.ground + 1.3, interest.z);
    s.goal = this.goal;
    return s;
  }

  /** Pushes the current state into the sprite or model. Call once per frame, and after any external move. */
  sync(dt = 0): void {
    const p = this.position;
    this.shoes.update(dt);
    if (this.style === 'model') {
      if (dt > 0) {
        this.exposure += (this.targetExposure() - this.exposure) * (1 - Math.exp(-4 * dt));
        setCourierExposure(this.exposure);
      }
      this.model.update(dt, this.describe());
    }
    this.checkFootfall(dt);
    const frame = !this.grounded ? 0 : this.moving ? Math.floor(this.stride / STRIDE_PER_FRAME) % FRAMES : 1;
    this.sprite.set(0, p.x, this.ground, p.z, this.yaw, 0, frame, 1, p.y);
    this.sprite.commit(1);
    const open = this.umbrellaOpen;
    if (open > 0.05) {
      this.umbrella.set(0, p.x, this.ground, p.z, 0, PLAYER_UMBRELLA, 0, 0.35 + 0.65 * open, 1.32 + p.y);
      this.umbrella.commit(1);
    } else this.umbrella.commit(0);
    this.light.position.set(p.x, this.ground + p.y + 2.1, p.z);
  }
}
