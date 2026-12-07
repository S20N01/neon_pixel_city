import Phaser from 'phaser';
import { GAME } from './config/game';
import { BootScene } from './scenes/BootScene';
import { CityScene } from './scenes/CityScene';
import { InteriorScene } from './scenes/InteriorScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO, parent: 'game', width: GAME.width, height: GAME.height,
  backgroundColor: GAME.palette.void,
  pixelArt: true, roundPixels: true, antialias: false,
  render: { pixelArt: true, antialias: false, roundPixels: true, powerPreference: 'high-performance' },
  scale: { mode: Phaser.Scale.NONE, width: GAME.width, height: GAME.height },
  physics: { default: 'arcade', arcade: { debug: false } },
  fps: { target: GAME.targetFps, forceSetTimeOut: false },
  scene: [BootScene, CityScene, InteriorScene]
};
const game = new Phaser.Game(config);
const root = document.getElementById('game-root')!;
const touchDevice = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
const controls = document.getElementById('mobile-controls')!;
controls.classList.toggle('visible', touchDevice);
const pixelCursor = document.getElementById('pixel-cursor')!;
if (!touchDevice) {
  document.addEventListener('pointermove', event => { pixelCursor.style.left = `${event.clientX}px`; pixelCursor.style.top = `${event.clientY}px`; });
} else pixelCursor.remove();
const activeCity = (): CityScene | null => game.scene.getScene('City') as CityScene | null;
for (const button of Array.from(document.querySelectorAll<HTMLButtonElement>('[data-dir]'))) {
  const direction = button.dataset.dir as 'up' | 'down' | 'left' | 'right';
  const set = (pressed: boolean): void => activeCity()?.setTouch(direction, pressed);
  button.addEventListener('pointerdown', event => { event.preventDefault(); button.setPointerCapture(event.pointerId); set(true); });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(name, () => set(false));
}
document.getElementById('action-button')?.addEventListener('pointerdown', event => {
  event.preventDefault();
  if (game.scene.isActive('Interior')) (game.scene.getScene('Interior') as InteriorScene).interact();
  else activeCity()?.interact();
});
const hudButtons = document.createElement('div'); hudButtons.id = 'hud-buttons';
hudButtons.innerHTML = '<button id="rain-toggle" aria-label="Toggle rain">RAIN</button><button id="audio-toggle" aria-label="Toggle audio">SOUND</button>';
root.append(hudButtons);
document.getElementById('rain-toggle')?.addEventListener('click', event => { const on = activeCity()?.toggleRain() ?? false; (event.currentTarget as HTMLButtonElement).classList.toggle('active', on); });
document.getElementById('audio-toggle')?.addEventListener('click', event => { const on = activeCity()?.toggleAudio() ?? false; (event.currentTarget as HTMLButtonElement).classList.toggle('active', on); });
document.addEventListener('visibilitychange', () => { if (document.hidden) game.loop.sleep(); else game.loop.wake(); });
window.addEventListener('contextmenu', event => event.preventDefault());
const resizePixelCanvas = (): void => {
  const canvas = document.querySelector<HTMLCanvasElement>('#game canvas');
  if (!canvas) return;
  const scale = Math.max(1, Math.floor(Math.min(window.innerWidth / GAME.width, window.innerHeight / GAME.height)));
  canvas.style.width = `${GAME.width * scale}px`;
  canvas.style.height = `${GAME.height * scale}px`;
  canvas.style.position = 'absolute';
  canvas.style.left = `${Math.floor((window.innerWidth - GAME.width * scale) / 2)}px`;
  canvas.style.top = `${Math.floor((window.innerHeight - GAME.height * scale) / 2)}px`;
};
new ResizeObserver(resizePixelCanvas).observe(root);
window.addEventListener('resize', resizePixelCanvas);
window.setTimeout(resizePixelCanvas, 0);
