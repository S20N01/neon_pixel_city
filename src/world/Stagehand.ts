/**
 * Takes buildings away while they stand between the lens and the courier, the
 * way a stage crew leaves out the fourth wall. The low street camera often
 * ends up inside or behind a house; from there you only see its blank back.
 *
 * A building goes when the lens is inside it, or when it blocks the view and
 * we only see it from behind. One that shows us its street front stays: there
 * the see-through window around the courier is enough (see cutaway.ts).
 *
 * Pure logic over plain boxes. The result goes into uniforms, and every
 * material of the street leaves out what belongs to a missing building.
 */
import type { CityLayout } from './cityLayout';
import { FACE } from './faces';

/** Buildings that can be missing at the same time. */
export const MAX_GONE = 8;
/** Seconds a building takes to go or to come back. */
const FADE = 0.3;
/** Share of the picture's width that has to stay open in front of the courier. */
const OPEN = 0.55;
/** Farthest distance to a wall that `clearance` cares about, in metres. */
export const CLEAR = 4;
const CELL = 12;

export interface Building {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
  top: number;
  /** FACE bits of the sides that front a street. */
  fronts: number;
}

/** Where missing buildings are and how far gone each is, for the shaders. */
export interface Gone {
  count: { value: number };
  /** minX, minZ, maxX, maxZ per building. */
  boxes: { value: { set(x: number, y: number, z: number, w: number): unknown }[] };
  /** 0 = there, 1 = gone. */
  amounts: { value: number[] };
}

interface Point {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export function buildingsOf(layout: Pick<CityLayout, 'towers'>): Building[] {
  const boxes = layout.towers
    .filter(t => t.y0 === 0)
    .map(t => ({ minX: t.x - t.w / 2, minZ: t.z - t.d / 2, maxX: t.x + t.w / 2, maxZ: t.z + t.d / 2, top: t.h, fronts: t.roadFaces }));
  // Setback tiers stand on top of these.
  for (const t of layout.towers) {
    if (t.y0 === 0) continue;
    const base = boxes.find(b => t.x > b.minX && t.x < b.maxX && t.z > b.minZ && t.z < b.maxZ);
    if (base) base.top = Math.max(base.top, t.y0 + t.h);
  }
  return boxes;
}

const outside = (b: Building, x: number, z: number): number => Math.max(b.minX - x, x - b.maxX, b.minZ - z, z - b.maxZ);

/** Does somebody standing at (x, z) look at one of the building's street fronts? */
export function seesFront(b: Building, x: number, z: number): boolean {
  return (
    ((b.fronts & FACE.px) !== 0 && x > b.maxX) ||
    ((b.fronts & FACE.nx) !== 0 && x < b.minX) ||
    ((b.fronts & FACE.pz) !== 0 && z > b.maxZ) ||
    ((b.fronts & FACE.nz) !== 0 && z < b.minZ)
  );
}

/**
 * Is the building in front of the courier in the middle part of the picture?
 * `halfWidth` is half the picture's width, in metres per metre of distance.
 */
export function blocksView(b: Building, lens: Point, courier: Point, halfWidth: number): boolean {
  const dx = courier.x - lens.x;
  const dz = courier.z - lens.z;
  const far = Math.hypot(dx, dz);
  if (far < 1) return false;
  const fx = dx / far;
  const fz = dz / far;
  for (let d = 0.5; d < far - 0.6; d += 1) {
    // The sight line dips toward the courier; whatever stays below it is out of the way.
    if (b.top < lens.y + ((courier.y - lens.y) * d) / far) continue;
    const w = d * halfWidth * OPEN;
    // The strip across the view at this distance, as a segment through the box.
    const cx = lens.x + fx * d;
    const cz = lens.z + fz * d;
    let from = -w;
    let to = w;
    // Across the view is (−fz, fx).
    for (const [p, v, lo, hi] of [[cx, -fz, b.minX, b.maxX], [cz, fx, b.minZ, b.maxZ]] as const) {
      if (Math.abs(v) < 1e-6) {
        if (p < lo || p > hi) from = Infinity;
        continue;
      }
      const a = (lo - p) / v;
      const c = (hi - p) / v;
      from = Math.max(from, Math.min(a, c));
      to = Math.min(to, Math.max(a, c));
    }
    if (from < to) return true;
  }
  return false;
}

export class Stagehand {
  private readonly cells = new Map<number, Building[]>();
  /** Buildings on their way out or back, in the order of the uniforms. */
  private readonly moving: { b: Building; amount: number; go: boolean }[] = [];

  constructor(buildings: readonly Building[], private readonly gone: Gone) {
    for (const b of buildings) {
      for (let i = Math.floor((b.minX - CLEAR) / CELL); i <= Math.floor((b.maxX + CLEAR) / CELL); i++) {
        for (let j = Math.floor((b.minZ - CLEAR) / CELL); j <= Math.floor((b.maxZ + CLEAR) / CELL); j++) {
          const key = this.key(i, j);
          const list = this.cells.get(key);
          if (list) list.push(b);
          else this.cells.set(key, [b]);
        }
      }
    }
  }

  private key(i: number, j: number): number {
    return (i + 512) * 1024 + j + 512;
  }

  private near(x: number, z: number): readonly Building[] | undefined {
    return this.cells.get(this.key(Math.floor(x / CELL), Math.floor(z / CELL)));
  }

  /** Metres from (x, z) to the nearest wall: 0 inside a building, never more than CLEAR. */
  clearance(x: number, z: number): number {
    const list = this.near(x, z);
    let d = CLEAR;
    if (list) for (const b of list) d = Math.min(d, outside(b, x, z));
    return Math.max(0, d);
  }

  /** @param halfWidth see blocksView */
  update(dt: number, lens: Point, courier: Point, halfWidth: number): void {
    const { moving } = this;
    for (const m of moving) m.go = false;
    // Every cell the view passes on its way to the courier.
    const far = Math.hypot(courier.x - lens.x, courier.z - lens.z);
    const steps = Math.max(1, Math.ceil(far / 5));
    for (let s = 0; s <= steps; s++) {
      const list = this.near(lens.x + ((courier.x - lens.x) * s) / steps, lens.z + ((courier.z - lens.z) * s) / steps);
      if (!list) continue;
      for (const b of list) if (!this.isGoing(b) && this.shouldGo(b, lens, courier, halfWidth)) this.takeAway(b);
    }
    let n = 0;
    for (const m of moving) {
      m.amount = Math.min(1, Math.max(0, m.amount + (m.go ? dt : -dt) / FADE));
      if (m.amount === 0) continue;
      moving[n] = m;
      this.gone.boxes.value[n]!.set(m.b.minX, m.b.minZ, m.b.maxX, m.b.maxZ);
      this.gone.amounts.value[n] = m.amount;
      n++;
    }
    moving.length = n;
    this.gone.count.value = n;
  }

  private shouldGo(b: Building, lens: Point, courier: Point, halfWidth: number): boolean {
    if (outside(b, lens.x, lens.z) < 0.4 && lens.y < b.top + 0.5) return true;
    return !seesFront(b, lens.x, lens.z) && blocksView(b, lens, courier, halfWidth);
  }

  private isGoing(b: Building): boolean {
    for (const m of this.moving) if (m.b === b) return m.go;
    return false;
  }

  private takeAway(b: Building): void {
    for (const m of this.moving) {
      if (m.b !== b) continue;
      m.go = true;
      return;
    }
    if (this.moving.length < MAX_GONE) this.moving.push({ b, amount: 0, go: true });
  }
}
