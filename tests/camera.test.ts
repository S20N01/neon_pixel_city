import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CAMERA, PLAYER } from '../src/config';
import type { Input } from '../src/core/Input';
import { CameraRig, type Surroundings } from '../src/game/CameraRig';
import { fieldOfView } from '../src/game/lens';
import { generateCity } from '../src/world/cityLayout';
import { blocksView, buildingsOf, CLEAR, MAX_GONE, seesFront, Stagehand, type Building, type Gone } from '../src/world/Stagehand';

const DT = 1 / 60;
const house = (o: Partial<Building> = {}): Building => ({ minX: -6, minZ: 4, maxX: 6, maxZ: 14, top: 30, fronts: 0, ...o });
const noGone = (): Gone => ({
  count: { value: 0 },
  boxes: { value: Array.from({ length: MAX_GONE }, () => ({ at: [0, 0, 0, 0], set(...v: number[]) { this.at = v; } })) },
  amounts: { value: new Array<number>(MAX_GONE).fill(0) },
});
const at = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);

describe('Stagehand', () => {
  const courier = at(0, 1, 0);

  it('knows which side of a house faces a street', () => {
    const b = house({ fronts: 8 }); // the side toward −z
    expect(seesFront(b, 0, 0)).toBe(true);
    expect(seesFront(b, 0, 20)).toBe(false);
    expect(seesFront(b, 30, 9)).toBe(false);
  });

  it('sees when a house stands in front of the courier', () => {
    expect(blocksView(house(), at(0, 5, 18), courier, 0.6)).toBe(true);
    // Beside the view, behind the courier, or low enough to look over.
    expect(blocksView(house({ minX: 20, maxX: 30 }), at(0, 5, 18), courier, 0.6)).toBe(false);
    expect(blocksView(house({ minZ: -14, maxZ: -4 }), at(0, 5, 18), courier, 0.6)).toBe(false);
    expect(blocksView(house({ top: 1 }), at(0, 9, 18), courier, 0.6)).toBe(false);
  });

  it('works the same from every direction', () => {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const [x, z] = [Math.sin(a) * 9, Math.cos(a) * 9];
      const b = house({ minX: x - 3, maxX: x + 3, minZ: z - 3, maxZ: z + 3 });
      expect(blocksView(b, at(Math.sin(a) * 18, 5, Math.cos(a) * 18), courier, 0.6)).toBe(true);
      expect(blocksView(b, at(-Math.sin(a) * 18, 5, -Math.cos(a) * 18), courier, 0.6)).toBe(false);
    }
  });

  it('takes a house away over time, and brings it back', () => {
    const gone = noGone();
    const hand = new Stagehand([house()], gone);
    const behind = at(0, 5, 18);
    hand.update(DT, behind, courier, 0.6);
    expect(gone.count.value).toBe(1);
    expect(gone.amounts.value[0]).toBeGreaterThan(0);
    expect(gone.amounts.value[0]).toBeLessThan(0.2);
    for (let i = 0; i < 60; i++) hand.update(DT, behind, courier, 0.6);
    expect(gone.amounts.value[0]).toBe(1);
    for (let i = 0; i < 60; i++) hand.update(DT, at(0, 5, -18), courier, 0.6);
    expect(gone.count.value).toBe(0);
  });

  it('leaves a street front standing, unless the lens is inside', () => {
    const gone = noGone();
    const hand = new Stagehand([house({ minZ: -14, maxZ: -4, fronts: 4 })], gone);
    hand.update(DT, at(0, 5, 18), at(0, 1, -30), 0.6);
    expect(gone.count.value).toBe(0);
    hand.update(DT, at(0, 5, -9), at(0, 1, -30), 0.6);
    expect(gone.count.value).toBe(1);
  });

  it('measures the way to the nearest wall', () => {
    const hand = new Stagehand([house()], noGone());
    expect(hand.clearance(0, 9)).toBe(0);
    expect(hand.clearance(0, 2)).toBeCloseTo(2);
    expect(hand.clearance(0, -40)).toBe(CLEAR);
  });

  it('never needs more houses at once than the shaders can take', () => {
    const layout = generateCity();
    const buildings = buildingsOf(layout);
    const lens = at(0, 0, 0);
    const here = at(0, 1, 0);
    const v = CAMERA.street;
    let most = 0;
    for (const line of layout.roadLines) {
      for (let along = -80; along <= 80; along += 9) {
        for (let k = 0; k < 8; k++) {
          for (const boom of [v.distance, v.maxDistance]) {
            const yaw = (k / 8) * Math.PI * 2;
            here.set(line + 7.5, 1, along);
            lens.set(here.x + Math.sin(yaw) * boom * Math.cos(v.pitch), 3 + Math.sin(v.pitch) * boom, here.z + Math.cos(yaw) * boom * Math.cos(v.pitch));
            const blocked = buildings.filter(b => !seesFront(b, lens.x, lens.z) && blocksView(b, lens, here, 0.61));
            most = Math.max(most, blocked.length);
          }
        }
      }
    }
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(MAX_GONE);
  });
});

