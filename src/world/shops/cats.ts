/** The neighbourhood's cats, as pixel stamps. Pure module. */
import { darker, lighter, type Picture } from '../../render/picture';

/** `#` fur, `y` eyes, `w` chest and paws, `n` nose. */
const SITTING = [
  '#.....#...',
  '##...##...',
  '#######...',
  '#y###y#...',
  '###n###...',
  '.#####....',
  '.#www#...#',
  '##www##..#',
  '##www##..#',
  '#######.##',
  '#w###w###.',
];
const LOAF = [
  '#...#........',
  '##.##........',
  '#####.####...',
  'y###y######..',
  '#############',
  '#############',
  '.w##w########',
];
const ASLEEP = [
  '...#####....',
  '.########.#.',
  '##########.#',
  '#n#########.',
  '.##########.',
];
const POSES = { sitting: SITTING, loaf: LOAF, asleep: ASLEEP } as const;

export interface Coat {
  fur: number;
  chest?: number;
  eyes?: number;
}
export const COATS = {
  black: { fur: 0x1d1826, eyes: 0xf8df5b },
  ginger: { fur: 0xe08a3c, chest: 0xfff0dc, eyes: 0x3a2418 },
  white: { fur: 0xf4ecf4, chest: 0xffffff, eyes: 0x3f8ad0 },
  grey: { fur: 0x6a6a86, chest: 0xb8b8d0, eyes: 0xa8f080 },
  tuxedo: { fur: 0x2a2438, chest: 0xf4f0fa, eyes: 0x9ff0a0 },
} as const satisfies Record<string, Coat>;

/** A cat with its bottom left corner at (x, y). Black cats need `glow` near 0, or they turn into ghosts. */
export function cat(p: Picture, x: number, y: number, pose: keyof typeof POSES, { fur, chest = fur, eyes = 0xf8df5b }: Coat, glow = 0.4): void {
  p.sprite(x, y, POSES[pose], { '#': [fur, glow], w: [chest, glow], y: [eyes, glow + 0.5], n: [0xf08a9a, glow] });
  // The light comes from above and behind.
  const rows = POSES[pose];
  for (let i = 0; i < rows[0]!.length; i++) {
    const top = rows.findIndex(r => r[i] === '#');
    if (top >= 0) p.px(x + i, y + rows.length - 1 - top, lighter(fur, 0.22), glow);
  }
  if (pose !== 'sitting') p.rect(x + 1, y, rows.at(-1)!.length - 2, 1, darker(fur, 0.3), glow);
}
