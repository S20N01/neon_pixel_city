/** Small shader snippets that several materials share. */
import { BLINK, GLOW_MAX, GLOW_STEPS, PLAIN } from './picture';

export const HASH = /* glsl */ `
float h21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}`;

export const BAYER = /* glsl */ `
float bayer4(vec2 p) {
  ivec2 i = ivec2(mod(p, 4.0));
  int k = i.x + i.y * 4;
  float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  return (m[k] + 0.5) / 16.0;
}`;

/** Reads what a texel's alpha says about it (see picture.ts). Needs HASH. */
export const TEXEL_GLSL = /* glsl */ `
/** 0 for a plain texel, down to −1 the more it takes the object's paint, up to 1 for the brightest glow. */
float lookOf(float alpha) { return (alpha * 255.0 - ${PLAIN}.0) / ${GLOW_STEPS}.0; }
float glowOf(float alpha) { return max(lookOf(alpha), 0.0) * ${GLOW_MAX.toFixed(1)}; }

bool blinks(int code) { return code >= ${BLINK} && code < 254; }
/** How brightly a blinking texel glows right now. */
float blinking(int code, float time) {
  int way = code - ${BLINK};
  bool on;
  if (way < 4) on = int(mod(floor(time * 5.0), 4.0)) == way;
  else if (way < 6) on = int(mod(floor(time * 2.4), 2.0)) == way - 4;
  else if (way == 6) on = h21(vec2(floor(time * 14.0), 3.0)) > 0.02 + 0.6 * step(0.8, h21(vec2(floor(time * 0.8), 5.0)));
  else on = fract(time * 1.1) < 0.55;
  return on ? 1.9 : 0.1;
}`;

/**
 * Shared look switches. `uBands` (0..1) quantises facade lighting (street
 * glow, neon light pools) into a few flat, dither-edged bands, the way pixel
 * art shades; 0 keeps the smooth HD-2D lighting.
 */
export const LOOK = {
  uBands: { value: 1 },
};