describe('CameraRig', () => {
  const rigFor = (): { rig: CameraRig; camera: PerspectiveCamera } => {
    const camera = new PerspectiveCamera(38, 16 / 9, 0.6, 900);
    const rig = new CameraRig(camera);
    rig.setView(CAMERA.street);
    return { rig, camera };
  };
  const input = (o: Partial<Input> = {}): Input => ({ lookX: 0, lookY: 0, zoom: 0, ...o }) as Input;
  const courier = (vx = 0, vz = 0): { position: Vector3; velocity: Vector3; ground: number } => ({ position: at(0, 0, 0), velocity: at(vx, 0, vz), ground: 0 });
  const open: Surroundings = {};

  it('opens the lens on an upright screen, and only there', () => {
    const across = (aspect: number): number => {
      const { rig, camera } = rigFor();
      camera.aspect = aspect;
      rig.snap(courier(), 0, open);
      return Math.tan((camera.fov * Math.PI) / 360) * aspect;
    };
    for (const aspect of [21 / 9, 16 / 9, 4 / 3, 1]) expect(fieldOfView(CAMERA.street.fov, aspect)).toBeCloseTo(CAMERA.street.fov);
    // However narrow the phone, just as much of the street fits in from left to right.
    expect(across(9 / 19.5)).toBeCloseTo(across(3 / 4));
    expect(across(3 / 4)).toBeLessThan(across(1));
  });

  it('cuts to the courier without any motion left over', () => {
    const { rig, camera } = rigFor();
    rig.snap(courier(), 0.7, open);
    const before = camera.position.clone();
    for (let i = 0; i < 30; i++) rig.update(DT, input(), courier(), open);
    expect(camera.position.distanceTo(before)).toBeLessThan(1e-6);
  });

  it('moves the same way at any frame rate', () => {
    const end = [30, 60, 144].map(fps => {
      const { rig, camera } = rigFor();
      rig.snap(courier(), 0, open);
      const who = courier(PLAYER.sprintSpeed, 0);
      for (let i = 0; i < fps * 2; i++) {
        who.position.x += PLAYER.sprintSpeed / fps;
        rig.update(1 / fps, input(), who, open);
      }
      return { x: camera.position.x - who.position.x, yaw: rig.yaw };
    });
    expect(Math.abs(end[0]!.x - end[2]!.x)).toBeLessThan(0.45);
    expect(Math.abs(end[0]!.yaw - end[2]!.yaw)).toBeLessThan(0.05);
  });

  it('stays inside its limits', () => {
    const { rig } = rigFor();
    rig.snap(courier(), 0, open);
    for (let i = 0; i < 200; i++) rig.update(DT, input({ lookY: 0.2, zoom: 1 }), courier(), open);
    expect(rig.pitch).toBeLessThanOrEqual(CAMERA.street.maxPitch);
    expect(rig.distance).toBeLessThanOrEqual(CAMERA.street.maxDistance);
    for (let i = 0; i < 400; i++) rig.update(DT, input({ lookY: -0.2, zoom: -1 }), courier(), open);
    expect(rig.pitch).toBeGreaterThanOrEqual(CAMERA.street.minPitch);
    expect(rig.distance).toBeGreaterThanOrEqual(CAMERA.street.minDistance);
  });

  it('turns to where the courier walks, but not while the player steers it', () => {
    const { rig } = rigFor();
    rig.snap(courier(), 0, open);
    for (let i = 0; i < 240; i++) rig.update(DT, input(), courier(PLAYER.walkSpeed, 0), open);
    // Walking to +x means looking along yaw −π/2.
    expect(rig.yaw).toBeLessThan(-0.5);
    expect(rig.yaw).toBeGreaterThan(-Math.PI / 2 - 0.05);

    const steered = rigFor().rig;
    steered.snap(courier(), 0, open);
    for (let i = 0; i < 180; i++) steered.update(DT, input({ lookX: 0.0001 }), courier(PLAYER.walkSpeed, 0), open);
    expect(Math.abs(steered.yaw)).toBeLessThan(0.05);

    const off = rigFor().rig;
    off.autoTurn = false;
    off.snap(courier(), 0, open);
    for (let i = 0; i < 180; i++) off.update(DT, input(), courier(PLAYER.walkSpeed, 0), open);
    expect(off.yaw).toBe(0);
  });

  it('steps away from a wall beside the courier', () => {
    const { rig, camera } = rigFor();
    // A wall along x = 1; the courier walks beside it toward −z.
    const wall: Surroundings = { clearance: x => Math.min(CLEAR, Math.max(0, 1 - x)) };
    rig.snap(courier(), 0, wall);
    for (let i = 0; i < 240; i++) rig.update(DT, input(), courier(), wall);
    expect(camera.position.x).toBeLessThan(-1.5);
    // The courier is still well inside the picture.
    const seen = at(0, 1, 0).project(camera);
    expect(Math.abs(seen.x)).toBeLessThan(0.5);
    expect(Math.abs(seen.y)).toBeLessThan(0.7);
  });
});
