/**
 * The whole city as a picture, seen from straight above: what opens when you
 * tap the radar. Pure module.
 *
 * North is up. A pavement is 3 metres wide, and everything in the street plan
 * is a multiple of that. So the map counts in pavements: give one a whole
 * number of pixels, and every kerb in town lies exactly on a pixel.
 */
import { CITY } from '../config';

export interface MapView {
  /** Size of the picture in map pixels. The middle of the city is the middle of it. */
  readonly width: number;
  readonly height: number;
  /** Map pixels per pavement. */
  readonly unit: number;
  /** Screen pixels per map pixel. */
  readonly pixel: number;
}

/** From one side of the city to the other, with the road that runs around it, in pavements. */
const ACROSS = (CITY.blocks * (CITY.blockSize + CITY.roadWidth) + CITY.roadWidth) / CITY.sidewalk;
/** With fewer pixels per pavement you can't make out the houses. With more it is no longer pixel art. */
const UNITS = [3, 4, 5] as const;

/**
 * The biggest map with the whole city on it.
 *
 * @param width room for it, in screen pixels
 * @param pixel how wide a pixel of the radar is there; decides where two maps are equally big
 */
export function fitMap(width: number, height: number, pixel: number): MapView {
  const room = Math.min(width, height) / ACROSS;
  const choices = UNITS.map(unit => ({ unit, pixel: Math.max(1, Math.floor(room / unit)) })).filter((c, i) => i === 0 || c.unit * c.pixel <= room);
  const best = choices.reduce((a, b) => {
    const gain = b.unit * b.pixel - a.unit * a.pixel || Math.abs(a.pixel - pixel) - Math.abs(b.pixel - pixel);
    return gain > 0 ? b : a;
  });
  // Even, so that the middle lies between two pixels.
  const even = (size: number): number => 2 * Math.floor(size / best.pixel / 2);
  return { ...best, width: even(width), height: even(height) };
}

/** Where a place in the city is on the map, in map pixels from the top left corner. */
export function onMap({ width, height, unit }: MapView, x: number, z: number): { x: number; y: number } {
  const k = unit / CITY.sidewalk;
  return { x: width / 2 + x * k, y: height / 2 + z * k };
}
