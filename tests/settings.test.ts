import { describe, expect, it } from 'vitest';
import {
  cycle,
  DEFAULT_SETTINGS,
  lampCount,
  lampsAt,
  PIXEL_SIZES,
  RANGES,
  sanitize,
  SETTINGS_KEY,
  SettingsStore,
  valueAt,
  type KeyValueStorage,
  type RangeKey,
  type Settings,
} from '../src/core/settings';

class MemoryStorage implements KeyValueStorage {
  readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

describe('sanitize', () => {
  it('returns the defaults for anything that is not a settings object', () => {
    for (const raw of [null, undefined, 42, 'pixel', [], true]) expect(sanitize(raw)).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps valid fields and drops wrong types, out-of-range values and unknown keys', () => {
    const s = sanitize({ style: 'hd2d', pixel: 7, glow: 9, music: 0.4, invertY: 'yes', reflections: false, fpsCap: 45, secret: 1 });
    expect(s.style).toBe('hd2d');
    expect(s.pixel).toBe(DEFAULT_SETTINGS.pixel);
    expect(s.glow).toBe(DEFAULT_SETTINGS.glow);
    expect(s.music).toBe(0.4);
    expect(s.invertY).toBe(false);
    expect(s.reflections).toBe(false);
    expect(sanitize({ reflections: 'no' }).reflections).toBe(true);
    expect(s.fpsCap).toBe(45);
    expect('secret' in s).toBe(false);
  });

  it('snaps slider values to their step', () => {
    expect(sanitize({ glow: 0.30000000000000004 }).glow).toBe(0.3);
    expect(sanitize({ lookSpeed: 1.2345 }).lookSpeed).toBe(1.25);
  });
});

describe('SettingsStore', () => {
  it('starts from the defaults with empty, missing or corrupt storage', () => {
    expect(new SettingsStore(new MemoryStorage()).get()).toEqual(DEFAULT_SETTINGS);
    expect(new SettingsStore(null).get()).toEqual(DEFAULT_SETTINGS);
    const bad = new MemoryStorage();
    bad.setItem(SETTINGS_KEY, '{not json');
    expect(new SettingsStore(bad).get()).toEqual(DEFAULT_SETTINGS);
  });

  it('persists changes and reads them back on the next visit', () => {
    const storage = new MemoryStorage();
    new SettingsStore(storage).set({ style: 'hd2d', glow: 0.5, minimap: false });
    const again = new SettingsStore(storage).get();
    expect(again.style).toBe('hd2d');
    expect(again.glow).toBe(0.5);
    expect(again.minimap).toBe(false);
  });

  it('ignores invalid values in a patch and keeps the current ones', () => {
    const store = new SettingsStore(new MemoryStorage());
    store.set({ music: 0.3 });
    store.set({ music: 3, fpsCap: 50 as Settings['fpsCap'] });
    expect(store.get().music).toBe(0.3);
    expect(store.get().fpsCap).toBe(60);
  });

  it('notifies listeners once per real change, with the previous value', () => {
    const store = new SettingsStore(new MemoryStorage());
    const calls: [boolean, boolean][] = [];
    const off = store.subscribe((next, prev) => calls.push([next.rain, prev.rain]));
    store.set({ rain: false });
    store.set({ rain: false });
    off();
    store.set({ rain: true });
    expect(calls).toEqual([[false, true]]);
  });

  it('resets to the defaults', () => {
    const store = new SettingsStore(new MemoryStorage());
    store.set({ style: 'hd2d', outlines: false, lookSpeed: 2 });
    store.reset();
    expect(store.get()).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps working when storage throws', () => {
    const broken: KeyValueStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    const store = new SettingsStore(broken);
    expect(store.get()).toEqual(DEFAULT_SETTINGS);
    store.set({ fps: false });
    expect(store.get().fps).toBe(false);
  });
});

describe('lamp meters', () => {
  const keys = Object.keys(RANGES) as RangeKey[];

  it('maps every lamp to a valid value and back', () => {
    for (const key of keys) {
      const first = RANGES[key].min > 0 ? 1 : 0;
      for (let lit = first; lit <= lampCount(key); lit++) {
        const v = valueAt(key, lit);
        expect(lampsAt(key, v)).toBe(lit);
        // The store must accept exactly what a meter sends.
        expect(sanitize({ [key]: v })[key]).toBe(v);
      }
    }
  });

  it('covers the whole range and clamps beyond it', () => {
    for (const key of keys) {
      expect(valueAt(key, -5)).toBe(RANGES[key].min);
      expect(valueAt(key, 999)).toBe(RANGES[key].max);
      expect(valueAt(key, lampCount(key))).toBe(RANGES[key].max);
    }
    expect(lampCount('glow')).toBe(15);
    expect(lampCount('lookSpeed')).toBe(8);
    expect(lampsAt('lookSpeed', RANGES.lookSpeed.min)).toBe(1);
  });
});

describe('cycle', () => {
  it('steps through choices and wraps', () => {
    expect(cycle(PIXEL_SIZES, 'auto')).toBe(1);
    expect(cycle(PIXEL_SIZES, 4)).toBe('auto');
  });
});
