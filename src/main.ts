// Self-hosted pixel font (Latin subset only): no third-party request, works offline.
import '@fontsource/press-start-2p/latin-400.css';
import './style.css';
import { Input } from './core/Input';
import { Game } from './game/Game';
import { Hud } from './ui/Hud';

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
  const game = new Game(canvas, input, hud);
  if (import.meta.env.DEV) Object.assign(window, { __game: game });

  const bindToggle = (id: string, fn: () => boolean | number, label?: (v: boolean | number) => string): void => {
    const el = $<HTMLButtonElement>(id);
    el.addEventListener('click', () => {
      const v = fn();
      el.classList.toggle('active', v === true);
      if (label) el.textContent = label(v);
      el.blur();
    });
  };
  bindToggle('btn-rain', () => game.toggleRain());
  bindToggle('btn-sound', () => game.toggleSound());
  bindToggle('btn-pixel', () => game.cyclePixelScale(), v => `PIXEL ${v}×`);
  bindToggle('btn-help', () => $('help').classList.toggle('visible'));
  $('btn-rain').classList.add('active');
  $('btn-pixel').textContent = `PIXEL ${game.renderer.scale}×`;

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
    if (sound) $('btn-sound').classList.add('active');
    game.start(sound);
  };
  $('btn-start').addEventListener('click', () => go(false), { once: true });
  $('btn-start-sound').addEventListener('click', () => go(true), { once: true });
}

void boot();
