/**
 * How the courier moves: what it is doing goes in, joint angles come out.
 *
 *  - Legs are worked out from where the foot has to be. A foot on the ground
 *    stays there while the body passes over it, so nothing slides or sinks.
 *  - Steps follow from distance, not from time.
 *  - The box, the ears, the charm and the umbrella hang on springs. They lag
 *    behind, swing past and settle, which is most of what looks alive.
 *
 * Angles are radians. The courier faces −z; turning a limb around x by a
 * positive angle swings it forward. Pure module.
 */
import { PLAYER } from '../config';
import { Rng } from '../core/rng';
import type { Mood } from './PackFace';

/** Sizes the legs are made of, in metres. */
export const LEGS = {
  /** Hip joint above the ground, standing. */
  hip: 0.63,
  thigh: 0.27,
  shin: 0.27,
  /** Ankle above the sole, and how far the shoe reaches in front of it and behind. */
  ankle: 0.09,
  toe: 0.17,
  heel: 0.09,
} as const;

/** A foot touches down this long before it is right under the body, in steps. */
const LANDING = 0.14;
/** The legs bend a little while running: the hips are this much lower. */
const SINK = 0.035;
/** Seconds per breath, standing. */
export const BREATH = 2.86;
/** Seconds the box shows that there is something to use. After that it is old news. */
const NEWS = 2.4;

export interface CourierState {
  x: number;
  z: number;
  /** Height of the floor. */
  floor: number;
  /** Height of the feet above the floor. */
  jump: number;
  /** Where the courier wants to face. The body turns there smoothly. */
  yaw: number;
  /** Speed over the ground, m/s. */
  speed: number;
  grounded: boolean;
  /** 0..1: how far the umbrella is open. */
  umbrella: number;
  /** Something in reach that can be used: the courier looks at it. */
  gaze: { readonly x: number; readonly y: number; readonly z: number } | null;
  /** Where the parcel in the box has to go. */
  goal: { readonly x: number; readonly z: number } | null;
}

export const standing: Readonly<CourierState> = { x: 0, z: 0, floor: 0, jump: 0, yaw: 0, speed: 0, grounded: true, umbrella: 0, gaze: null, goal: null };

/** What the courier does because something happened. */
export type Reaction = 'hello' | 'pet' | 'take' | 'cheer';
const REACTIONS: Record<Reaction, { seconds: number; mood: Mood }> = {
  hello: { seconds: 4.6, mood: 'hello' },
  pet: { seconds: 2.2, mood: 'love' },
  take: { seconds: 1.3, mood: 'wow' },
  cheer: { seconds: 2.4, mood: 'wow' },
};

export interface Leg {
  thigh: number;
  knee: number;
  ankle: number;
}
export interface Arm {
  /** Forward and out to the side. */
  swing: number;
  out: number;
  elbow: number;
}

