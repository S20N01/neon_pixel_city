// Self-hosted pixel font (Latin subset only): no third-party request, works offline.
import '@fontsource/press-start-2p/latin-400.css';
import './style.css';
import { Input } from './core/Input';
import { SettingsStore, type Settings } from './core/settings';
import { Game } from './game/Game';
import { Hud } from './ui/Hud';
import { OptionsMenu } from './ui/OptionsMenu';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

function supportsWebGL2(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

async function boot(): Promise<void> {
  const status = $('start-status');
  if (!supportsWebGL2()) {
    status.textContent = 'THIS CITY NEEDS WEBGL2. TRY A NEWER BROWSER.';
    return;
  }
  // Signs are drawn into canvases with the pixel font, so it must be loaded first.
  await Promise.race([document.fonts.load('16px "Press Start 2P"'), new Promise(r => setTimeout(r, 2500))]);
  status.textContent = 'BUILDING THE CITY…';
  await new Promise(r => requestAnimationFrame(r));

  const canvas = $<HTMLCanvasElement>('view');
  const input = new Input(canvas, $('stick'));
  const hud = new Hud();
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
  game.onMenu = () => menu.open();

  const showSettings = (s: Readonly<Settings>): void => setPressed('btn-rain', s.rain);
  settings.subscribe(showSettings);
  showSettings(settings.get());

  // HUD buttons. The keyboard shortcuts click them too (see Game.handleActions).
  const onClick = (id: string, fn: () => void): void => {
    const el = $(id);
    el.addEventListener('click', () => {
      fn();
      el.blur();
    });
  };
  onClick('btn-rain', () => game.toggleRain());
  onClick('btn-sound', toggleSound);
  onClick('btn-pixel', () => game.cyclePixelScale());
  onClick('btn-options', () => menu.open());
  onClick('btn-help', () => menu.open('controls'));
  onClick('btn-start-options', () => menu.open());

  // Touch buttons map onto the same actions as keys.
  const touch = window.matchMedia('(pointer: coarse)').matches;
  document.body.classList.toggle('touch', touch);
  $('btn-act').addEventListener('pointerdown', e => {
    e.preventDefault();
    input.trigger('interact');
  });
  $('btn-jump').addEventListener('pointerdown', e => {
    e.preventDefault();
    input.trigger('jump');
  });

  status.textContent = '';
  game.attract();
  $('start').classList.add('ready');
  const go = (sound: boolean): void => {
    $('start').classList.add('gone');
    // Sound may already be on from the Options menu; the button picked here decides.
    if (sound !== game.soundOn) toggleSound();
    game.start();
  };
  $('btn-start').addEventListener('click', () => go(false), { once: true });
  $('btn-start-sound').addEventListener('click', () => go(true), { once: true });
}

void boot();
