/**
 * The living street: owns the pure simulations (signals, cars, pedestrians)
 * and their renderers, and is the one place they meet the player.
 *
 *   SignalNetwork ─┬─> RoadTraffic ──> CarRenderer
 *                  ├─> PedestrianSim ─> sprite batches (people + umbrellas)
 *                  └─> SignalRenderer
 * The player and anyone on a crosswalk are obstacles cars brake for; the
 * player is pushed out of cars and walkers.
 */
import * as THREE from 'three';
import { CLUB_BPM } from '../config';
import { Rng } from '../core/rng';
import type { CityUniforms } from '../render/cityLight';
import { SpriteBatch } from '../render/SpriteBatch';
import { FRAME_H, FRAME_W, FRAMES, LOOKS, SPRITE_PX_PER_M, UMBRELLA_COLORS, UMBRELLA_H, UMBRELLA_W, type SpriteAtlas } from '../render/sprites';
import { crowdDensity, PedestrianSim } from '../sim/pedestrians';
import { RoadTraffic, type Obstacle } from '../sim/roadTraffic';
import { SignalNetwork } from '../sim/signals';
import { CarRenderer } from './CarRenderer';
import { groundHeight, type CityLayout } from './cityLayout';
import { SignalRenderer } from './SignalRenderer';
import { inYard, YARDS, type Guest, type YardPlan } from './yards/layout';

/** Metres walked per animation frame for townsfolk (slower, shorter steps than the courier). */
const STRIDE_PER_FRAME = 0.34;
const WALKER_RADIUS = 0.3;

/** Somebody who stays where they are: at a bus stop, or in a yard beside a venue. */
interface Idler {
  x: number;
  z: number;
  /** Above the pavement, or below it when they sit. */
  y: number;
  yaw: number;
  /** Rows of the sprite sheets; no umbrella is -1. */
  row: number;
  umbrella: number;
  /** Those who are looking turn their head now and then: is that the bus? */
  doing: Guest['doing'];
  /** 0..1: how late the night may get before they give up, and what sets them apart. */
  seed: number;
}
const CAR_HALF_WIDTH = 0.98;

/** Somebody who waits for a parcel. */
export interface Customer {
  x: number;
  z: number;
  /** Turns toward the courier when they come close. */
  yaw: number;
  /** Row of the sprite sheets. */
  row: number;
  umbrella: number;
  /** The courier is on the way, or has been here: seconds since the parcel changed hands. */
  glad: number | null;
}
/** Customers notice the courier from this far away, in metres. */
const EXPECTING = 11;
/** Seconds of joy over a parcel. */
export const JOY = 2.8;

export class StreetLife {
  readonly group = new THREE.Group();
  readonly signals: SignalNetwork;
  readonly traffic: RoadTraffic;
  readonly peds: PedestrianSim;
  private readonly people: SpriteBatch;
  private readonly umbrellas: SpriteBatch;
  private readonly cars: CarRenderer;
  private readonly lights: SignalRenderer;
  private readonly obstacles: Obstacle[] = [];
  /** Per-walker umbrella colour row, or -1 for people who brave the rain. */
  private readonly umbrellaRow: Int8Array;
  private readonly idlers: Idler[] = [];
  /** Whoever gets the parcel, or got the last one. */
  customer: Customer | null = null;
  /** Where a parcel stands. Nobody walks through it. */
  parcel: { readonly x: number; readonly z: number } | null = null;
  private density = 1;
  private time = 0;