/** Everything the skeleton needs to know. */
export interface Pose {
  yaw: number;
  floor: number;
  /** Of the hip joints above the floor. */
  hips: number;
  sway: number;
  hipYaw: number;
  hipRoll: number;
  lean: number;
  twist: number;
  breath: number;
  headYaw: number;
  headPitch: number;
  headRoll: number;
  /** Left, then right. */
  legs: readonly [Leg, Leg];
  arms: readonly [Arm, Arm];
  /** How far the ears are laid back. */
  ears: [number, number];
  /** The box on the back: how far it is lifted, in metres. */
  box: number;
  charm: number;
  /** Of the kitten that rides along: from side to side. */
  tail: number;
  /** The umbrella leans forward (negative) or back, and turns around itself. */
  umbrellaTilt: number;
  umbrellaTurn: number;
  /** Taller and thinner above 1, squashed below. */
  stretch: number;
  /** The eyes are closed. */
  shut: boolean;
}

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const smooth = (v: number, from: number, to: number): number => {
  const t = clamp((v - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** How far a leg swings to the front and to the back, from a jog (0) to a sprint (1). */
const reach = (run: number): number => lerp(0.72, 1.05, run);

/** Metres per step. At this length the foot on the ground stands still. */
export const stepLength = (run: number): number => Math.PI * (LEGS.hip - SINK - LEGS.ankle) * reach(run);

/** Follows a target the way loose things do. */
export class Spring {
  speed = 0;
  private readonly pull: number;
  private readonly drag: number;

  /**
   * @param pace swings per second
   * @param calm 1 comes to rest without swinging past, less keeps swinging
   */
  constructor(pace: number, calm: number, public value = 0) {
    const w = pace * Math.PI * 2;
    this.pull = w * w;
    this.drag = 2 * calm * w;
  }

  step(target: number, dt: number): number {
    const n = Math.max(1, Math.ceil(dt * 120));
    for (let i = 0; i < n; i++) {
      this.speed += ((target - this.value) * this.pull - this.speed * this.drag) * (dt / n);
      this.value += this.speed * (dt / n);
    }
    return this.value;
  }
}

/** How high the ankle has to be for a shoe tilted by `pitch` to touch the ground with its lowest edge. */
const clearance = (pitch: number): number => LEGS.ankle * Math.cos(pitch) + (pitch < 0 ? LEGS.toe : LEGS.heel) * Math.abs(Math.sin(pitch));

/** Bends a leg so that its ankle is `length` away from the hip, `angle` forward, with the shoe at `pitch`. */
function bend(leg: Leg, angle: number, length: number, pitch: number): void {
  // Thigh and shin are equally long: the knee sits halfway, in front of the line.
  const fold = Math.acos(clamp(length / (LEGS.thigh + LEGS.shin), 0.2, 1));
  leg.thigh = angle + fold;
  leg.knee = -2 * fold;
  leg.ankle = pitch - (angle - fold);
}

export class Motion {
  readonly pose: Pose = {
    yaw: 0, floor: 0, hips: LEGS.hip, sway: 0, hipYaw: 0, hipRoll: 0, lean: 0, twist: 0, breath: 0,
    headYaw: 0, headPitch: 0, headRoll: 0,
    legs: [{ thigh: 0, knee: 0, ankle: 0 }, { thigh: 0, knee: 0, ankle: 0 }],
    arms: [{ swing: 0, out: 0, elbow: 0 }, { swing: 0, out: 0, elbow: 0 }],
    ears: [0, 0], box: 0, charm: 0, tail: 0, umbrellaTilt: 0, umbrellaTurn: 0, stretch: 1, shut: false,
  };
  /** Feet put down so far. The left one lands on odd counts. */
  steps = 0;
  mood: Mood = 'calm';
  /** −1..1: the eyes on the box look into a turn. */
  glance = 0;
  /** Where the goal is: 0 is straight ahead, and it turns clockwise. */
  way = 0;

  private readonly rng = new Rng(9);
  private phase = 0;
  private move = 0;
  private run = 0;
  private air = 0;
  private falling = 0;
  private time = 0;
  /** Seconds without a step. */
  private idle = 0;
  private speed = 0;
  private height = 0;
  private rise = 0;
  private wasGrounded = true;
  private reaction: Reaction | null = null;
  private reacted = 0;
  private spin = 0;
  private nextTwirl = 5;
  private nextLook = 2;
  private nextTwitch = 1.5;
  private nextBlink = 3;
  private readonly look = { yaw: 0, pitch: 0, side: 1 };
  /** What the courier looks at, and for how long already. */
  private readonly seen = { x: NaN, z: NaN, seconds: 0 };

  private readonly crouch = new Spring(3.2, 0.42);
  private readonly drive = new Spring(2.4, 0.8);
  private readonly sway = new Spring(0.9, 0.9);
  private readonly headYaw = new Spring(1.7, 0.85);
  private readonly headPitch = new Spring(1.7, 0.85);
  private readonly box = new Spring(4.5, 0.3);
  private readonly ears = [new Spring(4.6, 0.26), new Spring(5.1, 0.26)] as const;
  private readonly charm = new Spring(1.7, 0.08);
  private readonly canopy = new Spring(1.9, 0.42);

  /** @param playful looks around, twirls the umbrella and twitches its ears when there is nothing to do */
  constructor(private readonly playful = true) {}

  /** Forgets all momentum: after a teleport or a change of place. */
  snap(yaw: number): void {
    this.pose.yaw = yaw;
    this.speed = 0;
    this.rise = 0;
    this.height = NaN;
    this.idle = 0;
    this.wasGrounded = true;
    for (const s of [this.crouch, this.drive, this.box, ...this.ears, this.charm, this.canopy]) s.value = s.speed = 0;
  }

  react(to: Reaction): void {
    this.reaction = to;
    this.reacted = 0;
    if (to === 'cheer') this.crouch.speed += 1.6;
    if (to !== 'hello') this.spin = 11;
  }

  update(dt: number, s: Readonly<CourierState>): void {
    const p = this.pose;
    const ease = (rate: number): number => (dt > 0 ? 1 - Math.exp(-rate * dt) : 1);
    this.time += dt;

    const before = p.yaw;
    p.yaw = before + wrap(s.yaw - before) * ease(13);
    const turning = dt > 0 ? wrap(p.yaw - before) / dt : 0;

    this.move += (clamp(s.speed / 1.5, 0, 1) * (s.grounded ? 1 : 0) - this.move) * ease(10);
    this.run += (clamp((s.speed - PLAYER.walkSpeed) / (PLAYER.sprintSpeed - PLAYER.walkSpeed), 0, 1) - this.run) * ease(6);
    this.air += ((s.grounded ? 0 : 1) - this.air) * ease(14);
    this.idle = this.move < 0.05 && s.grounded ? this.idle + dt : 0;
    // Kerbs are a step up, and never a jolt.
    p.floor = Number.isNaN(this.height) || dt === 0 ? s.floor : p.floor + (s.floor - p.floor) * ease(22);

    const push = dt > 0 ? clamp((s.speed - this.speed) / dt, -45, 45) : 0;
    this.speed = s.speed;
    this.drive.step(push, dt);
    this.play(dt, s);

    const swing = this.legs(dt, s);
    this.body(dt, s, swing, turning);
    this.arms(s, swing);
    this.looseThings(dt, s, push);
    this.head(dt, s, swing, turning);
    this.feel(dt, s, turning);
  }

  // ── Legs ──────────────────────────────────────────────────────────────

  /** Moves the feet and finds the height of the hips. Returns −1..1: how far the left leg is ahead. */
  private legs(dt: number, s: Readonly<CourierState>): number {
    const { move, run, air } = this;
    const p = this.pose;
    if (s.grounded) this.phase += ((s.speed * dt) / stepLength(run)) * Math.PI;
    this.steps = Math.floor(this.phase / Math.PI + LANDING);

    if (s.grounded && !this.wasGrounded) this.crouch.speed += clamp(-this.rise, 0, 7) * 0.3;
    this.wasGrounded = s.grounded;
    const drop = this.crouch.step(this.bending * 0.2, dt);
    // Running, the body is lowest over the standing foot and highest between two steps.
    const sn = Math.sin(this.phase);
    const cs = Math.cos(this.phase);
    p.hips = LEGS.hip - Math.max(drop, 0) + (lerp(0.045, 0.075, run) * sn * sn - SINK) * move;
    p.stretch = 1 + clamp(-drop, -0.12, 0.1) * 0.9 + 0.05 * air * (1 - this.falling);

    const full = LEGS.thigh + LEGS.shin;
    p.legs.forEach((leg, i) => {
      const side = i === 0 ? 1 : -1;
      const ahead = side * sn;
      const forward = Math.max(0, side * cs) * move;
      // The heel comes up behind the body, the toes in front of it.
      const pitch = (ahead < 0 ? 0.95 * ahead : 0.3 * ahead * forward) * move;
      const angle = reach(run) * ahead * move + this.shift(i);
      const planted = Math.min(full, (p.hips - clearance(pitch)) / Math.cos(angle));
      // Swinging forward, the knee folds. Everywhere else the foot stays on the ground as long as it can reach it.
      const length = planted * (1 - lerp(0.36, 0.56, run) * forward);
      const [a, l, t] = i === 0
        ? [lerp(0.85, 0.4, this.falling), lerp(0.33, 0.5, this.falling), -0.5]
        : [lerp(-0.35, -0.2, this.falling), lerp(0.44, 0.52, this.falling), -0.75];
      bend(leg, lerp(angle, a, air), lerp(length, l, air), lerp(pitch, t, air));
    });
    return sn * move * (1 - air);
  }

  /** Standing around, one leg is always a little ahead. */
  private shift(leg: number): number {
    return !this.playful ? 0 : 0.09 * smooth(this.idle, 0.3, 0.8) * (leg === (this.look.side > 0 ? 0 : 1) ? 1 : -0.4);
  }

  // ── Body, arms, head ──────────────────────────────────────────────────

  private body(dt: number, s: Readonly<CourierState>, swing: number, turning: number): void {
    const { move, run, air } = this;
    const p = this.pose;
    p.breath = Math.sin((this.time / BREATH) * Math.PI * 2);
    const rest = this.playful ? smooth(this.idle, 1.2, 2.2) : 0;
    p.sway = this.sway.step(0.03 * rest * this.look.side, dt);
    p.hipYaw = -0.16 * swing;
    p.hipRoll = clamp(turning * s.speed * 0.012, -0.2, 0.2) + p.sway * 1.6 + 0.05 * Math.cos(this.phase) * move;
    // Leans into the run, more when speeding up, and back when braking.
    const lean = lerp(0.1, 0.3, run) * move + clamp(this.drive.value * 0.011, -0.24, 0.2);
    p.lean = -lerp(lean, lerp(0.06, 0.2, this.falling), air) - 0.42 * this.bending + 0.012 * p.breath * (1 - move);
    p.twist = 0.3 * swing + 0.25 * this.headYaw.value * (1 - move);
  }

  private arms(s: Readonly<CourierState>, swing: number): void {
    const { move, run, air, falling } = this;
    const p = this.pose;
    const wide = lerp(0.75, 1.15, run);
    p.arms.forEach((arm, i) => {
      const side = i === 0 ? -1 : 1;
      arm.swing = side * wide * swing + 0.05 * p.breath * (1 - move) * 0.4;
      arm.out = 0.13 + 0.05 * run;
      arm.elbow = lerp(0.22, lerp(1.0, 1.65, run), move) + 0.3 * Math.max(0, side * swing);
      arm.swing = lerp(arm.swing, lerp(-0.5, 0.15, falling), air);
      arm.out = lerp(arm.out, lerp(0.5, 1.15, falling), air);
      arm.elbow = lerp(arm.elbow, 0.45, air);
    });
    const [left, right] = p.arms;
    const during = (from: number, to: number): number => smooth(this.reacted, from, from + 0.25) * (1 - smooth(this.reacted, to, to + 0.4));
    if (this.bending > 0) {
      const k = this.bending;
      left.swing = lerp(left.swing, 1.35 + 0.14 * Math.sin(this.time * 10), k);
      left.out = lerp(left.out, -0.12, k);
      left.elbow = lerp(left.elbow, 0.25, k);
    }
    if (this.reaction === 'cheer') {
      const k = during(0, 1.4);
      left.swing = lerp(left.swing, 2.85, k);
      left.out = lerp(left.out, 0.25 + 0.2 * Math.sin(this.time * 14), k);
      left.elbow = lerp(left.elbow, 0.2, k);
    }
    if (this.reaction === 'hello') {
      const k = during(1.2, 3.6) * (1 - move);
      left.swing = lerp(left.swing, 0.2, k);
      left.out = lerp(left.out, 2.35 + 0.3 * Math.sin(this.time * 9), k);
      left.elbow = lerp(left.elbow, 0.3, k);
    }
    if (s.umbrella > 0.02) {
      const k = smooth(s.umbrella, 0, 1);
      right.swing = lerp(right.swing, 0.62 + 0.05 * swing, k);
      right.out = lerp(right.out, 0.1, k);
      right.elbow = lerp(right.elbow, 1.38, k);
    }
  }

  private head(dt: number, s: Readonly<CourierState>, swing: number, turning: number): void {
    const p = this.pose;
    let yaw = clamp(turning * 0.07, -0.4, 0.4) * this.move;
    let pitch = 0;
    if (s.gaze) {
      const [dx, dz] = [s.gaze.x - s.x, s.gaze.z - s.z];
      const side = wrap(Math.atan2(-dx, -dz) - p.yaw);
      // Nobody looks at what is right behind them.
      if (Math.abs(side) < 2.3) {
        yaw = clamp(side, -1.15, 1.15);
        pitch = clamp(Math.atan2(s.gaze.y - (p.floor + 1.3), Math.hypot(dx, dz)), -0.55, 0.45);
      }
    } else if (this.idle > 1) {
      yaw = this.look.yaw;
      pitch = this.look.pitch;
    }
    // The shoulders turn with the arms, and a quarter of the way with the head. The head makes up for both.
    p.headYaw = this.headYaw.step(yaw, dt) * lerp(0.75, 1, this.move) - 0.14 * swing;
    p.headPitch = this.headPitch.step(pitch, dt) - p.lean * 0.62;
    p.headRoll = -p.hipRoll * 0.7;
  }

  // ── Loose things ──────────────────────────────────────────────────────

  private looseThings(dt: number, s: Readonly<CourierState>, push: number): void {
    const p = this.pose;
    const height = s.jump + p.hips;
    const fresh = dt === 0 || Number.isNaN(this.height);
    const rise = fresh ? 0 : (height - this.height) / dt;
    /** How suddenly the body goes up or down. Whatever hangs on it notices. */
    const jolt = fresh ? 0 : clamp(rise - this.rise, -2.5, 2.5);
    this.height = height;
    this.rise = rise;
    this.falling += ((!s.grounded && rise < 0.5 ? 1 : 0) - this.falling) * (dt > 0 ? 1 - Math.exp(-9 * dt) : 1);

    this.box.speed -= jolt * 0.75;
    p.box = clamp(this.box.step(0, dt), -0.05, 0.07);
    this.nextTwitch -= dt;
    const twitch = this.playful && this.nextTwitch < 0 ? this.rng.int(0, 1) : -1;
    if (twitch >= 0) this.nextTwitch = this.rng.range(1.6, 5.5);
    this.ears.forEach((ear, i) => {
      ear.speed += jolt * 4.5 + (i === twitch ? 13 : 0);
      p.ears[i] = clamp(ear.step(0.1 + 0.55 * this.run * this.move - 0.35 * this.falling * this.air, dt), -0.7, 1.1);
    });
    this.charm.speed += jolt * 2.6 + push * dt * 1.4;
    p.charm = clamp(this.charm.step(0, dt), -1.1, 1.1);
    p.tail = 0.35 * Math.sin(this.time * 2.6) + 0.2 * Math.sin(this.time * 1.1);
    // The wind of a sprint pushes the umbrella back; the courier holds it into it.
    p.umbrellaTilt = this.canopy.step(lerp(0.26, lerp(0.12, -0.16, this.run), this.move) + clamp(this.drive.value * 0.012, -0.3, 0.3), dt);
    this.spin *= Math.exp(-1.5 * dt);
    p.umbrellaTurn += (this.spin + 0.05) * dt;
  }

  // ── Mood ──────────────────────────────────────────────────────────────

  /** 0..1: bent down to a cat, or for a parcel. */
  private get bending(): number {
    const until = this.reaction === 'pet' ? 1.6 : 0.4;
    return this.reaction === 'pet' || this.reaction === 'take' ? smooth(this.reacted, 0, 0.3) * (1 - smooth(this.reacted, until, until + 0.5)) : 0;
  }

  /** What the courier does when nobody tells it to. */
  private play(dt: number, s: Readonly<CourierState>): void {
    if (this.reaction) {
      this.reacted += dt;
      const over = this.reacted > REACTIONS[this.reaction].seconds;
      if (over || (this.reaction === 'pet' && s.speed > 1)) this.reaction = null;
    }
    if (this.idle === 0 || !this.playful) {
      this.nextLook = 1.6;
      this.nextTwirl = 5;
      this.look.yaw = this.look.pitch = 0;
      return;
    }
    this.nextLook -= dt;
    this.nextTwirl -= dt;
    if (this.nextLook < 0) {
      this.nextLook = this.rng.range(1.8, 4.2);
      this.look.yaw = this.rng.range(-0.85, 0.85);
      this.look.pitch = this.rng.range(-0.1, 0.35);
      if (this.rng.chance(0.45)) this.look.side *= -1;
    }
    if (this.nextTwirl < 0) {
      this.nextTwirl = this.rng.range(6, 13);
      this.spin = 9;
    }
  }

  private feel(dt: number, s: Readonly<CourierState>, turning: number): void {
    this.nextBlink -= dt;
    if (this.nextBlink < -0.13) this.nextBlink = this.rng.range(1.5, 5);
    this.pose.shut = this.nextBlink < 0 || (this.reaction === 'pet' && this.bending > 0.4);
    this.glance = Math.abs(turning) > 0.6 ? Math.sign(-turning) : this.idle > 1 ? -this.look.yaw * 1.4 : 0;
    const { seen } = this;
    const same = s.gaze?.x === seen.x && s.gaze.z === seen.z;
    seen.seconds = same ? seen.seconds + dt : 0;
    seen.x = s.gaze?.x ?? NaN;
    seen.z = s.gaze?.z ?? NaN;
    if (s.goal) this.way = wrap(this.pose.yaw - Math.atan2(s.x - s.goal.x, s.z - s.goal.z));
    this.mood = this.reaction ? REACTIONS[this.reaction].mood
      : s.gaze && seen.seconds < NEWS ? 'hint'
      : s.goal ? 'way'
      : this.run > 0.45 && this.move > 0.5 ? 'dash'
      : this.idle > 25 ? 'sleepy'
      : 'calm';
  }
}
