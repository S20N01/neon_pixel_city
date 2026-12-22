/** The nine cats that live in the street: who they are, and where tonight finds them. Pure module. */
import { Rng } from '../core/rng';
import { SIDEWALK_HEIGHT, type CityLayout } from './cityLayout';
import type { ClutterKind } from './clutterLayout';

export interface Stray {
  name: string;
  fur: number;
  /** Chest and paws. */
  bib: number;
  eyes: number;
  /** What it does when you pet it. */
  says: string;
}

export const STRAYS: readonly Stray[] = [
  { name: 'KOI', fur: 0xf0a868, bib: 0xfff4e8, eyes: 0x8af0c0, says: 'ONLY LOOKING AT THE FISH. HONESTLY.' },
  { name: 'SOOT', fur: 0x262236, bib: 0x262236, eyes: 0xffd84a, says: 'YOU ALMOST DID NOT SEE THIS ONE.' },
  { name: 'MIKAN', fur: 0xe8802c, bib: 0xffe8cc, eyes: 0x9ff080, says: 'WARM, ROUND AND ORANGE.' },
  { name: 'MOCHI', fur: 0xf0e8f0, bib: 0xffffff, eyes: 0x6ac8ff, says: 'SOFTER THAN IT LOOKS. IT LOOKS SOFT.' },
  { name: 'PIXEL', fur: 0x747a9a, bib: 0xd0d4e8, eyes: 0xff6ac0, says: 'LOW RESOLUTION, HIGH OPINION OF ITSELF.' },
  { name: 'WASABI', fur: 0x5a5248, bib: 0xe8dcc4, eyes: 0x65f69a, says: 'SMALL AMOUNTS ONLY.' },
  { name: 'TAXI', fur: 0xf0c040, bib: 0xfff0c0, eyes: 0x5af0e8, says: 'NOT AVAILABLE FOR RIDES.' },
  { name: 'NORI', fur: 0x2f3a3a, bib: 0xf0f0e8, eyes: 0xffa04a, says: 'WRAPS ITSELF AROUND YOUR ANKLES.' },
  { name: 'STATIC', fur: 0x9a92b8, bib: 0xf0ecff, eyes: 0xf8f07a, says: 'IT GAVE YOU A SMALL SHOCK.' },
];

export interface Perch {
  x: number;
  y: number;
  z: number;
  /** Turned so that local +z is where the cat looks. */
  rotY: number;
}

/** Things a cat would sit on, and where on them: along the wall, height, and out from the wall. */
const SEATS: Partial<Record<ClutterKind, readonly [u: number, y: number, out: number]>> = {
  crates: [-0.2, 0.6, 0.26],
  boxes: [-0.04, 0.66, 0.26],
};

/** Each cat has the street to itself for this many metres around. */
const TERRITORY = 40;

/** One perch per cat. The first is on the rim of the pond, the others spread out from there. */
export function placeStrays(layout: Pick<CityLayout, 'clutter' | 'plaza'>, seed: number): Perch[] {
  const rng = new Rng(seed);
  const { x, z, radius } = layout.plaza;
  const a = 0.62;
  const rim = radius + 0.28;
  const perches: Perch[] = [{ x: x + Math.sin(a) * rim, y: SIDEWALK_HEIGHT + 1.02, z: z + Math.cos(a) * rim, rotY: a + Math.PI * 0.86 }];
  const seats = layout.clutter.flatMap(t => {
    const seat = SEATS[t.kind];
    if (!seat) return [];
    const [u, y, out] = seat;
    const [c, s] = [Math.cos(t.rotY), Math.sin(t.rotY)];
    return [{ x: t.x + u * c + out * s, y: SIDEWALK_HEIGHT + y, z: t.z - u * s + out * c, rotY: t.rotY + rng.range(-0.3, 0.3) }];
  });
  while (perches.length < STRAYS.length && seats.length) {
    const nearest = (p: Perch): number => Math.min(...perches.map(q => Math.hypot(p.x - q.x, p.z - q.z)));
    const appeal = (p: Perch): number => Math.min(nearest(p), TERRITORY) - Math.hypot(p.x - x, p.z - z) * 0.1;
    const next = seats.reduce((best, p) => (appeal(p) > appeal(best) ? p : best));
    perches.push(next);
    seats.splice(seats.indexOf(next), 1);
  }
  return perches;
}
