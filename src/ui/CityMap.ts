/**
 * The whole city on one map, which opens out of the radar like a lens.
 *
 * The streets and houses are painted once, when it opens (see mapPicture.ts).
 * The cars, the people and the courier are drawn on top of that in every
 * frame, because the city doesn't stop for somebody who reads a map. The names
 * lie on top of the traffic.
 */
import { CITY, NEON } from '../config';
import { walks } from '../core/Input';
import type { Picture } from '../render/picture';
import type { PedestrianSim } from '../sim/pedestrians';
import type { RoadTraffic } from '../sim/roadTraffic';
import { PAINT } from '../world/CarRenderer';
import type { CityLayout } from '../world/cityLayout';
import { fitMap, onMap, type MapView } from './cityPlan';
import { css, h } from './dom';
import { mapLabels, PIN_HOP, type Box, type MapGoal } from './mapLabels';
import { paintLabels, paintMap } from './mapPicture';
import { arrowhead, diamond, north, PIN, type Plot } from './marks';
import { DIAL } from './Minimap';
import { Popup } from './Popup';

/** Where the courier is. Yaw convention: 0 faces -z, which is north on the map. */
export interface Whereabouts {
  readonly x: number;
  readonly z: number;
  /** Where the courier looks, and where the camera does. */
  readonly heading: number;
  readonly view: number;
  /** In one of the six places; x and z are its door. */
  readonly inside: boolean;
}

/** Everybody who is out in the streets. */
export interface StreetTraffic {
  readonly traffic: RoadTraffic;
  readonly peds: PedestrianSim;
}

const INK = '#05060f';
/** Like on the radar, and like the city limit it sits on. */
const NORTH = css(NEON.magenta);
const CAR = { paint: PAINT.map(css), glass: '#0c0e24', front: '#fff6cc', back: '#ff4058' } as const;
const PIN_INK: Readonly<Record<string, string>> = { '.': INK, c: '#ffd25e', r: '#d8385c' };
/** Side of the little canvas with the courier's arrow, in map pixels. Odd, so that it has a middle. */
const YOU = 33;
/** The ring around the courier grows from one radius to the other once per second. */
const RING = { from: 7, to: 15 } as const;
/** The one under a pin is smaller. */
const PIN_RING = { from: 2, to: 11 } as const;
/** What the camera sees: half its angle, and how far that is drawn, in metres. */
const SIGHT = { half: 0.45, far: 27 } as const;
/** Cars drive on into the haze, but the map ends with the road around the city. */
const EDGE = (CITY.blocks * (CITY.blockSize + CITY.roadWidth) + CITY.roadWidth) / 2;

export class CityMap {
  private readonly plan = h('canvas', { role: 'img', 'aria-label': 'Map of the city. North is up.' });
  private readonly you = h('canvas', { class: 'you', 'aria-hidden': 'true' });
  /** The names on the map are painted, so here they are once more for screen readers. */
  private readonly names = h('ul', { class: 'sr-only', 'aria-label': 'Places' });
  private readonly tally = h('p', { class: 'tally' });
  private readonly sheet = h('div', { class: 'sheet' }, this.plan, this.names, this.you);
  private readonly dialog: HTMLDialogElement;
  private readonly popup: Popup;
  private readonly ctx = this.plan.getContext('2d')!;
  private readonly youCtx = this.you.getContext('2d')!;
  /** The painted streets and houses. */
  private readonly ground = document.createElement('canvas');
  private readonly labels = document.createElement('canvas');
  private view: MapView | null = null;
  private city: { layout: CityLayout; street: StreetTraffic } | null = null;
  private places: ReadonlySet<string> = new Set();
  private cats: ReadonlySet<string> = new Set();
  private goal: MapGoal | null = null;
  private pin: Box | null = null;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  /** @param radar what it opens out of */
  constructor(private readonly radar: HTMLElement, onToggle: (open: boolean) => void) {
    const close = h('button', { type: 'button', 'aria-label': 'Close the map', title: 'Close (N)' }, 'X');
    const header = h('header', {}, h('h2', { id: 'city-map-title' }, 'CITY MAP'), this.tally, close);
    this.dialog = h('dialog', { id: 'city-map', 'aria-labelledby': 'city-map-title' }, h('div', { class: 'panel' }, header, this.sheet));
    document.body.append(this.dialog);
    this.you.width = this.you.height = YOU;
    this.popup = new Popup(this.dialog, {
      onToggle,
      // Whoever has seen enough just walks on.
      onKey: ({ code }) => {
        if (code === 'KeyN' || walks(code)) this.popup.close();
        return walks(code);
      },
    });
    close.addEventListener('click', () => this.popup.close());
    window.addEventListener('resize', () => {
      if (this.popup.isOpen) this.fit();
    });
  }

