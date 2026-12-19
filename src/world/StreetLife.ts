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
import { Rng } from '../core/rng';
import type { TowerUniforms } from '../render/materials';
import { SpriteBatch } from '../render/SpriteBatch';
import { FRAME_H, FRAME_W, FRAMES, LOOKS, SPRITE_PX_PER_M, UMBRELLA_COLORS, UMBRELLA_H, UMBRELLA_W, type SpriteAtlas } from '../render/sprites';
import { crowdDensity, PedestrianSim } from '../sim/pedestrians';
import { RoadTraffic, type Obstacle } from '../sim/roadTraffic';
import { SignalNetwork } from '../sim/signals';
import { CarRenderer } from './CarRenderer';
import { groundHeight, type CityLayout } from './cityLayout';
import { SignalRenderer } from './SignalRenderer';

/** Metres walked per animation frame for townsfolk (slower, shorter steps than the courier). */
const STRIDE_PER_FRAME = 0.34;
const WALKER_RADIUS = 0.3;
const CAR_HALF_WIDTH = 0.98;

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

  constructor(private readonly layout: CityLayout, tower: TowerUniforms, characters: SpriteAtlas, umbrellas: SpriteAtlas) {
    this.signals = new SignalNetwork(layout.intersections);
    this.traffic = new RoadTraffic(layout.roadLines, layout.extent, this.signals);
    // Row 0 of the atlas is the courier; townsfolk use the others.
    this.peds = new PedestrianSim(layout.blocks, layout.landmarks, this.signals, 7, 51, LOOKS.length - 1);
    const rng = new Rng(77);
    this.umbrellaRow = Int8Array.from(this.peds.walkers, () => (rng.chance(0.7) ? rng.int(1, UMBRELLA_COLORS.length - 1) : -1));

    const n = this.peds.walkers.length;
    this.people = new SpriteBatch({
      atlas: characters,
      capacity: n,
      width: FRAME_W / SPRITE_PX_PER_M,
      height: FRAME_H / SPRITE_PX_PER_M,
      frames: FRAMES,
      directional: true,
      glow: 1.3,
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
      depthBias: -0.06,
    });
    this.cars = new CarRenderer(this.traffic, tower);
    this.lights = new SignalRenderer(this.signals, layout.intersections);
    this.group.add(this.people.group, this.umbrellas.group, this.cars.group, this.lights.group);
  }

  set onHonk(fn: ((x: number, z: number) => void) | null) {
    this.traffic.onHonk = fn;
  }

  update(dt: number, night: number, rain: number, viewer: THREE.Vector3, player: THREE.Vector3): void {
    this.signals.update(dt);
    this.peds.update(dt, crowdDensity(night), viewer, player);

    // Cars brake for the player and for anyone on the carriageway.
    const obs = this.obstacles;
    obs.length = 0;
    if (groundHeight(this.layout, player.x, player.z) === 0) obs.push({ x: player.x, z: player.z });
    for (const w of this.peds.walkers) if (w.mode === 'cross') obs.push({ x: w.x, z: w.z });
    this.traffic.update(dt, obs);

    this.cars.update(dt);
    this.lights.update(dt);
    this.drawPeople(rain);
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
    this.people.commit(count);
    this.umbrellas.commit(brollies);
  }

  /** Pushes a circle (the player) out of pedestrians and cars. */
  resolve(p: THREE.Vector3, r: number): void {
    for (const w of this.peds.walkers) {
      if (w.mode === 'inside') continue;
      const dx = p.x - w.x;
      const dz = p.z - w.z;
      const min = r + WALKER_RADIUS;
      const d2 = dx * dx + dz * dz;
      if (d2 >= min * min || d2 < 1e-8) continue;
      const d = Math.sqrt(d2);
      p.x = w.x + (dx / d) * min;
      p.z = w.z + (dz / d) * min;
    }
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
