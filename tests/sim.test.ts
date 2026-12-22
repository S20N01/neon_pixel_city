import { describe, expect, it } from 'vitest';
import { SignalNetwork, SIGNAL_TIMING, CROSSING_SECONDS } from '../src/sim/signals';
import { RoadTraffic, STOP_OFFSET } from '../src/sim/roadTraffic';
import { PedestrianSim, crowdDensity } from '../src/sim/pedestrians';
import { generateCity } from '../src/world/cityLayout';
import { CITY } from '../src/config';

const layout = generateCity();

describe('SignalNetwork', () => {
  const signals = new SignalNetwork(layout.intersections);

  it('never shows green (or yellow) to both directions at once', () => {
    for (let t = 0; t < 200; t += 0.25) {
      signals.update(0.25);
      for (let i = 0; i < layout.intersections.length; i++) {
        const x = signals.light(i, 'x');
        const z = signals.light(i, 'z');
        expect(x === 'red' || z === 'red').toBe(true);
      }
    }
  });

  it('runs green → yellow → red for each direction', () => {
    const s = new SignalNetwork([{ x: 0, z: 0 }]);
    const seen: string[] = [];
    for (let t = 0; t < 46; t += 0.5) {
      const l = s.light(0, 'x');
      if (seen.at(-1) !== l) seen.push(l);
      s.update(0.5);
    }
    expect(seen.join(' ')).toMatch(/green yellow red/);
  });

  it('only lets pedestrians start when the whole crossing fits in the green', () => {
    const s = new SignalNetwork([{ x: 0, z: 0 }]);
    for (let t = 0; t < 46; t += 0.1) {
      if (s.canCross(0, 'x')) expect(s.greenLeft(0, 'x')).toBeGreaterThanOrEqual(CROSSING_SECONDS);
      expect(s.canCross(0, 'x') && s.canCross(0, 'z')).toBe(false);
      s.update(0.1);
    }
    expect(SIGNAL_TIMING.green).toBeGreaterThan(CROSSING_SECONDS);
  });

  it('finds intersections by coordinate', () => {
    const c = layout.intersections[3]!;
    expect(signals.at(c.x, c.z)).toBe(3);
    expect(signals.at(c.x + 30, c.z + 7)).toBe(-1);
  });
});

describe('RoadTraffic', () => {
  /** Simulates and returns the minimum bumper gap seen and any red-light violations. */
  function run(seconds: number, obstacles: { x: number; z: number }[] = []) {
    const signals = new SignalNetwork(layout.intersections);
    const traffic = new RoadTraffic(layout.roadLines, layout.extent, signals);
    let minGap = Infinity;
    let violations = 0;
    const dt = 1 / 30;
    const prevFront = new Map(traffic.cars.map(c => [c, c.u + c.len / 2]));
    for (let t = 0; t < seconds; t += dt) {
      signals.update(dt);
      traffic.update(dt, obstacles);
      for (const car of traffic.cars) {
        const lane = traffic.lanes[car.lane]!;
        const front = car.u + car.len / 2;
        const before = prevFront.get(car)!;
        // Crossing a stop line while that light is red = violation.
        for (const s of lane.stops) {
          if (before < s.u && front >= s.u && signals.light(s.signal, lane.axis) === 'red') violations++;
        }
        prevFront.set(car, front);
      }
      for (let li = 0; li < traffic.lanes.length; li++) {
        const cars = traffic.cars.filter(c => c.lane === li).sort((a, b) => a.u - b.u);
        for (let k = 0; k + 1 < cars.length; k++) {
          minGap = Math.min(minGap, cars[k + 1]!.u - cars[k]!.u - (cars[k]!.len + cars[k + 1]!.len) / 2);
        }
      }
    }
    return { traffic, minGap, violations };
  }

  it('keeps cars apart and never runs a red light', () => {
    const { minGap, violations } = run(180);
    expect(violations).toBe(0);
    expect(minGap).toBeGreaterThan(0.5);
  });

  it('actually moves traffic', () => {
    const { traffic } = run(60);
    const mean = traffic.cars.reduce((a, c) => a + c.v, 0) / traffic.cars.length;
    expect(mean).toBeGreaterThan(1);
  });

  it('stops for a person standing in the lane', () => {
    const signals = new SignalNetwork(layout.intersections);
    const traffic = new RoadTraffic(layout.roadLines, layout.extent, signals);
    const lane = traffic.lanes[0]!;
    // Stand mid-block in lane 0, away from any stop line.
    const line = layout.roadLines[0]! + CITY.blockSize / 2 + CITY.roadWidth / 2;
    const person = lane.axis === 'z' ? { x: lane.lateral, z: line * lane.dir } : { x: line * lane.dir, z: lane.lateral };
    const personU = (lane.axis === 'z' ? person.z : person.x) * lane.dir;
    let honks = 0;
    traffic.onHonk = () => honks++;
    for (let t = 0; t < 120; t += 1 / 30) {
      signals.update(1 / 30);
      traffic.update(1 / 30, [person]);
      for (const c of traffic.cars.filter(c => c.lane === 0)) {
        const d = personU - (c.u + c.len / 2);
        if (d > -2 && d < 30) expect(d).toBeGreaterThan(0);
      }
    }
    expect(honks).toBeGreaterThan(0);
    expect(STOP_OFFSET).toBeGreaterThan(CITY.roadWidth / 2 + 3);
  });
});

describe('PedestrianSim', () => {
  it('only steps onto a crosswalk during its walk phase, and stays off the carriageway otherwise', () => {
    const signals = new SignalNetwork(layout.intersections);
    const sim = new PedestrianSim(layout.blocks, layout.landmarks, signals);
    const half = CITY.roadWidth / 2;
    const onRoad = (x: number, z: number): boolean => layout.roadLines.some(l => Math.abs(x - l) < half - 0.2 || Math.abs(z - l) < half - 0.2);
    const prev = new Map(sim.walkers.map(w => [w, w.mode]));
    let crossings = 0;
    const strayed: string[] = [];
    for (let t = 0; t < 240; t += 1 / 20) {
      signals.update(1 / 20);
      sim.update(1 / 20, 1, { x: 0, z: 0 }, { x: 1e6, z: 1e6 });
      for (const w of sim.walkers) {
        if (prev.get(w) === 'wait' && w.mode === 'cross') {
          crossings++;
          expect(signals.greenLeft(w.plan!.signal, w.plan!.axis)).toBeGreaterThan(CROSSING_SECONDS - 0.2);
        }
        if (w.mode !== 'cross' && onRoad(w.x, w.z)) strayed.push(`${w.mode} at ${w.x.toFixed(1)}, ${w.z.toFixed(1)}`);
        prev.set(w, w.mode);
      }
    }
    expect(strayed).toEqual([]);
    expect(crossings).toBeGreaterThan(10);
  }, 30_000); // simulates minutes of foot traffic

  it('thins the crowd late at night', () => {
    expect(crowdDensity(0.2)).toBeGreaterThan(crowdDensity(0.9));
  });
});
