import { describe, expect, it } from 'vitest';
import { CITY } from '../src/config';
import { generateCity } from '../src/world/cityLayout';
import { hasRoom, inSight } from '../src/ui/Compass';
import { arrowhead, diamond, north, parcel } from '../src/ui/marks';
import { rasterizeCity, tileAt, TILE } from '../src/ui/Minimap';

const layout = generateCity();
const map = rasterizeCity(layout);

describe('minimap tiles', () => {
  it('shows every intersection as road with crossings on all four sides', () => {
    const over = CITY.roadWidth / 2 + 1.5;
    for (const { x, z } of layout.intersections) {
      expect(tileAt(map, x + 1, z + 1)).toBe(TILE.road);
      for (const [dx, dz] of [[over, 2], [-over, 2], [2, over], [2, -over]] as const) {
        expect(tileAt(map, x + dx, z + dz)).toBe(TILE.crossing);
      }
    }
  });

  it('gives each venue building its own colour and keeps its door on open ground', () => {
    layout.landmarks.forEach((lm, i) => {
      expect(tileAt(map, lm.x, lm.z)).toBe(TILE.venue + i * 2);
      expect(tileAt(map, lm.x + lm.w / 2 - 0.6, lm.z)).toBe(TILE.venue + i * 2 + 1);
      expect([TILE.walk, TILE.plaza]).toContain(tileAt(map, lm.door.x, lm.door.z));
    });
  });

  it('draws ordinary buildings with a roof and an outline, and no backdrop towers', () => {
    const venue = (t: number): boolean => t >= TILE.venue;
    for (const t of layout.towers) {
      if (t.backdrop) {
        expect(tileAt(map, t.x, t.z)).toBe(TILE.void);
      } else if (t.y0 === 0 && !venue(tileAt(map, t.x, t.z))) {
        expect(tileAt(map, t.x, t.z)).toBe(TILE.roof);
        expect(tileAt(map, t.x - t.w / 2 + 0.6, t.z)).toBe(TILE.wall);
      }
    }
  });

  it('marks the plaza and its pool, and nothing beyond the city limit', () => {
    const { x, z, radius } = layout.plaza;
    expect(tileAt(map, x, z)).toBe(TILE.pool);
    expect(tileAt(map, x + radius + 2, z)).toBe(TILE.plaza);
    const edge = layout.extent / 2;
    for (const [a, b] of [[edge + 1, 0], [-edge - 1, 0], [0, edge + 1], [0, -edge - 1]] as const) {
      expect(tileAt(map, a, b)).toBe(TILE.void);
    }
  });
});

describe('marks', () => {
  type Draw = (plot: (dx: number, dy: number, edge: boolean) => void) => void;
  const pixels = (draw: Draw): { x: number; y: number; edge: boolean }[] => {
    const all: { x: number; y: number; edge: boolean }[] = [];
    draw((x, y, edge) => all.push({ x, y, edge }));
    return all;
  };

  it('point the courier the way it looks: 0 is up, and it turns clockwise', () => {
    const tip = (angle: number): { x: number; y: number } => {
      const white = pixels(plot => arrowhead(angle, plot)).filter(p => !p.edge);
      return white.reduce((a, b) => (Math.hypot(b.x, b.y) > Math.hypot(a.x, a.y) ? b : a));
    };
    expect(tip(0)).toMatchObject({ x: 0, y: -5 });
    expect(tip(Math.PI / 2)).toMatchObject({ x: 5, y: 0 });
    expect(tip(Math.PI)).toMatchObject({ x: 0, y: 5 });
  });

  it('write a legible N on a dark plate', () => {
    const all = pixels(north).sort((a, b) => a.y - b.y || a.x - b.x);
    const rows = [...new Set(all.map(p => p.y))].map(y => all.filter(p => p.y === y).map(p => (p.edge ? '.' : '#')).join(''));
    expect(rows).toEqual(['......', '.#..#.', '.##.#.', '.#.##.', '.#..#.', '.#..#.', '......']);
  });

  it('show a parcel as a little box with a ribbon around it', () => {
    const all = pixels(parcel);
    const rows = [-3, -2, -1, 0, 1, 2, 3].map(y => [-3, -2, -1, 0, 1, 2, 3].map(x => all.find(p => p.x === x && p.y === y)).map(p => (p ? (p.edge ? '.' : '#') : ' ')).join(''));
    expect(rows).toEqual([' ..... ', '.##.##.', '.##.##.', '.......', '.##.##.', '.##.##.', ' ..... ']);
  });

  it('turn hollow for places you have seen, and always have a dark edge', () => {
    const inside = (hollow: boolean): number => pixels(plot => diamond(2, hollow, plot)).filter(p => !p.edge && Math.abs(p.x) + Math.abs(p.y) < 2).length;
    expect([inside(false), inside(true)]).toEqual([5, 0]);
    for (const draw of [(plot => diamond(3, false, plot)) as Draw, (plot => arrowhead(0.7, plot)) as Draw]) {
      const all = pixels(draw);
      for (const p of all.filter(q => !q.edge)) {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) expect(all.some(q => q.x === p.x + dx && q.y === p.y + dy)).toBe(true);
      }
    }
  });
});

describe('compass', () => {
  it('keeps the way to a customer in sight, even behind your back', () => {
    // Shares of half the strip, left to right. Anything further away than that is behind you.
    for (const off of [0, 0.3, -0.7]) expect(inSight(off)).toBe(off);
    for (const off of [0.95, 1.4, 2]) expect(inSight(off)).toBe(inSight(0.95));
    expect(inSight(1.4)).toBeLessThan(0.9);
    expect(inSight(-1.4)).toBe(-inSight(1.4));
  });

  it('drops the distance of the further place where two would overlap', () => {
    const [near, behind, aside] = [{ at: 10, away: 20 }, { at: 24, away: 90 }, { at: 80, away: 120 }];
    const all = [near, behind, aside];
    expect(all.map(p => hasRoom(p, all))).toEqual([true, false, true]);
  });
});
