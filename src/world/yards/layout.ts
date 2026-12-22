/**
 * The strips of pavement beside the six venues, two each: who has moved in,
 * what stands where, and what you can do with it. Pure module.
 *
 * A yard is 14 metres long and 5 deep. In its own space x runs along the
 * venue's side wall, from the middle toward the street with the entrance, and
 * z out from the wall. The last metres before that street belong to the
 * vending machines (see cityLayout.ts).
 */
import type { Face, LandmarkId } from '../../config';
import type { Box } from '../../core/Collision';
import type { LandmarkPlacement } from '../cityLayout';
import { towerFaces } from '../faces';

export const YARD = { long: 14, deep: 5, vending: 4.4 } as const;

/** Everything that stands in a yard. See things.ts for what it looks like. */
export type ThingKind =
  | 'capsules' | 'claw' | 'dance' | 'booth'
  | 'canopy' | 'table' | 'cart' | 'supplies'
  | 'scooter' | 'noParking' | 'speakers' | 'queue'
  | 'bikeShed' | 'lockers' | 'trolley'
  | 'octopus' | 'springKoi' | 'sandbox' | 'tree' | 'laundry' | 'sunflowers' | 'tomatoes'
  | 'screens' | 'sofa' | 'racks' | 'mast' | 'generator' | 'fence' | 'keepOut';

/** x from, x to, z from, z to, around the thing's own middle. */
type Rect = readonly [x0: number, x1: number, z0: number, z1: number];

/**
 * Metres along the wall and out from it, and which parts of that you bump into
 * (all of it, unless it says otherwise). Those parts are the same on the left
 * and on the right, because the things in a mirrored yard are not mirrored.
 */
export const SIZE: Record<ThingKind, { w: number; d: number; solid?: readonly Rect[] }> = {
  capsules: { w: 5, d: 0.6 },
  claw: { w: 1.05, d: 1 },
  dance: { w: 2.4, d: 2.3 },
  booth: { w: 2.8, d: 1.5 },
  canopy: { w: 7.2, d: 3.8, solid: [[-3.5, -3.36, -1.6, -1.46], [3.36, 3.5, -1.6, -1.46], [-3.5, -3.36, 1.46, 1.6], [3.36, 3.5, 1.46, 1.6]] },
  table: { w: 1.9, d: 1.8, solid: [[-0.62, 0.62, -0.4, 0.4]] },
  cart: { w: 2.9, d: 1.5 },
  supplies: { w: 2.2, d: 0.8 },
  scooter: { w: 0.64, d: 1.74 },
  noParking: { w: 0.4, d: 0.4 },
  speakers: { w: 4.6, d: 1.1 },
  queue: { w: 5.2, d: 0.3 },
  bikeShed: { w: 6.2, d: 2 },
  lockers: { w: 5.1, d: 0.62 },
  trolley: { w: 0.8, d: 1.1 },
  octopus: { w: 5.6, d: 4.2, solid: [[-1.45, 1.45, -1.95, 0.9], [-2.75, 2.75, -1.9, 0.1], [-2.08, -0.9, 0.1, 2.08], [0.9, 2.08, 0.1, 2.08]] },
  springKoi: { w: 0.6, d: 1.3 },
  sandbox: { w: 2, d: 1.5, solid: [] },
  tree: { w: 2.8, d: 2.8, solid: [[-1.35, 1.35, -0.8, 0.8], [-0.8, 0.8, -1.35, 1.35]] },
  laundry: { w: 3.6, d: 0.3, solid: [[-1.86, -1.7, -0.08, 0.08], [1.7, 1.86, -0.08, 0.08]] },
  sunflowers: { w: 1.7, d: 0.8 },
  tomatoes: { w: 1.7, d: 0.8 },
  screens: { w: 5, d: 1.3 },
  sofa: { w: 2.3, d: 1 },
  racks: { w: 2.6, d: 0.8 },
  mast: { w: 1.1, d: 1.1 },
  generator: { w: 1.5, d: 0.8 },
  fence: { w: 3, d: 0.12 },
  keepOut: { w: 3, d: 0.12 },
};

export interface Thing {
  kind: ThingKind;
  x: number;
  z: number;
  /** Counter-clockwise, 0 looks away from the wall. */
  turn?: number;
  color?: number;
}

export type YardSound = 'blip' | 'buy' | 'coin' | 'drop' | 'honk' | 'hack';

