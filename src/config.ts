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
  /** Playable blocks per side. Small on purpose: detail over sprawl. */
  blocks: 5,
  /** Decorative (non-collidable) block rings drawn beyond the city limit. */
  backdropRings: 2,
  blockSize: 36,
  /** Two lanes. Narrow, so that both rows of shops are always in the picture. */
  roadWidth: 9,
  sidewalk: 3,
  /** Grid coordinates of the open central plaza. */
  plaza: [2, 2] as const,
} as const;

/** Beats per minute at Afterglow. The music, its lights and everybody who dances to it keep the same time. */
export const CLUB_BPM = 124;

export const PLAYER = {
  radius: 0.4,
  walkSpeed: 4.6,
  sprintSpeed: 9,
  accel: 30,
  jumpSpeed: 6.2,
  gravity: 19,
  interactRange: 3.6,
} as const;

export interface CameraView {
  readonly fov: number;
  /** Nearest thing the lens can see, in metres. */
  readonly near: number;
  /**
   * Dollhouse cross-section: the near plane follows the boom, so everything
   * more than this many metres in front of the courier (toward the lens) is
   * cut off. Leave it out to see everything.
   */
  readonly clipAhead?: number;
  readonly distance: number;
  readonly minDistance: number;
  readonly maxDistance: number;
  readonly pitch: number;
  readonly minPitch: number;
  readonly maxPitch: number;
  /** Height of the point the lens looks at, plus how much it rises per metre of distance. */
  readonly lookHeight: number;
  readonly lookRise: number;
  /** Radius of the see-through window around the courier, at the lens and at the courier, in metres. */
  readonly window: readonly [number, number];
  /** Things in the street fade out between these two distances from the lens. */
  readonly nearFade: readonly [number, number];
  /** Depth of field: sharp zone around the focus plane, in metres. */
  readonly focusRange: number;
  /** Tilt-shift band strength toward the top/bottom of the frame. */
  readonly tilt: number;
}

export const CAMERA = {
  /**
   * Low over the pavement, so that the picture is mostly city: signs, lit
   * windows and the street running off into the haze. Houses in the way leave
   * the set (see Stagehand).
   */
  street: {
    fov: 38, near: 0.6, distance: 12.5, minDistance: 7, maxDistance: 24, pitch: 0.09, minPitch: 0.02, maxPitch: 1.15,
    lookHeight: 0.95, lookRise: 0.14, window: [0.05, 1.7], nearFade: [4, 5.4], focusRange: 30, tilt: 0,
  },
  /**
   * Dollhouse: the room shell faces inward, so from outside the camera sees
   * straight through the near wall and ceiling into the set.
   */
  interior: {
    fov: 34, near: 0.5, clipAhead: 4.5, distance: 12, minDistance: 8, maxDistance: 16, pitch: 0.56, minPitch: 0.35, maxPitch: 1.1,
    lookHeight: 1.2, lookRise: 0, window: [1.75, 1.3], nearFade: [-2, -1], focusRange: 4, tilt: 0.2,
  },
} as const satisfies Record<string, CameraView>;

/** Title screen: the camera circles the koi pond inside the ring of street lamps. Metres, degrees for the lens, radians, seconds. */
export const TITLE_SHOT = {
  radius: 14.8,
  height: 5.2,
  /** How far it rises and sinks on the way around. */
  bob: 0.8,
  lookHeight: 4.4,
  fov: 42,
  near: 3,
  /** Where the orbit starts (the arcade is in the back), and how fast it turns: once around takes two minutes. */
  from: 0.35,
  turn: 0.05,
  focusRange: 14,
  tilt: 0.2,
  /** Time to swing down to the courier once the game starts, if the camera is already on that side of the pond. */
  handover: 2.3,
} as const;

export const RENDER = {
  /**
   * Target render height in pixels. The default pixel scale is picked so the
   * frame is about this tall (720p → 2×, 1080p → 3×, 1440p → 4×): chunky
   * enough that the 3D scene reads as pixel art. The adaptive scaler may go
   * chunkier still on weak GPUs.
   */
  targetHeight: 360,
  /** Row target of the previous HD-2D look (kept for the look comparison). */
  hd2dTargetHeight: 540,
  pixelScales: [1, 2, 3, 4] as const,
  /** Default render cap (Options can lower it). Smooth, even pacing beats a jittery 90+. */
  maxFps: 60,
  /** Floor at the default cap: below it the adaptive scaler makes pixels chunkier. Lower caps scale it down. */
  minFps: 45,
  /** Posterize levels per channel (with ordered dither): subtle, just enough to kill banding. */
  colorLevels: 64,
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
  // A downtown square: four venues face the plaza, two more around the corner.
  { id: 'noodle', name: 'NEON NOODLES', subtitle: 'HOT BROTH · OPEN LATE', color: 'orange', block: [1, 2], face: 'e', height: 11 },
  { id: 'arcade', name: 'PIXEL PALACE', subtitle: 'INSERT COIN · STAY AWHILE', color: 'magenta', block: [2, 1], face: 's', height: 14 },
  { id: 'hacker', name: 'NULL SPACE', subtitle: 'ACCESS GRANTED', color: 'green', block: [3, 3], face: 'n', height: 22 },
  { id: 'shop', name: '24/7 MART', subtitle: 'EVERYTHING YOU NEED', color: 'yellow', block: [1, 1], face: 's', height: 9 },
  { id: 'apartment', name: 'HOME / 08', subtitle: 'YOUR LITTLE CORNER', color: 'purple', block: [2, 3], face: 'n', height: 38 },
  { id: 'club', name: 'AFTERGLOW', subtitle: 'TONIGHT IS YOURS', color: 'cyan', block: [3, 2], face: 'w', height: 16 },
] as const satisfies readonly LandmarkDef[];

/** One of the six places with a door. */
export type Landmark = (typeof LANDMARKS)[number];
export type LandmarkId = Landmark['id'];
