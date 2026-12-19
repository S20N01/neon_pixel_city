import { describe, expect, it } from 'vitest';
import { FrameLimiter } from '../src/core/FrameLimiter';

/** Simulates `seconds` of rAF ticks at `hz` and returns rendered frames per second. */
function simulate(hz: number, cap: number, seconds = 5, jitterMs = 0.4): number {
  const limiter = new FrameLimiter(cap);
  let rendered = 0;
  const ticks = Math.floor(seconds * hz);
  for (let i = 0; i < ticks; i++) {
    const jitter = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    if (limiter.shouldRender((i * 1000) / hz + jitter * jitterMs)) rendered++;
  }
  return rendered / seconds;
}

describe('FrameLimiter', () => {
  it.each([60, 75, 90, 120, 144, 165, 240])('holds ~60 FPS on a %i Hz display', hz => {
    const fps = simulate(hz, 60);
    expect(fps).toBeGreaterThanOrEqual(57);
    expect(fps).toBeLessThanOrEqual(61);
  });

  it('never exceeds a slower display rate', () => {
    expect(simulate(50, 60)).toBeCloseTo(50, 0);
  });

  it('changes the cap on the fly', () => {
    const l = new FrameLimiter(60);
    const run = (from: number, seconds: number): number => {
      let rendered = 0;
      for (let i = 0; i < seconds * 144; i++) if (l.shouldRender(from + (i * 1000) / 144)) rendered++;
      return rendered / seconds;
    };
    expect(run(0, 5)).toBeCloseTo(60, 0);
    l.setMaxFps(30);
    expect(l.maxFps).toBe(30);
    expect(run(5000, 5)).toBeCloseTo(30, 0);
    l.setMaxFps(45);
    expect(run(10_000, 5)).toBeCloseTo(45, 0);
  });

  it('resyncs after a long stall instead of bursting frames', () => {
    const l = new FrameLimiter(60);
    l.shouldRender(0);
    l.shouldRender(5000); // tab was hidden for 5s
    // The next tick a few ms later must not render a catch-up frame.
    expect(l.shouldRender(5004)).toBe(false);
    expect(l.shouldRender(5017)).toBe(true);
  });
});
