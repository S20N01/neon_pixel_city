/**
 * Paints the big map: the whole city from straight above, at night. Every
 * house wears its real wall colour, and the light on the pavement comes from
 * the shops that are really there. Pure module.
 */
import { CITY, NEON, type LandmarkId } from '../config';
import { darker, lighter, mixHex, Picture, textWidth, type Swatch } from '../render/picture';
import { CRAB, INK } from '../render/stamps';
import { GATE_POST, type CityLayout, type LandmarkPlacement, type Tower } from '../world/cityLayout';
import { facadeHash } from '../world/facade';
import { wallColor } from '../world/facadeLayout';
import { shopWidth } from '../world/shopLayout';
import { shopDef } from '../world/shops/catalogue';
import { STRAYS } from '../world/strays';
import { inYard, SIZE, YARD, YARDS, type Thing, type ThingKind, type YardPlan } from '../world/yards/layout';
import type { MapView } from './cityPlan';
import { EDGE, LINE, mapLabels, PLATE, STREETS, type Box, type MapGoal, type StreetLabel } from './mapLabels';

const NIGHT = { void: 0x070919, road: 0x191c42, line: 0x484d90, stripe: 0x686eb2, walk: 0x2b3064, kerb: 0x444b90, alley: 0x0f1130, plaza: 0x1b4354 } as const;

/** On the roofs of the six places. `#` in its neon, `w` white. */
const ICONS: Record<LandmarkId, readonly string[]> = {
  noodle: ['..w..w..w..', '.w..w..w...', '..w..w..w..', '...........', '###########', '.#########.', '.#########.', '..#######..', '...#####...'],
  arcade: CRAB,
  hacker: ['###########', '#.........#', '#.w.......#', '#..w......#', '#.w..www..#', '#.........#', '###########', '....###....', '..#######..'],
  shop: ['.....#.....', '....###....', '...#####...', '...#####...', '..#######..', '..##www##..', '.###www###.', '.###www###.', '..#######..'],
  apartment: ['.....#.....', '....###....', '...#####...', '..#######..', '.#########.', '..#######..', '..##ww###..', '..##ww###..', '..##ww###..'],
  club: ['...########', '...########', '...#......#', '...#......#', '...#......#', '.###....###', '####...####', '####...####', '.##.....##.'],
};

/** Everything in the yards that you would recognise from above. */
const THINGS: Partial<Record<ThingKind, number>> = {
  capsules: 0xffd0f0, claw: 0xff5aa8, dance: 0xc88aff, booth: 0xffe0f0, canopy: 0xe0603a, cart: 0xd8402f, supplies: 0x8a6a4a,
  scooter: 0xf04f98, speakers: 0x6a5ab0, bikeShed: 0xa8c8e8, lockers: 0xf8d048, octopus: 0xff7a4a, springKoi: 0xffffff, sandbox: 0xe8c890,
  tree: 0xff9ad0, sunflowers: 0xf8c838, tomatoes: 0x58b860, laundry: 0xe8ecff, screens: 0x9ae8ff, sofa: 0xb8405a, racks: 0x58d08a, mast: 0xe0e4f8, generator: 0x788098,
};

/** `#` fur, `w` bib, `o` eyes. */
const CAT_FACE = ['#.....#', '##...##', '#######', '#o###o#', '#######', '.##w##.'];
/** For outlines. */
const AROUND = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;
/** What is written on the map. */
const WHITE = 0xe4e6f5;

/** Streets, houses and lights: everything that lies under the cars. */
export function paintMap(layout: CityLayout, view: MapView): Picture {
  const map = new MapPainter(layout, view);
  map.streets();
  map.shopLight();
  layout.towers.forEach((t, i) => map.house(t, layout.towers[i + 1]));
  map.yards();
  map.plaza();
  for (const l of layout.landmarks) map.venue(l);
  map.lamps();
  for (const s of mapLabels(layout, view).streets) map.street(s);
  map.gates();
  map.limit();
  return map.p;
}

/**
 * The names of the places, and the cats you have met. Holes everywhere else: this lies on top of the cars.
 *
 * @param places the ids of those you have been to
 * @param cats the names of those you have met
 * @param goal where the courier's work goes on; its pin is not painted here, because it moves
 */
