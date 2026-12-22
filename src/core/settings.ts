/**
 * Player settings: everything the Options menu edits, remembered between
 * visits in localStorage. Pure module (no DOM, no three.js): storage is
 * injected, and anything read back is validated field by field, so a stale
 * or hand-edited entry can never put the game in a broken state.
 */

export const ART_STYLES = ['pixel3d', 'hd2d'] as const;
export type ArtStyle = (typeof ART_STYLES)[number];
/** 'auto' lets the game pick (and coarsen pixels when the frame rate drops). */
export const PIXEL_SIZES = ['auto', 1, 2, 3, 4] as const;
export type PixelSize = (typeof PIXEL_SIZES)[number];
export const FPS_CAPS = [30, 45, 60] as const;
export type FpsCap = (typeof FPS_CAPS)[number];

export interface Settings {
  /** Pixelated 3D (default) or the earlier HD-2D sprite look. */
  style: ArtStyle;
  pixel: PixelSize;
  outlines: boolean;
  /** Neon bloom, as a multiple of each level's own strength. */
  glow: number;
  /** The city mirrored in the wet street. */
  reflections: boolean;
  /** Diorama depth of field and tilt-shift. */
  lens: boolean;
  /** Film grain and dark corners. */
  film: boolean;
  rain: boolean;
  /** 0..1 volumes per bus. */
  music: number;
  effects: number;
  ambience: number;
  /** Camera drag / key turn speed multiplier. */
  lookSpeed: number;
  invertY: boolean;
  /** The camera slowly turns to where the courier is walking. */
  autoTurn: boolean;
  minimap: boolean;
  compass: boolean;
  fps: boolean;
  fpsCap: FpsCap;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  style: 'pixel3d',
  pixel: 'auto',
  outlines: true,
  glow: 1,
  reflections: true,
  lens: true,
  film: true,
  rain: true,
  music: 1,
  effects: 1,
  ambience: 1,
  lookSpeed: 1,
  invertY: false,
  autoTurn: true,
  minimap: true,
  compass: true,
  fps: true,
  fpsCap: 60,
});

/** Range and step of every numeric setting. */
export const RANGES = {
  glow: { min: 0, max: 1.5, step: 0.1 },
  music: { min: 0, max: 1, step: 0.1 },
  effects: { min: 0, max: 1, step: 0.1 },
  ambience: { min: 0, max: 1, step: 0.1 },
  lookSpeed: { min: 0.25, max: 2, step: 0.25 },
} as const;
export type RangeKey = keyof typeof RANGES;

/**
 * Numeric settings are shown as a row of lamps, one per step. Settings that
 * start at zero can go fully dark; the others always keep one lamp lit.
 */
const dark = (key: RangeKey): number => (RANGES[key].min > 0 ? 1 : 0);

export function lampCount(key: RangeKey): number {
  const { min, max, step } = RANGES[key];
  return Math.round((max - min) / step) + dark(key);
}

/** How many lamps are lit at `value`. */
export function lampsAt(key: RangeKey, value: number): number {
  const { min, step } = RANGES[key];
  return Math.round((value - min) / step) + dark(key);
}

/** The value at which `lamps` lamps are lit (clamped to the range). */
export function valueAt(key: RangeKey, lamps: number): number {
  const { min, max, step } = RANGES[key];
  const v = min + (lamps - dark(key)) * step;
  return Math.round(Math.min(max, Math.max(min, v)) * 1000) / 1000;
}

export const SETTINGS_KEY = 'neon-pixel-city:settings';

type Validator<T> = (v: unknown) => v is T;
const isBool: Validator<boolean> = (v): v is boolean => typeof v === 'boolean';
const oneOf = <T>(list: readonly T[]): Validator<T> => (v): v is T => list.includes(v as T);
const inRange = (key: RangeKey): Validator<number> => (v): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= RANGES[key].min && v <= RANGES[key].max;

const VALID: { [K in keyof Settings]: Validator<Settings[K]> } = {
  style: oneOf(ART_STYLES),
  pixel: oneOf(PIXEL_SIZES),
  outlines: isBool,
  glow: inRange('glow'),
  reflections: isBool,
  lens: isBool,
  film: isBool,
  rain: isBool,
  music: inRange('music'),
  effects: inRange('effects'),
  ambience: inRange('ambience'),
  lookSpeed: inRange('lookSpeed'),
  invertY: isBool,
  autoTurn: isBool,
  minimap: isBool,
  compass: isBool,
  fps: isBool,
  fpsCap: oneOf(FPS_CAPS),
};

const KEYS = Object.keys(VALID) as (keyof Settings)[];

/** Snaps a numeric setting to its step (sliders report values like 0.30000000000000004). */
function snap(key: keyof Settings, v: unknown): unknown {
  if (typeof v !== 'number' || !(key in RANGES)) return v;
  const { step } = RANGES[key as RangeKey];
  return Math.round(Math.round(v / step) * step * 1000) / 1000;
}

/** Copies every valid field of `patch` onto `base`; invalid or unknown fields are ignored. */
function merge(base: Settings, patch: unknown): Settings {
  const out: Settings = { ...base };
  if (!patch || typeof patch !== 'object') return out;
  const p = patch as Record<string, unknown>;
  for (const key of KEYS) {
    const v = snap(key, p[key]);
    if (VALID[key](v)) (out as unknown as Record<string, unknown>)[key] = v;
  }
  return out;
}

/** Defaults overlaid with every valid field of `raw` (e.g. parsed JSON from storage). */
export function sanitize(raw: unknown): Settings {
  return merge({ ...DEFAULT_SETTINGS }, raw);
}

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** localStorage when the browser allows it (private modes and sandboxes may not). */
export function browserStorage(): KeyValueStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export type SettingsListener = (next: Readonly<Settings>, prev: Readonly<Settings>) => void;

export class SettingsStore {
  private value: Settings;
  private readonly listeners = new Set<SettingsListener>();

  constructor(private readonly storage: KeyValueStorage | null = browserStorage()) {
    let stored: unknown = null;
    try {
      stored = JSON.parse(storage?.getItem(SETTINGS_KEY) ?? 'null');
    } catch {
      /* Corrupt entry: start from the defaults. */
    }
    this.value = sanitize(stored);
  }

  get(): Readonly<Settings> {
    return this.value;
  }

  /** Applies the valid fields of `patch`, saves, and notifies listeners if anything changed. */
  set(patch: Partial<Settings>): void {
    const next = merge(this.value, patch);
    if (KEYS.every(k => next[k] === this.value[k])) return;
    const prev = this.value;
    this.value = next;
    try {
      this.storage?.setItem(SETTINGS_KEY, JSON.stringify(next));
    } catch {
      /* Storage full or blocked: the setting still applies for this visit. */
    }
    for (const fn of this.listeners) fn(next, prev);
  }

  reset(): void {
    this.set({ ...DEFAULT_SETTINGS });
  }

  /** Calls `fn` on every change; returns an unsubscribe function. */
  subscribe(fn: SettingsListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}

/** Next value in a list of choices, wrapping around (for keyboard shortcuts). */
export function cycle<T>(list: readonly T[], current: T): T {
  return list[(list.indexOf(current) + 1) % list.length]!;
}
