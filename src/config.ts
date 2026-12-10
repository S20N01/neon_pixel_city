/**
 * Single source of truth for tunables. Everything visual or gameplay-related
 * that a designer might want to tweak lives here, not inside systems.
 */

export const NEON = {
  cyan: 0x42e8e0,
  magenta: 0xf04fa8,
  purple: 0x9b5de5,
  yellow: 0xf8df5b,
  orange: 0xff955c,
  red: 0xf05d6c,
  green: 0x65d68a,
  blue: 0x3979d8,
} as const;
export type NeonKey = keyof typeof NEON;
export const NEON_KEYS = Object.keys(NEON) as NeonKey[];

export const CITY = {
  seed: 0x5eed_c17,
  /** Playable blocks per side. */
  blocks: 7,
  /** Decorative (non-collidable) block rings drawn beyond the city limit. */
  backdropRings: 3,
  blockSize: 36,
  roadWidth: 12,
  sidewalk: 3,
  /** Grid coordinates of the open central plaza. */
  plaza: [3, 3] as const,
} as const;

export const PLAYER = {
  radius: 0.4,
  walkSpeed: 4.6,
  sprintSpeed: 9,
  accel: 30,
  jumpSpeed: 6.2,
  gravity: 19,
  interactRange: 3.6,
} as const;

export const CAMERA = {
  fov: 62,
  distance: 7,
  minDistance: 2.5,
  maxDistance: 16,
  pitch: 0.32,
  minPitch: -0.15,
  maxPitch: 1.25,
  lookHeight: 1.5,
} as const;

export const RENDER = {
  /** Screen pixels per rendered pixel. Higher = chunkier and faster. */
  defaultPixelScale: 3,
  pixelScales: [2, 3, 4, 5] as const,
  /** Frame-time budget (ms) before the adaptive scaler chunks pixels up. */
  frameBudgetMs: 24,
  colorLevels: 28,
} as const;

export const TIME = {
  /** Real seconds for one full 20:00 → 05:00 → 20:00 night loop. */
  cycleSeconds: 420,
  startHour: 21.5,
} as const;

export type Face = 'n' | 's' | 'e' | 'w';

export interface LandmarkDef {
  readonly id: string;
  readonly name: string;
  readonly subtitle: string;
  readonly color: NeonKey;
  readonly block: readonly [number, number];
  /** Which side of the block the entrance faces. n = -z, s = +z, e = +x, w = -x. */
  readonly face: Face;
  readonly height: number;
}

export const LANDMARKS = [
  { id: 'noodle', name: 'NEON NOODLES', subtitle: 'HOT BROTH · OPEN LATE', color: 'orange', block: [1, 1], face: 's', height: 11 },
  { id: 'arcade', name: 'PIXEL PALACE', subtitle: 'INSERT COIN · STAY AWHILE', color: 'magenta', block: [3, 2], face: 's', height: 14 },
  { id: 'hacker', name: 'NULL SPACE', subtitle: 'ACCESS GRANTED', color: 'green', block: [5, 1], face: 'w', height: 22 },
  { id: 'shop', name: '24/7 MART', subtitle: 'EVERYTHING YOU NEED', color: 'yellow', block: [1, 4], face: 'e', height: 9 },
  { id: 'apartment', name: 'HOME / 08', subtitle: 'YOUR LITTLE CORNER', color: 'purple', block: [3, 4], face: 'n', height: 38 },
  { id: 'club', name: 'AFTERGLOW', subtitle: 'TONIGHT IS YOURS', color: 'cyan', block: [5, 5], face: 'w', height: 16 },
] as const satisfies readonly LandmarkDef[];

export type LandmarkId = (typeof LANDMARKS)[number]['id'];
