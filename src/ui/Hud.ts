/** DOM HUD: clock, location, prompt, toasts, compass and the minimap's place in it. */
import type { PixelSize } from '../core/settings';
import type { CityLayout } from '../world/cityLayout';
import { Compass } from './Compass';
import { Minimap, type MapMarker } from './Minimap';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

export class Hud {
  private readonly clock = $('clock');
  private readonly location = $('location');
  private readonly prompt = $('prompt');
  private readonly toastEl = $('toast');
  private readonly fps = $('fps');
  private readonly map = new Minimap($<HTMLCanvasElement>('minimap'));
  private readonly compass = new Compass($('compass'));
  private toastTimer = 0;
  private lastPrompt = '';
  private lastClock = '';
  private readonly title = $('titlecard');
  private titleTimer = 0;
  private mapOn = false;
  /** Player preferences (Options → screen) and whether the current level has a map at all. */
  private prefs = { minimap: true, compass: true };
  private mapWanted = false;

  /** Sets up the minimap and the compass for the city. Call once. */
  buildNavigation(layout: CityLayout, markers: readonly MapMarker[]): void {
    this.map.setCity(layout, markers);
    this.compass.setPlaces(markers);
  }

  /** What has been found so far. Places already visited turn hollow on the compass and the minimap. */
  setFinds(tally: string, visited: ReadonlySet<string>): void {
    $('finds').textContent = tally;
    this.map.setSeen(visited);
    this.compass.setSeen(visited);
  }

  /** Big cinematic venue title. */
  titleCard(name: string, subtitle: string, color: number, badge?: string): void {
    this.title.style.setProperty('--c', hex(color));
    this.title.innerHTML = '';
    const t = document.createElement('div');
    t.className = 't';
    t.textContent = name;
    const sub = document.createElement('div');
    sub.className = 's';
    sub.textContent = subtitle;
    this.title.append(t, sub);
    if (badge) {
      const b = document.createElement('div');
      b.className = 'b';
      b.textContent = badge;
      this.title.append(b);
    }
    this.title.classList.remove('visible');
    void this.title.offsetWidth; // restart the CSS animation
    this.title.classList.add('visible');
    window.clearTimeout(this.titleTimer);
    this.titleTimer = window.setTimeout(() => this.title.classList.remove('visible'), 3200);
  }

  setLocation(text: string): void {
    this.location.textContent = text;
  }

  setClock(hours: number): void {
    const h = Math.floor(hours) % 24;
    const m = Math.floor((hours % 1) * 60);
    const text = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    if (text !== this.lastClock) this.clock.textContent = this.lastClock = text;
  }

  setPrompt(text: string | null): void {
    const t = text ?? '';
    if (t === this.lastPrompt) return;
    this.lastPrompt = t;
    this.prompt.innerHTML = t ? `<kbd>E</kbd> ${t}` : '';
    this.prompt.classList.toggle('visible', !!t);
  }

  toast(text: string, seconds = 3.2): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('visible');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('visible'), seconds * 1000);
  }

  setFps(fps: number, pixelScale: number): void {
    this.fps.textContent = `${Math.round(fps)} FPS · ${pixelScale}×`;
  }

  setPixelLabel(size: PixelSize): void {
    $('btn-pixel').textContent = size === 'auto' ? 'PIXEL AUTO' : `PIXEL ${size}×`;
  }

  /** Map and compass belong to the street; the player can also switch either off. */
  showMap(visible: boolean): void {
    this.mapWanted = visible;
    this.mapOn = visible && this.prefs.minimap;
    this.map.canvas.classList.toggle('hidden', !this.mapOn);
    this.compass.show(visible && this.prefs.compass);
  }

  /** Redraws the minimap and compass. Yaw convention: 0 = facing -z. */
  updateNavigation(px: number, pz: number, heading: number, camYaw: number, time: number): void {
    if (this.mapOn) this.map.draw(px, pz, heading, camYaw, time);
    this.compass.update(px, pz, camYaw);
  }

  setPrefs(p: { minimap: boolean; compass: boolean; fps: boolean }): void {
    this.prefs = { minimap: p.minimap, compass: p.compass };
    this.fps.classList.toggle('hidden', !p.fps);
    this.showMap(this.mapWanted);
  }
}
