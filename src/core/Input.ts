/**
 * Unified input: keyboard, mouse-drag / wheel camera, and touch (virtual stick
 * on the left half, camera drag on the right half, a pinch to zoom). The game
 * reads a snapshot every frame. What the courier does waits until the game
 * asks for it; what the player does to the game itself (menus, switches) runs
 * right away.
 */
import { isShortcut } from './shortcut';

/** Things the courier does. */
export type Action = 'interact' | 'jump';
/** Things the HUD buttons do too. */
export type Command = 'rain' | 'sound' | 'pixel' | 'help' | 'look' | 'menu' | 'map';

const ACTION_KEYS: Readonly<Record<string, Action>> = { KeyE: 'interact', Enter: 'interact', Space: 'jump' };
const COMMAND_KEYS: Readonly<Record<string, Command>> = { KeyR: 'rain', KeyM: 'sound', KeyP: 'pixel', KeyH: 'help', KeyV: 'look', KeyN: 'map', Escape: 'menu', KeyO: 'menu' };
/** Which way each key walks, as seen by the camera: right and forward. */
const WALK_KEYS: Readonly<Record<string, readonly [x: number, y: number]>> = {
  KeyW: [0, 1], KeyS: [0, -1], KeyD: [1, 0], KeyA: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowRight: [1, 0], ArrowLeft: [-1, 0],
};
export const walks = (code: string): boolean => code in WALK_KEYS;

/** Radians per second that Q and C turn the camera. */
const KEY_TURN = 2.1;
/** How far two fingers move apart for one step of zoom, and the reach of the stick, in CSS pixels. */
const PINCH = 24;
const STICK = 48;
/** A tap is over within so many milliseconds, and ends within so many CSS pixels of where it began. */
const TAP = { time: 300, slip: 12 } as const;

/** A finger (or the mouse) on the picture. */
interface Touch {
  readonly id: number;
  x: number;
  y: number;
}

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
  /** Hears where somebody taps or clicks. */
  onTap: ((x: number, y: number) => void) | null = null;

  private readonly keys = new Set<string>();
  private readonly pending = new Set<Action>();
  private commands: Partial<Record<Command, () => void>> = {};
  private stick: (Touch & { readonly ox: number; readonly oy: number }) | null = null;
  private look: Touch | null = null;
  /** A second finger next to `look`: together they zoom. */
  private pinch: Touch | null = null;
  /** The latest finger, as long as it may still turn out to be a tap. */
  private tap: (Readonly<Touch> & { readonly since: number }) | null = null;

  constructor(private readonly surface: HTMLElement, private readonly stickEl: HTMLElement | null) {
    window.addEventListener('keydown', e => {
      if (!this.enabled || isShortcut(e)) return;
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      this.keys.add(e.code);
      if (e.repeat) return;
      const action = ACTION_KEYS[e.code];
      if (action) this.pending.add(action);
      const command = COMMAND_KEYS[e.code];
      if (command) this.commands[command]?.();
    });
    window.addEventListener('keyup', e => {
      this.keys.delete(e.code);
      // As long as Cmd is down, a Mac doesn't tell us which other keys are let go.
      if (e.code.startsWith('Meta')) this.keys.clear();
    });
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

  /** What the command keys do. */
  setCommands(commands: Readonly<Record<Command, () => void>>): void {
    this.commands = commands;
  }

  trigger(action: Action): void {
    this.pending.add(action);
  }

  consume(action: Action): boolean {
    return this.pending.delete(action);
  }

  /** Call once per frame before reading `move`. */
  poll(dt: number): void {
    const k = (c: string): number => (this.keys.has(c) ? 1 : 0);
    let x = 0;
    let y = 0;
    for (const code of this.keys) {
      x += WALK_KEYS[code]?.[0] ?? 0;
      y += WALK_KEYS[code]?.[1] ?? 0;
    }
    this.lookX += (k('KeyC') - k('KeyQ')) * KEY_TURN * this.lookSpeed * dt;
    if (this.stick) {
      x = Math.max(-1, Math.min(1, (this.stick.x - this.stick.ox) / STICK));
      y = Math.max(-1, Math.min(1, -(this.stick.y - this.stick.oy) / STICK));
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
    this.look = this.pinch = this.tap = null;
    this.stick = null;
    this.showStick();
    this.move.x = this.move.y = 0;
    this.sprint = false;
    this.endFrame();
  }

  private onDown(e: PointerEvent): void {
    if (!this.enabled) return;
    this.surface.setPointerCapture(e.pointerId);
    this.tap = { id: e.pointerId, x: e.clientX, y: e.clientY, since: e.timeStamp };
    if (e.pointerType === 'touch' && e.clientX < window.innerWidth * 0.45 && !this.stick) {
      this.stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
      this.showStick();
    } else if (!this.look) {
      this.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    } else if (e.pointerType === 'touch' && !this.pinch) {
      this.pinch = { id: e.pointerId, x: e.clientX, y: e.clientY };
    }
  }

  private onMove(e: PointerEvent): void {
    if (this.stick?.id === e.pointerId) {
      this.stick.x = e.clientX;
      this.stick.y = e.clientY;
      this.showStick();
    } else if (this.look && this.pinch) {
      const finger = [this.look, this.pinch].find(f => f.id === e.pointerId);
      if (!finger) return;
      const apart = this.apart();
      finger.x = e.clientX;
      finger.y = e.clientY;
      this.zoom -= (this.apart() - apart) / PINCH;
    } else if (this.look?.id === e.pointerId) {
      const s = (e.pointerType === 'touch' ? 0.009 : 0.005) * this.lookSpeed;
      this.lookX -= (e.clientX - this.look.x) * s;
      this.lookY += (e.clientY - this.look.y) * s * (this.invertY ? -1 : 1);
      this.look.x = e.clientX;
      this.look.y = e.clientY;
    }
  }

  private onUp(e: PointerEvent): void {
    const { tap } = this;
    if (tap?.id === e.pointerId) {
      this.tap = null;
      const still = Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < TAP.slip;
      if (e.type === 'pointerup' && still && e.timeStamp - tap.since < TAP.time) this.onTap?.(e.clientX, e.clientY);
    }
    if (this.stick?.id === e.pointerId) {
      this.stick = null;
      this.showStick();
    }
    // Whichever finger stays goes on turning the camera from where it is.
    if (this.look?.id === e.pointerId) {
      this.look = this.pinch;
      this.pinch = null;
    } else if (this.pinch?.id === e.pointerId) this.pinch = null;
  }

  private apart(): number {
    return this.look && this.pinch ? Math.hypot(this.look.x - this.pinch.x, this.look.y - this.pinch.y) : 0;
  }

  private showStick(): void {
    if (!this.stickEl) return;
    const s = this.stick;
    this.stickEl.classList.toggle('active', s !== null);
    if (!s) return;
    const dx = Math.max(-STICK, Math.min(STICK, s.x - s.ox));
    const dy = Math.max(-STICK, Math.min(STICK, s.y - s.oy));
    this.stickEl.style.left = `${s.ox}px`;
    this.stickEl.style.top = `${s.oy}px`;
    this.stickEl.style.setProperty('--dx', `${dx}px`);
    this.stickEl.style.setProperty('--dy', `${dy}px`);
  }
}
