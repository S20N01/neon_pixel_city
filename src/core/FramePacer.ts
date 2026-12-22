/**
 * Decides which screen refreshes get a new frame, and how much time each frame
 * covers.
 *
 * Browsers call us at the screen's own rate: 60, 75, 120, 144, 165 times a
 * second. Skipping refreshes to stay near the frame rate limit only looks
 * smooth if we always skip the same number of them. 60 FPS on a 144 Hz screen
 * would need "every second one, then every third one", which the eye sees as
 * stutter, so we draw exactly every second one instead (72 FPS).
 *
 * Time steps come from the refreshes too. The clock wobbles by a fraction of a
 * millisecond from frame to frame although frames appear on the screen at a
 * perfectly even beat, and motion computed from a wobbling clock wobbles.
 */

/** Even pacing may miss the wanted rate by this much, up or down. */
const LEEWAY = 0.26;
/** Refresh intervals to look at before trusting a new screen rate. */
const SAMPLES = 24;
/** Real screens refresh at least this often and at most this often (ms). */
const SLOWEST = 1000 / 24;
const FASTEST = 1000 / 500;

export class FramePacer {
  /** Milliseconds between two refreshes of the screen, as measured. */
  period = 1000 / 60;
  /** Draw every n-th refresh; 0 when no even rhythm comes near the limit. */
  every = 1;
  /** Milliseconds of game time that the next frame covers. */
  private step = 0;
  private limit: number;
  private readonly gaps: number[] = [];
  private lastTick = -1;
  private lastFrame = -1;
  /** Refreshes since the last frame. */
  private skipped = 0;
  /** Real time minus game time (ms): paid back bit by bit, so the two never drift apart. */
  private owed = 0;

  constructor(maxFps: number) {
    this.limit = maxFps;
    this.choose();
  }

  get maxFps(): number {
    return this.limit;
  }

  /** The frame rate this pacing leads to if every frame is ready in time. */
  get targetFps(): number {
    return this.every ? 1000 / (this.period * this.every) : this.limit;
  }

  /** Seconds covered by the frame that `tick` just asked for. */
  get delta(): number {
    return this.step / 1000;
  }

  setMaxFps(maxFps: number): void {
    this.limit = maxFps;
    this.choose();
  }

  /**
   * Call on every screen refresh with the time the browser passes in (ms).
   * Returns whether to draw a frame now.
   */
  tick(now: number): boolean {
    if (this.lastTick >= 0) this.measure(now - this.lastTick);
    this.lastTick = now;
    if (this.lastFrame < 0) {
      this.lastFrame = now;
      this.step = this.period;
      return true;
    }
    const since = now - this.lastFrame;
    // Count time rather than calls: a late frame swallows refreshes.
    const refreshes = Math.max(1, Math.round(since / this.period));
    const due = this.every ? refreshes >= this.every : since >= 1000 / this.limit - this.period / 2 + this.skipped;
    if (!due) return false;

    const even = refreshes * this.period;
    if (Math.abs(since - even) < this.period * 0.25) {
      this.owed += since - even;
      const pay = this.owed * 0.1;
      this.owed -= pay;
      this.step = even + pay;
    } else {
      // A screen without a fixed beat, or a hitch: take the clock at its word.
      this.owed = 0;
      this.step = since;
    }
    // Without an even rhythm, carry the rounding over so that the average is still right.
    this.skipped = this.every ? 0 : Math.max(-this.period, Math.min(this.period, this.skipped + 1000 / this.limit - since));
    this.lastFrame = now;
    return true;
  }

  /** Follows the screen's refresh rate; it changes when the window moves to another monitor. */
  private measure(gap: number): void {
    if (gap < FASTEST || gap > SLOWEST) return;
    this.gaps.push(gap);
    if (this.gaps.length < SAMPLES) return;
    // The average of all ordinary gaps: hitches don't count, and the clock's wobble cancels out.
    const middle = this.gaps.sort((a, b) => a - b)[SAMPLES >> 1]!;
    const ordinary = this.gaps.filter(g => Math.abs(g - middle) < middle * 0.25);
    const period = ordinary.reduce((sum, g) => sum + g, 0) / ordinary.length;
    this.gaps.length = 0;
    // Small corrections follow the measurement slowly, a different screen counts at once.
    const change = Math.abs(period - this.period) / this.period;
    this.period = change > 0.04 ? period : this.period + (period - this.period) * 0.1;
    if (change > 0.04) this.choose();
  }

  private choose(): void {
    const ratio = 1000 / this.period / this.limit;
    const every = Math.max(1, Math.round(ratio));
    const miss = ratio / every - 1;
    // A slower screen just gets a frame on every refresh.
    this.every = ratio <= 1 || Math.abs(miss) <= LEEWAY ? every : 0;
  }
}
