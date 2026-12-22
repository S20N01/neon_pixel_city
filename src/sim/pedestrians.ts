/**
 * Pedestrians walk a loop around their block's sidewalk. At each corner they
 * may decide to cross to the neighbouring block, in which case they wait at
 * the kerb for the walk signal and use the crosswalk. Some step into venue
 * doors and come back out later. How many are out depends on the hour.
 *
 * Pure logic: positions and states only, rendering lives elsewhere.
 */
import { CITY } from '../config';
import { Rng } from '../core/rng';
import { LOOP_SIDE, WALK_INSET, WALK_SPREAD, loopPoint, type CityBlock, type LandmarkPlacement } from '../world/cityLayout';
import type { Axis, SignalNetwork } from './signals';

export type Mode = 'walk' | 'wait' | 'cross' | 'inside';

export interface Walker {
  block: number;
  s: number;
  dir: 1 | -1;
  speed: number;
  mode: Mode;
  x: number;
  z: number;
  yaw: number;
  /** Accumulated distance; drives the walk-cycle animation. */
  stride: number;
  /** 0..1; the walker is out while presence < crowd density. */
  presence: number;
  /** Small sideways offset so people don't stack on one line. */
  lane: number;
  variant: number;
  timer: number;
  cooldown: number;
  plan: Crossing | null;
}

interface Crossing {
  signal: number;
  axis: Axis;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  toBlock: number;
  toS: number;
  t: number;
}

/** Corner k (0..3) of a loop: outward crossings as (axis, di, dj, corner on the neighbour). */
const CROSSINGS: [Axis, number, number, number][][] = [
  [['x', -1, 0, 1], ['z', 0, -1, 3]],
  [['x', 1, 0, 0], ['z', 0, -1, 2]],
  [['x', 1, 0, 3], ['z', 0, 1, 1]],
  [['x', -1, 0, 2], ['z', 0, 1, 0]],
];
/** Corner k's direction away from the block centre. */
const CORNER_SIGN: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

const PERIM = LOOP_SIDE * 4;
const CROSS_SPEED = 1.5;

/** Crowd density by night position (0 = 20:00, 1 = 05:00). */
export function crowdDensity(night: number): number {
  const keys: [number, number][] = [[0, 0.85], [0.2, 1], [0.45, 0.8], [0.7, 0.45], [0.9, 0.3], [1, 0.4]];
  for (let k = 0; k < keys.length - 1; k++) {
    const [t0, v0] = keys[k]!;
    const [t1, v1] = keys[k + 1]!;
    if (night <= t1) return v0 + ((v1 - v0) * (night - t0)) / (t1 - t0);
  }
  return keys[keys.length - 1]![1];
}

export class PedestrianSim {
  readonly walkers: Walker[] = [];
  private readonly doors: { block: number; s: number }[];
  private readonly rng: Rng;
  private frame = 0;

  constructor(
    private readonly blocks: readonly CityBlock[],
    landmarks: readonly LandmarkPlacement[],
    private readonly signals: SignalNetwork,
    perBlock = 7,
    seed = 51,
    private readonly variants = 8,
  ) {
    this.rng = new Rng(seed);
    this.doors = landmarks.map(l => ({ block: l.block, s: loopS(blocks[l.block]!, l.door.x, l.door.z) }));
    blocks.forEach((_, bi) => {
      for (let k = 0; k < perBlock; k++) {
        const w: Walker = {
          block: bi,
          s: this.rng.next() * PERIM,
          dir: this.rng.chance(0.5) ? 1 : -1,
          speed: this.rng.range(1.0, 1.5),
          mode: 'walk',
          x: 0,
          z: 0,
          yaw: 0,
          stride: this.rng.next() * 10,
          presence: this.rng.next(),
          lane: this.rng.range(-WALK_SPREAD, WALK_SPREAD),
          variant: this.rng.int(0, this.variants - 1),
          timer: 0,
          cooldown: 0,
          plan: null,
        };
        this.place(w);
        this.walkers.push(w);
      }
    });
  }

