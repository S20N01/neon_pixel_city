/** Fits a lens to the shape of the screen. */
import { MathUtils } from 'three';

/** An upright screen (a phone in one hand) shows at least as much to the left and right as a picture of this shape, width over height. */
const UPRIGHT = 0.75;

/** Vertical field of view in degrees: as given, or wider if the picture would get too narrow. */
export function fieldOfView(fov: number, aspect: number): number {
  const wider = Math.max(1, UPRIGHT / aspect);
  return MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(fov / 2)) * wider));
}
