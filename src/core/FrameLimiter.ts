/**
 * Caps the render rate independently of the display refresh rate.
 *
 * requestAnimationFrame fires at the monitor's rate (60/120/144/165 Hz). We
 * keep a fixed cadence of "frame slots" and only render when a slot is due.
 * Slots advance by exactly one interval (not to `now`), so on a 144 Hz screen
 * the average still lands on the target instead of drifting to 72 or 48 FPS.
 */
export class FrameLimiter {
  private cap: number;
  private interval: number;
  private next = 0;

  constructor(maxFps: number, private readonly toleranceMs = 1.5) {
    this.cap = maxFps;
    this.interval = 1000 / maxFps;
  }

  get maxFps(): number {
    return this.cap;
  }

  /** Changes the cap; takes effect from the next frame slot. */
  setMaxFps(maxFps: number): void {
    this.cap = maxFps;
    this.interval = 1000 / maxFps;
  }

  /** @param now high-resolution timestamp in ms (rAF time). */
  shouldRender(now: number): boolean {
    if (now < this.next - this.toleranceMs) return false;
    // Advance by one slot; if we fell far behind (hitch, hidden tab), resync.
    this.next = Math.max(this.next + this.interval, now - this.interval);
    if (this.next < now) this.next = now + this.interval;
    return true;
  }
}
