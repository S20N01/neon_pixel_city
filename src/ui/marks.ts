/** The marks on the radar and on the big map: places, parcels, the courier, and north. Pure module. */

/** Paints a pixel, counted from the middle of the mark. `edge` pixels are dark, so that a mark stands out on any ground. */
export type Plot = (dx: number, dy: number, edge: boolean) => void;

/** A place. It turns hollow once you have been there. */
export function diamond(radius: number, hollow: boolean, plot: Plot): void {
  for (let y = -radius - 1; y <= radius + 1; y++) {
    for (let x = -radius - 1; x <= radius + 1; x++) {
      const d = Math.abs(x) + Math.abs(y);
      if (d <= radius + 1) plot(x, y, d > radius || (hollow && d < radius));
    }
  }
}

/** The courier: an arrowhead that points up, turned clockwise by `angle`. */
export function arrowhead(angle: number, plot: Plot): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const inside = (dx: number, dy: number): boolean => {
    // A hair less, or rounding takes the tip off at a right angle.
    const x = Math.abs(cos * dx + sin * dy) - 1e-6;
    const y = cos * dy - sin * dx;
    return x <= (y + 5) * 0.42 && y <= 2 + x * 0.6;
  };
  for (let y = -7; y <= 7; y++) {
    for (let x = -7; x <= 7; x++) {
      if (inside(x, y)) plot(x, y, false);
      else if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1)) plot(x, y, true);
    }
  }
}

/** Where the courier's work goes on: a parcel with a ribbon around it. */
export function parcel(plot: Plot): void {
  for (let y = -3; y <= 3; y++) {
    for (let x = -3; x <= 3; x++) {
      const [ax, ay] = [Math.abs(x), Math.abs(y)];
      if (ax + ay < 6) plot(x, y, ax === 3 || ay === 3 || !x || !y);
    }
  }
}

/** The same on the big map, on a pin: `.` dark, `c` cardboard, `r` ribbon. Its tip is in the middle of the last row. */
export const PIN = ['.........', '.cccrccc.', '.cccrccc.', '.rrrrrrr.', '.cccrccc.', '.cccrccc.', '.........', '   .c.   ', '    .    '] as const;

const LETTER_N = ['......', '.#..#.', '.##.#.', '.#.##.', '.#..#.', '.#..#.', '......'];

/** Which way north is: an N on a small plate. */
export function north(plot: Plot): void {
  LETTER_N.forEach((row, y) => [...row].forEach((c, x) => plot(x - 3, y - 3, c === '.')));
}
