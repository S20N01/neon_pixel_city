/** DOM HUD: clock, location, prompt, toasts, compass, the radar's place in it, and the big map behind the radar. */
import type { PixelSize } from '../core/settings';
import type { Goal } from '../game/Errands';
import type { Found } from '../game/Found';
import type { CityLayout } from '../world/cityLayout';
import { CityMap, type StreetTraffic, type Whereabouts } from './CityMap';
import { Compass } from './Compass';
import { css, h } from './dom';
import { Minimap, type MapMarker } from './Minimap';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

export class Hud {
  private readonly clock = $('clock');
  private readonly location = $('location');
  private readonly prompt = $('prompt');
  private readonly toastEl = $('toast');
  private readonly fps = $('fps');
  private readonly errand = $('errand');
  /** The radar is a button: it opens the big map. */
  private readonly radar = $('minimap');
  private readonly map = new Minimap(this.radar.querySelector('canvas')!);
  private readonly cityMap: CityMap;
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
  private goal: Goal | null = null;
  private parcels = '';

  /** @param onMap called whenever the big map opens or closes */
  constructor(onMap: (open: boolean) => void) {
    this.cityMap = new CityMap(this.radar, onMap);
  }

  /** Sets up the maps and the compass for the city. Call once. */
  buildNavigation(layout: CityLayout, markers: readonly MapMarker[], street: StreetTraffic): void {
    this.map.setCity(layout, markers);
    this.cityMap.setCity(layout, street);
    this.compass.setPlaces(markers);
  }

  /** What has been found and delivered so far. Places already visited turn hollow on the compass and on both maps. */
  setFinds(places: Found<string>, cats: Found<string>, parcels: Found<string>): void {
    const tally = `PLACES ${places.tally} · CATS ${cats.tally}`;
    $('finds').textContent = tally;
    this.parcels = parcels.tally;
    this.writeErrand();
    this.map.setSeen(places.all);
    this.cityMap.setFinds(`${tally} · PARCELS ${parcels.tally}`, places.all, cats.all);
    this.compass.setSeen(places.all);
  }

  /** Where the courier has to go now, or null for nowhere. */
  setGoal(goal: Goal | null): void {
    this.goal = goal;
    this.writeErrand();
    this.map.setGoal(goal);
    this.compass.setGoal(goal);
    // The places have their names on the map already.
    this.cityMap.setGoal(goal && { x: goal.x, z: goal.z, name: goal.carrying ? goal.name : null });
  }

  private writeErrand(): void {
    const { goal } = this;
    this.errand.textContent = this.parcels + (goal ? ` · ${goal.carrying ? 'TO' : 'AT'} ${goal.name}` : '');
  }

  /** The whole city, over the game. */
  openMap(): void {
    this.cityMap.open();
  }

  /** Big cinematic venue title. */
  titleCard(name: string, subtitle: string, color: number, badge?: string): void {
    this.title.style.setProperty('--c', css(color));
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
    const hour = Math.floor(hours) % 24;
    const minute = Math.floor((hours % 1) * 60);
    const text = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    if (text !== this.lastClock) this.clock.textContent = this.lastClock = text;
  }

  setPrompt(text: string | null): void {
    const t = text ?? '';
    if (t === this.lastPrompt) return;
    this.lastPrompt = t;
    this.prompt.innerHTML = t ? `<kbd>E</kbd> ${t}` : '';
    this.prompt.classList.toggle('visible', !!t);
  }

  /** Whether the prompt is at this spot on the screen. */
  promptAt(x: number, y: number): boolean {
    if (!this.lastPrompt) return false;
    const { left, right, top, bottom } = this.prompt.getBoundingClientRect();
    return x >= left && x <= right && y >= top && y <= bottom;
  }

  toast(text: string, seconds = 3.2): void {
    // Every phrase is a box of its own, so that lines break between them.
    this.toastEl.replaceChildren(...text.split(' · ').flatMap(phrase => [h('span', {}, phrase), ' ']));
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

  /** Radar and compass belong to the street; the player can also switch either off. */
  showMap(visible: boolean): void {
    this.mapWanted = visible;
    this.mapOn = visible && this.prefs.minimap;
    this.radar.classList.toggle('hidden', !this.mapOn);
    this.compass.show(visible && this.prefs.compass);
  }

  /** Redraws the maps and the compass, as far as they can be seen. */
  updateNavigation(you: Whereabouts, time: number): void {
    if (this.mapOn) this.map.draw(you.x, you.z, you.heading, you.view, time);
    this.compass.update(you.x, you.z, you.view);
    this.cityMap.update(you, time);
  }

  setPrefs(p: { minimap: boolean; compass: boolean; fps: boolean }): void {
    this.prefs = { minimap: p.minimap, compass: p.compass };
    this.fps.classList.toggle('hidden', !p.fps);
    this.showMap(this.mapWanted);
  }
}