  setCity(layout: CityLayout, street: StreetTraffic): void {
    this.city = { layout, street };
  }

  /** What has been found so far: the ids of the places, and the names of the cats. */
  setFinds(tally: string, places: ReadonlySet<string>, cats: ReadonlySet<string>): void {
    this.tally.textContent = tally;
    this.places = places;
    this.cats = cats;
  }

  /** Where the courier's work goes on. */
  setGoal(goal: MapGoal | null): void {
    this.goal = goal;
  }

  open(): void {
    if (this.popup.isOpen) return;
    this.fit();
    this.popup.open();
  }

  /** Draws whatever moves. Does nothing while the map is closed. */
  update(you: Whereabouts, time: number): void {
    const { view, ctx, city } = this;
    if (!this.popup.isOpen || !view || !city) return;
    ctx.drawImage(this.ground, 0, 0);
    // Nobody moves out there while the courier is inside.
    if (!you.inside) {
      this.drawPeople(view, city.street.peds);
      this.drawCars(view, city.street.traffic);
      this.drawSight(view, you);
    }
    /** For a mark at a place in the city. */
    const mark = (x: number, z: number, color: string): Plot => {
      const at = onMap(view, x, z);
      return (dx, dy, edge) => {
        ctx.fillStyle = edge ? INK : color;
        ctx.fillRect(Math.round(at.x) + dx, Math.round(at.y) + dy, 1, 1);
      };
    };
    const { landmarks, bounds } = city.layout;
    north(mark(0, bounds.minZ, NORTH));
    const beat = time % 1 < 0.5;
    for (const { def, door } of landmarks) {
      const seen = this.places.has(def.id);
      diamond(!seen && beat ? 3 : 2, seen, mark(door.x, door.z, css(NEON[def.color])));
    }
    ctx.drawImage(this.labels, 0, 0);
    if (this.pin) this.drawPin(this.pin, time);
    this.drawCourier(view, you, time);
  }

  /** Measures the room, paints the map to fit into it, and aims the lens at the radar. */
  private fit(): void {
    const { dialog, sheet, plan, you, city } = this;
    if (!city) return;
    const dpr = window.devicePixelRatio;
    const zoom = Number(getComputedStyle(dialog).getPropertyValue('--zoom')) || 1;
    // Laid out, but not shown: first as big as it may get, then as big as the map in it.
    dialog.classList.add('fitting', 'wide');
    const room = sheet.getBoundingClientRect();
    const view = (this.view = fitMap(room.width * dpr, room.height * dpr, 2 * zoom * dpr));
    dialog.classList.remove('wide');
    // From here on in CSS pixels.
    const pixel = view.pixel / dpr;
    plan.width = view.width;
    plan.height = view.height;
    plan.style.width = `${view.width * pixel}px`;
    plan.style.height = `${view.height * pixel}px`;
    you.style.width = you.style.height = `${YOU * pixel}px`;

    show(paintMap(city.layout, view), this.ground);
    show(paintLabels(city.layout, view, this.places, this.cats, this.goal), this.labels);
    this.pin = mapLabels(city.layout, view, this.goal).goal?.pin ?? null;
    this.names.replaceChildren(...city.layout.landmarks.map(({ def }) => h('li', {}, def.name + (this.places.has(def.id) ? ', visited' : ''))));

    const from = this.radar.getBoundingClientRect();
    const to = dialog.getBoundingClientRect();
    const [x, y] = [from.left + from.width * DIAL.middle - to.left, from.top + from.height * DIAL.middle - to.top];
    dialog.style.setProperty('--lens', `${from.width * DIAL.radius}px`);
    dialog.style.setProperty('--from', `${x}px ${y}px`);
    dialog.style.setProperty('--reach', `${Math.ceil(Math.hypot(Math.max(x, to.width - x), Math.max(y, to.height - y))) + 40}px`);
    // The lens is where the radar is before it starts to grow.
    void dialog.offsetWidth;
    dialog.classList.remove('fitting');
  }

  private drawPeople(view: MapView, peds: PedestrianSim): void {
    this.ctx.fillStyle = '#aab2ee';
    for (const w of peds.walkers) {
      if (w.mode === 'inside') continue;
      const { x, y } = onMap(view, w.x, w.z);
      this.ctx.fillRect(Math.floor(x), Math.floor(y), 1, 1);
    }
  }