export function paintLabels(layout: CityLayout, view: MapView, places: ReadonlySet<string>, cats: ReadonlySet<string>, goal: MapGoal | null = null): Picture {
  const p = new Picture(view.width, view.height);
  const labels = mapLabels(layout, view, goal);
  /** Pictures count from the bottom. */
  const bottom = (box: Box): number => view.height - box.y - box.h;
  for (const { id, lines, color, box } of labels.places) {
    p.rect(box.x, bottom(box), box.w, box.h, INK);
    // Its sign is on, now that you have been there.
    lines.forEach((line, i) => {
      const x = box.x + Math.floor((box.w - textWidth(line)) / 2);
      p.text(x, bottom(box) + PLATE + (lines.length - 1 - i) * LINE, line, places.has(id) ? lighter(color, 0.2) : WHITE);
    });
  }
  for (const [i, { name, box, face }] of labels.cats.entries()) {
    if (!cats.has(name)) continue;
    const { fur, bib, eyes } = STRAYS[i]!;
    const [x, y] = [face.x + 1, bottom(face) + 1];
    const ink: Record<string, Swatch> = { '#': [INK, 0], w: [INK, 0], o: [INK, 0] };
    for (const [dx, dy] of AROUND) p.sprite(x + dx, y + dy, CAT_FACE, ink);
    p.sprite(x, y, CAT_FACE, { '#': [fur, 0], w: [bib, 0], o: [eyes, 0] });
    const [left, low] = [box.x + EDGE, bottom(box) + EDGE];
    for (const [dx, dy] of AROUND) p.text(left + dx, low + dy, name, INK);
    p.text(left, low, name, WHITE);
  }
  if (labels.goal?.box) {
    const { name, box } = labels.goal;
    p.rect(box.x, bottom(box), box.w, box.h, INK);
    p.text(box.x + PLATE, bottom(box) + PLATE, name!, lighter(NEON.yellow, 0.25));
  }
  return p;
}

class MapPainter {
  readonly p: Picture;
  /** Map pixels per metre. */
  private readonly k: number;

  constructor(private readonly layout: CityLayout, private readonly view: MapView) {
    this.p = new Picture(view.width, view.height);
    this.k = view.unit / CITY.sidewalk;
  }

  // Pictures count from the bottom, and south is +z: north ends up at the top.
  private x(x: number): number {
    return Math.round(this.view.width / 2 + x * this.k);
  }

  private y(z: number): number {
    return Math.round(this.view.height / 2 - z * this.k);
  }

  /** Left, bottom, width and height of a part of the city. */
  private box(minX: number, minZ: number, maxX: number, maxZ: number): [x: number, y: number, w: number, h: number] {
    const [x, y] = [this.x(minX), this.y(maxZ)];
    return [x, y, Math.max(1, this.x(maxX) - x), Math.max(1, this.y(minZ) - y)];
  }

  private around(x: number, z: number, w: number, d: number): [x: number, y: number, w: number, h: number] {
    return this.box(x - w / 2, z - d / 2, x + w / 2, z + d / 2);
  }

  streets(): void {
    const { p, layout: { origin, pitch, intersections }, view: { width, height, unit } } = this;
    const { blocks, backdropRings: rings, roadWidth, blockSize, sidewalk } = CITY;
    p.rect(0, 0, width, height, NIGHT.void);
    const far = -origin + rings * pitch + roadWidth / 2;
    p.rect(...this.box(-far, -far, far, far), NIGHT.road);

    // Dashes down the middle of every road: one pixel wide, or two where the middle lies between two.
    const wide = 2 - ((unit * 3) % 2);
    for (let i = -rings; i <= blocks + rings; i++) {
      const line = (origin + i * pitch) * this.k;
      for (let s = -Math.round(far * this.k); s < far * this.k; s += unit * 2) {
        p.rect(width / 2 + line - wide / 2, height / 2 + s, wide, unit, NIGHT.line);
        p.rect(width / 2 + s, height / 2 + line - wide / 2, unit, wide, NIGHT.line);
      }
    }
    const half = roadWidth / 2;
    for (const { x, z } of intersections) {
      p.rect(...this.box(x - half - sidewalk, z - half, x + half + sidewalk, z + half), NIGHT.road);
      p.rect(...this.box(x - half, z - half - sidewalk, x + half, z + half + sidewalk), NIGHT.road);
      const [left, bottom] = [this.x(x - half), this.y(z + half)];
      const long = unit * 3;
      for (let s = 1; s < long - 1; s += 2) {
        for (const far of [-unit, long]) {
          p.rect(left + s, bottom + far, 1, unit - 1, NIGHT.stripe);
          p.rect(left + far, bottom + s, unit - 1, 1, NIGHT.stripe);
        }
      }
    }
    for (let j = -rings; j < blocks + rings; j++) {
      for (let i = -rings; i < blocks + rings; i++) {
        const [x, z] = [origin + i * pitch + half, origin + j * pitch + half];
        const [left, bottom, w, h] = this.box(x, z, x + blockSize, z + blockSize);
        p.rect(left, bottom, w, h, NIGHT.walk);
        p.rect(left, bottom + h - 1, w, 1, NIGHT.kerb);
        p.rect(left, bottom, 1, h, NIGHT.kerb);
        p.rect(left + unit, bottom + unit, w - unit * 2, h - unit * 2, NIGHT.alley);
      }
    }
  }

