/**
 * Big lettering for the venues' titles: letters on a 5×7 grid, bent out of
 * neon tubes, as hollow outlines, or as solid blocks. Pure module.
 */
import { darker, lighter, mixHex, Picture } from './picture';

/** Rows from the top; the letters differ in width. */
const LETTERS: Readonly<Record<string, readonly string[]>> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['####', '#...', '#...', '###.', '#...', '#...', '####'],
  F: ['####', '#...', '#...', '###.', '#...', '#...', '#...'],
  G: ['.####', '#....', '#....', '#..##', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['#', '#', '#', '#', '#', '#', '#'],
  L: ['#...', '#...', '#...', '#...', '#...', '#...', '####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '##..#', '#.#.#', '#..##', '#..##', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  2: ['.###.', '#...#', '....#', '..##.', '.#...', '#....', '#####'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  7: ['#####', '....#', '...#.', '...#.', '..#..', '..#..', '..#..'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '/': ['...#', '...#', '..#.', '..#.', '.#..', '.#..', '#...'],
  ' ': ['..', '..', '..', '..', '..', '..', '..'],
};
const ROWS = 7;

const rowsOf = (ch: string): readonly string[] => {
  const rows = LETTERS[ch];
  if (!rows) throw new Error(`tubes: no letter for ${ch}`);
  return rows;
};

/** Texels of a title whose strokes are `k` wide. */
export const titleWidth = (text: string, k: number): number => [...text].reduce((w, ch) => w + rowsOf(ch)[0]!.length + 1, -1) * k;
export const titleHeight = (k: number): number => ROWS * k;

/** What a stroke looks like: its colour and look at (x, y) inside the title, for letter number `index`. */
export type Ink = (x: number, y: number, index: number) => readonly [color: number, look: number];

/** Calls `cell` for every stroke cell of the text, with its place in the title and what lies around it. */
function strokes(text: string, k: number, cell: (x: number, y: number, on: (dx: number, dy: number) => boolean, index: number) => void): void {
  let at = 0;
  [...text].forEach((ch, index) => {
    const rows = rowsOf(ch);
    const has = (i: number, j: number): boolean => rows[ROWS - 1 - j]?.[i] === '#';
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < rows[0]!.length; i++) if (has(i, j)) cell((at + i) * k, j * k, (dx, dy) => has(i + dx, j + dy), index);
    at += rows[0]!.length + 1;
  });
}

/** Solid strokes. */
export function blocks(p: Picture, x: number, y: number, text: string, k: number, ink: Ink): void {
  strokes(text, k, (cx, cy, _, index) => {
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) p.px(x + cx + i, y + cy + j, ...ink(cx + i, cy + j, index));
  });
}

/** Glass tubes three texels thick, with a white-hot line running through the middle. */
export function tubes(p: Picture, x: number, y: number, text: string, ink: Ink): void {
  blocks(p, x, y, text, 3, ink);
  strokes(text, 3, (cx, cy, on, index) => {
    const core = (dx: number, dy: number): void => {
      const [color, look] = ink(cx + dx, cy + dy, index);
      p.px(x + cx + dx, y + cy + dy, lighter(color, 0.6), look >= 0 ? look * 1.2 : look);
    };
    core(1, 1);
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) if (on(dx, dy)) core(1 + dx, 1 + dy);
    // Round a corner, the line cuts across it.
    for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) if (on(dx, dy) && !on(dx, 0) && !on(0, dy)) core(1 + dx, 1 + dy);
  });
}

/** Only the edge of each letter: two thin tubes side by side. */
export function outlines(p: Picture, x: number, y: number, text: string, k: number, ink: Ink, inside: number): void {
  strokes(text, k, (cx, cy, on, index) => {
    for (let j = 0; j < k; j++) {
      for (let i = 0; i < k; i++) {
        const [sx, sy] = [i === 0 ? -1 : i === k - 1 ? 1 : 0, j === 0 ? -1 : j === k - 1 ? 1 : 0];
        const edge = (sx !== 0 && !on(sx, 0)) || (sy !== 0 && !on(0, sy)) || (sx !== 0 && sy !== 0 && !on(sx, sy));
        if (edge) p.px(x + cx + i, y + cy + j, ...ink(cx + i, cy + j, index));
        else p.px(x + cx + i, y + cy + j, inside);
      }
    }
  });
}

/** Lights up what is behind the letters: a halo that fades within `reach` texels. */
export function halo(board: Picture, letters: Picture, color: (x: number) => number, reach = 6, strength = 0.42): void {
  const { width, height } = letters;
  // First how far the nearest letter is along each row, then the shortest way over the rows above and below.
  const along = new Uint8Array(width * height).fill(reach + 1);
  for (let y = 0; y < height; y++) {
    for (const [from, step] of [[0, 1], [width - 1, -1]] as const) {
      for (let n = 0, x = from, d = reach + 1; n < width; n++, x += step) {
        d = letters.has(x, y) ? 0 : Math.min(d + 1, reach + 1);
        along[y * width + x] = Math.min(along[y * width + x]!, d);
      }
    }
  }
  for (let y = 0; y < Math.min(board.height, height); y++) {
    for (let x = 0; x < Math.min(board.width, width); x++) {
      if (letters.has(x, y)) continue;
      let near = reach + 1;
      for (let j = Math.max(-reach, -y); j <= Math.min(reach, height - 1 - y); j++) {
        const i = along[(y + j) * width + x]!;
        if (i <= reach) near = Math.min(near, Math.sqrt(i * i + j * j));
      }
      if (near > reach) continue;
      // In steps, the way pixel art fades.
      const k = Math.ceil((1 - near / (reach + 1)) * 4) / 4;
      const o = (y * board.width + x) * 4;
      const under = (board.data[o]! << 16) | (board.data[o + 1]! << 8) | board.data[o + 2]!;
      board.px(x, y, mixHex(under, darker(color(x), 0.25), k * 0.6), strength * k);
    }
  }
}
