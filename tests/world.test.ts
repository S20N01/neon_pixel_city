import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../src/core/Collision';
import { Rng } from '../src/core/rng';
import { generateCity, groundHeight, LOOP_SIDE, loopPoint, SIDEWALK_HEIGHT, WALK_SPREAD, type VendingKind } from '../src/world/cityLayout';
import { MACHINES, vendingModel } from '../src/world/vendingMachines';
import { LANDMARKS, PLAYER } from '../src/config';

const worldFor = (layout = generateCity()): CollisionWorld => {
  const w = new CollisionWorld(16, layout.bounds);
  layout.colliders.forEach(c => w.add(c));
  return w;
};

describe('Rng', () => {
  it('is deterministic per seed', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });
});

describe('CollisionWorld', () => {
  it('pushes a circle out of a box face', () => {
    const w = new CollisionWorld();
    w.add({ minX: 0, minZ: 0, maxX: 10, maxZ: 10 });
    const p = { x: -0.2, z: 5 };
    expect(w.resolveCircle(p, 0.5)).toBe(true);
    expect(p.x).toBeCloseTo(-0.5);
    expect(p.z).toBeCloseTo(5);
  });

  it('ejects a centre that is fully inside a box via the nearest face', () => {
    const w = new CollisionWorld();
    w.add({ minX: 0, minZ: 0, maxX: 10, maxZ: 10 });
    const p = { x: 9, z: 5 };
    w.resolveCircle(p, 0.5);
    expect(p.x).toBeCloseTo(10.5);
  });

  it('leaves free space untouched and clamps to bounds', () => {
    const w = new CollisionWorld(16, { minX: -5, minZ: -5, maxX: 5, maxZ: 5 });
    const p = { x: 9, z: 0 };
    expect(w.resolveCircle(p, 0.5)).toBe(false);
    expect(p.x).toBeCloseTo(4.5);
  });
});

describe('generateCity', () => {
  const layout = generateCity();
  const world = worldFor(layout);

  it('is deterministic', () => {
    expect(generateCity().towers).toEqual(layout.towers);
  });

  it('places every landmark exactly once', () => {
    expect(layout.landmarks.map(l => l.def.id).sort()).toEqual(LANDMARKS.map(l => l.id).sort());
  });

  it('keeps the spawn point and every door walkable', () => {
    expect(world.pointBlocked(layout.spawn.x, layout.spawn.z)).toBe(false);
    for (const l of layout.landmarks) {
      const p = { ...l.door };
      world.resolveCircle(p, PLAYER.radius);
      // The door point is reachable: collision barely nudges it.
      expect(Math.hypot(p.x - l.door.x, p.z - l.door.z)).toBeLessThan(0.5);
    }
  });

  it('never overlaps a gameplay tower with another', () => {
    const solid = layout.towers.filter(t => !t.backdrop && t.y0 === 0);
    for (let a = 0; a < solid.length; a++) {
      for (let b = a + 1; b < solid.length; b++) {
        const A = solid[a]!;
        const B = solid[b]!;
        const overlap = Math.abs(A.x - B.x) * 2 < A.w + B.w && Math.abs(A.z - B.z) * 2 < A.d + B.d;
        expect(overlap).toBe(false);
      }
    }
  });

  it('leaves the roads clear of colliders', () => {
    for (const line of layout.roadLines) {
      for (let t = layout.origin + 2; t < -layout.origin - 2; t += 3) {
        expect(world.pointBlocked(line, t)).toBe(false);
        expect(world.pointBlocked(t, line)).toBe(false);
      }
    }
  });

  it('puts steam vents on open road', () => {
    expect(layout.vents.length).toBeGreaterThan(4);
    for (const v of layout.vents) {
      expect(world.pointBlocked(v.x, v.z)).toBe(false);
      expect(layout.blocks.some(b => v.x > b.minX && v.x < b.maxX && v.z > b.minZ && v.z < b.maxZ)).toBe(false);
    }
  });
});

describe('street furniture', () => {
  const layout = generateCity();
  const world = worldFor(layout);
  const of = (kind: string) => layout.props.filter(p => p.kind === kind);

  it('finds room for every kind of it', () => {
    // Placement skips crowded spots, so a kind can vanish without a word.
    expect(of('hydrant').length).toBeGreaterThan(15);
    expect(of('bin').length).toBeGreaterThan(30);
    expect(of('shelter').length).toBeGreaterThan(5);
    expect(of('bench').length).toBe(8);
    expect(layout.vending.length).toBeGreaterThan(10);
  });

  it('varies the vending machines', () => {
    for (const kind of Object.keys(MACHINES)) expect(layout.vending.filter(v => v.kind === kind).length, kind).toBeGreaterThan(1);
    // The nearest other set always sells something else.
    for (const v of layout.vending) {
      const [next] = layout.vending.filter(o => o !== v).sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z));
      expect(next!.kind).not.toBe(v.kind);
    }
  });

  it.each(Object.keys(MACHINES) as VendingKind[])('keeps the %s vending machines inside what you bump into', kind => {
    const at = vendingModel(kind).geometry.getAttribute('position');
    for (let i = 0; i < at.count; i++) {
      if (at.getY(i) > 1.9) continue;
      expect(Math.abs(at.getX(i))).toBeLessThan(1.3);
      expect(Math.abs(at.getZ(i))).toBeLessThan(0.6);
    }
  });

  it('stands clear of lamps and of each other', () => {
    const things = [...layout.lamps.map(l => ({ x: l.x, z: l.z, r: 0.2 })), ...layout.props.map(p => ({ x: p.x, z: p.z, r: p.kind === 'shelter' ? 1.9 : 0.4 }))];
    let touching = 0;
    things.forEach((a, i) => {
      for (const b of things.slice(i + 1)) if (Math.hypot(a.x - b.x, a.z - b.z) < a.r + b.r) touching++;
    });
    expect(touching).toBe(0);
  });

  it('never blocks the line people walk on', () => {
    let blocked = 0;
    for (const b of layout.blocks) {
      for (let s = 0; s < LOOP_SIDE * 4; s += 0.25) {
        const [x, z, tx, tz] = loopPoint(b, s);
        for (const lane of [-WALK_SPREAD, 0, WALK_SPREAD]) if (world.pointBlocked(x + tz * lane, z - tx * lane)) blocked++;
      }
    }
    expect(blocked).toBe(0);
  });

  it('lets you stand inside a bus shelter', () => {
    for (const s of of('shelter')) expect(world.pointBlocked(s.x - Math.sin(s.rotY) * 0.2, s.z - Math.cos(s.rotY) * 0.2)).toBe(false);
  });
});

describe('groundHeight', () => {
  const layout = generateCity();

  it('is sidewalk height on every block and road level on every road', () => {
    for (const b of layout.blocks) {
      expect(groundHeight(layout, (b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2)).toBe(SIDEWALK_HEIGHT);
      expect(groundHeight(layout, b.minX + 0.2, b.minZ + 0.2)).toBe(SIDEWALK_HEIGHT);
    }
    for (const line of layout.roadLines) {
      expect(groundHeight(layout, line, 5)).toBe(0);
      expect(groundHeight(layout, 5, line)).toBe(0);
    }
  });

  it('puts every lane of traffic and every intersection on the road', () => {
    for (const c of layout.intersections) expect(groundHeight(layout, c.x + 3, c.z - 3)).toBe(0);
  });
});
