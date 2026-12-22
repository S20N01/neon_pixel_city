import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CAMERA, TITLE_SHOT } from '../src/config';
import { TitleShot } from '../src/game/TitleShot';
import { generateCity } from '../src/world/cityLayout';

const layout = generateCity();
const pond = layout.plaza;
/** Where the rig puts the camera behind the courier, and what it looks at. */
const PLACE = new THREE.Vector3(0, 9, 18.55);
const COURIER = new THREE.Vector3(0, 1.25, 7);
/** The rig has its say first, every frame. */
const rig = (cam: THREE.PerspectiveCamera): void => {
  cam.position.copy(PLACE);
  cam.fov = CAMERA.street.fov;
};
const DT = 1 / 60;
const ONCE_AROUND = (Math.PI * 2) / TITLE_SHOT.turn;

const shotWith = (still = false): { cam: THREE.PerspectiveCamera; shot: TitleShot } => {
  const cam = new THREE.PerspectiveCamera(CAMERA.street.fov, 16 / 9, 4, 500);
  return { cam, shot: new TitleShot(cam, pond, still) };
};

describe('title shot', () => {
  it('circles between the pond and the street lamps', () => {
    const { cam, shot } = shotWith();
    for (let time = 0; time < ONCE_AROUND; time += 0.5) {
      shot.update(DT, time, COURIER);
      expect(Math.hypot(cam.position.x - pond.x, cam.position.z - pond.z)).toBeGreaterThan(pond.radius + 5);
      const lamp = Math.min(...layout.lamps.map(l => Math.hypot(l.x - cam.position.x, l.z - cam.position.z)));
      expect(lamp).toBeGreaterThan(1.5);
    }
    expect(shot.landed).toBe(0);
  });

  it('swings down to the courier without a jump, whichever side it starts from', () => {
    for (let start = 0; start < ONCE_AROUND; start += 6) {
      const { cam, shot } = shotWith();
      let time = start;
      shot.update(DT, time, COURIER);
      shot.leave();
      let longest = 0;
      let closest = Infinity;
      for (let frames = 0; shot.landed < 1 && frames < 600; frames++) {
        const before = cam.position.clone();
        time += DT;
        rig(cam);
        shot.update(DT, time, COURIER);
        longest = Math.max(longest, cam.position.distanceTo(before));
        closest = Math.min(closest, Math.hypot(cam.position.x - pond.x, cam.position.z - pond.z));
      }
      expect(shot.landed).toBe(1);
      expect(cam.position.distanceTo(PLACE)).toBeLessThan(1e-6);
      expect(cam.fov).toBeCloseTo(CAMERA.street.fov);
      // At most 30 m/s, and around the pond rather than across it.
      expect(longest).toBeLessThan(0.5);
      expect(closest).toBeGreaterThan(TITLE_SHOT.radius - 0.01);
    }
  });

  it('keeps going the same way around while the player turns the camera', () => {
    const { cam, shot } = shotWith();
    // Start opposite the courier, where one way around is as long as the other.
    const start = (Math.PI - TITLE_SHOT.from) / TITLE_SHOT.turn;
    shot.update(DT, start, COURIER);
    shot.leave();
    let longest = 0;
    for (let i = 1; shot.landed < 1 && i < 600; i++) {
      const before = cam.position.clone();
      const yaw = Math.sin(i * 0.2) * 0.12;
      cam.position.set(Math.sin(yaw) * 18.55, 9, Math.cos(yaw) * 18.55);
      shot.update(DT, start + i * DT, COURIER);
      longest = Math.max(longest, cam.position.distanceTo(before));
    }
    expect(longest).toBeLessThan(1.2);
  });

  it('holds still for people who prefer less motion', () => {
    const { cam, shot } = shotWith(true);
    shot.update(DT, 0, COURIER);
    const at = cam.position.clone();
    shot.update(DT, 40, COURIER);
    expect(cam.position.distanceTo(at)).toBeLessThan(1e-6);
    shot.land();
    expect(shot.landed).toBe(1);
  });
});