  /**
   * @param density 0..1 share of people out (see crowdDensity)
   * @param viewer camera / player position, used for LOD and to keep pop-in out of sight
   */
  update(dt: number, density: number, viewer: { x: number; z: number }, player: { x: number; z: number }): void {
    this.frame++;
    for (let i = 0; i < this.walkers.length; i++) {
      const w = this.walkers[i]!;
      const far = Math.hypot(w.x - viewer.x, w.z - viewer.z) > 90;
      // LOD: distant walkers tick every 4th frame with 4× the step.
      if (far && (this.frame + i) % 4 !== 0) continue;
      const step = far ? dt * 4 : dt;
      const out = w.presence < density;

      switch (w.mode) {
        case 'inside':
          w.timer -= step;
          if (w.timer <= 0 && out) this.emerge(w, viewer);
          break;
        case 'wait':
          w.timer += step;
          if (this.signals.canCross(w.plan!.signal, w.plan!.axis)) w.mode = 'cross';
          break;
        case 'cross':
          this.advanceCrossing(w, step);
          break;
        case 'walk': {
          // People step aside and slow down near the player.
          const near = Math.hypot(w.x - player.x, w.z - player.z) < 2.2;
          this.advanceWalk(w, step * (near ? 0.3 : 1), out, far);
          break;
        }
      }
    }
  }

  private advanceWalk(w: Walker, dt: number, out: boolean, far: boolean): void {
    const prev = w.s;
    const ds = w.speed * dt;
    w.s += ds * w.dir;
    w.stride += ds;
    w.cooldown = Math.max(0, w.cooldown - ds);

    // Off-duty walkers leave the street: through a venue door, or out of sight.
    if (!out && (far || this.passedDoor(w, prev))) {
      w.mode = 'inside';
      w.timer = this.rng.range(8, 30);
      this.place(w);
      return;
    }
    if (out && this.passedDoor(w, prev) && this.rng.chance(0.15)) {
      w.mode = 'inside';
      w.timer = this.rng.range(10, 45);
      this.place(w);
      return;
    }
    // Corner reached?
    const corner = w.cooldown > 0 ? -1 : cornerBetween(prev, w.s, w.dir);
    if (corner >= 0) {
      w.s = corner * LOOP_SIDE;
      this.atCorner(w, corner);
      if (w.mode !== 'walk') return; // now queuing at the kerb
    }
    w.s = ((w.s % PERIM) + PERIM) % PERIM;
    this.place(w);
  }

  private atCorner(w: Walker, corner: number): void {
    w.cooldown = 1.5;
    const b = this.blocks[w.block]!;
    const options = CROSSINGS[corner]!.filter(([, di, dj]) => this.blockAt(b.i + di, b.j + dj) >= 0);
    if (!options.length || !this.rng.chance(0.5)) {
      if (this.rng.chance(0.15)) w.dir = w.dir > 0 ? -1 : 1;
      return;
    }
    const [axis, di, dj, toCorner] = this.rng.pick(options);
    const toBlock = this.blockAt(b.i + di, b.j + dj);
    const [sx, sz] = CORNER_SIGN[corner]!;
    const half = CITY.roadWidth / 2;
    const signal = this.signals.at((sx > 0 ? b.maxX : b.minX) + sx * half, (sz > 0 ? b.maxZ : b.minZ) + sz * half);
    if (signal < 0) return;
    const [fx, fz] = loopPoint(b, corner * LOOP_SIDE);
    const [tx, tz] = loopPoint(this.blocks[toBlock]!, toCorner * LOOP_SIDE);
    // Spread the queue across the crosswalk width.
    const ox = axis === 'x' ? 0 : w.lane;
    const oz = axis === 'z' ? 0 : w.lane;
    w.plan = { signal, axis, fromX: fx + ox, fromZ: fz + oz, toX: tx + ox, toZ: tz + oz, toBlock, toS: toCorner * LOOP_SIDE, t: 0 };
    w.mode = 'wait';
    w.timer = 0;
    w.x = fx + ox;
    w.z = fz + oz;
    w.yaw = Math.atan2(-(tx - fx), -(tz - fz));
  }

