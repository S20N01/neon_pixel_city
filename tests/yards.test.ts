import { describe, expect, it } from 'vitest';
import { LANDMARKS, PLAYER } from '../src/config';
import { CollisionWorld, type Box } from '../src/core/Collision';
import { Modeller } from '../src/render/Modeller';
import { generateCity, loopPoint, LOOP_SIDE, WALK_SPREAD } from '../src/world/cityLayout';
import { inYard, SIZE, YARD, YARDS, YARD_IDS, yardSolids, type Guest, type Thing, type ThingKind, type Yard, type YardPlan } from '../src/world/yards/layout';
import { MURAL, paintMural } from '../src/world/yards/murals';
import { THINGS } from '../src/world/yards/things';

const layout = generateCity();
const world = new CollisionWorld(16, layout.bounds);
layout.colliders.forEach(c => world.add(c));
const kinds = Object.keys(SIZE) as ThingKind[];
const planOf = (id: (typeof YARD_IDS)[number]): YardPlan => YARDS[id];
/** What reaches out over the part you bump into: an open door, a spring koi's nose, a cable. */
const REACH: Partial<Record<ThingKind, number>> = { lockers: 0.55, springKoi: 0.3, generator: 0.5 };
const touch = (a: Box, b: Box): boolean => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
/** Distance from a point to a box, 0 inside. */
const gap = (b: Box, x: number, z: number): number => Math.hypot(Math.max(b.minX - x, 0, x - b.maxX), Math.max(b.minZ - z, 0, z - b.maxZ));

const STEP = 0.2;

/** Every spot of a yard the courier can walk to from the sidewalk in front of it. */
function walkable(yard: Yard): { x: number; z: number }[] {
  const [cols, rows] = [YARD.long / STEP, (YARD.deep + 1.5) / STEP];
  const spot = (i: number, k: number): { x: number; z: number } => ({ x: i * STEP - YARD.long / 2, z: k * STEP });
  const free = (i: number, k: number): boolean => {
    const at = inYard(yard, spot(i, k).x, spot(i, k).z);
    const p = { ...at };
    world.resolveCircle(p, PLAYER.radius);
    return Math.hypot(p.x - at.x, p.z - at.z) < 0.01;
  };
  const seen = new Set<number>();
  const queue: [number, number][] = Array.from({ length: cols }, (_, i) => [i, rows - 1]);
  const reached: { x: number; z: number }[] = [];
  for (let next = queue.pop(); next; next = queue.pop()) {
    const [i, k] = next;
    if (i < 0 || k < 0 || i >= cols || k >= rows || seen.has(k * 1000 + i)) continue;
    seen.add(k * 1000 + i);
    if (!free(i, k)) continue;
    reached.push(spot(i, k));
    queue.push([i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]);
  }
  return reached;
}