  private drawCars(view: MapView, traffic: RoadTraffic): void {
    const { ctx } = this;
    const k = view.unit / CITY.sidewalk;
    const wide = Math.round(2 * k);
    for (const car of traffic.cars) {
      const { x, z, yaw } = traffic.pose(car);
      if (Math.max(Math.abs(x), Math.abs(z)) > EDGE) continue;
      const at = onMap(view, x, z);
      const long = Math.round(car.len * k);
      // Which way it drives: right and down on the map.
      const [dx, dy] = [-Math.round(Math.sin(yaw)), -Math.round(Math.cos(yaw))];
      const left = Math.round(at.x - (dx ? long : wide) / 2);
      const top = Math.round(at.y - (dy ? long : wide) / 2);
      /** Paints across the car, from `from` pixels behind its nose. */
      const slice = (from: number, size: number, color: string): void => {
        const a = dx + dy > 0 ? long - from - size : from;
        ctx.fillStyle = color;
        if (dx) ctx.fillRect(left + a, top, size, wide);
        else ctx.fillRect(left, top + a, wide, size);
      };
      slice(-3, 3, 'rgba(255, 240, 190, 0.22)');
      slice(0, long, CAR.paint[car.paint % CAR.paint.length]!);
      slice(0, 1, CAR.front);
      slice(2, 1, CAR.glass);
      slice(long - 1, 1, CAR.back);
    }
  }

  /** The part of the street the camera looks at. */
  private drawSight(view: MapView, { x, z, view: yaw }: Whereabouts): void {
    const { ctx } = this;
    const at = onMap(view, x, z);
    const far = (SIGHT.far * view.unit) / CITY.sidewalk;
    // On a canvas, angles turn clockwise from the right.
    const middle = -yaw - Math.PI / 2;
    ctx.fillStyle = 'rgba(228, 230, 245, 0.16)';
    ctx.beginPath();
    ctx.moveTo(at.x, at.y);
    ctx.arc(at.x, at.y, far, middle - SIGHT.half, middle + SIGHT.half);
    ctx.fill();
  }

  /** A ring that grows and fades, once per second. */
  private drawRing(ctx: CanvasRenderingContext2D, x: number, y: number, { from, to }: { from: number; to: number }, rgb: string, time: number): void {
    const grown = this.calm.matches ? 0.4 : time % 1;
    const radius = Math.round(from + (to - from) * grown);
    ctx.fillStyle = `rgba(${rgb}, ${(1 - grown).toFixed(1)})`;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.abs(Math.hypot(dx, dy) - radius) < 0.5) ctx.fillRect(x + dx, y + dy, 1, 1);
      }
    }
  }

  /** Hops on its spot. */
  private drawPin({ x, y, w, h }: Box, time: number): void {
    const { ctx } = this;
    this.drawRing(ctx, x + (w - 1) / 2, y + h - 1, PIN_RING, '255, 214, 94', time);
    const up = this.calm.matches ? 0 : Math.round(PIN_HOP * Math.abs(Math.sin(time * 4)));
    PIN.forEach((row, j) => {
      [...row].forEach((c, i) => {
        const ink = PIN_INK[c];
        if (!ink) return;
        ctx.fillStyle = ink;
        ctx.fillRect(x + i, y + j - up, 1, 1);
      });
    });
  }

  /** The arrow and the ring around it, on a canvas of their own, so that the ring may reach over the edge of the map. */
  private drawCourier(view: MapView, { x, z, heading, inside }: Whereabouts, time: number): void {
    const { you, youCtx: ctx } = this;
    const at = onMap(view, x, z);
    const half = (YOU - 1) / 2;
    you.style.left = `${((Math.round(at.x) - half) / view.width) * 100}%`;
    you.style.top = `${((Math.round(at.y) - half) / view.height) * 100}%`;
    ctx.clearRect(0, 0, YOU, YOU);

    this.drawRing(ctx, half, half, RING, '255, 255, 255', time);
    const plot = (dx: number, dy: number, edge: boolean): void => {
      ctx.fillStyle = edge ? INK : '#fff';
      ctx.fillRect(half + dx, half + dy, 1, 1);
    };
    // Which way somebody looks inside a house says nothing about the city.
    if (inside) diamond(3, false, plot);
    else arrowhead(-heading, plot);
  }
}

/** Copies a picture onto a canvas of its size. */
function show(picture: Picture, canvas: HTMLCanvasElement): void {
  const { width, height } = picture;
  canvas.width = width;
  canvas.height = height;
  const image = new ImageData(width, height);
  const texels = new Uint32Array(image.data.buffer);
  // Pictures begin at the bottom, and their alpha has another meaning, except that 0 is a hole.
  for (let y = 0; y < height; y++) {
    const row = (height - 1 - y) * width;
    for (let x = 0; x < width; x++) {
      const texel = picture.texels[row + x]!;
      if (texel) texels[y * width + x] = texel | 0xff000000;
    }
  }
  canvas.getContext('2d')!.putImageData(image, 0, 0);
}
