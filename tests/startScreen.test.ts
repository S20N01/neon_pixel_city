import { beforeEach, describe, expect, it } from 'vitest';
import { StartScreen } from '../src/ui/StartScreen';

/** Just enough of the page: a screen with a line of text and two buttons in it. */
class Part extends EventTarget {
  textContent = '';
}
class Page extends Part {
  inert = false;
  readonly classes: string[] = [];
  readonly classList = { add: (name: string): unknown => this.classes.push(name) };
  readonly parts: Record<string, Part> = { '#start-status': new Part(), '#btn-start': new Part(), '#btn-start-sound': new Part() };
  querySelector(selector: string): Part | null {
    return this.parts[selector] ?? null;
  }
  press(button: string): void {
    this.parts[button]!.dispatchEvent(new Event('click'));
  }
}

let page: Page;
let screen: StartScreen;
let entered: boolean[];
beforeEach(() => {
  page = new Page();
  screen = new StartScreen(page as unknown as HTMLElement);
  entered = [];
});

describe('StartScreen', () => {
  it('tells what is going on until the city is ready', () => {
    screen.say('BUILDING THE CITY…');
    expect(page.parts['#start-status']!.textContent).toBe('BUILDING THE CITY…');
    page.press('#btn-start');
    screen.open(sound => entered.push(sound));
    expect(page.parts['#start-status']!.textContent).toBe('');
    expect(page.classes).toEqual(['ready']);
    expect(entered).toEqual([]);
  });

  it('lets you in with sound or without', () => {
    screen.open(sound => entered.push(sound));
    page.press('#btn-start-sound');
    expect(entered).toEqual([true]);
    const other = new Page();
    new StartScreen(other as unknown as HTMLElement).open(sound => entered.push(sound));
    other.press('#btn-start');
    expect(entered).toEqual([true, false]);
  });

  it('is gone after that, for the keyboard too, so that Tab and Enter cannot start the game over', () => {
    screen.open(sound => entered.push(sound));
    page.press('#btn-start-sound');
    expect(page.inert).toBe(true);
    expect(page.classes).toContain('gone');
    page.press('#btn-start');
    page.press('#btn-start-sound');
    expect(entered).toEqual([true]);
  });
});
