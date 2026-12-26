/** The strip at the top of the screen: which way the camera looks, where the places are from here, and how far. */
import { css } from './dom';
import type { MapMarker } from './Minimap';

/** How far to either side of the view the strip reaches, in radians. */
const REACH = Math.PI / 2;
/** Room for one distance, in CSS pixels. */
const LABEL = 36;
/** Yaw convention: 0 faces -z, which is north on the map. */
const CARDINALS = [['N', 0], ['E', -Math.PI / 2], ['S', Math.PI], ['W', Math.PI / 2]] as const;

interface Place {
  readonly marker: MapMarker;
  readonly el: HTMLElement;
  readonly label: HTMLElement;
  /** Metres away, and where on the strip. */
  away: number;
  at: number;
}

/** Whether a distance has room. Where two would overlap, the nearer place keeps its number. */
export function hasRoom<T extends { readonly at: number; readonly away: number }>(place: T, places: readonly T[]): boolean {
  return !places.some(p => p !== place && p.away < place.away && Math.abs(p.at - place.at) < LABEL);
}

/** Where on the strip something is that must not get lost: what is behind you waits at the end it is nearer to. */
export const inSight = (off: number): number => Math.max(-END, Math.min(END, off));
/** Shares of half the strip. The rest fades out. */
const END = 0.8;

export class Compass {
  private readonly cardinals: { readonly el: HTMLElement; readonly angle: number }[];
  private readonly places: Place[] = [];
  /** Where the courier's work goes on. */
  private readonly goal: { readonly el: HTMLElement; readonly label: HTMLElement };
  private goalAt: { readonly x: number; readonly z: number } | null = null;
  /** Kept, so that drawing never has to ask the page for its layout. */
  private half = 0;
  private shown = false;

  constructor(private readonly el: HTMLElement) {
    this.cardinals = CARDINALS.map(([name, angle]) => ({ el: this.add('cardinal', name), angle }));
    const label = document.createElement('small');
    this.goal = { el: this.add('goal'), label };
    this.goal.el.append(label);
    this.setGoal(null);
    window.addEventListener('resize', () => this.measure());
  }

  setPlaces(markers: readonly MapMarker[]): void {
    for (const marker of markers) {
      const el = this.add('venue');
      el.style.setProperty('--c', css(marker.color));
      el.title = marker.name;
      const label = document.createElement('small');
      el.append(label);
      this.places.push({ marker, el, label, away: 0, at: 0 });
    }
  }

  /** Places that have been visited turn hollow. */
  setSeen(visited: ReadonlySet<string>): void {
    for (const p of this.places) p.el.classList.toggle('seen', visited.has(p.marker.id));
  }

  setGoal(at: { readonly x: number; readonly z: number } | null): void {
    this.goalAt = at;
    this.goal.el.hidden = !at;
  }

  show(on: boolean): void {
    this.shown = on;
    this.el.classList.toggle('hidden', !on);
    if (on) this.measure();
  }

  /** @param yaw where the camera looks */
  update(x: number, z: number, yaw: number): void {
    if (!this.shown) return;
    for (const c of this.cardinals) this.put(c.el, c.angle - yaw);
    for (const p of this.places) {
      const [dx, dz] = [p.marker.x - x, p.marker.z - z];
      p.away = Math.hypot(dx, dz);
      p.at = this.put(p.el, Math.atan2(-dx, -dz) - yaw);
      const text = `${Math.round(p.away)}M`;
      if (p.label.textContent !== text) p.label.textContent = text;
    }
    // The goal keeps its number, whoever else is there.
    const all: { at: number; away: number }[] = [...this.places];
    if (this.goalAt) all.push({ at: this.aim(this.goalAt.x - x, this.goalAt.z - z, yaw), away: -1 });
    for (const p of this.places) p.label.classList.toggle('crowded', !hasRoom(p, all));
  }

  /** Puts the goal on the strip. Returns where that is. */
  private aim(dx: number, dz: number, yaw: number): number {
    const { el, label } = this.goal;
    const turn = Math.atan2(-dx, -dz) - yaw;
    const at = -inSight(Math.atan2(Math.sin(turn), Math.cos(turn)) / REACH) * this.half;
    el.style.transform = `translateX(${at}px)`;
    const text = `${Math.round(Math.hypot(dx, dz))}M`;
    if (label.textContent !== text) label.textContent = text;
    return at;
  }

  /** Moves a mark to its direction, `turn` radians left of the view. Returns where that is. */
  private put(el: HTMLElement, turn: number): number {
    const off = Math.atan2(Math.sin(turn), Math.cos(turn)) / REACH;
    const at = -off * this.half;
    el.style.opacity = Math.abs(off) < 1 ? String(1 - Math.abs(off) * 0.7) : '0';
    el.style.transform = `translateX(${at}px)`;
    return at;
  }

  private add(kind: string, text = ''): HTMLElement {
    const el = document.createElement('span');
    el.className = kind;
    el.textContent = text;
    this.el.append(el);
    return el;
  }

  private measure(): void {
    this.half = this.el.clientWidth / 2;
  }
}
