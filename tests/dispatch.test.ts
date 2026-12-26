import { beforeEach, describe, expect, it } from 'vitest';
import { Dispatch } from '../src/game/Dispatch';
import { Found } from '../src/game/Found';
import type { KeyValueStorage } from '../src/core/settings';
import { generateCity } from '../src/world/cityLayout';
import { findAddresses, PARCELS } from '../src/world/parcels';

const errands = findAddresses(generateCity());
const ids = PARCELS.map(p => p.id);

let kept: Map<string, string>;
let storage: KeyValueStorage;
const open = (): { work: Dispatch; done: Found<string> } => {
  const done = new Found('parcels', ids, storage);
  return { work: new Dispatch(errands, done), done };
};
/** Fetches the parcel and hands it over. */
const deliver = (work: Dispatch): boolean => {
  work.take();
  return work.handOver();
};
beforeEach(() => {
  kept = new Map();
  storage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) };
});

describe('Dispatch', () => {
  it('sends the courier to the parcel first, and then to the customer', () => {
    const { work } = open();
    expect(work.errand).toBe(errands[0]);
    expect(work.carrying).toBe(false);
    expect(work.goal).toBe(errands[0]!.parcelAt);
    work.take();
    expect(work.carrying).toBe(true);
    expect(work.errand).toBe(errands[0]);
    expect(work.goal).toBe(errands[0]!.customer);
  });

  it('has the next one ready when a parcel is handed over', () => {
    const { work, done } = open();
    expect(deliver(work)).toBe(true);
    expect(done.tally).toBe('1/12');
    expect(work.errand).toBe(errands[1]);
    expect(work.carrying).toBe(false);
  });

  it('does not take what it has, nor hand over what it has not', () => {
    const { work, done } = open();
    expect(work.handOver()).toBe(false);
    expect(done.all.size).toBe(0);
    work.take();
    work.take();
    expect(work.errand).toBe(errands[0]);
    expect(work.handOver()).toBe(true);
    expect(work.handOver()).toBe(false);
    expect(done.all.size).toBe(1);
  });

  it('goes on where the last visit ended', () => {
    const first = open().work;
    deliver(first);
    deliver(first);
    first.take();
    // The third parcel was on its way when the tab was closed: it waits at its place again.
    const { work, done } = open();
    expect(done.tally).toBe('2/12');
    expect(work.errand).toBe(errands[2]);
    expect(work.carrying).toBe(false);
  });

  it('finds the one that is missing, whatever the storage says', () => {
    storage.setItem('parcels', JSON.stringify(ids.filter(id => id !== 'wifi')));
    const { work, done } = open();
    expect(work.errand.parcel.id).toBe('wifi');
    expect(done.complete).toBe(false);
    deliver(work);
    expect(done.complete).toBe(true);
  });

  it('never runs out of work: once all are done, they come around again', () => {
    const { work, done } = open();
    const seen: string[] = [];
    for (let i = 0; i < 26; i++) {
      seen.push(work.errand.parcel.id);
      // Only the first round counts.
      expect(deliver(work)).toBe(i < 12);
    }
    expect(done.complete).toBe(true);
    expect(seen.slice(0, 12)).toEqual(ids);
    expect(new Set(seen.slice(12, 24))).toEqual(new Set(ids));
  });
});
