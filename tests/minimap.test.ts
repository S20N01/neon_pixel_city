import { describe, expect, it } from 'vitest';
import { CITY } from '../src/config';
import { generateCity } from '../src/world/cityLayout';
import { hasRoom } from '../src/ui/Compass';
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

describe('compass', () => {
  it('drops the distance of the further place where two would overlap', () => {
    const [near, behind, aside] = [{ at: 10, away: 20 }, { at: 24, away: 90 }, { at: 80, away: 120 }];
    const all = [near, behind, aside];
    expect(all.map(p => hasRoom(p, all))).toEqual([true, false, true]);
  });
});
