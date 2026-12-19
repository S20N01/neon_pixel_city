/**
 * The Options menu: a modal <dialog> docked to the left of the screen, so the
 * city keeps rendering next to it and every change can be seen right away.
 *
 * It is built from the TABS table. Saved options go through the SettingsStore
 * (the game listens to it); sound on/off and the live frame rate come in as
 * hooks, because browsers only allow sound after a click, so it can't be a
 * remembered setting.
 */
import {
  DEFAULT_SETTINGS,
  FPS_CAPS,
  lampCount,
  lampsAt,
  PIXEL_SIZES,
  RANGES,
  valueAt,
  type RangeKey,
  type Settings,
  type SettingsStore,
} from '../core/settings';

export interface OptionsHooks {
  sound: { isOn(): boolean; toggle(): void };
  /** Measured frame rate and the pixel scale in use. */
  stats(): { fps: number; scale: number };
  /** Called whenever the menu opens or closes. */
  onToggle(open: boolean): void;
}

type SwitchKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];
type ChoiceKey = 'style' | 'pixel' | 'fpsCap';
type TabId = 'look' | 'sound' | 'controls' | 'screen';

interface Labelled {
  label: string;
  /** One line shown at the bottom of the panel while the row is focused or hovered. */
  hint: string;
}
type Row =
  | (Labelled & { kind: 'choice'; key: ChoiceKey; options: readonly (readonly [Settings[ChoiceKey], string])[] })
  | (Labelled & { kind: 'switch'; key: SwitchKey })
  | (Labelled & { kind: 'meter'; key: RangeKey; sound?: true })
  | (Labelled & { kind: 'sound' })
  | { kind: 'keys'; keys: readonly (readonly [string, string])[] };

const TABS: readonly { id: TabId; label: string; hint: string; rows: readonly Row[] }[] = [
  {
    id: 'look',
    label: 'LOOK',
    hint: 'CHANGES SHOW IN THE CITY RIGHT AWAY.',
    rows: [
      {
        kind: 'choice',
        key: 'style',
        label: 'ART STYLE',
        hint: 'PIXEL 3D IS FULLY MODELLED. HD-2D MIXES IN FLAT SPRITES.',
        options: [['pixel3d', 'PIXEL 3D'], ['hd2d', 'HD-2D']],
      },
      {
        kind: 'choice',
        key: 'pixel',
        label: 'PIXELS',
        hint: 'BIGGER PIXELS RUN FASTER. AUTO PICKS FOR YOUR SCREEN.',
        options: PIXEL_SIZES.map(p => [p, p === 'auto' ? 'AUTO' : `${p}×`] as const),
      },
      { kind: 'switch', key: 'outlines', label: 'OUTLINES', hint: 'DARK INK EDGES. PIXEL 3D ONLY.' },
      { kind: 'meter', key: 'glow', label: 'NEON GLOW', hint: 'HOW FAR THE SIGNS BLEED INTO THE NIGHT.' },
      { kind: 'switch', key: 'reflections', label: 'REFLECTIONS', hint: 'THE CITY MIRRORED IN THE WET STREET.' },
      { kind: 'switch', key: 'lens', label: 'LENS BLUR', hint: 'MINIATURE BLUR AWAY FROM YOUR COURIER.' },
      { kind: 'switch', key: 'film', label: 'FILM GRAIN', hint: 'GRAIN, COLOUR FRINGES AND DARK CORNERS.' },
      { kind: 'switch', key: 'rain', label: 'RAIN', hint: 'RAINFALL, AND THE SOUND OF IT.' },
    ],
  },
  {
    id: 'sound',
    label: 'SOUND',
    hint: 'VOLUMES ARE REMEMBERED. SOUND STARTS OFF ON EACH VISIT.',
    rows: [
      { kind: 'sound', label: 'SOUND', hint: 'EVERYTHING YOU HEAR. THE M KEY DOES THIS TOO.' },
      { kind: 'meter', key: 'music', label: 'MUSIC', hint: 'THE SYNTH PAD AND THE CLUB BEAT.', sound: true },
      { kind: 'meter', key: 'effects', label: 'EFFECTS', hint: 'DOORS, FOOTSTEPS, HORNS AND PICKUPS.', sound: true },
      { kind: 'meter', key: 'ambience', label: 'AMBIENCE', hint: 'THE RAIN ON THE STREETS.', sound: true },
    ],
  },
  {
    id: 'controls',
    label: 'CONTROLS',
    hint: 'FOLLOW THE FLOATING DIAMONDS. SIX PLACES ARE OPEN TONIGHT.',
    rows: [
      { kind: 'meter', key: 'lookSpeed', label: 'CAMERA SPEED', hint: 'HOW FAST DRAGGING AND Q / C TURN THE VIEW.' },
      { kind: 'switch', key: 'invertY', label: 'INVERT Y', hint: 'DRAG UP TO LOOK DOWN.' },
      {
        kind: 'keys',
        keys: [
          ['WASD / ARROWS', 'WALK'],
          ['SHIFT', 'RUN'],
          ['SPACE', 'JUMP'],
          ['DRAG / Q C', 'LOOK AROUND'],
          ['WHEEL', 'ZOOM'],
          ['E / ENTER', 'GO IN, INTERACT'],
          ['R / M', 'RAIN, SOUND'],
          ['P / V', 'PIXELS, ART STYLE'],
          ['ESC / O', 'OPTIONS'],
        ],
      },
    ],
  },
  {
    id: 'screen',
    label: 'SCREEN',
    hint: 'WHAT SITS ON TOP OF THE CITY, AND HOW FAST IT RUNS.',
    rows: [
      { kind: 'switch', key: 'minimap', label: 'MINIMAP', hint: 'THE STREETS AROUND YOU, TOP RIGHT.' },
      { kind: 'switch', key: 'compass', label: 'COMPASS', hint: 'HEADING STRIP WITH THE DISTANCE TO EACH PLACE.' },
      { kind: 'switch', key: 'fps', label: 'FPS COUNTER', hint: 'FRAME RATE AND PIXEL SIZE, TOP LEFT.' },
      {
        kind: 'choice',
        key: 'fpsCap',
        label: 'FPS LIMIT',
        hint: 'A LOWER LIMIT SAVES BATTERY AND KEEPS FANS QUIET.',
        options: FPS_CAPS.map(f => [f, String(f)] as const),
      },
    ],
  },
];

