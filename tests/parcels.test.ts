import { beforeAll, describe, expect, it } from 'vitest';
import { LANDMARKS, PLAYER } from '../src/config';
import { CollisionWorld } from '../src/core/Collision';
import { generateCity, groundHeight, SIDEWALK_HEIGHT, type CityLayout } from '../src/world/cityLayout';
import { findAddresses, PARCELS, type Errand } from '../src/world/parcels';
import { shopDef } from '../src/world/shops/catalogue';

describe('the parcels', () => {
  it('come from all six places, and each goes to another kind of shop', () => {
    for (const { id } of LANDMARKS) expect(PARCELS.filter(p => p.from === id), id).toHaveLength(2);
    expect(new Set(PARCELS.map(p => p.to)).size).toBe(PARCELS.length);
    expect(new Set(PARCELS.map(p => p.id)).size).toBe(PARCELS.length);
  });

  it('never wait twice in a row at the same place', () => {
    PARCELS.forEach((p, i) => expect(p.from, p.id).not.toBe(PARCELS[(i + 1) % PARCELS.length]!.from));
  });

  it('go to shops whose name you can read over the door', () => {
    for (const { to } of PARCELS) expect(shopDef(to).sign?.name, to).toBeTruthy();
  });

  it('say what they have to say in few words, in the voice of the city', () => {
    for (const { what, note, thanks } of PARCELS) {
      for (const text of [what, note, thanks]) expect(text).toBe(text.toUpperCase());
      expect(what.length, what).toBeLessThanOrEqual(24);
      expect(note.length, note).toBeLessThanOrEqual(52);
      expect(thanks.length, thanks).toBeLessThanOrEqual(52);
      expect(what).not.toMatch(/[.!?]$/);
      for (const text of [note, thanks]) expect(text).toMatch(/[.!?]$/);
    }
  });
});

describe('their addresses', () => {
  let city: CityLayout;
  let world: CollisionWorld;
  let errands: readonly Errand[];
  /** Everywhere the courier can walk to from the start, on a grid of half metres. */
  let walked: { x: number; z: number }[];

  const nudge = (x: number, z: number, r: number = PLAYER.radius): number => {
    const p = { x, y: 0, z };
    world.resolveCircle(p, r);
    return Math.hypot(p.x - x, p.z - z);
  };

  beforeAll(() => {
    city = generateCity();
    world = new CollisionWorld(16, city.bounds);
    for (const c of city.colliders) world.add(c);
    errands = findAddresses(city);
    const [step, n] = [0.5, 460];
    const seen = new Uint8Array(n * n);
    const at = (i: number): number => (i - n / 2) * step;
    const open = [[Math.round(city.spawn.x / step) + n / 2, Math.round(city.spawn.z / step) + n / 2] as const];
    walked = [];
    while (open.length) {
      const [i, j] = open.pop()!;
      if (i < 0 || j < 0 || i >= n || j >= n || seen[j * n + i]) continue;
      seen[j * n + i] = 1;
      if (nudge(at(i), at(j)) > 0.02) continue;
      walked.push({ x: at(i), z: at(j) });
      open.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
    }
  });
  const near = (p: { x: number; z: number }): number => Math.min(...walked.map(q => Math.hypot(q.x - p.x, q.z - p.z)));

  it('are the same every night', () => {
    expect(findAddresses(generateCity())).toEqual(errands);
    expect(errands.map(e => e.parcel)).toEqual(PARCELS);
  });

  it('let the courier walk up to every parcel and every customer', () => {
    for (const { parcel, parcelAt, customer } of errands) {
      expect(near(parcelAt), `parcel ${parcel.id}`).toBeLessThan(1.2);
      expect(near(customer), `customer ${parcel.id}`).toBeLessThan(1.2);
    }
  });

  it('put the parcel beside the door of its place, but not in the way', () => {
    for (const { parcel, parcelAt } of errands) {
      const { door } = city.landmarks.find(l => l.def.id === parcel.from)!;
      const away = Math.hypot(parcelAt.x - door.x, parcelAt.z - door.z);
      expect(away, parcel.id).toBeGreaterThan(2.6);
      expect(away, parcel.id).toBeLessThan(6.5);
      expect(groundHeight(city, parcelAt.x, parcelAt.z)).toBe(SIDEWALK_HEIGHT);
      expect(nudge(parcelAt.x, parcelAt.z, 0.3), parcel.id).toBeLessThan(0.01);
    }
  });

  it('let the customers stand in front of their shop, on free pavement, and look at the street', () => {
    for (const { parcel, shop, customer } of errands) {
      expect(shop.id).toBe(parcel.to);
      expect(city.shops).toContain(shop);
      const [dx, dz] = [customer.x - shop.x, customer.z - shop.z];
      const [sin, cos] = [Math.sin(shop.rotY), Math.cos(shop.rotY)];
      const [out, along] = [dx * sin + dz * cos, Math.abs(dx * cos - dz * sin)];
      expect(out, parcel.id).toBeGreaterThan(0.4);
      expect(out, parcel.id).toBeLessThan(1.1);
      expect(along, parcel.id).toBeLessThan(shopDef(shop.id).w / 32);
      expect(groundHeight(city, customer.x, customer.z)).toBe(SIDEWALK_HEIGHT);
      expect(nudge(customer.x, customer.z, 0.3), parcel.id).toBeLessThan(0.01);
      // Yaw 0 looks along -z.
      expect(-Math.sin(customer.yaw) * sin - Math.cos(customer.yaw) * cos, parcel.id).toBeCloseTo(1);
    }
  });

  it('start around the corner and lead to all ends of the city', () => {
    const way = ({ parcelAt: a, customer: b }: Errand): number => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
    expect(way(errands[0]!)).toBeLessThan(90);
    for (const e of errands) {
      expect(way(e), e.parcel.id).toBeGreaterThan(50);
      expect(way(e), e.parcel.id).toBeLessThan(200);
    }
    // Every customer has a corner of their own, and together they make you see every quarter.
    errands.forEach((a, i) => {
      for (const b of errands.slice(i + 1)) expect(Math.hypot(a.customer.x - b.customer.x, a.customer.z - b.customer.z), `${a.parcel.id} ${b.parcel.id}`).toBeGreaterThan(30);
    });
    const quarters = new Set(errands.map(({ customer: { x, z } }) => `${Math.sign(x)} ${Math.sign(z)}`));
    expect(quarters.size).toBe(4);
    expect(Math.max(...errands.map(({ customer: c }) => Math.max(Math.abs(c.x), Math.abs(c.z))))).toBeGreaterThan(75);
    // But nobody waits right at the fence, where the camera has no room.
    for (const { customer: c, parcel } of errands) expect(Math.max(Math.abs(c.x), Math.abs(c.z)), parcel.id).toBeLessThan(101);
  });
});