  /** What falls out of the shops onto the pavement. */
  shopLight(): void {
    for (const s of this.layout.shops) {
      const { light } = shopDef(s.id);
      if (!light) continue;
      const [nx, nz] = [Math.round(Math.sin(s.rotY)), Math.round(Math.cos(s.rotY))];
      const w = shopWidth(s.id);
      for (const [out, k] of [[0.5, 0.62], [1.5, 0.3]] as const) {
        const [x, y, pw, ph] = this.around(s.x + nx * out * 1.1, s.z + nz * out * 1.1, nx ? 1.1 : w, nz ? 1.1 : w);
        this.p.tone(x, y, pw, ph, light[0], k * light[1]);
      }
    }
  }

  /** @param next in the list: the narrower part on top of this one, if there is one */
  house(t: Tower, next?: Tower): void {
    const { p, layout, k } = this;
    const [x, y, w, h] = this.around(t.x, t.z, t.w, t.d);
    const hidden = x >= p.width || y >= p.height || x + w <= 0 || y + h <= 0;
    if (hidden || t.y0 > 0 || layout.landmarks.some(l => l.x === t.x && l.z === t.z)) return;
    const wall = srgb(wallColor(t));
    const front = this.walls(t, x, y, w, h);
    this.roof(t, x, y + front, w, h - front, mixHex(wall, 0x14163c, 0.5));
    if (!next?.y0) return this.gear(t, x + 1, y + front + 1, w - 2, h - front - 2);
    // It stands in the middle of the roof, and throws a shadow on it.
    const [tw, th] = [Math.round(next.w * k), Math.round(next.d * k * 0.9)];
    const [tx, ty] = [x + Math.floor((w - tw) / 2), y + front + Math.floor((h - front - th) / 2)];
    p.tone(tx + 1, ty - 1, tw, th, 0x05060f, 0.6);
    const up = this.walls(next, tx, ty, tw, th);
    this.roof(next, tx, ty + up, tw, th - up, mixHex(wall, 0x23265a, 0.35));
  }

  /** The south wall with its windows, as tall as the house is. Returns how many rows it takes. */
  private walls(t: Tower, x: number, y: number, w: number, h: number): number {
    const { p } = this;
    const rows = Math.max(3, Math.min(Math.round(h * 0.45), Math.round((2 + t.h / 9) * (this.view.unit / 4))));
    p.rect(x, y, w, rows, mixHex(srgb(wallColor(t)), 0x0a0b26, 0.62));
    for (let r = 1; r < rows; r += 2) {
      for (let c = 1; c < w - 1; c += 2) {
        const pick = facadeHash(t.seed, 2, c, r, 40);
        const lit = pick < 0.3 ? 0xffd48a : pick < 0.42 ? 0x9adcf8 : pick < 0.5 ? 0xf08ac8 : 0x1c1f4e;
        p.px(x + c, y + r, lit);
      }
    }
    return rows;
  }

  private roof(t: Tower, x: number, y: number, w: number, h: number, color: number): void {
    const { p } = this;
    p.rect(x, y, w, h, color);
    const edge = t.neonEdges ? mixHex(NEON[t.tint], color, 0.25) : lighter(color, 0.24);
    p.rect(x, y + h - 1, w, 1, edge);
    p.rect(x, y, 1, h, edge);
    p.rect(x + w - 1, y, 1, h, t.neonEdges ? edge : lighter(color, 0.1));
    p.rect(x, y, w, 1, t.neonEdges ? edge : lighter(color, 0.12));
  }

