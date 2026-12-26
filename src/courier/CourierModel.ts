/**
 * The courier in 3D: puts the outfit on the skeleton and moves it the way
 * Motion says. One skinned mesh, one draw call.
 */
import * as THREE from 'three';
import { pictureTexture } from '../render/pictureTexture';
import type { Picture } from '../render/picture';
import { createCourierMaterial } from './courierMaterial';
import { Motion, type CourierState, type Reaction } from './Motion';
import { buildOutfit, type Outfit } from './outfit';
import { PackFace } from './PackFace';

const SIDES = ['L', 'R'] as const;

export class CourierModel {
  readonly root = new THREE.Group();
  readonly mesh: THREE.SkinnedMesh;
  /** Where the latest foot came down. */
  readonly foot = new THREE.Vector3();
  readonly outfit: Outfit;
  private readonly texture: THREE.DataTexture;
  private readonly motion: Motion;
  private readonly face = new PackFace();
  private shut = false;
  private readonly held = new THREE.Quaternion();
  private readonly upright = new THREE.Quaternion();
  private readonly tilt = new THREE.Euler();

  /** @param playful see Motion */
  constructor(playful = true) {
    this.motion = new Motion(playful);
    this.root.name = 'courier';
    this.outfit = buildOutfit(this.root);
    const { geometry, bones, sheet } = this.outfit;
    this.texture = pictureTexture(sheet);
    this.mesh = new THREE.SkinnedMesh(geometry, createCourierMaterial(this.texture));
    this.mesh.name = 'courier-body';
    // Parts are built in the space of their bone, so there is no bind pose to undo.
    this.mesh.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
    this.mesh.frustumCulled = false;
    this.root.add(this.mesh);
    this.repaint(this.outfit.faces.leds, this.face.picture);
    this.kitten = false;
  }

  /** Footfalls so far. */
  get steps(): number {
    return this.motion.steps;
  }

  /** Turns instantly (after a teleport or level change). */
  snap(yaw: number): void {
    this.motion.snap(yaw);
  }

  react(to: Reaction): void {
    this.motion.react(to);
  }

  /** A kitten rides along on the box. */
  set kitten(rides: boolean) {
    this.outfit.bone.kitten.scale.setScalar(rides ? 1 : 0);
  }

  /** Another umbrella, in the colours of a sunset. */
  set sunset(on: boolean) {
    const { canopy, sunset } = this.outfit.faces;
    canopy.forEach((slot, i) => this.repaint(slot, on ? sunset[i]! : slot));
  }

  update(dt: number, s: Readonly<CourierState>): void {
    const { motion } = this;
    const steps = motion.steps;
    motion.update(dt, s);
    this.apply(s);
    if (motion.steps !== steps) this.outfit.bone[motion.steps % 2 ? 'ankle_L' : 'ankle_R'].getWorldPosition(this.foot);
    if (this.face.update(dt, motion.mood, motion.glance, motion.way)) this.repaint(this.outfit.faces.leds, this.face.picture);
    if (motion.pose.shut !== this.shut) {
      this.shut = motion.pose.shut;
      this.repaint(this.outfit.faces.open, this.shut ? this.outfit.faces.shut : this.outfit.faces.open);
    }
  }

  /** Paints over one of the pictures on the sheet. */
  private repaint(slot: Picture, now: Picture): void {
    const [x, y] = this.outfit.places.get(slot)!;
    this.outfit.sheet.blit(x, y, now);
    this.texture.needsUpdate = true;
  }

  private apply(s: Readonly<CourierState>): void {
    const p = this.motion.pose;
    const { bone } = this.outfit;
    this.root.position.set(s.x, p.floor + s.jump, s.z);
    this.root.rotation.y = p.yaw;

    bone.hips.position.set(p.sway, p.hips + 0.05, 0);
    bone.hips.rotation.set(0, p.hipYaw, p.hipRoll);
    bone.hips.scale.set(2 - p.stretch, p.stretch, 2 - p.stretch);
    bone.spine.rotation.set(p.lean, p.twist, -p.hipRoll * 0.6);
    bone.chest.scale.set(1 + 0.012 * p.breath, 1 + 0.01 * p.breath, 1 + 0.02 * p.breath);
    bone.head.rotation.set(p.headPitch, p.headYaw, p.headRoll);
    bone.box.position.y = 0.215 + p.box;
    bone.box.rotation.x = -p.box * 2.4;
    bone.charm.rotation.set(p.charm * 0.4, 0, p.charm);
    bone.tail.rotation.z = p.tail;

    SIDES.forEach((side, i) => {
      const out = i === 0 ? -1 : 1;
      const leg = p.legs[i]!;
      bone[`thigh_${side}`].rotation.x = leg.thigh;
      bone[`knee_${side}`].rotation.x = leg.knee;
      bone[`ankle_${side}`].rotation.x = leg.ankle;
      const arm = p.arms[i]!;
      bone[`shoulder_${side}`].rotation.set(arm.swing, 0, out * arm.out);
      bone[`elbow_${side}`].rotation.x = arm.elbow;
      bone[`ear_${side}`].rotation.set(-p.ears[i]!, 0, out * -0.25 * p.ears[i]!);
    });
    this.holdUmbrella(s.umbrella);
  }

  /** In the hand while it is open, upright whatever the arm does. On the box otherwise. */
  private holdUmbrella(open: number): void {
    const { bone } = this.outfit;
    const p = this.motion.pose;
    // Skinned parts can't be hidden one by one, but they can shrink to a point.
    const up = open > 0.04;
    bone.umbrella.scale.setScalar(up ? 1 : 0);
    bone.stowed.scale.setScalar(up ? 0 : 1);
    if (!up) return;
    bone.canopy.scale.set(0.22 + 0.78 * open, 0.55 + 0.45 * open, 0.22 + 0.78 * open);
    bone.canopy.rotation.y = p.umbrellaTurn;
    this.root.updateMatrixWorld(true);
    bone.hand_R.getWorldQuaternion(this.held).invert();
    this.upright.setFromEuler(this.tilt.set(p.umbrellaTilt, 0, 0.2));
    bone.umbrella.quaternion.copy(this.held).multiply(this.root.quaternion).multiply(this.upright);
  }
}
