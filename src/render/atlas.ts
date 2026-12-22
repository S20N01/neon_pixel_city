/**
 * Packs many small pictures onto one sheet, so everything wearing them can
 * share a texture and a draw call. Pure module.
 */
import { Picture } from './picture';

/** Each picture is framed by this many copies of its own edge texels: a blurred mip level never shows a neighbour. */
const EDGE = 2;

export interface Sheet {
  picture: Picture;
  /** Bottom-left texel of each packed picture. */
  at: ReadonlyMap<Picture, readonly [x: number, y: number]>;
}

export function packPictures(pictures: Iterable<Picture>): Sheet {
  // Tallest first, in rows: plenty for the few dozen pictures of a room.
  const list = [...new Set(pictures)].sort((a, b) => b.height - a.height || b.width - a.width);
  const area = list.reduce((sum, p) => sum + (p.width + EDGE * 2) * (p.height + EDGE * 2), 0);
  const widest = list.reduce((w, p) => Math.max(w, p.width + EDGE * 2), 1);
  const width = Math.max(widest, 2 ** Math.ceil(Math.log2(Math.sqrt(Math.max(area, 1)))));

  const at = new Map<Picture, readonly [number, number]>();
  let x = 0;
  let y = 0;
  let row = 0;
  for (const p of list) {
    if (x + p.width + EDGE * 2 > width) {
      x = 0;
      y += row;
      row = 0;
    }
    at.set(p, [x + EDGE, y + EDGE]);
    x += p.width + EDGE * 2;
    row = Math.max(row, p.height + EDGE * 2);
  }

  const picture = new Picture(width, Math.max(1, y + row));
  const { texels } = picture;
  for (const [p, [px, py]] of at) {
    for (let j = -EDGE; j < p.height + EDGE; j++) {
      const from = Math.min(Math.max(j, 0), p.height - 1) * p.width;
      const row = p.texels.subarray(from, from + p.width);
      const to = (py + j) * width + px;
      texels.set(row, to);
      texels.fill(row[0]!, to - EDGE, to);
      texels.fill(row[p.width - 1]!, to + p.width, to + p.width + EDGE);
    }
  }
  return { picture, at };
}