/** Something to do. Every use says the next line. */
export interface Use {
  x: number;
  z: number;
  radius: number;
  label: string;
  lines: readonly string[];
  sound: YardSound;
  /** Makes the courier jump for joy. */
  cheer?: boolean;
}

/** Somebody who hangs around here. */
export interface Guest {
  x: number;
  z: number;
  /** Above the pavement on a dance floor, below it when they sit. */
  y?: number;
  /** Like a thing's: 0 looks away from the wall. */
  turn: number;
  doing: 'still' | 'looking' | 'dancing';
  umbrella?: boolean;
}

/** Light on the ground, `w` × `d` metres. With `lamp`, a real light hangs at that height as well. */
export interface Glow {
  x: number;
  z: number;
  w: number;
  d: number;
  color: number;
  strength: number;
  lamp?: number;
}

export interface YardPlan {
  venue: LandmarkId;
  /** The side of the building it is on. */
  side: Face;
  things: readonly Thing[];
  uses: readonly Use[];
  glows: readonly Glow[];
  guests?: readonly Guest[];
}

export const YARDS = {
  // ── Pixel Palace ──
  capsules: {
    venue: 'arcade', side: 'w',
    things: [
      { kind: 'capsules', x: -0.4, z: 0.4 },
      { kind: 'claw', x: -4, z: 0.66, color: 0xff5aa8 },
      { kind: 'claw', x: -5.3, z: 0.66, color: 0x3fc8e0 },
    ],
    uses: [
      { x: -0.4, z: 1.3, radius: 2, label: 'TURN A HANDLE', sound: 'coin', lines: ['A TINY OCTOPUS ON A KEYRING.', 'THE SAME TINY OCTOPUS AGAIN.', 'A CHAIR FOR SOMEBODY 4 CM TALL.', 'STICKERS. HALF OF THEM ARE CATS.', 'IT IS EMPTY. THAT MUST BE THE RARE ONE.'] },
      { x: -4.65, z: 1.7, radius: 1.5, label: 'TRY THE CLAW', sound: 'drop', lines: ['THE CLAW IS MOSTLY DECORATION.', 'IT HAD IT. IT LET GO. IT MEANT TO.', 'YOU WON A BEAR. THE BEAR IS STUCK.'] },
    ],
    glows: [{ x: -0.4, z: 1.5, w: 6.4, d: 3.4, color: 0xffd0f0, strength: 0.4, lamp: 1.7 }, { x: -4.6, z: 1.9, w: 3.6, d: 2.8, color: 0xff7ac0, strength: 0.32 }],
    guests: [{ x: 0.9, z: 1.35, turn: Math.PI, doing: 'still', umbrella: true }, { x: -5.2, z: 1.75, turn: Math.PI, doing: 'still' }],
  },
  photos: {
    venue: 'arcade', side: 'e',
    things: [
      { kind: 'booth', x: -4.6, z: 0.95 },
      { kind: 'dance', x: 0.6, z: 1.4 },
      { kind: 'claw', x: -2.3, z: 0.66, color: 0xf8c030 },
    ],
    uses: [
      { x: -4.2, z: 2.2, radius: 1.7, label: 'TAKE A PHOTO', sound: 'blip', lines: ['FOUR SMALL PICTURES. YOU BLINKED IN THREE.', 'IT DREW CAT EARS ON YOU. IT WAS RIGHT.', 'SOMEBODY ELSE IS IN THE LAST ONE.'] },
      { x: 0.6, z: 3, radius: 1.7, label: 'DANCE', sound: 'coin', cheer: true, lines: ['PERFECT! THE CROWD OF ONE GOES WILD.', 'NEW HIGH SCORE. THE OLD ONE WAS YOURS.', 'YOUR SHOES ARE FULL OF RAIN. GREAT!'] },
    ],
    glows: [{ x: 0.6, z: 2, w: 4.6, d: 4.4, color: 0xc88aff, strength: 0.45, lamp: 1.9 }, { x: -4.4, z: 2.2, w: 4, d: 3, color: 0xffe0f0, strength: 0.4 }],
    guests: [{ x: 0.05, z: 2, y: 0.14, turn: Math.PI, doing: 'dancing' }, { x: -2.9, z: 2.5, turn: -2.4, doing: 'looking', umbrella: true }],
  },

  // ── Neon Noodles ──
  tables: {
    venue: 'noodle', side: 's',
    things: [
      { kind: 'canopy', x: -2.6, z: 2.6 },
      { kind: 'table', x: -4.8, z: 2.5 },
      { kind: 'table', x: -2.5, z: 2.8 },
      { kind: 'table', x: -0.2, z: 2.4 },
      { kind: 'supplies', x: 2.6, z: 0.5 },
    ],
    uses: [{ x: -2.5, z: 3.6, radius: 2.2, label: 'ORDER A BOWL', sound: 'buy', lines: ['MISO, EXTRA EGG. THE NIGHT LOOKS DIFFERENT NOW.', 'THE COOK SAYS YOU ARE TOO THIN. HERE IS MORE.', 'YOU BURNED YOUR TONGUE. WORTH IT.'] }],
    glows: [{ x: -2.6, z: 2.6, w: 8.6, d: 5.4, color: 0xffa050, strength: 0.42, lamp: 2.1 }],
    guests: [{ x: -2.16, z: 2.12, y: -0.32, turn: 0, doing: 'still' }, { x: -5.16, z: 1.8, y: -0.32, turn: 0.3, doing: 'looking' }],
  },
  cart: {
    venue: 'noodle', side: 'n',
    things: [
      { kind: 'cart', x: -1.8, z: 2.2 },
      { kind: 'supplies', x: -5.4, z: 0.5 },
      { kind: 'supplies', x: 1.4, z: 0.5 },
    ],
    uses: [{ x: -1.8, z: 3.7, radius: 1.9, label: 'BUY A SKEWER', sound: 'buy', lines: ['RADISH, EGG, SOMETHING ROUND. DO NOT ASK.', 'THE BROTH HAS BEEN COOKING SINCE 1987.', 'THE LUCKY CAT WAVED. THAT IS A YES.'] }],
    glows: [{ x: -1.8, z: 3, w: 6, d: 4.6, color: 0xff9a48, strength: 0.5, lamp: 1.9 }],
    guests: [{ x: -2.65, z: 3, turn: Math.PI, doing: 'still' }, { x: -1.5, z: 0.9, turn: 0, doing: 'still' }],
  },

  // ── Afterglow ──
  speakers: {
    venue: 'club', side: 'n',
    things: [
      { kind: 'speakers', x: -4.4, z: 0.7 },
      { kind: 'queue', x: -4.2, z: 3.4 },
    ],
    uses: [{ x: -4.4, z: 2.1, radius: 2.4, label: 'STAND IN FRONT OF THE BASS', sound: 'drop', lines: ['YOUR TEETH ARE DANCING.', 'EVEN THE PUDDLES KEEP TIME.', 'YOU WILL HEAR THIS AGAIN TOMORROW, FROM INSIDE.'] }],
    glows: [{ x: -4.4, z: 2, w: 7, d: 4.4, color: 0x42e8e0, strength: 0.36, lamp: 1.8 }],
    guests: [{ x: -5.4, z: 2.2, turn: Math.PI, doing: 'dancing' }, { x: -3.5, z: 2.5, turn: 2.6, doing: 'dancing' }, { x: -1.1, z: 3.4, turn: -Math.PI / 2, doing: 'looking', umbrella: true }],
  },
  scooters: {
    venue: 'club', side: 's',
    things: [
      { kind: 'scooter', x: -6, z: 1.3, turn: 0.3, color: 0x42d8d0 },
      { kind: 'scooter', x: -4.7, z: 1.3, turn: 0.3, color: 0xf04f98 },
      { kind: 'scooter', x: -3.4, z: 1.3, turn: 0.34, color: 0xf8f0e0 },
      { kind: 'scooter', x: -2.1, z: 1.3, turn: 0.27, color: 0xf8c030 },
      { kind: 'scooter', x: 0.7, z: 1.3, turn: 0.3, color: 0x7a5af0 },
      { kind: 'noParking', x: -0.7, z: 0.5 },
    ],
    uses: [{ x: -2.6, z: 2.6, radius: 2.4, label: 'HONK', sound: 'honk', lines: ['A WINDOW OPENED. A WINDOW CLOSED.', 'THREE OTHERS HONKED BACK. FRIENDS!', 'THE SIGN SAYS NO PARKING. THE SCOOTERS SAY NO READING.'] }],
    glows: [{ x: -4, z: 1.5, w: 6.4, d: 3, color: 0xb06af8, strength: 0.34, lamp: 1.2 }],
    guests: [{ x: -1.35, z: 2.4, turn: -2.4, doing: 'looking', umbrella: true }],
  },

  // ── 24/7 Mart ──
  lockers: {
    venue: 'shop', side: 'e',
    things: [
      { kind: 'lockers', x: -3.6, z: 0.42 },
      { kind: 'trolley', x: -0.55, z: 1, turn: 0.4 },
    ],
    uses: [{ x: -3.6, z: 1.4, radius: 2.3, label: 'CHECK THE LOCKERS', sound: 'blip', lines: ['NUMBER 8 IS YOURS. IT HOLDS A NOTE: HI.', 'SOMEBODY SENT THEMSELVES A CACTUS.', 'NUMBER 14 IS HUMMING. IT IS NOT YOUR SHIFT.'] }],
    glows: [{ x: -3.6, z: 1.6, w: 6.6, d: 3.4, color: 0xfff0b0, strength: 0.42, lamp: 1.9 }],
    guests: [{ x: -2.1, z: 1.15, turn: Math.PI, doing: 'still' }],
  },
  bicycles: {
    venue: 'shop', side: 'w',
    things: [{ kind: 'bikeShed', x: -3.6, z: 1.3 }],
    uses: [{ x: -3.6, z: 2.9, radius: 2.4, label: 'RING A BELL', sound: 'coin', lines: ['DING. NOBODY MOVED. IT IS A BIKE SHED.', 'DING DING. A PIGEON FILED A COMPLAINT.', 'THE THIRD BELL IS OUT OF TUNE.'] }],
    glows: [{ x: -3.6, z: 1.6, w: 7.4, d: 4, color: 0xcfe8ff, strength: 0.4, lamp: 2 }],
  },

  // ── Home / 08 ──
  playground: {
    venue: 'apartment', side: 'e',
    things: [
      { kind: 'octopus', x: -3.4, z: 2.4 },
      { kind: 'springKoi', x: 0.7, z: 3.6, turn: 0.5 },
      { kind: 'sandbox', x: 1.6, z: 1.5 },
    ],
    uses: [
      { x: 0.7, z: 3.6, radius: 1.5, label: 'BOUNCE', sound: 'drop', cheer: true, lines: ['UP. DOWN. UP. YOU ARE STILL ON SHIFT, YOU KNOW.', 'THE KOI IS FASTER THAN IT LOOKS.'] },
      { x: -3.4, z: 4.4, radius: 1.8, label: 'SAY HELLO TO THE OCTOPUS', sound: 'blip', lines: ['IT HAS EIGHT ARMS AND TWO OF THEM ARE SLIDES.', 'KIDS CALL IT MISTER TAKO. SO DO THEIR PARENTS.', 'THE SLIDE IS WET. THE SLIDE IS VERY FAST.'] },
    ],
    glows: [{ x: -3, z: 3, w: 7.6, d: 5.4, color: 0xffb090, strength: 0.34, lamp: 3.4 }],
    guests: [{ x: -0.7, z: 3.5, turn: -1.9, doing: 'looking', umbrella: true }],
  },
  garden: {
    venue: 'apartment', side: 'w',
    things: [
      { kind: 'tree', x: -4.9, z: 2.6 },
      { kind: 'tomatoes', x: -2.6, z: 0.6 },
      { kind: 'laundry', x: 0.2, z: 0.9 },
      { kind: 'sunflowers', x: 3.2, z: 0.6 },
    ],
    uses: [
      { x: -4.9, z: 4.4, radius: 1.8, label: 'LOOK UP', sound: 'blip', lines: ['IT BLOOMS ALL YEAR. SOMEBODY PLUGGED IT IN.', 'A PETAL LANDED ON YOUR NOSE. THAT IS LUCK.'] },
      { x: 0.2, z: 1.8, radius: 1.6, label: 'FEEL THE LAUNDRY', sound: 'blip', lines: ['HANGING HERE SINCE MONDAY. RAINING SINCE SUNDAY.', 'STILL WET. WETTER, IN FACT.'] },
    ],
    glows: [{ x: -4.9, z: 2.6, w: 6.6, d: 5.6, color: 0xff9ad0, strength: 0.42, lamp: 2.6 }],
    guests: [{ x: -3.1, z: 4.2, turn: -2.4, doing: 'still', umbrella: true }],
  },

  // ── Null Space ──
  screens: {
    venue: 'hacker', side: 'e',
    things: [
      { kind: 'screens', x: -2.6, z: 0.85 },
      { kind: 'sofa', x: -2.6, z: 3.9, turn: Math.PI - 0.12 },
    ],
    uses: [{ x: -2.6, z: 2.5, radius: 1.9, label: 'CHANGE THE CHANNEL', sound: 'hack', lines: ['CHANNEL 3: RAIN. CHANNEL 4: MORE RAIN.', 'IT IS SHOWING A SOFA. IT IS THIS SOFA.', 'THE EYE BLINKED FIRST. YOU WIN.', 'SOMEBODY IS SELLING UMBRELLAS IN 1994.'] }],
    glows: [{ x: -2.6, z: 2.2, w: 7, d: 4.4, color: 0x9ae8ff, strength: 0.42, lamp: 1.7 }],
    guests: [{ x: -2.15, z: 3.84, y: -0.38, turn: Math.PI, doing: 'still' }],
  },
  antennas: {
    venue: 'hacker', side: 'w',
    things: [
      { kind: 'mast', x: -6.2, z: 1.2 },
      { kind: 'racks', x: -3.9, z: 0.6 },
      { kind: 'generator', x: -1.4, z: 0.6 },
      { kind: 'keepOut', x: -3.7, z: 3.4 },
      { kind: 'fence', x: -0.7, z: 3.4 },
      { kind: 'fence', x: 0.8, z: 1.9, turn: Math.PI / 2 },
    ],
    uses: [{ x: -6.1, z: 2.6, radius: 1.6, label: 'LISTEN IN', sound: 'hack', lines: ['A TAXI, A LULLABY, AND SOMEBODY COUNTING DOWN.', 'THE MOON SAYS HELLO. IT IS A RECORDING.', 'YOUR OWN VOICE, FROM TOMORROW: BRING SOCKS.'] }],
    glows: [{ x: -3.6, z: 1.8, w: 6.6, d: 3.4, color: 0x65f69a, strength: 0.32, lamp: 1.8 }],
    guests: [{ x: -3.5, z: 1.7, turn: Math.PI, doing: 'still' }],
  },
} as const satisfies Record<string, YardPlan>;

