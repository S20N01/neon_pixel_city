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

  setPixelLabel(scale: number): void {
    $('btn-pixel').textContent = `PIXEL ${scale}×`;
  }

  showMap(visible: boolean): void {
    this.map.classList.toggle('hidden', !visible);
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
