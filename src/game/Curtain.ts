/**
 * The black between two places: close, swap what is behind it, open again.
 * Pure timing, so it can be tested without a screen.
 */
const SECONDS = 0.28;

export class Curtain {
  /** 0 = open, 1 = black. Starts closed. */
  shade = 1;
  private direction: -1 | 0 | 1 = -1;
  private swap: (() => void | Promise<void>) | null = null;

  /** Something is on its way in or out: the courier should not move. */
  get busy(): boolean {
    return this.direction !== 0 || this.shade > 0;
  }

  /**
   * Closes, runs `swap` in the dark and opens again. If `swap` returns a
   * promise, it stays dark until that settles. Returns false if a change is
   * already under way.
   */
  change(swap: () => void | Promise<void>): boolean {
    if (this.direction === 1 || this.swap) return false;
    this.direction = 1;
    this.swap = swap;
    return true;
  }

  update(dt: number): void {
    if (!this.direction) return;
    this.shade = Math.min(1, Math.max(0, this.shade + (this.direction * dt) / SECONDS));
    if (this.direction === -1) {
      if (this.shade === 0) this.direction = 0;
      return;
    }
    if (this.shade < 1 || !this.swap) return;
    this.direction = 0;
    const open = (): void => {
      this.swap = null;
      this.direction = -1;
    };
    const waiting = this.swap();
    if (waiting) void waiting.finally(open);
    else open();
  }
}