export type YardId = keyof typeof YARDS;
export const YARD_IDS = Object.keys(YARDS) as YardId[];

export interface Yard {
  id: YardId;
  /** Foot of the venue's side wall, in its middle. */
  x: number;
  z: number;
  /** Turned so that local +z points away from the wall. */
  rotY: number;
  /** Which way along local x the entrance is: a yard on the other side of a house is laid out the other way around. */
  entrance: 1 | -1;
}

const NORMAL: Record<Face, readonly [x: number, z: number]> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

export function placeYards(landmarks: readonly LandmarkPlacement[]): Yard[] {
  return YARD_IDS.map(id => {
    const { venue, side } = YARDS[id];
    const house = landmarks.find(l => l.def.id === venue)!;
    const [nx, nz] = NORMAL[side];
    const wall = towerFaces(house).find(f => f.n.x === nx && f.n.z === nz)!;
    const entrance = wall.a.x * house.front.x + wall.a.z * house.front.z > 0 ? 1 : -1;
    const mid = wall.width / 2;
    return { id, x: wall.o.x + wall.a.x * mid, z: wall.o.z + wall.a.z * mid, rotY: wall.rotY, entrance };
  });
}

/** Where a spot of a yard is in the city. */
export function inYard(y: Yard, x: number, z: number): { x: number; z: number } {
  const [c, s] = [Math.cos(y.rotY), Math.sin(y.rotY)];
  const along = x * y.entrance;
  return { x: y.x + along * c + z * s, z: y.z - along * s + z * c };
}

/** What you bump into, as boxes along the city's axes. */
export function yardSolids(y: Yard): Box[] {
  return (YARDS[y.id].things as readonly Thing[]).flatMap(({ kind, x, z, turn = 0 }) => {
    const { w, d, solid = [[-w / 2, w / 2, -d / 2, d / 2]] } = SIZE[kind];
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    return (solid as readonly Rect[]).map(([x0, x1, z0, z1]) => {
      const corners = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([px, pz]) => inYard(y, x + px! * c + pz! * s, z - px! * s + pz! * c));
      const [xs, zs] = [corners.map(p => p.x), corners.map(p => p.z)];
      return { minX: Math.min(...xs), minZ: Math.min(...zs), maxX: Math.max(...xs), maxZ: Math.max(...zs) };
    });
  });
}