describe('the yards beside the venues', () => {
  it('take both side walls of every venue', () => {
    for (const { id } of LANDMARKS) {
      const own = YARD_IDS.filter(y => YARDS[y].venue === id);
      expect(own, id).toHaveLength(2);
      expect(new Set(own.map(y => YARDS[y].side)).size).toBe(2);
      // The entrance is on neither of them.
      const front = layout.landmarks.find(l => l.def.id === id)!.front;
      for (const y of own) expect(YARDS[y].side).not.toBe(front.x ? (front.x > 0 ? 'e' : 'w') : front.z > 0 ? 's' : 'n');
    }
  });

  it.each(kinds)('%s stands on the ground and keeps to its size', kind => {
    const m = new Modeller();
    THINGS[kind](m, 0x42e8e0);
    const { geometry } = m.model();
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    expect(min.y).toBeGreaterThan(-0.06);
    expect(min.y).toBeLessThan(0.06);
    // Branches and umbrellas are above everybody's head.
    const reach = REACH[kind] ?? 0.2;
    const at = geometry.getAttribute('position');
    for (let i = 0; i < at.count; i++) {
      if (at.getY(i) < 0.06 || at.getY(i) > 1.6) continue;
      expect(Math.abs(at.getX(i)), 'width').toBeLessThan(SIZE[kind].w / 2 + reach);
      expect(Math.abs(at.getZ(i)), 'depth').toBeLessThan(SIZE[kind].d / 2 + reach);
    }
    expect(max.y).toBeGreaterThan(0.4);
  });

  it.each(kinds)('%s is as solid on the left as on the right', kind => {
    const { solid = [] } = SIZE[kind];
    const mirrored = solid.map(([x0, x1, z0, z1]) => [-x1, -x0, z0, z1].join());
    expect(solid.map(r => r.join()).sort()).toEqual(mirrored.sort());
  });

  it.each(YARD_IDS)('%s: everything has room, and nothing blocks the way', id => {
    const yard = layout.yards.find(y => y.id === id)!;
    const solids = yardSolids(yard);
    const others = layout.colliders.filter(c => !solids.some(s => s.minX === c.minX && s.maxZ === c.maxZ && s.minZ === c.minZ));
    for (const a of solids) for (const b of others) expect(touch(a, b), `${JSON.stringify(a)} in ${JSON.stringify(b)}`).toBe(false);
    const things: readonly Thing[] = planOf(id).things;
    for (const t of things) {
      expect(Math.abs(t.x), t.kind).toBeLessThan(YARD.long / 2);
      expect(t.x, t.kind).toBeLessThan(YARD.vending);
    }
    // People walk along the sidewalk, some closer to the wall than others.
    for (const block of layout.blocks) {
      for (let s = 0; s < LOOP_SIDE * 4; s += 0.25) {
        const [x, z] = loopPoint(block, s);
        for (const b of solids) expect(gap(b, x, z)).toBeGreaterThan(WALK_SPREAD + 0.3);
      }
    }
  });

  it.each(YARD_IDS)('%s: whatever can be used can be reached from the sidewalk', id => {
    const yard = layout.yards.find(y => y.id === id)!;
    const reached = walkable(yard);
    for (const use of planOf(id).uses) {
      const near = reached.filter(p => Math.hypot(p.x - use.x, p.z - use.z) < use.radius);
      // Plenty of room, too: more than one square metre to stand on.
      expect(near.length * STEP * STEP, use.label).toBeGreaterThan(1);
    }
  });

  it.each(YARD_IDS)('%s: says things that fit on the screen', id => {
    for (const use of planOf(id).uses) {
      expect(use.label).toMatch(/^[A-Z ]{4,30}$/);
      expect(new Set(use.lines).size).toBe(use.lines.length);
      for (const line of use.lines) expect(line).toMatch(/^[A-Z0-9 .,!:/]{8,60}$/);
    }
  });

  it('have guests who stand on the ground, unless they sit or dance on something', () => {
    for (const yard of layout.yards) {
      const guests: readonly Guest[] = planOf(yard.id).guests ?? [];
      for (const { x, z, y } of guests) {
        const at = inYard(yard, x, z);
        const inside = yardSolids(yard).some(b => gap(b, at.x, at.z) === 0);
        if (y === undefined) expect(inside, `${yard.id} ${x} ${z}`).toBe(false);
      }
    }
  });
});

describe('the murals', () => {
  it.each(LANDMARKS.map(l => l.id))('%s: covers its wall, and reads the right way round on both sides', id => {
    const [right, left] = [paintMural(id, 1), paintMural(id, -1)];
    for (const p of [right, left]) {
      expect([p.width, p.height]).toEqual([MURAL.w, MURAL.h]);
      // Only the ragged edge has holes.
      expect(p.texels.filter(t => t !== 0).length).toBeGreaterThan(MURAL.w * MURAL.h * 0.95);
      for (let y = 8; y < MURAL.h - 8; y++) for (let x = 8; x < MURAL.w - 8; x++) if (!p.has(x, y)) throw new Error(`hole at ${x}, ${y}`);
    }
    let same = 0;
    for (let y = 0; y < MURAL.h; y++) for (let x = 0; x < MURAL.w; x++) if (right.texels[y * MURAL.w + x] === left.texels[y * MURAL.w + MURAL.w - 1 - x]) same++;
    expect(same).toBeLessThan(MURAL.w * MURAL.h);
  });
});
