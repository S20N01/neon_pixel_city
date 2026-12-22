/**
 * Ground traffic: right-hand traffic on every road, two lanes per road.
 *
 * Each car follows the Intelligent Driver Model (IDM): it accelerates toward
 * its desired speed and brakes smoothly for whatever is ahead. "Ahead" is the
 * nearest of: the next car in the lane, a stop line whose light says stop,
 * or an obstacle standing in the lane (the player, a pedestrian).
 *
 * Positions are 1D along each lane in "lane coordinates" u, where every car
 * drives toward +u. That keeps the maths identical for all four directions.
 */
import { CITY } from '../config';
import { Rng } from '../core/rng';
import type { Axis, SignalNetwork } from './signals';

export interface Car {
  lane: number;
  /** Centre position along the lane (lane coordinates). */
  u: number;
  v: number;
  /** Desired speed (m/s). */
  v0: number;
  len: number;
  accel: number;
  /** Index into a paint palette. */
  paint: number;
  /** Seconds spent stopped behind an obstacle (drives the horn). */
  blocked: number;
}

export interface Lane {
  axis: Axis;
  dir: 1 | -1;
  /** Road centre line (x for z-travel, z for x-travel). */
  line: number;
  /** Lateral world coordinate of the lane centre. */
  lateral: number;
  /** Stop lines ahead of each intersection: u of the line + intersection index. */
  stops: { u: number; signal: number }[];
}

export interface Obstacle {
  x: number;
  z: number;
}

/** IDM parameters. */
const IDM = { a: 2.0, b: 3.0, s0: 2.2, T: 1.3, bMax: 6.5 };
export const LANE_OFFSET = CITY.roadWidth / 4;
/** Front bumper stops this far before the intersection centre (clear of the crosswalk). */
export const STOP_OFFSET = CITY.roadWidth / 2 + 4;

export class RoadTraffic {
  readonly lanes: Lane[] = [];
  readonly cars: Car[] = [];
  /** Lane length; cars wrap around far out in the fog. */
  readonly span: number;
  private readonly byLane: Car[][] = [];
  /** Called when a car leans on the horn. */
  onHonk: ((x: number, z: number) => void) | null = null;

  constructor(roadLines: readonly number[], extent: number, private readonly signals: SignalNetwork, carsPerLane = 7, seed = 404) {
    const rng = new Rng(seed);
    this.span = extent + CITY.blockSize * 2 * 6;
    for (const axis of ['x', 'z'] as const) {
      for (const line of roadLines) {
        for (const dir of [1, -1] as const) {
          // Right-hand traffic: the lane sits to the driver's right.
          const lateral = axis === 'z' ? line - dir * LANE_OFFSET : line + dir * LANE_OFFSET;
          const stops: Lane['stops'] = [];
          for (const cross of roadLines) {
            const signal = axis === 'z' ? signals.at(line, cross) : signals.at(cross, line);
            if (signal >= 0) stops.push({ u: dir * cross - STOP_OFFSET, signal });
          }
          stops.sort((a, b) => a.u - b.u);
          this.lanes.push({ axis, dir, line, lateral, stops });
        }
      }
    }
    this.lanes.forEach((_, li) => {
      const list: Car[] = [];
      for (let k = 0; k < carsPerLane; k++) {
        const car: Car = {
          lane: li,
          u: -this.span / 2 + ((k + rng.range(0.1, 0.6)) * this.span) / carsPerLane,
          v: 0,
          v0: rng.range(9, 13.5),
          len: rng.chance(0.15) ? 6 : 4.4,
          accel: IDM.a * rng.range(0.8, 1.2),
          paint: rng.int(0, 7),
          blocked: 0,
        };
        list.push(car);
        this.cars.push(car);
      }
      this.byLane.push(list);
    });
  }

  /** World position (x, z) and heading yaw (model faces -z) of a car. */
  pose(car: Car): { x: number; z: number; yaw: number } {
    const lane = this.lanes[car.lane]!;
    const s = car.u * lane.dir;
    if (lane.axis === 'z') return { x: lane.lateral, z: s, yaw: lane.dir > 0 ? Math.PI : 0 };
    return { x: s, z: lane.lateral, yaw: lane.dir > 0 ? -Math.PI / 2 : Math.PI / 2 };
  }

  update(dt: number, obstacles: readonly Obstacle[]): void {
    const S = this.span;
    for (let li = 0; li < this.lanes.length; li++) {
      const lane = this.lanes[li]!;
      const cars = this.byLane[li]!;
      cars.sort((a, b) => a.u - b.u);
      // Obstacles in this lane, as lane coordinates.
      const blockers: number[] = [];
      for (const o of obstacles) {
        const lat = lane.axis === 'z' ? o.x : o.z;
        if (Math.abs(lat - lane.lateral) < 1.9) blockers.push((lane.axis === 'z' ? o.z : o.x) * lane.dir);
      }

      for (let k = 0; k < cars.length; k++) {
        const car = cars[k]!;
        const leader = cars[(k + 1) % cars.length]!;
        const front = car.u + car.len / 2;
        // Gap to the car ahead (cyclic lane).
        let gap = leader === car ? Infinity : wrap(leader.u - car.u, S) - (leader.len + car.len) / 2;
        let dv = leader === car ? 0 : car.v - leader.v;
        let blockedByObstacle = false;

        const stop = this.stopAhead(lane, front, car.v);
        if (stop !== null && stop < gap) {
          gap = stop;
          dv = car.v;
        }
        for (const bu of blockers) {
          const d = wrap(bu - front, S);
          if (d < 45 && d - 1 < gap) {
            gap = d - 1;
            dv = car.v;
            blockedByObstacle = true;
          }
        }

        const sStar = IDM.s0 + Math.max(0, car.v * IDM.T + (car.v * dv) / (2 * Math.sqrt(car.accel * IDM.b)));
        let a = car.accel * (1 - Math.pow(car.v / car.v0, 4) - Math.pow(sStar / Math.max(gap, 0.01), 2));
        a = Math.max(a, -IDM.bMax);
        car.v = Math.max(0, car.v + a * dt);
        car.u += car.v * dt;
        if (car.u > S / 2) car.u -= S;

        if (blockedByObstacle && car.v < 0.3) {
          car.blocked += dt;
          if (car.blocked > 2.5) {
            car.blocked = -4; // honk, then wait a while before honking again
            const p = this.pose(car);
            this.onHonk?.(p.x, p.z);
          }
        } else if (car.blocked > 0) car.blocked = 0;
        else if (car.blocked < 0) car.blocked = Math.min(0, car.blocked + dt);
      }
    }
  }

  /**
   * Distance from the front bumper to the next stop line the car must obey,
   * or null. Red: stop if not past the line. Yellow: stop only if the car can
   * do so comfortably; otherwise it is committed and clears the junction.
   */
  private stopAhead(lane: Lane, front: number, v: number): number | null {
    for (const s of lane.stops) {
      const d = s.u - front;
      if (d < -0.5) continue;
      if (d > 90) return null;
      const light = this.signals.light(s.signal, lane.axis);
      if (light === 'green') return null;
      if (light === 'red') return Math.max(d, 0);
      // Yellow: comfortable stopping distance v²/(2b).
      return d > (v * v) / (2 * IDM.b) ? d : null;
    }
    return null;
  }
}

const wrap = (d: number, S: number): number => ((d % S) + S) % S;
