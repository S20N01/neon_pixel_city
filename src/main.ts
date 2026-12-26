// Self-hosted pixel font (Latin subset only): no third-party request, works offline.
import '@fontsource/press-start-2p/latin-400.css';
import './style.css';
import { Input, type Command } from './core/Input';
import { SettingsStore, type Settings } from './core/settings';
import { Game } from './game/Game';
import { controls, isTouch } from './ui/controls';
import { Hud } from './ui/Hud';
import { OptionsMenu } from './ui/OptionsMenu';
import { StartScreen } from './ui/StartScreen';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const start = new StartScreen($('start'));

function supportsWebGL2(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

const sleep = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms));

async function boot(): Promise<void> {
  if (!supportsWebGL2()) return start.say('THIS CITY NEEDS WEBGL2. TRY A NEWER BROWSER.');
  // Signs are drawn into canvases with the pixel font, so it must be loaded first.
  await Promise.race([document.fonts.load('16px "Press Start 2P"'), sleep(2500)]);
  start.say('BUILDING THE CITY…');
  // Let that show before the browser is busy. A tab in the background gets no frames: it goes ahead, and is ready when you look.
  await Promise.race([new Promise(r => requestAnimationFrame(r)), sleep(200)]);

  const canvas = $<HTMLCanvasElement>('view');
  const input = new Input(canvas, $('stick'));
  const hud = new Hud(open => game.setMenuOpen(open));
  const settings = new SettingsStore();
  const game = new Game(canvas, input, hud, settings);
  if (import.meta.env.DEV) Object.assign(window, { __game: game });

  const setPressed = (id: string, on: boolean): void => {
    $(id).classList.toggle('active', on);
    $(id).setAttribute('aria-pressed', String(on));
  };
  const toggleSound = (): void => {
    setPressed('btn-sound', game.toggleSound());
    menu.refresh();
  };
  const menu = new OptionsMenu(settings, {
    sound: { isOn: () => game.soundOn, toggle: toggleSound },
    stats: () => game.stats,
    onToggle: open => {
      document.body.classList.toggle('menu-open', open);
      game.setMenuOpen(open);
    },
  });

  const showSettings = (s: Readonly<Settings>): void => setPressed('btn-rain', s.rain);
  settings.subscribe(showSettings);
  showSettings(settings.get());

  // One command each, whether it comes from a key or from a button.
  const commands: Record<Command, () => void> = {
    rain: () => game.toggleRain(),
    sound: toggleSound,
    pixel: () => game.cyclePixelScale(),
    look: () => game.toggleLook(),
    help: () => menu.open('controls'),
    menu: () => menu.open(),
    map: () => hud.openMap(),
  };
  input.setCommands(commands);
  const onClick = (id: string, fn: () => void): void => {
    const el = $(id);
    el.addEventListener('click', () => {
      fn();
      el.blur();
    });
  };
  onClick('btn-rain', commands.rain);
  onClick('btn-sound', commands.sound);
  onClick('btn-pixel', commands.pixel);
  onClick('btn-options', commands.menu);
  onClick('btn-help', commands.help);
  onClick('minimap', commands.map);
  onClick('btn-start-options', commands.menu);

  // Touch buttons map onto the same actions as keys.
  document.body.classList.toggle('touch', isTouch());
  $('start-hint').textContent = controls().hint;
  $('btn-act').addEventListener('pointerdown', e => {
    e.preventDefault();
    input.trigger('interact');
  });
  $('btn-jump').addEventListener('pointerdown', e => {
    e.preventDefault();
    input.trigger('jump');
  });
  // The prompt looks like a button, so it works like one. Only for a tap: a thumb that walks may well start there.
  input.onTap = (x, y) => {
    if (hud.promptAt(x, y)) input.trigger('interact');
  };

  await game.prepare();
  game.attract();
  start.open(sound => {
    // Sound may already be on from the Options menu; the button picked here decides.
    if (sound !== game.soundOn) toggleSound();
    game.start();
  });
}

boot().catch((err: unknown) => {
  console.error(err);
  start.say('THE CITY DID NOT START. PLEASE RELOAD THE PAGE.');
});