  private advanceCrossing(w: Walker, dt: number): void {
    const p = w.plan!;
    const len = Math.hypot(p.toX - p.fromX, p.toZ - p.fromZ);
    p.t = Math.min(1, p.t + (CROSS_SPEED * dt) / len);
    w.stride += CROSS_SPEED * dt;
    w.x = p.fromX + (p.toX - p.fromX) * p.t;
    w.z = p.fromZ + (p.toZ - p.fromZ) * p.t;
    w.yaw = Math.atan2(-(p.toX - p.fromX), -(p.toZ - p.fromZ));
    if (p.t >= 1) {
      w.block = p.toBlock;
      w.s = p.toS;
      w.dir = this.rng.chance(0.5) ? 1 : -1;
      w.cooldown = 1.5;
      w.mode = 'walk';
      w.plan = null;
      this.place(w);
    }
  }

  /** Back onto the street: from a venue door, or from an unseen doorway far from the viewer. */
  private emerge(w: Walker, viewer: { x: number; z: number }): void {
    if (this.rng.chance(0.5) && this.doors.length) {
      const d = this.rng.pick(this.doors);
      w.block = d.block;
      w.s = d.s;
    } else {
      for (let tries = 0; tries < 6; tries++) {
        w.block = this.rng.int(0, this.blocks.length - 1);
        w.s = this.rng.next() * PERIM;
        this.place(w);
        if (Math.hypot(w.x - viewer.x, w.z - viewer.z) > 60) break;
      }
    }
    w.mode = 'walk';
    w.cooldown = 1.5;
    w.dir = this.rng.chance(0.5) ? 1 : -1;
    this.place(w);
  }

  private passedDoor(w: Walker, prev: number): boolean {
    for (const d of this.doors) {
      if (d.block !== w.block) continue;
      const a = Math.min(prev, w.s);
      const b = Math.max(prev, w.s);
      if (d.s >= a && d.s <= b) return true;
    }
    return false;
  }

  private blockAt(i: number, j: number): number {
    const n = CITY.blocks;
    return i >= 0 && j >= 0 && i < n && j < n ? j * n + i : -1;
  }

  private place(w: Walker): void {
    const [x, z, tx, tz] = loopPoint(this.blocks[w.block]!, w.s);
    // Sideways offset along the outward normal (positive = toward the kerb).
    w.x = x + tz * w.lane;
    w.z = z - tx * w.lane;
    w.yaw = Math.atan2(-tx * w.dir, -tz * w.dir);
  }
}

/** Index of the loop corner crossed while moving from `prev` to `next`, or -1. */
function cornerBetween(prev: number, next: number, dir: 1 | -1): number {
  const a = Math.floor(prev / LOOP_SIDE);
  const b = Math.floor(next / LOOP_SIDE);
  if (a === b) return -1;
  return (((dir > 0 ? b : a) % 4) + 4) % 4;
}

/** Arc length along a block's loop of the loop point nearest (x, z). */
export function loopS(b: CityBlock, x: number, z: number): number {
  const minX = b.minX + WALK_INSET;
  const minZ = b.minZ + WALK_INSET;
  const maxX = b.maxX - WALK_INSET;
  const maxZ = b.maxZ - WALK_INSET;
  const side = LOOP_SIDE;
  const cx = Math.min(Math.max(x, minX), maxX);
  const cz = Math.min(Math.max(z, minZ), maxZ);
  const d = [Math.abs(z - minZ), Math.abs(x - maxX), Math.abs(z - maxZ), Math.abs(x - minX)];
  const k = d.indexOf(Math.min(...d));
  if (k === 0) return cx - minX;
  if (k === 1) return side + (cz - minZ);
  if (k === 2) return 2 * side + (maxX - cx);
  return 3 * side + (maxZ - cz);
}