  /** Tanks, air conditioning and hatches. */
  private gear(t: Tower, x: number, y: number, w: number, h: number): void {
    const { p } = this;
    if (w < 6 || h < 5) return;
    const roll = (n: number): number => facadeHash(t.seed, 3, n, 0, 41);
    for (let n = 0; n < 3; n++) {
      if (roll(n) < 0.35) continue;
      const [gx, gy] = [x + 1 + Math.floor(roll(n + 10) * (w - 4)), y + 1 + Math.floor(roll(n + 20) * (h - 4))];
      const color = [0x5a6288, 0x7a5a50, 0x48708a][n]!;
      p.rect(gx + 1, gy - 1, 3 - (n % 2), 2, 0x0a0b20);
      p.rect(gx, gy, 3 - (n % 2), 2, color);
      p.rect(gx, gy + 1, 3 - (n % 2), 1, lighter(color, 0.3));
    }
  }

  yards(): void {
    const { p } = this;
    for (const yard of this.layout.yards) {
      const { things, glows }: YardPlan = YARDS[yard.id];
      const across = Math.abs(Math.sin(yard.rotY)) > 0.5;
      const lay = (x: number, z: number, w: number, d: number): [number, number, number, number] => {
        const c = inYard(yard, x, z);
        return this.around(c.x, c.z, across ? d : w, across ? w : d);
      };
      p.rect(...lay(0, YARD.deep / 2, YARD.long, YARD.deep), NIGHT.walk);
      for (const g of glows) {
        const [x, y, w, h] = lay(g.x, Math.min(g.z, YARD.deep / 2 + 0.4), g.w, Math.min(g.d, YARD.deep));
        p.tone(x, y, w, h, g.color, g.strength * 0.55);
      }
      for (const { kind, x, z, turn = 0, color } of things as readonly Thing[]) {
        const paint = color ?? THINGS[kind];
        if (paint === undefined) continue;
        const { w, d } = SIZE[kind];
        const [tw, td] = Math.abs(Math.sin(turn)) > 0.7 ? [d, w] : [w, d];
        const [bx, by, bw, bh] = lay(x, z, tw, td);
        p.rect(bx, by, bw, bh, darker(paint, 0.18));
        p.rect(bx, by + bh - 1, bw, 1, lighter(paint, 0.25));
      }
    }
  }

  plaza(): void {
    const { p, layout, view: { unit }, k } = this;
    const block = layout.blocks.find(b => b.plaza);
    if (!block) return;
    const [x, y, w, h] = this.box(block.minX, block.minZ, block.maxX, block.maxZ);
    const { x: cx, z: cz, radius } = layout.plaza;
    // Paving in rings around the pond.
    for (let j = unit; j < h - unit; j++) {
      for (let i = unit; i < w - unit; i++) {
        const r = Math.hypot(i + 0.5 - w / 2, j + 0.5 - h / 2) / k;
        p.px(x + i, y + j, Math.floor(r / 2.4) % 2 ? NIGHT.plaza : lighter(NIGHT.plaza, 0.09));
      }
    }
    const [mx, my] = [this.x(cx) - 0.5, this.y(cz) - 0.5];
    p.disc(mx, my, (radius + 1.1) * k, 0x5a64a4);
    p.disc(mx, my, (radius + 0.4) * k, 0x8ff8f0);
    p.disc(mx, my, (radius - 0.1) * k, 0x1f8a9c);
    p.rect(mx - 1.5, my + 0.5, 3, 1, 0xff9a5c);
    p.px(mx + 1.5, my - 1.5, 0xffffff);
    p.px(mx + 0.5, my - 1.5, 0xff9a5c);
    for (const b of layout.props) if (b.kind === 'bench') p.rect(this.x(b.x) - 1, this.y(b.z) - 1, 2, 2, 0xc89868);
    for (const v of layout.vending) if (Math.max(Math.abs(v.x - cx), Math.abs(v.z - cz)) < CITY.blockSize / 2) p.rect(this.x(v.x) - 1, this.y(v.z), 3, 1, lighter(NEON[v.tint], 0.4));
  }

