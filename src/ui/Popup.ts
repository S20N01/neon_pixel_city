/**
 * Something that opens over the running game: a modal <dialog>, and the ways
 * to leave it. Those are Escape (or a phone's back gesture), a click beside
 * it, and whatever keys the owner likes. The owner hears about every opening
 * and closing once, and right away.
 */
import { isShortcut } from '../core/shortcut';

export interface PopupHooks {
  onToggle(open: boolean): void;
  /** A key pressed in here. Return true to let the game have it as well. */
  onKey?(e: KeyboardEvent): boolean;
}

export class Popup {
  private opened = false;
  private pressedBeside = false;

  constructor(private readonly dialog: HTMLDialogElement, private readonly hooks: PopupHooks) {
    dialog.addEventListener('cancel', e => {
      e.preventDefault();
      this.close();
    });
    // Browsers send this event a frame late, maybe even after the dialog was opened again. Only a closed dialog counts.
    dialog.addEventListener('close', () => {
      if (!dialog.open) this.onClosed();
    });
    dialog.addEventListener('keydown', e => {
      // A key that repeats was pressed before, and not for this. A long press on Escape would open and close it in one go.
      if (e.repeat && e.code === 'Escape') e.preventDefault();
      // The game listens on window.
      if (e.repeat || isShortcut(e) || !this.hooks.onKey?.(e)) e.stopPropagation();
    });
    // The part of a dialog that is not covered by its content is the backdrop. A drag that merely ends there is no click.
    dialog.addEventListener('pointerdown', e => (this.pressedBeside = e.target === dialog));
    dialog.addEventListener('click', e => {
      if (e.target === dialog && this.pressedBeside) this.close();
    });
  }

  get isOpen(): boolean {
    return this.opened;
  }

  /** Returns false if it was open already. */
  open(): boolean {
    if (this.opened) return false;
    this.opened = true;
    this.dialog.showModal();
    this.hooks.onToggle(true);
    return true;
  }

  close(): void {
    this.dialog.close();
    this.onClosed();
  }

  private onClosed(): void {
    if (!this.opened) return;
    this.opened = false;
    // Closing hands focus back to the button that opened it; drop it, so that Space jumps instead of opening it again.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    this.hooks.onToggle(false);
  }
}
