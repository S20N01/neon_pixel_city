import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Errands, type ErrandHooks, type Goal, type Workplace } from '../src/game/Errands';
import { Found } from '../src/game/Found';
import { generateCity } from '../src/world/cityLayout';
import { findAddresses, PARCELS } from '../src/world/parcels';

const layout = generateCity();
const [first, second] = findAddresses(layout) as [ReturnType<typeof findAddresses>[number], ReturnType<typeof findAddresses>[number]];

let city: Workplace;
let done: Found<string>;
let errands: Errands;
let goals: (Goal | null)[];
let hooks: { [K in keyof ErrandHooks]: ReturnType<typeof vi.fn<ErrandHooks[K]>> };
/** What the prompt offers, and doing it. */
const offer = (): Workplace['interactables'][number] => city.interactables.at(-1)!;

beforeEach(() => {
  city = { layout, interactables: [], street: { customer: null, parcel: null }, delivery: { lay: vi.fn(), take: vi.fn(), give: vi.fn() } };
  done = new Found('parcels', PARCELS.map(p => p.id), null);
  goals = [];
  hooks = { say: vi.fn(), title: vi.fn(), sfx: vi.fn(), react: vi.fn(), goal: vi.fn(g => void goals.push(g)), arrived: vi.fn() };
  errands = new Errands(city, done, hooks);
});
const wait = (seconds: number): void => {
  for (let t = 0; t < seconds; t += 0.1) errands.update(0.1);
};

describe('Errands', () => {
  it('leave you alone at first, and then dispatch calls once', () => {
    wait(6);
    expect(hooks.say).not.toHaveBeenCalled();
    expect(errands.goal).toBeNull();
    // Nothing in reach yet, wherever the courier is.
    expect(Number.isFinite(offer().x)).toBe(false);
    wait(20);
    expect(hooks.say).toHaveBeenCalledOnce();
    expect(hooks.say.mock.calls[0]![0]).toBe('DISPATCH · SOUP FOR ONE IS WAITING AT NEON NOODLES.');
    expect(city.delivery.lay).toHaveBeenCalledExactlyOnceWith(first);
    expect(city.street.parcel).toEqual(first.parcelAt);
    expect(errands.goal).toEqual({ x: first.parcelAt.x, z: first.parcelAt.z, name: 'NEON NOODLES', carrying: false });
  });

  it('take you from the parcel to the customer, and on to the next parcel', () => {
    wait(10);
    expect(offer()).toMatchObject({ x: first.parcelAt.x, z: first.parcelAt.z, label: 'TAKE THE PARCEL' });
    offer().use();
    expect(city.street.parcel).toBeNull();
    expect(city.street.customer).toMatchObject({ x: first.customer.x, z: first.customer.z, glad: null });
    expect(errands.goal).toMatchObject({ name: 'CLOCKS', carrying: true });
    expect(hooks.say.mock.lastCall![0]).toBe('SOUP FOR ONE · KEEP IT UPRIGHT. IT WILL KNOW. · TO CLOCKS');
    expect(offer()).toMatchObject({ x: first.customer.x, z: first.customer.z, label: 'HAND IT OVER' });

    offer().use();
    expect(done.tally).toBe('1/12');
    expect(hooks.arrived).toHaveBeenCalledOnce();
    expect(hooks.title.mock.lastCall![3]).toBe('DELIVERED · 1/12');
    // The customer stays, and is happy.
    expect(city.street.customer).toMatchObject({ x: first.customer.x, glad: 0 });
    expect(errands.goal).toBeNull();
    expect(Number.isFinite(offer().x)).toBe(false);

    wait(10);
    expect(errands.goal).toMatchObject({ x: second.parcelAt.x, z: second.parcelAt.z, carrying: false });
    expect(goals.map(g => g && g.name)).toEqual(['NEON NOODLES', 'CLOCKS', null, '24/7 MART']);
  });

  it('hand out the shoes with the last parcel, and go on after that', () => {
    const badges: string[] = [];
    for (let i = 0; i < 14; i++) {
      wait(10);
      offer().use();
      offer().use();
      badges.push(hooks.title.mock.lastCall![3]);
    }
    expect(done.complete).toBe(true);
    expect(badges.slice(10)).toEqual(['DELIVERED · 11/12', 'EVERY PARCEL HAS ARRIVED · YOU GET NEW SHOES', 'DELIVERED · ONCE MORE', 'DELIVERED · ONCE MORE']);
    expect(hooks.arrived).toHaveBeenCalledTimes(12);
  });

  it('know what to say when you check your messages', () => {
    expect(errands.news).toBe('DISPATCH · SOUP FOR ONE IS WAITING AT NEON NOODLES.');
    wait(10);
    offer().use();
    expect(errands.news).toBe('DISPATCH · CLOCKS IS ASKING FOR SOUP FOR ONE.');
  });
});
