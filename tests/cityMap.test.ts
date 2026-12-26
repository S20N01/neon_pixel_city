import { describe, expect, it } from 'vitest';
import { CITY, NEON } from '../src/config';
import type { Picture } from '../src/render/picture';
import { fitMap, onMap, type MapView } from '../src/ui/cityPlan';
import { mapLabels, type Box } from '../src/ui/mapLabels';
import { paintLabels, paintMap } from '../src/ui/mapPicture';
import { generateCity, GATE_POST, type CityLayout } from '../src/world/cityLayout';
import { findAddresses } from '../src/world/parcels';
import { shopDef } from '../src/world/shops/catalogue';
import { STRAYS } from '../src/world/strays';

const layout = generateCity();
const NOBODY: ReadonlySet<string> = new Set();
/** The streets you can walk in, and the road around them. */
const across = layout.extent + CITY.roadWidth;

/** Room for the map in screen pixels, and how wide a pixel of the radar is there. */
const WINDOWS = {
  '720p': [684, 640, 2],
  'small laptop': [614, 574, 2],
  '1080p': [1030, 980, 3],
  '1440p': [1300, 1238, 4],
  'phone, 3 pixels per point': [1020, 1900, 4],
  'phone, 2 pixels per point': [710, 1180, 3],
  'phone on its side': [1700, 1032, 4],
  tablet: [1900, 1380, 4],
  'half a window': [430, 700, 2],
  tiny: [300, 280, 1],
} as const;

describe.each(Object.entries(WINDOWS))('the map on a %s', (_, [width, height, pixel]) => {
  const view = fitMap(width, height, pixel);
  const scale = (view.unit * view.pixel) / CITY.sidewalk;

  it('fits, in whole pixels', () => {
    for (const n of [view.unit, view.pixel, view.width, view.height]) expect(Number.isInteger(n)).toBe(true);
    expect(view.width * view.pixel).toBeLessThanOrEqual(width);
    expect(view.height * view.pixel).toBeLessThanOrEqual(height);
  });

  it('shows the whole city, as big as it gets', () => {
    expect(across * scale).toBeLessThanOrEqual(Math.min(view.width, view.height) * view.pixel);
    expect(across * scale).toBeGreaterThan(Math.min(width, height) * 0.74);
  });

  it('puts every kerb on a pixel', () => {
    for (const { minX, minZ, maxX, maxZ } of layout.blocks) {
      for (const { x, y } of [onMap(view, minX, minZ), onMap(view, maxX, maxZ)]) expect([x % 1, y % 1]).toEqual([0, 0]);
    }
  });
});

describe('the size of its pixels', () => {
  it('is the one of the radar where two sizes fill the room equally well', () => {
    expect([3, 4].map(pixel => fitMap(1000, 1000, pixel).pixel)).toEqual([3, 4]);
  });
});

describe.each([3, 4, 5])('the labels, at %i pixels per pavement', unit => {
  const view: MapView = { unit, pixel: 1, width: unit * 90, height: unit * 90 };
  const { streets, places, cats } = mapLabels(layout, view);
  const around = (x: number, z: number, w: number, d: number): Box => {
    const [a, b] = [onMap(view, x - w / 2, z - d / 2), onMap(view, x + w / 2, z + d / 2)];
    return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
  };
  const touch = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const all = [
    ...streets.map(s => ({ what: s.name, box: s.box })),
    ...places.map(p => ({ what: p.name, box: p.box })),
    ...cats.flatMap(c => [{ what: c.name, box: c.box }, { what: `the face of ${c.name}`, box: c.face }]),
  ];

  it('are all there', () => {
    expect(streets).toHaveLength(4);
    expect(places.map(p => p.name)).toEqual(layout.landmarks.map(l => l.def.name));
    expect(cats.map(c => c.name)).toEqual(STRAYS.map(c => c.name));
  });

  it('never cover each other, nor the face of a cat', () => {
    for (const a of all) for (const b of all) if (a !== b) expect(touch(a.box, b.box), `${a.what} and ${b.what}`).toBe(false);
  });

  it('never cover a place or its door', () => {
    for (const { what, box } of all.filter(l => !l.what.startsWith('the face'))) {
      for (const { def, x, z, w, d, door } of layout.landmarks) {
        expect(touch(box, around(x, z, w, d)), `${what} on ${def.name}`).toBe(false);
        const m = onMap(view, door.x, door.z);
        // The mark at the door is a diamond that reaches 4 pixels out.
        const out = (at: number, from: number, size: number): number => Math.max(from - at, at - (from + size - 1), 0);
        const steps = out(Math.round(m.x), box.x, box.w) + out(Math.round(m.y), box.y, box.h);
        expect(steps, `${what} at the door of ${def.name}`).toBeGreaterThan(4);
      }
    }
  });

  it('never run into a gate', () => {
    for (const { x, z, rotY } of layout.gates) {
      const gate = rotY ? around(x, z, 1.4, GATE_POST * 2) : around(x, z, GATE_POST * 2, 1.4);
      for (const { what, box } of all.filter(l => !l.what.startsWith('the face'))) expect(touch(box, gate), what).toBe(false);
    }
  });

  it('stand close to what they name', () => {
    const middle = (b: Box): [number, number] => [b.x + b.w / 2, b.y + b.h / 2];
    const gap = (a: Box, b: Box): number => Math.max(a.x - b.x - b.w, b.x - a.x - a.w, a.y - b.y - b.h, b.y - a.y - a.h);
    for (const [i, { name, box }] of places.entries()) {
      const gaps = layout.landmarks.map(({ x, z, w, d }) => gap(box, around(x, z, w, d)));
      expect(gaps[i], name).toBe(Math.min(...gaps));
      expect(gaps[i], name).toBeLessThan(5);
    }
    for (const { name, box, face } of cats) {
      expect(gap(box, face), name).toBeLessThan(4);
      const nearest = cats.reduce((a, b) => (Math.hypot(...middle(b.face).map((v, i) => v - middle(box)[i]!) as [number, number]) < Math.hypot(...middle(a.face).map((v, i) => v - middle(box)[i]!) as [number, number]) ? b : a));
      expect(nearest.name).toBe(name);
    }
  });
});