type Attrs = Record<string, string>;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
}

const percent = (v: number): string => `${Math.round(v * 100)}%`;

export class OptionsMenu {
  private readonly dialog: HTMLDialogElement;
  private readonly hint = h('p', { class: 'hint', 'aria-hidden': 'true' });
  private readonly stats = h('p', { class: 'stats' });
  private readonly resetBtn = h('button', { type: 'button', class: 'reset' });
  private readonly tabs: HTMLButtonElement[] = [];
  private readonly panels: HTMLElement[] = [];
  /** Each control re-reads its value from the store. */
  private readonly refreshers: (() => void)[] = [];
  private opened = false;
  private statsTimer = 0;
  private resetTimer = 0;
  private pressedBackdrop = false;

  constructor(private readonly store: SettingsStore, private readonly hooks: OptionsHooks) {
    this.dialog = this.build();
    document.body.append(this.dialog);
    store.subscribe(() => this.refresh());
    this.select(0);
    this.refresh();
  }

  /** Opens the menu, optionally on a given tab. */
  open(tab?: TabId): void {
    if (tab) this.select(TABS.findIndex(t => t.id === tab));
    if (this.opened) return;
    this.opened = true;
    this.refresh();
    this.showStats();
    this.dialog.showModal();
    this.statsTimer = window.setInterval(() => this.showStats(), 500);
    this.hooks.onToggle(true);
  }

  close(): void {
    this.dialog.close();
    this.onClosed();
  }

  /** Browsers send the dialog's own close event a frame late, so every path here reports at once. */
  private onClosed(): void {
    if (!this.opened) return;
    this.opened = false;
    window.clearInterval(this.statsTimer);
    this.disarmReset();
    // Closing hands focus back to the button that opened the menu; drop it so Space jumps instead of reopening.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    this.hooks.onToggle(false);
  }

  /** Re-reads every control; call it when something outside the store changed (sound on/off). */
  refresh(): void {
    for (const fn of this.refreshers) fn();
  }

  // ── Construction ─────────────────────────────────────────────────────

