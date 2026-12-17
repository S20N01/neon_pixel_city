/**
 * Traffic-signal network. Every intersection runs the same two-phase cycle
 *
 *   x green → x yellow → all red → z green → z yellow → all red
 *
 * with a per-intersection offset that forms a gentle "green wave" along the
 * x avenues. Vehicles travelling along an axis obey that axis's light.
 * Pedestrians walk *parallel* to the green traffic, across the stopped road,
 * and only start if enough green remains to finish crossing.
 */
export type Axis = 'x' | 'z';
export type Light = 'green' | 'yellow' | 'red';
export type WalkSignal = 'walk' | 'flash' | 'stop';

export const SIGNAL_TIMING = { green: 18, yellow: 3, allRed: 2 } as const;
/** Seconds a pedestrian needs to cross one road (walk distance / speed + margin). */
export const CROSSING_SECONDS = 11;

export interface PhaseState {
  /** 0..5: x-green, x-yellow, all-red, z-green, z-yellow, all-red. */
  segment: number;
  /** Seconds until the segment ends. */
  remaining: number;
}

export class SignalNetwork {
  private time = 0;
  private readonly half: number;
  private readonly cycle: number;
  private readonly offsets: number[];
  private readonly index = new Map<string, number>();

  constructor(
    readonly intersections: readonly { x: number; z: number }[],
    private readonly timing: { green: number; yellow: number; allRed: number } = SIGNAL_TIMING,
    waveSpeed = 11,
  ) {
    this.half = timing.green + timing.yellow + timing.allRed;
    this.cycle = this.half * 2;
    const minX = Math.min(...intersections.map(c => c.x));
    const minZ = Math.min(...intersections.map(c => c.z));
    // Green wave: each step east starts its x-green later by travel time at waveSpeed.
    this.offsets = intersections.map(c => -((c.x - minX) / waveSpeed) - (c.z - minZ) * 0.11);
    intersections.forEach((c, i) => this.index.set(key(c.x, c.z), i));
  }

  update(dt: number): void {
    this.time += dt;
  }

  /** Index of the intersection at (x, z), or -1. Coordinates are matched to the metre. */
  at(x: number, z: number): number {
    return this.index.get(key(x, z)) ?? -1;
  }

  phase(i: number): PhaseState {
    const t = mod(this.time + this.offsets[i]!, this.cycle);
    const { green, yellow } = this.timing;
    const bounds = [green, green + yellow, this.half, this.half + green, this.half + green + yellow, this.cycle];
    let segment = 0;
    while (t >= bounds[segment]!) segment++;
    return { segment, remaining: bounds[segment]! - t };
  }

  /** Light shown to vehicles travelling along `axis`. */
  light(i: number, axis: Axis): Light {
    const { segment } = this.phase(i);
    const mine = axis === 'x' ? 0 : 3;
    if (segment === mine) return 'green';
    if (segment === mine + 1) return 'yellow';
    return 'red';
  }

  /** Seconds of green left for traffic along `axis` (0 when not green). */
  greenLeft(i: number, axis: Axis): number {
    const p = this.phase(i);
    return p.segment === (axis === 'x' ? 0 : 3) ? p.remaining : 0;
  }

  /** May a pedestrian *start* crossing while walking along `axis`? */
  canCross(i: number, axis: Axis, seconds = CROSSING_SECONDS): boolean {
    return this.greenLeft(i, axis) >= seconds;
  }

  /** Pedestrian signal for people walking along `axis`. */
  walk(i: number, axis: Axis): WalkSignal {
    const left = this.greenLeft(i, axis);
    if (left >= CROSSING_SECONDS) return 'walk';
    return left > 0 ? 'flash' : 'stop';
  }
}

const key = (x: number, z: number): string => `${Math.round(x)},${Math.round(z)}`;
const mod = (a: number, n: number): number => ((a % n) + n) % n;