describe.each([3, 4, 5])('the way to a parcel and to its customer, at %i pixels per pavement', unit => {
  const view: MapView = { unit, pixel: 1, width: unit * 90, height: unit * 90 };
  const usual = mapLabels(layout, view);
  const touch = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const errands = findAddresses(layout);

  it('is a pin that stands on the spot', () => {
    for (const { parcelAt, customer } of errands) {
      for (const { x, z } of [parcelAt, customer]) {
        const { pin } = mapLabels(layout, view, { x, z, name: null }).goal!;
        const m = onMap(view, x, z);
        // Its tip is the middle pixel of the last row.
        expect(Math.abs(pin.x + (pin.w - 1) / 2 - m.x)).toBeLessThanOrEqual(0.5);
        expect(Math.abs(pin.y + pin.h - 1 - m.y)).toBeLessThanOrEqual(0.5);
      }
    }
  });

  it('leaves all other names where they are', () => {
    const { x, z } = errands[0]!.customer;
    const { streets, places, cats } = mapLabels(layout, view, { x, z, name: 'CLOCKS' });
    expect({ streets, places, cats }).toEqual({ streets: usual.streets, places: usual.places, cats: usual.cats });
    expect(usual.goal).toBeNull();
  });

  it('says who waits there, close to the pin and without covering anything', () => {
    for (const { shop, customer } of errands) {
      const name = shopDef(shop.id).sign!.name;
      const { goal, places, cats, streets } = mapLabels(layout, view, { ...customer, name });
      expect(goal!.name).toBe(name);
      const [box, pin] = [goal!.box!, goal!.pin];
      const others = [...places.map(p => p.box), ...cats.flatMap(c => [c.box, c.face]), ...streets.map(s => s.box), pin];
      for (const other of others) expect(touch(box, other), name).toBe(false);
      for (const { box: b, name: place } of places) expect(touch(pin, b), `${name} pin on ${place}`).toBe(false);
      const gap = Math.max(box.x - pin.x - pin.w, pin.x - box.x - box.w, box.y - pin.y - pin.h, pin.y - box.y - box.h);
      expect(gap, name).toBeLessThan(12);
      expect(box.x, name).toBeGreaterThanOrEqual(0);
      expect(box.x + box.w, name).toBeLessThanOrEqual(view.width);
    }
  });

  it('writes the name of the customer on the map, and nothing without one', () => {
    const { customer } = errands[2]!;
    const count = (p: Picture): number => p.texels.reduce((n, t) => n + (t ? 1 : 0), 0);
    const [none, some, only] = [paintLabels(layout, view, NOBODY, NOBODY), paintLabels(layout, view, NOBODY, NOBODY, { ...customer, name: 'WE BEND IT' }), paintLabels(layout, view, NOBODY, NOBODY, { ...customer, name: null })];
    expect(count(some)).toBeGreaterThan(count(none));
    expect(count(only)).toBe(count(none));
  });
});

/** What is on the map at a place in the city. */
const at = (p: Picture, view: MapView, x: number, z: number): number => {
  const m = onMap(view, x, z);
  const i = ((p.height - 1 - Math.floor(m.y)) * p.width + Math.floor(m.x)) * 4;
  return (p.data[i]! << 16) | (p.data[i + 1]! << 8) | p.data[i + 2]!;
};
const light = (color: number): number => ((color >> 16) & 255) + ((color >> 8) & 255) + (color & 255);

