/** DOM HUD: clock, location, prompt, toasts, compass and minimap. */
import { NEON } from '../config';
import type { CityLayout } from '../world/cityLayout';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

export interface MapMarker {
  x: number;
  z: number;
  color: number;
  name: string;
}

export class Hud {
  private readonly clock = $('clock');
  private readonly location = $('location');
  private readonly prompt = $('prompt');
  private readonly toastEl = $('toast');
  private readonly fps = $('fps');
  private readonly map = $<HTMLCanvasElement>('minimap');
  private readonly mapCtx = this.map.getContext('2d')!;
  private base: HTMLCanvasElement | null = null;
  private toastTimer = 0;
  private lastPrompt = '';
  private lastClock = '';
  private scale = 1;
  private half = 0;
  private readonly compass = $('compass');
  private readonly compassItems: { el: HTMLElement; dist: HTMLElement | null; angle: number; x: number; z: number }[] = [];
  private readonly title = $('titlecard');
  private titleTimer = 0;
  /** Cached so the per-frame update never forces a layout read. */
  private compassHalf = 0;
  private compassOn = false;
  /** Player preferences (Options → screen) and whether the current level has a map at all. */
  private prefs = { minimap: true, compass: true };
  private mapWanted = false;

  constructor() {
    window.addEventListener('resize', () => this.measureCompass());
  }

  private measureCompass(): void {
    this.compassHalf = this.compass.clientWidth / 2;
  }

  /** Builds compass ticks (cardinals) and one marker per venue. Call once. */
  buildCompass(markers: Iterable<MapMarker>): void {
    const cardinals: [string, number][] = [['N', 0], ['E', -Math.PI / 2], ['S', Math.PI], ['W', Math.PI / 2]];
    for (const [label, angle] of cardinals) {
      const el = document.createElement('span');
      el.className = 'cardinal';
      el.textContent = label;
      this.compass.append(el);
      this.compassItems.push({ el, dist: null, angle, x: NaN, z: NaN });
    }
    for (const m of markers) {
      const el = document.createElement('span');
      el.className = 'venue';
      el.style.setProperty('--c', hex(m.color));
      el.title = m.name;
      const dist = document.createElement('small');
      el.append(dist);
      this.compass.append(el);
      this.compassItems.push({ el, dist, angle: 0, x: m.x, z: m.z });
    }
  }

  /** Positions compass items for the camera heading (yaw convention: 0 = facing -z). */
  updateCompass(px: number, pz: number, camYaw: number): void {
    if (!this.compassOn) return;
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

  setVisited(count: number, total: number): void {
    $('visited').textContent = `PLACES ${count}/${total}`;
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
    this.map.classList.toggle('hidden', !(visible && this.prefs.minimap));
    this.showCompass(visible && this.prefs.compass);
  }

  setPrefs(p: { minimap: boolean; compass: boolean; fps: boolean }): void {
    this.prefs = { minimap: p.minimap, compass: p.compass };
    this.fps.classList.toggle('hidden', !p.fps);
    this.showMap(this.mapWanted);
  }

  /** Pre-renders the static street grid once. */
  buildMap(layout: CityLayout): void {
    const size = this.map.width;
    this.half = layout.extent / 2;
    this.scale = size / layout.extent;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#0e1024';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#23264a';
    for (const b of layout.blocks) {
      ctx.fillRect(this.mx(b.minX), this.my(b.minZ), (b.maxX - b.minX) * this.scale, (b.maxZ - b.minZ) * this.scale);
    }
    ctx.fillStyle = '#2e3260';
    for (const t of layout.towers) {
      if (t.backdrop || t.y0 > 0) continue;
      ctx.fillRect(this.mx(t.x - t.w / 2), this.my(t.z - t.d / 2), t.w * this.scale, t.d * this.scale);
    }
    ctx.fillStyle = hex(NEON.cyan);
    ctx.fillRect(this.mx(layout.plaza.x) - 2, this.my(layout.plaza.z) - 2, 4, 4);
    this.base = c;
  }

  drawMap(px: number, pz: number, heading: number, camYaw: number, markers: Iterable<MapMarker>, time: number): void {
    if (!this.base || this.map.classList.contains('hidden')) return;
    const ctx = this.mapCtx;
    ctx.drawImage(this.base, 0, 0);
    const pulse = 3 + Math.sin(time * 4) * 1;
    for (const m of markers) {
      ctx.fillStyle = hex(m.color);
      ctx.beginPath();
      ctx.arc(this.mx(m.x), this.my(m.z), pulse, 0, Math.PI * 2);
      ctx.fill();
    }
    // View cone.
    const x = this.mx(px);
    const y = this.my(pz);
    ctx.fillStyle = 'rgba(66,232,224,0.18)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    const fwd = Math.atan2(-Math.cos(camYaw), -Math.sin(camYaw));
    ctx.arc(x, y, 26, fwd - 0.55, fwd + 0.55);
    ctx.fill();
    // Player arrow.
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-heading);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(3.5, 4);
    ctx.lineTo(-3.5, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private mx(x: number): number {
    return (x + this.half) * this.scale;
  }

  private my(z: number): number {
    return (z + this.half) * this.scale;
  }
}
