import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Input } from '../src/core/Input';

/** Just enough of a browser: things that take listeners. */
const surface = Object.assign(new EventTarget(), { setPointerCapture: () => undefined });
beforeAll(() => void vi.stubGlobal('window', Object.assign(new EventTarget(), { innerWidth: 400 })));
afterAll(() => void vi.unstubAllGlobals());

const send = (type: string, id: number, x: number, y: number, pointerType = 'touch'): void =>
  void surface.dispatchEvent(Object.assign(new Event(type), { pointerId: id, clientX: x, clientY: y, pointerType }));
const press = (type: 'keydown' | 'keyup', code: string): void => void window.dispatchEvent(Object.assign(new Event(type), { code, repeat: false }));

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

  it('keeps what the courier should do until the game asks, and runs commands right away', () => {
    const input = listening();
    const help = vi.fn();
    const nothing = (): void => undefined;
    input.setCommands({ rain: nothing, sound: nothing, pixel: nothing, look: nothing, menu: nothing, help });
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
});