  constructor(private readonly layout: CityLayout, tower: CityUniforms, characters: SpriteAtlas, umbrellas: SpriteAtlas) {
    this.signals = new SignalNetwork(layout.intersections);
    this.traffic = new RoadTraffic(layout.roadLines, layout.extent, this.signals);
    // Row 0 of the atlas is the courier; townsfolk use the others.
    this.peds = new PedestrianSim(layout.blocks, layout.landmarks, this.signals, 7, 51, LOOKS.length - 1);
    const rng = new Rng(77);
    this.umbrellaRow = Int8Array.from(this.peds.walkers, () => (rng.chance(0.7) ? rng.int(1, UMBRELLA_COLORS.length - 1) : -1));

    this.fillShelters();
    this.fillYards();

    // Everybody, and one customer.
    const n = this.peds.walkers.length + this.idlers.length + 1;
    this.people = new SpriteBatch({
      atlas: characters,
      capacity: n,
      width: FRAME_W / SPRITE_PX_PER_M,
      height: FRAME_H / SPRITE_PX_PER_M,
      frames: FRAMES,
      directional: true,
      glow: 1.3,
      lift: 0.36,
      shadow: 0.42,
    });
    this.umbrellas = new SpriteBatch({
      atlas: umbrellas,
      capacity: n,
      width: UMBRELLA_W / SPRITE_PX_PER_M,
      height: UMBRELLA_H / SPRITE_PX_PER_M,
      frames: 1,
      directional: false,
      glow: 1.4,
      lift: 0.36,
      depthBias: -0.06,
    });
    this.cars = new CarRenderer(this.traffic, tower);
    this.lights = new SignalRenderer(this.signals, layout.intersections, tower);
    this.group.add(this.people.group, this.umbrellas.group, this.cars.group, this.lights.group);
  }

  set onHonk(fn: ((x: number, z: number) => void) | null) {
    this.traffic.onHonk = fn;
  }

  private fillShelters(): void {
    const rng = new Rng(29);
    for (const s of this.layout.props) {
      if (s.kind !== 'shelter') continue;
      const [c, n] = [Math.cos(s.rotY), Math.sin(s.rotY)];
      for (const reading of [true, false]) {
        if (!rng.chance(reading ? 0.5 : 0.8)) continue;
        const [x, z] = reading ? [-1.05, -0.1] : [rng.range(0.1, 1), -0.3];
        this.idlers.push({ x: s.x + x * c + z * n, z: s.z - x * n + z * c, y: 0, yaw: s.rotY + (reading ? Math.PI : 0), row: rng.int(1, LOOKS.length - 1), umbrella: -1, doing: reading ? 'still' : 'looking', seed: rng.next() });
      }
    }
  }

  private fillYards(): void {
    const rng = new Rng(31);
    let row = 0;
    for (const yard of this.layout.yards) {
      const { guests = [] }: YardPlan = YARDS[yard.id];
      for (const { x, z, y = 0, turn, doing, umbrella } of guests) {
        // Never the same face twice in a row.
        row = (row + rng.int(0, LOOKS.length - 3)) % (LOOKS.length - 1) + 1;
        this.idlers.push({ ...inYard(yard, x, z), y, yaw: yard.rotY + turn * yard.entrance, row, umbrella: umbrella ? rng.int(1, UMBRELLA_COLORS.length - 1) : -1, doing, seed: rng.next() * 0.9 });
      }
    }
  }

  update(dt: number, night: number, rain: number, viewer: THREE.Vector3, player: THREE.Vector3): void {
    this.time += dt;
    this.density = crowdDensity(night);
    this.signals.update(dt);
    this.peds.update(dt, this.density, viewer, player);

    // Cars brake for the player and for anyone on the carriageway.
    const obs = this.obstacles;
    obs.length = 0;
    if (groundHeight(this.layout, player.x, player.z) === 0) obs.push({ x: player.x, z: player.z });
    for (const w of this.peds.walkers) if (w.mode === 'cross') obs.push({ x: w.x, z: w.z });
    this.traffic.update(dt, obs);

    this.cars.update(dt);
    this.lights.update(dt);
    if (this.customer) this.expect(this.customer, player, dt);
    this.drawPeople(rain);
  }