describe.each([3, 4, 5])('the picture, at %i pixels per pavement', unit => {
  const size = unit * 90;
  const view = { ...fitMap(size, size, 1), unit, width: size, height: size };
  const metres = CITY.sidewalk / unit;
  const paint = (change: Partial<CityLayout> = {}): Picture => paintMap({ ...layout, ...change }, view);
  const full = paint();

  /** Every pixel that looks different without something, as the place in the city where it is. */
  const differs = (other: Picture): { x: number; z: number }[] =>
    Array.from({ length: size * size }, (_, i) => i)
      .filter(i => full.texels[i] !== other.texels[i])
      .map(i => ({ x: ((i % size) + 0.5 - size / 2) * metres, z: ((size - 1 - Math.floor(i / size)) + 0.5 - size / 2) * metres }));

  it('draws every house inside its own walls, so that the streets stay free', () => {
    const drawn = differs(paint({ towers: [] }));
    expect(drawn.length).toBeGreaterThan(size * size * 0.2);
    const astray = drawn.filter(({ x, z }) => !layout.towers.some(t => Math.abs(x - t.x) < t.w / 2 + metres && Math.abs(z - t.z) < t.d / 2 + metres));
    expect(astray).toEqual([]);
  });

  it('writes the names of the streets on the streets', () => {
    const drawn = differs(paint({ gates: [] }));
    for (const g of layout.gates) {
      const mine = drawn.filter(({ x, z }) => Math.abs(g.rotY ? z - g.z : x - g.x) <= GATE_POST + 2 * metres);
      expect(mine.length).toBeGreaterThan(40);
    }
    const streets = [-22.5, 22.5];
    expect(drawn.filter(({ x, z }) => !streets.some(s => Math.min(Math.abs(x - s), Math.abs(z - s)) <= GATE_POST + 2 * metres))).toEqual([]);
  });

  it('gives each of the six places a roof in its own neon', () => {
    for (const { def, x, z, w, d } of layout.landmarks) {
      let own = 0;
      for (let dx = -w / 2 + metres; dx < w / 2; dx += metres) for (let dz = -d / 2 + metres; dz < d / 2; dz += metres) if (at(full, view, x + dx, z + dz) === NEON[def.color]) own++;
      expect(own, def.name).toBeGreaterThan(20);
    }
  });

  it('is dark outside the city limit', () => {
    const mean = (x0: number, x1: number, z0: number, z1: number): number => {
      let sum = 0;
      let n = 0;
      for (let x = x0; x < x1; x += metres) for (let z = z0; z < z1; z += metres) sum += light(at(full, view, x, z)), n++;
      return sum / n;
    };
    expect(mean(-134, -118, -100, 100)).toBeLessThan(mean(-108, -92, -100, 100) * 0.6);
  });

  describe('and what is written on it', () => {
    const labels = mapLabels(layout, view);
    /** Everything painted in a box, by colour. */
    const inside = (p: Picture, { x, y, w, h }: Box): Map<number, number> => {
      const found = new Map<number, number>();
      for (let j = y; j < y + h; j++) {
        for (let i = x; i < x + w; i++) {
          const n = ((p.height - 1 - j) * p.width + i) * 4;
          if (!p.data[n + 3]) continue;
          const color = (p.data[n]! << 16) | (p.data[n + 1]! << 8) | p.data[n + 2]!;
          found.set(color, (found.get(color) ?? 0) + 1);
        }
      }
      return found;
    };
    const painted = (p: Picture): number => p.texels.reduce((n, t) => n + (t ? 1 : 0), 0);

    it('stays within the boxes', () => {
      const all = paintLabels(layout, view, NOBODY, new Set(STRAYS.map(s => s.name)));
      let n = 0;
      for (const box of [...labels.places.map(p => p.box), ...labels.cats.flatMap(c => [c.box, c.face])]) for (const count of inside(all, box).values()) n += count;
      expect(n).toBe(painted(all));
    });

    it('shows a cat once you have met it, and only then', () => {
      const none = painted(paintLabels(layout, view, NOBODY, NOBODY));
      for (const { name, box, face } of labels.cats) {
        const one = paintLabels(layout, view, NOBODY, new Set([name]));
        expect(inside(one, box).size, name).toBeGreaterThan(1);
        expect(inside(one, face).size, name).toBeGreaterThan(1);
        expect(painted(one)).toBeGreaterThan(none);
        for (const other of labels.cats) if (other.name !== name) expect(inside(one, other.face).size).toBe(0);
      }
    });

    it('lights the name of a place once you have been there', () => {
      const id = layout.landmarks[1]!.def.id;
      const [before, after] = [paintLabels(layout, view, NOBODY, NOBODY), paintLabels(layout, view, new Set([id]), NOBODY)];
      labels.places.forEach(({ box }, i) => {
        const colors = (p: Picture): number[] => [...inside(p, box).keys()].sort();
        if (i === 1) expect(colors(after)).not.toEqual(colors(before));
        else expect(colors(after)).toEqual(colors(before));
      });
    });
  });
});
