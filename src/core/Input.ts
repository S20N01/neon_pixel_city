/**
 * Unified input: keyboard, mouse-drag / wheel camera, and touch (virtual stick
 * on the left half, camera drag on the right half). Systems read a polled
 * snapshot each frame; discrete actions are edge-triggered and consumed.
 */
export type Action = 'interact' | 'jump' | 'rain' | 'sound' | 'pixel' | 'help' | 'look' | 'menu';

const ACTION_KEYS: Record<string, Action> = {
  KeyE: 'interact',
  Enter: 'interact',
  Space: 'jump',
  KeyR: 'rain',
  KeyM: 'sound',
  KeyP: 'pixel',
  KeyH: 'help',
  KeyV: 'look',
  Escape: 'menu',
  KeyO: 'menu',
};

export class Input {
  /** Movement intent in camera space: x = right, y = forward, each -1..1. */
  readonly move = { x: 0, y: 0 };
  sprint = false;
  /** Accumulated camera deltas since last frame (radians / zoom steps). */
  lookX = 0;
  lookY = 0;
  zoom = 0;
  enabled = false;
  /** Camera turn speed multiplier and vertical drag direction (Options → controls). */
  lookSpeed = 1;
  invertY = false;

  private readonly keys = new Set<string>();
  private readonly pending = new Set<Action>();
  private stick: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
  private look: { id: number; x: number; y: number } | null = null;

  constructor(private readonly surface: HTMLElement, private readonly stickEl: HTMLElement | null) {
    window.addEventListener('keydown', e => {
      if (!this.enabled) return;
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!e.repeat && ACTION_KEYS[e.code]) this.pending.add(ACTION_KEYS[e.code]!);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', e => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    surface.addEventListener('pointerdown', e => this.onDown(e));
    surface.addEventListener('pointermove', e => this.onMove(e));
    for (const ev of ['pointerup', 'pointercancel'] as const) surface.addEventListener(ev, e => this.onUp(e));
    surface.addEventListener('wheel', e => {
      e.preventDefault();
      this.zoom += Math.sign(e.deltaY);
    }, { passive: false });
    surface.addEventListener('contextmenu', e => e.preventDefault());
  }

  trigger(action: Action): void {
    this.pending.add(action);
  }

  consume(action: Action): boolean {
    return this.pending.delete(action);
  }

  /** Call once per frame before reading `move`. */
  poll(): void {
    const k = (c: string): number => (this.keys.has(c) ? 1 : 0);
    let x = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft');
    let y = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown');
    if (this.keys.has('KeyQ')) this.lookX -= 0.035 * this.lookSpeed;
    if (this.keys.has('KeyC')) this.lookX += 0.035 * this.lookSpeed;
    if (this.stick) {
      const r = 48;
      x = Math.max(-1, Math.min(1, (this.stick.x - this.stick.ox) / r));
      y = Math.max(-1, Math.min(1, -(this.stick.y - this.stick.oy) / r));
    }
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    this.move.x = x;
    this.move.y = y;
    this.sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || (this.stick !== null && len > 0.95);
  }

  endFrame(): void {
    this.lookX = this.lookY = this.zoom = 0;
  }

  /** Lets go of everything held (keys, drags, the stick), e.g. when a menu opens. */
  release(): void {
    this.keys.clear();
    this.pending.clear();
    this.look = null;
    this.stick = null;
    this.showStick();
    this.move.x = this.move.y = 0;
    this.sprint = false;
    this.endFrame();
  }

  private onDown(e: PointerEvent): void {
    if (!this.enabled) return;
    this.surface.setPointerCapture(e.pointerId);
    if (e.pointerType === 'touch' && e.clientX < window.innerWidth * 0.45 && !this.stick) {
      this.stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
      this.showStick();
    } else if (!this.look) {
      this.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    }
  }

  private onMove(e: PointerEvent): void {
    if (this.stick?.id === e.pointerId) {
      this.stick.x = e.clientX;
      this.stick.y = e.clientY;
      this.showStick();
    } else if (this.look?.id === e.pointerId) {
      const s = (e.pointerType === 'touch' ? 0.009 : 0.005) * this.lookSpeed;
      this.lookX -= (e.clientX - this.look.x) * s;
      this.lookY += (e.clientY - this.look.y) * s * (this.invertY ? -1 : 1);
      this.look.x = e.clientX;
      this.look.y = e.clientY;
    }
  }

  private onUp(e: PointerEvent): void {
    if (this.stick?.id === e.pointerId) {
      this.stick = null;
      this.showStick();
    }
    if (this.look?.id === e.pointerId) this.look = null;
  }

  private showStick(): void {
    if (!this.stickEl) return;
    const s = this.stick;
    this.stickEl.classList.toggle('active', s !== null);
    if (!s) return;
    const dx = Math.max(-48, Math.min(48, s.x - s.ox));
    const dy = Math.max(-48, Math.min(48, s.y - s.oy));
    this.stickEl.style.left = `${s.ox}px`;
    this.stickEl.style.top = `${s.oy}px`;
    this.stickEl.style.setProperty('--dx', `${dx}px`);
    this.stickEl.style.setProperty('--dy', `${dy}px`);
  }
}
