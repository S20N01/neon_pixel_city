import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Input, walks, type Command } from '../src/core/Input';

/** Just enough of a browser: things that take listeners. */
const surface = Object.assign(new EventTarget(), { setPointerCapture: () => undefined });
beforeAll(() => void vi.stubGlobal('window', Object.assign(new EventTarget(), { innerWidth: 400 })));
afterAll(() => void vi.unstubAllGlobals());

/** @param time milliseconds on the clock of the page */
const send = (type: string, id: number, x: number, y: number, time = 0): void => {
  const e = Object.assign(new Event(type), { pointerId: id, clientX: x, clientY: y, pointerType: 'touch' });
  Object.defineProperty(e, 'timeStamp', { value: time });
  surface.dispatchEvent(e);
};
/** @param held modifier keys that are down at the same time */
const press = (type: 'keydown' | 'keyup', code: string, ...held: ('ctrlKey' | 'altKey' | 'metaKey')[]): Event => {
  const e = Object.assign(new Event(type, { cancelable: true }), { code, repeat: false }, Object.fromEntries(held.map(key => [key, true])));
  window.dispatchEvent(e);
  return e;
};

const listening = (): Input => {
  const input = new Input(surface as unknown as HTMLElement, null);
  input.enabled = true;
  return input;
};

describe('Input', () => {
  it('walks with the left thumb, runs when it is pushed far, looks with the right one', () => {
    const input = listening();
    send('pointerdown', 1, 80, 300);
    send('pointermove', 1, 80, 276);
    input.poll(0.016);
    expect(input.move).toEqual({ x: 0, y: 0.5 });
    expect(input.sprint).toBe(false);
    send('pointermove', 1, 80, 200);
    send('pointerdown', 2, 300, 300);
    send('pointermove', 2, 280, 300);
    input.poll(0.016);
    expect(input.move.y).toBe(1);
    expect(input.sprint).toBe(true);
    expect(input.lookX).toBeGreaterThan(0);
    send('pointerup', 1, 80, 200);
    input.poll(0.016);
    expect(input.move.y).toBe(0);
  });

  it('zooms with two fingers and leaves the view where it is', () => {
    const input = listening();
    send('pointerdown', 1, 250, 300);
    send('pointerdown', 2, 350, 300);
    send('pointermove', 2, 398, 300);
    // Apart: closer to the courier.
    expect(input.zoom).toBeCloseTo(-2);
    expect(input.lookX).toBe(0);
    input.endFrame();
    // Lift the first finger: the other one takes over, without a jump.
    send('pointerup', 1, 250, 300);
    send('pointermove', 2, 388, 300);
    expect(input.zoom).toBe(0);
    expect(input.lookX).toBeCloseTo(0.09);
  });

  it('tells a tap from a thumb that walks or looks around', () => {
    const input = listening();
    const taps: number[][] = [];
    input.onTap = (x, y) => void taps.push([x, y]);
    // A finger is never quite still.
    send('pointerdown', 1, 200, 300, 1000);
    send('pointermove', 1, 203, 298, 1050);
    send('pointerup', 1, 203, 298, 1100);
    expect(taps).toEqual([[203, 298]]);
    // A drag, a long press, and a finger the system took away.
    send('pointerdown', 1, 200, 300, 2000);
    send('pointerup', 1, 240, 300, 2100);
    send('pointerdown', 1, 200, 300, 3000);
    send('pointerup', 1, 200, 300, 4000);
    send('pointerdown', 1, 200, 300, 5000);
    send('pointercancel', 1, 200, 300, 5050);
    expect(taps).toHaveLength(1);
    // One thumb walks, the other one taps.
    send('pointerdown', 1, 80, 300, 6000);
    send('pointermove', 1, 80, 200, 6100);
    send('pointerdown', 2, 210, 310, 6200);
    send('pointerup', 2, 210, 310, 6300);
    send('pointerup', 1, 80, 200, 6400);
    expect(taps).toEqual([[203, 298], [210, 310]]);
  });

  it('keeps what the courier should do until the game asks, and runs commands right away', () => {
    const input = listening();
    const help = vi.fn();
    const nothing = (): void => undefined;
    input.setCommands({ rain: nothing, sound: nothing, pixel: nothing, look: nothing, menu: nothing, map: nothing, help });
    press('keydown', 'KeyE');
    press('keydown', 'KeyH');
    expect(help).toHaveBeenCalledOnce();
    expect(input.consume('interact')).toBe(true);
    expect(input.consume('interact')).toBe(false);
  });

  it('lets go of everything when a menu opens', () => {
    const input = listening();
    press('keydown', 'KeyW');
    send('pointerdown', 1, 80, 300);
    send('pointermove', 1, 80, 200);
    input.release();
    input.poll(0.016);
    expect(input.move).toEqual({ x: 0, y: 0 });
    // Nothing arrives while the menu is open.
    input.enabled = false;
    press('keydown', 'KeyW');
    input.poll(0.016);
    expect(input.move.y).toBe(0);
  });

  it('opens the map with N', () => {
    const input = listening();
    const names: Command[] = ['rain', 'sound', 'pixel', 'help', 'look', 'menu', 'map'];
    const ran: Command[] = [];
    input.setCommands(Object.fromEntries(names.map(n => [n, () => void ran.push(n)])) as unknown as Record<Command, () => void>);
    press('keydown', 'KeyN');
    press('keyup', 'KeyN');
    expect(ran).toEqual(['map']);
  });

  it('leaves the shortcuts of the browser alone', () => {
    const input = listening();
    const ran = vi.fn();
    input.setCommands({ rain: ran, sound: ran, pixel: ran, look: ran, menu: ran, map: ran, help: ran });
    // Reload, print, bookmark, search, back. Cmd does on a Mac what Ctrl does elsewhere.
    const codes = ['KeyR', 'KeyP', 'KeyD', 'KeyE', 'ArrowLeft'];
    const events = (['ctrlKey', 'altKey', 'metaKey'] as const).flatMap(held => codes.map(code => press('keydown', code, held)));
    input.poll(0.016);
    expect(ran).not.toHaveBeenCalled();
    expect(input.move).toEqual({ x: 0, y: 0 });
    expect(input.consume('interact')).toBe(false);
    expect(events.some(e => e.defaultPrevented)).toBe(false);
    // On its own the arrow is ours, and must not scroll the page.
    expect(press('keydown', 'ArrowLeft').defaultPrevented).toBe(true);
  });

  it('stops when Cmd is let go, because a Mac keeps quiet about keys that were let go before it', () => {
    const input = listening();
    press('keydown', 'KeyW');
    press('keydown', 'MetaLeft', 'metaKey');
    press('keyup', 'MetaLeft');
    input.poll(0.016);
    expect(input.move.y).toBe(0);
  });

  it('knows which keys walk', () => {
    for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'KeyE', 'KeyQ', 'Space', 'ShiftLeft', 'KeyN', 'Tab']) {
      const input = listening();
      press('keydown', code);
      input.poll(0.016);
      expect(walks(code), code).toBe(input.move.x !== 0 || input.move.y !== 0);
      press('keyup', code);
    }
  });
});
