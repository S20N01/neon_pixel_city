/** The title screen: what it says while the city is being built, and the two ways in. */
export class StartScreen {
  private readonly status: HTMLElement;

  constructor(private readonly el: HTMLElement) {
    this.status = el.querySelector('#start-status')!;
  }

  say(text: string): void {
    this.status.textContent = text;
  }

  /** The city is ready. Calls `enter` when the player picks one of the buttons: with sound, or without. */
  open(enter: (sound: boolean) => void): void {
    const { el } = this;
    this.say('');
    el.classList.add('ready');
    for (const [id, sound] of [['#btn-start-sound', true], ['#btn-start', false]] as const) {
      el.querySelector(id)!.addEventListener('click', () => {
        if (el.inert) return;
        // Faded out, the buttons would still be there for the keyboard: Tab, Enter, and the game starts over.
        el.inert = true;
        el.classList.add('gone');
        enter(sound);
      });
    }
  }
}
