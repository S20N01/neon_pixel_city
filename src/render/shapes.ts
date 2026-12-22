/**
 * Free shapes for big pictures: polygons, ovals, smooth curves and the
 * strokes along them. Everything is in texels, y up, with hard edges like the
 * rest of our pixels. Pure module.
 */
import type { Picture } from './picture';

export type Point = readonly [x: number, y: number];

/** Fills a polygon. It may be concave; the last corner joins the first. */
export function poly(p: Picture, points: readonly Point[], color: number, look = 0): void {
  const ys = points.map(q => q[1]);
  for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(p.height - 1, Math.ceil(Math.max(...ys))); y++) {
    // Where the outline crosses the middle of this row.
    const at: number[] = [];
    points.forEach(([x0, y0], i) => {
      const [x1, y1] = points[(i + 1) % points.length]!;
      const mid = y + 0.5;
      if (y0 <= mid !== y1 <= mid) at.push(x0 + ((mid - y0) / (y1 - y0)) * (x1 - x0));
    });
    at.sort((a, b) => a - b);
    for (let k = 0; k + 1 < at.length; k += 2) {
      const from = Math.round(at[k]!);
      p.rect(from, y, Math.round(at[k + 1]!) - from, 1, color, look);
    }
  }
}

/** A filled oval, turned counter-clockwise by `turn`. */
export function oval(p: Picture, cx: number, cy: number, rx: number, ry: number, color: number, look = 0, turn = 0): void {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const r = Math.max(rx, ry);
  for (let y = Math.floor(cy - r); y <= cy + r; y++) {
    for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const [dx, dy] = [x + 0.5 - cx, y + 0.5 - cy];
      const [u, v] = [(dx * c + dy * s) / rx, (dy * c - dx * s) / ry];
      if (u * u + v * v <= 1) p.px(x, y, color, look);
    }
  }
}

/** A smooth path through all the points, `steps` pieces between two of them. */
export function curve(points: readonly Point[], steps = 12, closed = false): Point[] {
  const n = points.length;
  const at = (i: number): Point => (closed ? points[(i + n) % n]! : points[Math.min(n - 1, Math.max(0, i))]!);
  const path: Point[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const blend = (axis: 0 | 1): number =>
        0.5 * (2 * b[axis] + (c[axis] - a[axis]) * t + (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * t * t + (3 * b[axis] - a[axis] - 3 * c[axis] + d[axis]) * t * t * t);
      path.push([blend(0), blend(1)]);
    }
  }
  if (!closed) path.push(points[n - 1]!);
  return path;
}

/** The same path, moved sideways: to the left of where it is going. */
export function beside(path: readonly Point[], by: (t: number) => number): Point[] {
  return path.map(([x, y], i) => {
    const [a, b] = [path[Math.max(0, i - 1)]!, path[Math.min(path.length - 1, i + 1)]!];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const far = by(i / Math.max(1, path.length - 1)) / Math.max(1e-3, Math.hypot(dx, dy));
    return [x - dy * far, y + dx * far];
  });
}

/** A stroke along a path, `r` texels to either side of it. */
export function stroke(p: Picture, path: readonly Point[], r: number | ((t: number) => number), color: number, look = 0): void {
  path.forEach(([x0, y0], i) => {
    const [x1, y1] = path[Math.min(path.length - 1, i + 1)]!;
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let k = 0; k < n; k++) {
      const radius = typeof r === 'number' ? r : r((i + k / n) / Math.max(1, path.length - 1));
      const [x, y] = [x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n];
      if (radius < 0.75) p.px(Math.round(x), Math.round(y), color, look);
      else p.disc(Math.round(x * 2) / 2, Math.round(y * 2) / 2, radius, color, look);
    }
  });
}