  venue({ def, x, z, w, d, front }: LandmarkPlacement): void {
    const { p } = this;
    const neon = NEON[def.color];
    const [bx, by, bw, bh] = this.around(x, z, w, d);
    // Its light lies on everything around it.
    for (const [out, k] of [[3, 0.12], [2, 0.18], [1, 0.3]] as const) {
      p.tone(bx - out, by - out, bw + out * 2, bh + out * 2, neon, k);
    }
    p.rect(bx, by, bw, bh, mixHex(neon, 0x090a22, 0.76));
    p.box(bx, by, bw, bh, neon);
    p.box(bx + 1, by + 1, bw - 2, bh - 2, mixHex(neon, 0x090a22, 0.5));
    // The sign over the entrance.
    const sign = lighter(neon, 0.55);
    if (front.z) p.rect(bx + 2, front.z > 0 ? by - 1 : by + bh, bw - 4, 1, sign);
    else p.rect(front.x > 0 ? bx + bw : bx - 1, by + 2, 1, bh - 4, sign);
    const icon = ICONS[def.id];
    const colors: Record<string, Swatch> = { '#': [neon, 0], w: [0xffffff, 0] };
    p.sprite(bx + Math.floor((bw - icon[0]!.length) / 2), by + Math.floor((bh - icon.length) / 2), icon, colors);
  }

  lamps(): void {
    for (const l of this.layout.lamps) {
      const [x, y] = [Math.floor(this.view.width / 2 + l.x * this.k), Math.ceil(this.view.height / 2 - l.z * this.k) - 1];
      this.p.tone(x - 1, y, 3, 1, 0xffc878, 0.28);
      this.p.tone(x, y - 1, 1, 3, 0xffc878, 0.28);
      this.p.px(x, y, 0xffecc0);
    }
  }

  gates(): void {
    const { p } = this;
    for (const { id, x, z, rotY } of this.layout.gates) {
      const { color } = STREETS[id];
      const [bx, by, bw, bh] = rotY ? this.around(x, z, 1.4, GATE_POST * 2) : this.around(x, z, GATE_POST * 2, 1.4);
      p.tone(bx - 1, by - 1, bw + 2, bh + 2, color, 0.3);
      p.rect(bx, by, bw, bh, color);
      if (rotY) p.rect(bx, by + 1, 1, bh - 2, lighter(color, 0.6));
      else p.rect(bx + 1, by + bh - 1, bw - 2, 1, lighter(color, 0.6));
    }
  }

  /** Writes a street's name on the road. */
  street({ name, color, up, box }: StreetLabel): void {
    const { p } = this;
    const bottom = p.height - box.y - box.h;
    p.rect(box.x, bottom, box.w, box.h, NIGHT.road);
    const w = textWidth(name);
    const text = new Picture(w, 5);
    text.text(0, 0, name, mixHex(color, NIGHT.road, 0.12));
    for (let j = 0; j < 5; j++) {
      for (let i = 0; i < w; i++) {
        if (!text.has(i, j)) continue;
        const [x, y] = up ? [4 - j, EDGE + i] : [EDGE + i, j];
        p.texels[(bottom + y) * p.width + box.x + x] = text.texels[j * w + i]!;
      }
    }
  }

  /** Dark beyond the city limit, darker with every metre, and the fence in between. */
  limit(): void {
    const { p, layout: { bounds }, view: { width, height } } = this;
    const [x, y, w, h] = this.box(bounds.minX, bounds.minZ, bounds.maxX, bounds.maxZ);
    const order = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let j = 0; j < height; j++) {
      for (let i = 0; i < width; i++) {
        const out = Math.max(x - i, i - x - w + 1, y - j, j - y - h + 1);
        if (out <= 0) continue;
        const steps = 0.52 * 8 + (out / this.k / 46) * 4 + (order[(i % 4) + (j % 4) * 4]! + 0.5) / 16;
        p.tone(i, j, 1, 1, NIGHT.void, Math.min(1, Math.floor(steps) / 8));
      }
    }
    const fence = mixHex(NEON.magenta, NIGHT.road, 0.25);
    for (let s = 0; s < w; s += 5) for (const j of [y, y + h - 1]) p.rect(x + s, j, Math.min(3, w - s), 1, fence);
    for (let s = 0; s < h; s += 5) for (const i of [x, x + w - 1]) p.rect(i, y + s, 1, Math.min(3, h - s), fence);
  }
}

/** A linear colour as 0xRRGGBB. */
function srgb([r, g, b]: readonly [number, number, number]): number {
  const byte = (c: number): number => Math.round(Math.min(1, c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055) * 255);
  return (byte(r) << 16) | (byte(g) << 8) | byte(b);
}
