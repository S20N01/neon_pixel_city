/**
 * Keeps the game fast by changing how big the pixels are. Two slow
 * measurements in a row make them chunkier; a long run right at the frame
 * rate limit lets the detail come back, never finer than the default.
 * Pure logic: it only hears how long frames take.
 */
import { RENDER } from '../config';

/** Seconds per measurement. */
const WINDOW = 2;
/** Anything longer than this is a pause (a hidden tab, a loading room) and says nothing about speed. */
const PAUSE = 0.25;

export class PixelGovernor {
  /** Last measured frame rate. */
  fps = 0;
  private frames = 0;
  private time = 0;
  private slow = 0;
  private fast = 0;

  /** Forgets the runs of slow and fast measurements, e.g. after the pixel size changed. */
  reset(): void {
    this.slow = this.fast = 0;
  }

  /**
   * Counts one frame. Returns null until a measurement is complete, then which
   * way to go: 1 = chunkier pixels, −1 = finer, 0 = stay.
   */
  frame(dt: number, cap: number): -1 | 0 | 1 | null {
    if (dt > PAUSE) {
      this.frames = this.time = 0;
      return null;
    }
    this.frames++;
    this.time += dt;
    if (this.time < WINDOW) return null;
    this.fps = this.frames / this.time;
    this.frames = this.time = 0;
    // The floor follows the player's limit, or a 30 FPS cap would always count as slow.
    this.slow = this.fps < RENDER.minFps * (cap / RENDER.maxFps) ? this.slow + 1 : 0;
    this.fast = this.fps > cap * 0.97 ? this.fast + 1 : 0;
    return this.slow >= 2 ? 1 : this.fast >= 8 ? -1 : 0;
  }
}