  private build(): HTMLDialogElement {
    const tablist = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Options' });
    const body = h('div', { class: 'body' });
    TABS.forEach((tab, i) => {
      const btn = h('button', { type: 'button', role: 'tab', id: `opt-tab-${tab.id}`, 'aria-controls': `opt-${tab.id}` }, tab.label);
      btn.addEventListener('click', () => this.select(i));
      btn.addEventListener('keydown', e => this.onTabKey(e, i));
      const rows = tab.rows.map(row => this.buildRow(row));
      const panel = h('div', { class: 'rows', role: 'tabpanel', id: `opt-${tab.id}`, 'aria-labelledby': btn.id }, ...rows);
      tablist.append(btn);
      body.append(panel);
      this.tabs.push(btn);
      this.panels.push(panel);
    });
    // The bottom line explains whatever row is focused or under the pointer.
    for (const ev of ['focusin', 'pointerover'] as const) {
      body.addEventListener(ev, e => {
        const row = (e.target as Element).closest<HTMLElement>('[data-hint]');
        if (row) this.hint.textContent = row.dataset.hint!;
      });
    }

    this.resetBtn.addEventListener('click', () => this.onReset());
    const resume = h('button', { type: 'button', class: 'resume' }, 'RESUME', h('kbd', { 'aria-hidden': 'true' }, 'ESC'));
    resume.addEventListener('click', () => this.close());

    const panel = h(
      'div',
      { class: 'panel' },
      h('header', {}, h('h2', { id: 'options-title' }, 'OPTIONS'), this.stats),
      tablist,
      body,
      h('footer', {}, this.hint, h('div', { class: 'actions' }, this.resetBtn, resume)),
    );
    const dialog = h('dialog', { id: 'options', 'aria-labelledby': 'options-title' }, panel);

    dialog.addEventListener('cancel', e => {
      e.preventDefault();
      this.close();
    });
    // That late event may even arrive after the menu was opened again; only a closed dialog counts.
    dialog.addEventListener('close', () => {
      if (!dialog.open) this.onClosed();
    });
    dialog.addEventListener('keydown', e => {
      // The game listens on window; keys pressed in the menu are not for it.
      e.stopPropagation();
      if (e.code === 'KeyO') this.close();
    });
    // A click on the city (the dialog's backdrop) resumes; a drag that merely ends there does not.
    dialog.addEventListener('pointerdown', e => (this.pressedBackdrop = e.target === dialog));
    dialog.addEventListener('click', e => {
      if (e.target === dialog && this.pressedBackdrop) this.close();
    });
    this.disarmReset();
    return dialog;
  }

