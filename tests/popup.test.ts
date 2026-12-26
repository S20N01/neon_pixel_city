import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Popup } from '../src/ui/Popup';

/** Just enough of a <dialog>. Its own close event is left to the tests, because browsers send it late. */
class Dialog extends EventTarget {
  open = false;
  showModal(): void {
    this.open = true;
  }
  close(): void {
    this.open = false;
  }
}

/** The button that opened it, which gets the focus back from the browser. */
class Button {
  blur = vi.fn();
}
const button = new Button();
beforeAll(() => {
  vi.stubGlobal('HTMLElement', Button);
  vi.stubGlobal('document', { activeElement: button });
});
afterAll(() => void vi.unstubAllGlobals());

let dialog: Dialog;
let popup: Popup;
let heard: boolean[];
let keys: string[];
beforeEach(() => {
  dialog = new Dialog();
  heard = [];
  keys = [];
  popup = new Popup(dialog as unknown as HTMLDialogElement, {
    onToggle: open => heard.push(open),
    onKey: ({ code }) => {
      keys.push(code);
      return code === 'KeyW';
    },
  });
});

const send = (type: string, more: object = {}): Event => {
  const e = new Event(type, { cancelable: true });
  for (const [key, value] of Object.entries(more)) Object.defineProperty(e, key, { value });
  dialog.dispatchEvent(e);
  return e;
};

describe('Popup', () => {
  it('tells once that it opened and once that it closed', () => {
    expect(popup.open()).toBe(true);
    expect(popup.open()).toBe(false);
    expect(heard).toEqual([true]);
    popup.close();
    send('close');
    expect(heard).toEqual([true, false]);
    expect(popup.isOpen).toBe(false);
  });

  it('leaves the button that opened it, so that Space does not press it again', () => {
    popup.open();
    button.blur.mockClear();
    popup.close();
    expect(button.blur).toHaveBeenCalledOnce();
  });

  it('does not fall for the close event of the time before', () => {
    popup.open();
    popup.close();
    popup.open();
    send('close');
    expect(popup.isOpen).toBe(true);
    expect(heard).toEqual([true, false, true]);
  });

  it('closes with Escape, or the back gesture of a phone', () => {
    popup.open();
    expect(send('cancel').defaultPrevented).toBe(true);
    expect(heard).toEqual([true, false]);
  });

  it('closes with a click beside it, but not with a drag that ends there', () => {
    popup.open();
    send('pointerdown', { target: {} });
    send('click');
    expect(popup.isOpen).toBe(true);
    send('pointerdown');
    send('click', { target: {} });
    expect(popup.isOpen).toBe(true);
    send('pointerdown');
    send('click');
    expect(popup.isOpen).toBe(false);
  });

  it('keeps its keys from the game, except those it lets through', () => {
    popup.open();
    expect(send('keydown', { code: 'KeyR' }).cancelBubble).toBe(true);
    expect(send('keydown', { code: 'KeyW' }).cancelBubble).toBe(false);
    expect(keys).toEqual(['KeyR', 'KeyW']);
  });

  it('leaves the shortcuts of the browser alone', () => {
    popup.open();
    for (const held of ['ctrlKey', 'altKey', 'metaKey']) {
      const e = send('keydown', { code: 'KeyW', [held]: true });
      expect(e.cancelBubble, held).toBe(true);
      expect(e.defaultPrevented, held).toBe(false);
    }
    expect(keys).toEqual([]);
  });

  it('takes no notice of a key that is still held from before', () => {
    popup.open();
    expect(send('keydown', { code: 'KeyW', repeat: true }).cancelBubble).toBe(true);
    expect(keys).toEqual([]);
    expect(send('keydown', { code: 'Escape', repeat: true }).defaultPrevented).toBe(true);
    expect(send('keydown', { code: 'ArrowRight', repeat: true }).defaultPrevented).toBe(false);
  });
});
