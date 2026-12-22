/**
 * What is behind the windows of the towers. Every lit one is a small room
 * with a lamp on the ceiling: the shader follows your line of sight through
 * the glass, so from the street you look up at ceilings, and across the road
 * into somebody's shelves. Some have drawn the curtains, some watch TV, and
 * on a few sills there sits a cat.
 *
 * GLSL only; part of the wall shader (towerMaterial.ts). Lengths in metres.
 */
import { FACADE } from '../world/facade';

/** Rows from the bottom, one bit per texel. */
const bits = (rows: readonly string[]): string => [...rows].reverse().map(r => parseInt(r.replace(/\./g, '0').replace(/#/g, '1'), 2)).join(', ');

const CAT = [
  '.#...#...',
  '.##.##...',
  '.#####...',
  '.#####...',
  '..###....',
  '..####...',
  '.######..',
  '.######.#',
  '.######.#',
  '.########',
];
const PLANT = [
  '..#...#..',
  '#..#.#..#',
  '.#.###.#.',
  '..#####..',
  '#..###..#',
  '.##.#.##.',
  '...###...',
  '....#....',
  '..#####..',
  '..#####..',
  '...###...',
];
const PERSON = [
  '....####....',
  '...######...',
  '...######...',
  '...######...',
  '....####....',
  '.....##.....',
  '...######...',
  '..########..',
  '.##########.',
  '.##########.',
  '.##########.',
  '.##########.',
];

const shape = (name: string, rows: readonly string[]): string => `
const int ${name}[${rows.length}] = int[${rows.length}](${bits(rows)});
/** 1 where the ${name.toLowerCase()} is; p in texels from its bottom left corner. */
bool is${name}(vec2 p) {
  return p.x >= 0.0 && p.y >= 0.0 && p.x < ${rows[0]!.length}.0 && p.y < ${rows.length}.0 && ((${name}[int(p.y)] >> (${rows[0]!.length - 1} - int(p.x))) & 1) == 1;
}`;

/** Needs h21(). */
export const WINDOW_GLSL = /* glsl */ `
${shape('CAT', CAT)}
${shape('PLANT', PLANT)}
${shape('PERSON', PERSON)}

/** Share of a pixel, px metres wide and centred on x, that lies between a and b. */
float span(float x, float a, float b, float px) {
  return clamp((min(x + px * 0.5, b) - max(x - px * 0.5, a)) / px, 0.0, 1.0);
}

/** Colour of the light in a room. */
vec3 lampColor(float r, vec3 tint) {
  if (r < 0.46) return vec3(1.0, 0.5, 0.16);
  if (r < 0.68) return vec3(1.0, 0.7, 0.34);
  if (r < 0.78) return vec3(0.5, 0.78, 1.0);
  if (r < 0.86) return vec3(1.0, 0.24, 0.5);
  if (r < 0.92) return vec3(0.2, 0.9, 0.75);
  return tint;
}

/**
 * Looks from p (metres from the room's lower left corner) into a room of the
 * given size. slope: how far the line of sight moves sideways and up per metre inward.
 */
vec3 roomLight(vec2 p, vec2 slope, vec2 size, vec3 lamp, float own) {
  const float DEEP = 3.0;
  vec2 sides = (step(vec2(0.0), slope) * size - p) / slope;
  float t = min(min(sides.x, sides.y), DEEP);
  vec3 q = vec3(p + slope * t, t);
  q = (floor(q * ${FACADE.texels}.0) + 0.5) / ${FACADE.texels}.0;
  vec3 bulb = vec3(size.x * (0.35 + 0.3 * own), size.y - 0.1, 1.3);
  float near = length(q - bulb);
  float bright = 0.4 + 0.75 / (1.0 + near * near);
  if (t == sides.y && slope.y > 0.0) {
    // Ceiling: a round lamp, a square one, or a strip.
    vec2 d = abs(q.xz - bulb.xz);
    float lampAt = own < 0.4 ? length(d) - 0.34 : own < 0.7 ? max(d.x, d.y) - 0.3 : max(d.x - 0.7, d.y - 0.1);
    return lampAt < 0.0 ? mix(lamp, vec3(1.0), 0.45) * 2.2 : lamp * bright * (lampAt < 0.1 ? 1.3 : 0.95);
  }
  if (t == sides.y) return lamp * vec3(0.5, 0.4, 0.4) * bright;
  if (t == sides.x) return lamp * bright * 0.62;
  // Back wall: a shelf full of things, a picture, or a door.
  vec3 c = lamp * bright * 0.85;
  float what = fract(own * 7.3);
  vec2 at = q.xy - vec2(size.x * 0.2 + fract(own * 3.7) * size.x * 0.2, 0.0);
  if (what < 0.45) {
    if (at.x > 0.0 && at.x < 1.0 && q.y < 2.2) {
      vec2 cell = floor(at * vec2(8.0, 2.6));
      float thing = h21(cell + own * 91.0);
      c *= fract(at.y * 2.6) < 0.16 ? vec3(0.45, 0.3, 0.25) : thing < 0.25 ? vec3(0.3, 0.22, 0.2) : 0.45 + 0.75 * vec3(h21(cell + 3.1), h21(cell + 5.7), h21(cell + 8.3));
    }
  } else if (what < 0.75) {
    if (at.x > 0.1 && at.x < 0.8 && q.y > 1.4 && q.y < 2.0) c *= (at.x < 0.17 || at.x > 0.73 || q.y < 1.47 || q.y > 1.93) ? vec3(0.35) : vec3(h21(vec2(own, 1.0)), 0.7, h21(vec2(own, 2.0))) * 1.2;
  } else if (at.x > 0.0 && at.x < 0.85 && q.y < 2.1) {
    c *= vec3(0.5, 0.42, 0.42);
  }
  return c * (q.y < 0.12 ? 0.55 : 1.0);
}

/**
 * Light coming out of a window. g: where on the glass (0..1 both ways),
 * w: size of the glass in metres, texel: the same in texels from its lower left corner,
 * fine: 1 when single texels can be seen, near: 1 when it is worth looking inside.
 */
vec3 windowLight(vec2 id, vec2 g, vec2 texel, vec2 p, vec2 slope, vec2 size, vec2 w, vec3 tint, float seed, float fine, float near) {
  float own = h21(id * 1.7 + seed * 13.1);
  float kind = h21(id * 3.1 + seed);
  vec3 lamp = lampColor(h21(id * 2.3 + seed * 5.9), tint);
  float bright = 0.7 + 0.75 * own * own;
  // From far away a room is one colour, lighter at the top where the lamp is.
  vec3 c = lamp * (0.62 + 0.3 * g.y);
  if (near > 0.0) c = mix(c, roomLight(p, slope, size, lamp, own), near);
  vec2 sill = texel - vec2(floor(own * (w.x * ${FACADE.texels}.0 - 12.0)), 0.0);

  if (kind < 0.2) {
    // Curtains pulled to the sides.
    float edge = 0.2 + 0.12 * own;
    float cloth = max(1.0 - span(g.x, edge, 1.0 - edge, 0.02), 0.0);
    float fold = mix(0.85, 0.7 + 0.3 * step(0.5, fract(texel.x * 0.5)), fine);
    c = mix(c, lamp * mix(vec3(0.75, 0.4, 0.45), vec3(0.4, 0.5, 0.75), step(0.5, own)) * 0.6 * fold, cloth);
  } else if (kind < 0.36) {
    // Blinds, let down as far as somebody liked.
    float down = 0.25 + 0.75 * h21(id + seed * 3.3);
    float slat = mix(0.62, 0.42 + 0.4 * step(0.5, fract(texel.y * 0.5)), fine);
    if (1.0 - g.y < down) c = lamp * slat;
  } else if (kind < 0.56) {
    // Drawn curtains, and whoever stands behind them.
    float fold = mix(0.92, 0.85 + 0.15 * step(1.0, mod(texel.x, 4.0)), fine);
    c = lamp * (0.5 + 0.16 * g.y) * fold;
    if (own > 0.72 && isPERSON(floor(vec2(sill.x + 0.7 * sin(uTime * 0.4 + own * 40.0) * 3.0, texel.y)))) c *= 0.3;
  } else if (kind < 0.66) {
    // Watching something.
    float shot = floor(uTime * 0.7 + own * 20.0);
    float f = 0.7 + 0.3 * h21(vec2(shot, own)) + 0.08 * sin(uTime * 9.0 + own * 40.0);
    c = mix(vec3(0.2, 0.42, 1.0), vec3(0.5, 0.4, 0.95), h21(vec2(shot, own + 2.0))) * f * (0.35 + 0.6 * (1.0 - g.y));
  } else {
    if (own < 0.16 && isCAT(sill)) c = vec3(0.012, 0.01, 0.03);
    else if (own > 0.7 && isPLANT(sill)) c = vec3(0.02, 0.05, 0.05);
  }
  return c * bright;
}`;
