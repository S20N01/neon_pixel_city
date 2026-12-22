import { describe, expect, it } from 'vitest';
import { FramePacer } from '../src/core/FramePacer';

/** Runs a screen of `hz` for `seconds`. Returns the refreshes between frames, the rate and the game time that passed. */
function watch(pacer: FramePacer, hz: number, { from = 0, seconds = 6, jitter = 0.3, warmup = 1 } = {}) {
  const gaps: number[] = [];
  const steps: number[] = [];
  let last = -1;
  let frames = 0;
  let time = 0;
  for (let i = 0; i < seconds * hz; i++) {
    const wobble = (((Math.sin(i * 12.9898) * 43758.5453) % 1) + 0) * jitter;
    const now = from + (i * 1000) / hz + wobble;
    if (!pacer.tick(now)) continue;
    if (i > warmup * hz) {
      gaps.push(i - last);
      steps.push(pacer.delta * 1000);
      time += pacer.delta;
      frames++;
    }
    last = i;
  }
  return { gaps: new Set(gaps), fps: frames / (seconds - warmup), steps, time, seconds: seconds - warmup };
}

describe('FramePacer', () => {
  it.each([
    [60, 60, 60],
    [75, 60, 75],
    [90, 60, 45],
    [100, 60, 50],
    [120, 60, 60],
    [144, 60, 72],
    [165, 60, 55],
    [240, 60, 60],
    [60, 30, 30],
    [144, 30, 28.8],
    [50, 60, 50],
  ])('keeps an even beat on a %i Hz screen with a limit of %i', (hz, limit, expected) => {
    const { gaps, fps } = watch(new FramePacer(limit), hz);
    expect(gaps.size).toBe(1);
    expect(fps).toBeCloseTo(expected, 0);
  });

  it('hits the limit on average when no even beat comes near it', () => {
    const { fps } = watch(new FramePacer(45), 60);
    expect(fps).toBeGreaterThan(43.5);
    expect(fps).toBeLessThan(46.5);
  });

  it('gives steady time steps although the clock wobbles, and never drifts from real time', () => {
    const { steps, time, seconds } = watch(new FramePacer(60), 120, { seconds: 20, jitter: 0.8 });
    for (const s of steps) expect(Math.abs(s - 1000 / 60)).toBeLessThan(0.35);
    expect(time).toBeCloseTo(seconds, 1);
  });

  it('covers the whole gap after a late frame', () => {
    const p = new FramePacer(60);
    watch(p, 60, { seconds: 2 });
    p.tick(2000);
    p.tick(2050);
    expect(p.delta).toBeCloseTo(0.05, 3);
  });

  it('does not burst frames to catch up after a pause', () => {
    const p = new FramePacer(60);
    watch(p, 120, { seconds: 2 });
    expect(p.tick(7000)).toBe(true);
    expect(p.tick(7000 + 1000 / 120)).toBe(false);
    expect(p.tick(7000 + 2000 / 120)).toBe(true);
  });

  it('follows the window to another monitor, and the player to another limit', () => {
    const p = new FramePacer(60);
    expect(watch(p, 60).fps).toBeCloseTo(60, 0);
    expect(watch(p, 144, { from: 10_000 }).fps).toBeCloseTo(72, 0);
    p.setMaxFps(30);
    const slow = watch(p, 144, { from: 20_000 });
    expect(slow.gaps.size).toBe(1);
    expect(slow.fps).toBeCloseTo(28.8, 0);
    expect(p.targetFps).toBeCloseTo(28.8, 0);
  });
});