  private buildRow(row: Row): HTMLElement {
    if (row.kind === 'keys') {
      return h('dl', { class: 'keys' }, ...row.keys.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
    }
    const id = `opt-${row.kind === 'sound' ? 'sound-on' : row.key}`;
    const label = h('span', { class: 'label', id: `${id}-label` }, row.label);
    const about = h('span', { class: 'sr-only', id: `${id}-hint` }, row.hint);
    const aria = { 'aria-labelledby': label.id, 'aria-describedby': about.id };
    const el = h('div', { class: 'row', 'data-hint': row.hint }, label, about);
    switch (row.kind) {
      case 'choice':
        el.append(this.buildChoice(row.key, row.options, aria));
        break;
      case 'switch':
        el.append(this.buildSwitch(aria, () => this.store.get()[row.key], () => this.store.set({ [row.key]: !this.store.get()[row.key] })));
        break;
      case 'sound':
        el.append(this.buildSwitch(aria, () => this.hooks.sound.isOn(), () => this.hooks.sound.toggle()));
        break;
      case 'meter':
        el.append(...this.buildMeter(row.key, aria));
        // Volumes look switched off while the sound is off, but can still be set.
        if (row.sound) this.refreshers.push(() => el.classList.toggle('dim', !this.hooks.sound.isOn()));
        break;
    }
    return el;
  }

  /** A row of choices, one lit. Native radio buttons, so arrow keys move between them. */
  private buildChoice(key: ChoiceKey, options: readonly (readonly [Settings[ChoiceKey], string])[], aria: Attrs): HTMLElement {
    const group = h('div', { class: 'choice', role: 'radiogroup', ...aria });
    const inputs = options.map(([value, text]) => {
      const input = h('input', { type: 'radio', name: `opt-${key}` });
      input.addEventListener('change', () => this.store.set({ [key]: value }));
      group.append(h('label', {}, input, h('span', {}, text)));
      return { input, value };
    });
    this.refreshers.push(() => {
      for (const { input, value } of inputs) input.checked = value === this.store.get()[key];
    });
    return group;
  }

  /** A lamp that is lit while the option is on. */
  private buildSwitch(aria: Attrs, isOn: () => boolean, toggle: () => void): HTMLElement {
    const state = h('span');
    const btn = h('button', { type: 'button', class: 'switch', role: 'switch', ...aria }, h('i'), state);
    btn.addEventListener('click', toggle);
    this.refreshers.push(() => {
      btn.setAttribute('aria-checked', String(isOn()));
      state.textContent = isOn() ? 'ON' : 'OFF';
    });
    return btn;
  }

  /** A level meter with one lamp per step; lamps past the default value light up magenta. */
  private buildMeter(key: RangeKey, aria: Attrs): HTMLElement[] {
    const lamps = lampCount(key);
    const usual = lampsAt(key, DEFAULT_SETTINGS[key]);
    const bar = h('div', {
      class: 'meter',
      role: 'slider',
      tabindex: '0',
      ...aria,
      'aria-valuemin': percent(RANGES[key].min).slice(0, -1),
      'aria-valuemax': percent(RANGES[key].max).slice(0, -1),
    });
    const cells = Array.from({ length: lamps }, (_, i) => h('i', i >= usual ? { class: 'over' } : {}));
    bar.append(...cells);
    const out = h('output');

    const lit = (): number => lampsAt(key, this.store.get()[key]);
    const set = (n: number): void => this.store.set({ [key]: valueAt(key, n) });
    // The lamp under the pointer becomes the last lit one; left of the first lamp means all dark.
    const fromPointer = (e: PointerEvent): number => {
      const first = cells[0]!.getBoundingClientRect();
      const last = cells[lamps - 1]!.getBoundingClientRect();
      const pitch = lamps > 1 ? (last.left - first.left) / (lamps - 1) : first.width;
      return Math.ceil((e.clientX - first.left) / pitch);
    };
    bar.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      bar.focus({ focusVisible: false } as FocusOptions);
      bar.setPointerCapture(e.pointerId);
      set(fromPointer(e));
    });
    bar.addEventListener('pointermove', e => {
      if (bar.hasPointerCapture(e.pointerId)) set(fromPointer(e));
    });
    bar.addEventListener('keydown', e => {
      const next = {
        ArrowRight: lit() + 1,
        ArrowUp: lit() + 1,
        ArrowLeft: lit() - 1,
        ArrowDown: lit() - 1,
        PageUp: lit() + 3,
        PageDown: lit() - 3,
        Home: 0,
        End: lamps,
      }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      set(next);
    });
    this.refreshers.push(() => {
      const n = lit();
      const text = percent(this.store.get()[key]);
      cells.forEach((c, i) => c.classList.toggle('lit', i < n));
      bar.setAttribute('aria-valuenow', text.slice(0, -1));
      bar.setAttribute('aria-valuetext', text);
      out.textContent = text;
    });
    return [h('div', { class: 'level' }, bar, out)];
  }

  // ── Behaviour ────────────────────────────────────────────────────────

  private select(index: number): void {
    this.tabs.forEach((btn, i) => {
      const on = i === index;
      btn.setAttribute('aria-selected', String(on));
      // Roving tabindex: Tab reaches the open tab only, arrow keys move between them.
      btn.tabIndex = on ? 0 : -1;
      btn.toggleAttribute('autofocus', on);
      this.panels[i]!.hidden = !on;
    });
    this.hint.textContent = TABS[index]!.hint;
    this.panels[index]!.parentElement!.scrollTop = 0;
  }

  private onTabKey(e: KeyboardEvent, index: number): void {
    const n = TABS.length;
    const next = { ArrowRight: (index + 1) % n, ArrowLeft: (index + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    this.select(next);
    this.tabs[next]!.focus();
  }

  /** Two presses, so a stray click can't wipe someone's setup. */
  private onReset(): void {
    if (!this.resetBtn.classList.contains('armed')) {
      this.resetBtn.classList.add('armed');
      this.resetBtn.textContent = 'RESET ALL?';
      this.resetTimer = window.setTimeout(() => this.disarmReset(), 3000);
      return;
    }
    this.disarmReset();
    this.store.reset();
    this.hint.textContent = 'EVERY OPTION IS BACK TO ITS DEFAULT.';
  }

  private disarmReset(): void {
    window.clearTimeout(this.resetTimer);
    this.resetBtn.classList.remove('armed');
    this.resetBtn.textContent = 'RESET';
  }

  private showStats(): void {
    const { fps, scale } = this.hooks.stats();
    this.stats.textContent = fps > 0 ? `${Math.round(fps)} FPS · ${scale}×` : '';
  }
}