  /** The customer looks at the courier who comes with the parcel. */
  private expect(c: Customer, player: THREE.Vector3, dt: number): void {
    const [dx, dz] = [player.x - c.x, player.z - c.z];
    if (Math.hypot(dx, dz) < EXPECTING) {
      const turn = Math.atan2(-dx, -dz) - c.yaw;
      c.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-6 * dt));
    }
    if (c.glad !== null) c.glad += dt;
  }

  /** How high the customer hops right now: for joy, in metres. */
  get hop(): number {
    const glad = this.customer?.glad ?? null;
    return glad === null || glad > JOY ? 0 : 0.34 * Math.abs(Math.sin(glad * 7.5)) * (1 - glad / JOY);
  }

  private drawPeople(rain: number): void {
    const walkers = this.peds.walkers;
    const open = rain > 0.3;
    let count = 0;
    let brollies = 0;
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i]!;
      if (w.mode === 'inside') continue;
      const y = groundHeight(this.layout, w.x, w.z);
      const frame = w.mode === 'wait' ? 1 : Math.floor(w.stride / STRIDE_PER_FRAME) % FRAMES;
      this.people.set(count++, w.x, y, w.z, w.yaw, w.variant + 1, frame);
      const row = this.umbrellaRow[i]!;
      if (open && row >= 0) this.umbrellas.set(brollies++, w.x, y, w.z, 0, row, 0, 1, 1.3);
    }
    for (const w of this.idlers) {
      if (w.seed > this.density) continue;
      let y = groundHeight(this.layout, w.x, w.z) + w.y;
      let yaw = w.yaw;
      let frame = 1;
      if (w.doing === 'looking') {
        const look = Math.sin(this.time * 0.35 + w.seed * 40);
        if (Math.abs(look) > 0.8) yaw += Math.sign(look) * 1.3;
      } else if (w.doing === 'dancing') {
        // A step and a hop per beat, and a quarter turn every bar.
        const beat = (this.time * CLUB_BPM) / 60;
        frame = Math.floor(beat) % 2 ? 1 : 3;
        y += 0.09 * Math.abs(Math.sin(beat * Math.PI));
        yaw += (Math.floor(beat / 4 + w.seed * 4) % 3) * 0.8 - 0.8;
      }
      this.people.set(count++, w.x, y, w.z, yaw, w.row, frame);
      if (open && w.umbrella >= 0) this.umbrellas.set(brollies++, w.x, y, w.z, 0, w.umbrella, 0, 1, 1.3);
    }
    const c = this.customer;
    if (c) {
      const y = groundHeight(this.layout, c.x, c.z);
      this.people.set(count++, c.x, y, c.z, c.yaw, c.row, 1, 1, this.hop);
      if (open) this.umbrellas.set(brollies++, c.x, y, c.z, 0, c.umbrella, 0, 1, 1.3 + this.hop);
    }
    this.people.commit(count);
    this.umbrellas.commit(brollies);
  }

  /** Pushes a circle (the player) out of somebody standing at (x, z). */
  private static sidestep(p: THREE.Vector3, r: number, { x, z }: { x: number; z: number }): void {
    const dx = p.x - x;
    const dz = p.z - z;
    const min = r + WALKER_RADIUS;
    const d2 = dx * dx + dz * dz;
    if (d2 >= min * min || d2 < 1e-8) return;
    const d = Math.sqrt(d2);
    p.x = x + (dx / d) * min;
    p.z = z + (dz / d) * min;
  }

  /** Pushes a circle (the player) out of pedestrians and cars. */
  resolve(p: THREE.Vector3, r: number): void {
    for (const w of this.peds.walkers) if (w.mode !== 'inside') StreetLife.sidestep(p, r, w);
    for (const w of this.idlers) if (w.seed <= this.density) StreetLife.sidestep(p, r, w);
    if (this.customer) StreetLife.sidestep(p, r, this.customer);
    if (this.parcel) StreetLife.sidestep(p, r, this.parcel);
    if (groundHeight(this.layout, p.x, p.z) !== 0) return;
    for (const car of this.traffic.cars) {
      const pose = this.traffic.pose(car);
      const alongX = this.traffic.lanes[car.lane]!.axis === 'x';
      const hx = alongX ? car.len / 2 : CAR_HALF_WIDTH;
      const hz = alongX ? CAR_HALF_WIDTH : car.len / 2;
      // Closest point on the car's box, then push the circle out of it.
      const cx = Math.max(pose.x - hx, Math.min(p.x, pose.x + hx));
      const cz = Math.max(pose.z - hz, Math.min(p.z, pose.z + hz));
      const dx = p.x - cx;
      const dz = p.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        p.x = cx + (dx / d) * r;
        p.z = cz + (dz / d) * r;
      } else {
        // Centre inside the box: leave by the nearest side.
        const ox = hx - Math.abs(p.x - pose.x);
        const oz = hz - Math.abs(p.z - pose.z);
        if (ox < oz) p.x = pose.x + Math.sign(p.x - pose.x || 1) * (hx + r);
        else p.z = pose.z + Math.sign(p.z - pose.z || 1) * (hz + r);
      }
    }
  }
}
