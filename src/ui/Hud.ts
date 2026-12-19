/** DOM HUD: clock, location, prompt, toasts, compass and the minimap's place in it. */
import type { CityLayout } from '../world/cityLayout';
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
  private toastTimer = 0;
  private lastPrompt = '';
  private lastClock = '';
  private readonly compass = $('compass');
  private readonly compassItems: { id: string; el: HTMLElement; dist: HTMLElement | null; angle: number; x: number; z: number }[] = [];
  private readonly title = $('titlecard');
  private titleTimer = 0;
  /** Cached so the per-frame update never forces a layout read. */
  private compassHalf = 0;
  private compassOn = false;
  private mapOn = false;
  /** Player preferences (Options → screen) and whether the current level has a map at all. */
  private prefs = { minimap: true, compass: true };
  private mapWanted = false;

  constructor() {
    window.addEventListener('resize', () => this.measureCompass());
  }

  private measureCompass(): void {
    this.compassHalf = this.compass.clientWidth / 2;
  }

  /** Sets up the minimap and the compass for the city. Call once. */
  buildNavigation(layout: CityLayout, markers: readonly MapMarker[]): void {
    this.map.setCity(layout, markers);
    this.buildCompass(markers);
  }

  /** Compass ticks (cardinals) and one marker per venue. */
  private buildCompass(markers: readonly MapMarker[]): void {
    const cardinals: [string, number][] = [['N', 0], ['E', -Math.PI / 2], ['S', Math.PI], ['W', Math.PI / 2]];
    for (const [label, angle] of cardinals) {
      const el = document.createElement('span');
      el.className = 'cardinal';
      el.textContent = label;
      this.compass.append(el);
      this.compassItems.push({ id: label, el, dist: null, angle, x: NaN, z: NaN });
    }
    for (const m of markers) {
      const el = document.createElement('span');
      el.className = 'venue';
      el.style.setProperty('--c', hex(m.color));
      el.title = m.name;
      const dist = document.createElement('small');
      el.append(dist);
      this.compass.append(el);
      this.compassItems.push({ id: m.id, el, dist, angle: 0, x: m.x, z: m.z });
    }
  }

  private updateCompass(px: number, pz: number, camYaw: number): void {
    const halfWidth = this.compassHalf;
    for (const it of this.compassItems) {
      let angle = it.angle;
      if (it.dist) {
        const dx = it.x - px;
        const dz = it.z - pz;
        angle = Math.atan2(-dx, -dz);
        const text = `${Math.round(Math.hypot(dx, dz))}M`;
        if (it.dist.textContent !== text) it.dist.textContent = text;
      }
      let rel = angle - camYaw;
      rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      const visible = Math.abs(rel) < Math.PI / 2;
      it.el.style.opacity = visible ? String(1 - Math.abs(rel) / (Math.PI / 2) * 0.7) : '0';
      it.el.style.transform = `translateX(${(-rel / (Math.PI / 2)) * halfWidth}px)`;
    }
  }

  private showCompass(visible: boolean): void {
    this.compassOn = visible;
    this.compass.classList.toggle('hidden', !visible);
    if (visible) this.measureCompass();
  }

  /** Places already visited turn hollow on the compass and the minimap. */
  setVisited(ids: ReadonlySet<string>, total: number): void {
    $('visited').textContent = `PLACES ${ids.size}/${total}`;
    this.map.setSeen(ids);
    for (const it of this.compassItems) it.el.classList.toggle('seen', ids.has(it.id));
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

  /** @param auto the game picks the size (shown instead of the number) */
  setPixelLabel(scale: number, auto = false): void {
    $('btn-pixel').textContent = auto ? 'PIXEL AUTO' : `PIXEL ${scale}×`;
  }

  /** Map and compass belong to the street; the player can also switch either off. */
  showMap(visible: boolean): void {
    this.mapWanted = visible;
    this.mapOn = visible && this.prefs.minimap;
    this.map.canvas.classList.toggle('hidden', !this.mapOn);
    this.showCompass(visible && this.prefs.compass);
  }

  /** Redraws the minimap and compass. Yaw convention: 0 = facing -z. */
  updateNavigation(px: number, pz: number, heading: number, camYaw: number, time: number): void {
    if (this.mapOn) this.map.draw(px, pz, heading, camYaw, time);
    if (this.compassOn) this.updateCompass(px, pz, camYaw);
  }

  setPrefs(p: { minimap: boolean; compass: boolean; fps: boolean }): void {
    this.prefs = { minimap: p.minimap, compass: p.compass };
    this.fps.classList.toggle('hidden', !p.fps);
    this.showMap(this.mapWanted);
  }
}
