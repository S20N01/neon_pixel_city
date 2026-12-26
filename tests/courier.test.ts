import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PLAYER } from '../src/config';
import { CourierModel } from '../src/courier/CourierModel';
import { LEGS, Motion, Spring, standing, stepLength, type CourierState, type Pose } from '../src/courier/Motion';
import { BONES, buildOutfit } from '../src/courier/outfit';
import { FACES, LEDS, PackFace, type Mood } from '../src/courier/PackFace';
import { PLAIN } from '../src/render/picture';

const DT = 1 / 60;

/** Moves for a while in a straight line (the courier faces −z), and calls `each` after every frame. */
function move(m: Motion, speed: number, seconds: number, each: (z: number, pose: Pose) => void = () => {}, over: Partial<CourierState> = {}): void {
  let z = 0;
  for (let t = 0; t < seconds; t += DT) {
    z -= speed * DT;
    m.update(DT, { ...standing, speed, z, ...over });
    each(z, m.pose);
  }
}

/** Where the toe and the heel of a shoe are, seen from the ground under the hips: [height, how far behind]. */
function sole(pose: Pose, side: 0 | 1): { toe: [number, number]; heel: [number, number] } {
  const { thigh, knee, ankle } = pose.legs[side];
  const [a, b, c] = [thigh, thigh + knee, thigh + knee + ankle];
  const y = pose.hips - LEGS.thigh * Math.cos(a) - LEGS.shin * Math.cos(b);
  const z = -LEGS.thigh * Math.sin(a) - LEGS.shin * Math.sin(b);
  const corner = (forward: number): [number, number] => [y - LEGS.ankle * Math.cos(c) + forward * Math.sin(c), z - LEGS.ankle * Math.sin(c) - forward * Math.cos(c)];
  return { toe: corner(LEGS.toe), heel: corner(-LEGS.heel) };
}

describe('the courier on foot', () => {
  const paces = [['jogging', PLAYER.walkSpeed], ['sprinting', PLAYER.sprintSpeed]] as const;

  it.each(paces)('never puts a foot through the ground, %s', (_, speed) => {
    const m = new Motion(false);
    move(m, speed, 3);
    move(m, speed, 3, (_z, pose) => {
      for (const side of [0, 1] as const) {
        const { toe, heel } = sole(pose, side);
        expect(Math.min(toe[0], heel[0])).toBeGreaterThan(-0.02);
      }
    });
  });

  it.each(paces)('keeps a foot where it was put down, %s', (_, speed) => {
    const m = new Motion(false);
    move(m, speed, 3);
    let slid = 0;
    let stood = 0;
    const last: ({ y: number; z: number } | null)[] = [null, null];
    move(m, speed, 4, (z, pose) => {
      for (const side of [0, 1] as const) {
        const { toe, heel } = sole(pose, side);
        const flat = Math.abs(toe[0] - heel[0]) < 0.05;
        const now = { y: Math.min(toe[0], heel[0]), z: z + (toe[1] + heel[1]) / 2 };
        const before = last[side];
        if (before && flat && now.y < 0.012 && before.y < 0.012) {
          slid += Math.abs(now.z - before.z);
          stood += speed * DT;
        }
        last[side] = flat ? now : null;
      }
    });
    expect(stood).toBeGreaterThan(speed * 4 * 0.05);
    // While a foot stands, the body passes over it; the foot itself moves by a small part of that.
    expect(slid / stood).toBeLessThan(0.25);
  });

  it.each(paces)('takes as many steps as the way is long, %s', (_, speed) => {
    const m = new Motion();
    move(m, speed, 2);
    const before = m.steps;
    move(m, speed, 5);
    const run = speed === PLAYER.sprintSpeed ? 1 : 0;
    expect(Math.abs(m.steps - before - (speed * 5) / stepLength(run))).toBeLessThanOrEqual(1);
  });

  it('stands on both feet when it stops', () => {
    const m = new Motion(false);
    move(m, PLAYER.sprintSpeed, 2);
    move(m, 0, 3);
    for (const side of [0, 1] as const) {
      const { toe, heel } = sole(m.pose, side);
      expect(Math.abs(toe[0])).toBeLessThan(0.02);
      expect(Math.abs(heel[0])).toBeLessThan(0.02);
    }
    expect(m.pose.hips).toBeCloseTo(LEGS.hip, 2);
  });

  it('turns the short way around', () => {
    const m = new Motion(false);
    m.snap(3);
    let furthest = 0;
    for (let i = 0; i < 60; i++) {
      m.update(DT, { ...standing, yaw: -3 });
      furthest = Math.max(furthest, Math.abs(m.pose.yaw - Math.PI));
    }
    expect(Math.cos(m.pose.yaw)).toBeCloseTo(Math.cos(-3), 3);
    expect(furthest).toBeLessThan(0.2);
  });
});

describe('what hangs on the courier', () => {
  it('swings on, and comes to rest', () => {
    const m = new Motion(false);
    let [box, charm] = [0, 0];
    move(m, PLAYER.sprintSpeed, 2, (_z, pose) => {
      box = Math.max(box, Math.abs(pose.box));
      charm = Math.max(charm, Math.abs(pose.charm));
    });
    expect(box).toBeGreaterThan(0.01);
    expect(charm).toBeGreaterThan(0.1);
    move(m, 0, 8);
    expect(Math.abs(m.pose.box)).toBeLessThan(0.002);
    expect(Math.abs(m.pose.charm)).toBeLessThan(0.02);
  });

  it('does not care about the frame rate', () => {
    const after = (dt: number): number => {
      const s = new Spring(4, 0.3, 1);
      for (let t = 0; t < 0.5 - 1e-6; t += dt) s.step(0, dt);
      return s.value;
    };
    expect(after(1 / 30)).toBeCloseTo(after(1 / 120), 6);
  });

  it('stays calm after a jump through a door', () => {
    const m = new Motion(false);
    move(m, PLAYER.sprintSpeed, 1, undefined, { floor: 0.18 });
    m.snap(1.2);
    m.update(DT, { ...standing, x: 500, z: -300, yaw: 1.2 });
    expect(m.pose.yaw).toBeCloseTo(1.2);
    expect(m.pose.floor).toBe(0);
    expect(Math.abs(m.pose.box)).toBeLessThan(0.01);
    expect(Math.abs(m.pose.charm)).toBeLessThan(0.05);
  });
});

describe('the mood of the box', () => {
  const near = { x: 1, y: 1.3, z: -1 };

  it('points out what can be used, once', () => {
    const m = new Motion();
    move(m, 0, 0.5, undefined, { gaze: near });
    expect(m.mood).toBe('hint');
    move(m, 0, 3, undefined, { gaze: near });
    expect(m.mood).toBe('calm');
    move(m, 0, 0.5, undefined, { gaze: { ...near, x: -1 } });
    expect(m.mood).toBe('hint');
  });

  it('follows what happens', () => {
    const m = new Motion();
    m.react('pet');
    move(m, 0, 0.5);
    expect(m.mood).toBe('love');
    expect(m.pose.shut).toBe(true);
    // Whoever runs off has stopped petting.
    move(m, PLAYER.sprintSpeed, 1);
    expect(m.mood).toBe('dash');
    move(m, 0, 30);
    expect(m.mood).toBe('sleepy');
  });

  it('has a picture for every mood that fits the LEDs', () => {
    for (const [mood, loop] of Object.entries(FACES)) {
      for (const rows of loop) expect(rows.map(r => r.length), mood).toEqual(new Array(LEDS.tall).fill(LEDS.wide));
    }
  });

  it('only draws when something changes', () => {
    const face = new PackFace();
    const moods: Mood[] = ['hello', 'love', 'hint', 'dash', 'wow', 'sleepy'];
    for (const mood of moods) {
      expect(face.update(DT, mood, 0), mood).toBe(true);
      expect(face.update(DT, mood, 0), mood).toBe(false);
    }
    // A glance to the side moves the calm face.
    face.update(DT, 'calm', 0);
    expect(face.update(DT, 'calm', 1)).toBe(true);
  });
});

describe('the way to a customer', () => {
  const EIGHTH = Math.PI / 4;
  /** Where most of the light is, seen from the middle of the LEDs: right and up. An arrow is heaviest at its head. */
  const weight = ({ picture }: PackFace): { right: number; up: number } => {
    let [right, up] = [0, 0];
    for (let y = 0; y < LEDS.tall; y++) {
      for (let x = 0; x < LEDS.wide; x++) {
        if (picture.data[(y * LEDS.wide + x) * 4 + 3]! <= PLAIN) continue;
        right += x - (LEDS.wide - 1) / 2;
        up += y - (LEDS.tall - 1) / 2;
      }
    }
    return { right: Math.round(right), up: Math.round(up) };
  };

  it('is an arrow on the box, in eight directions', () => {
    const face = new PackFace();
    for (let i = -4; i < 12; i++) {
      face.update(DT, 'way', 0, i * EIGHTH);
      const { right, up } = weight(face);
      const same = (light: number, wanted: number): boolean => Math.sign(light) === Math.sign(Math.round(wanted));
      expect(same(right, Math.sin(i * EIGHTH) * 9), `${i} right`).toBe(true);
      expect(same(up, Math.cos(i * EIGHTH) * 9), `${i} up`).toBe(true);
    }
  });

  it('does not flicker between two of them', () => {
    const face = new PackFace();
    face.update(DT, 'way', 0, EIGHTH * 0.45);
    const before = [...face.picture.texels];
    for (const wobble of [0.52, 0.47, 0.56, 0.44]) face.update(0, 'way', 0, EIGHTH * wobble);
    expect([...face.picture.texels]).toEqual(before);
    face.update(0, 'way', 0, EIGHTH * 0.8);
    expect([...face.picture.texels]).not.toEqual(before);
  });

  it('turns with the courier: to the right is where the right hand is', () => {
    const goal = { x: 10, z: 0 };
    const m = new Motion();
    // Facing north, the east is on the right.
    m.snap(0);
    m.update(DT, { ...standing, goal });
    expect(m.mood).toBe('way');
    expect(m.way).toBeCloseTo(Math.PI / 2);
    // Facing east (yaw counts to the left) it is straight ahead, facing south on the left.
    m.snap(-Math.PI / 2);
    m.update(DT, { ...standing, yaw: -Math.PI / 2, goal });
    expect(m.way).toBeCloseTo(0);
    m.snap(Math.PI);
    m.update(DT, { ...standing, yaw: Math.PI, goal });
    expect(m.way).toBeCloseTo(-Math.PI / 2);
  });

  it('is not as important as news, but more than a run', () => {
    const goal = { x: 0, z: -40 };
    const m = new Motion();
    move(m, PLAYER.sprintSpeed, 1, undefined, { goal });
    expect(m.mood).toBe('way');
    move(m, 0, 0.5, undefined, { goal, gaze: { x: 1, y: 1.3, z: -1 } });
    expect(m.mood).toBe('hint');
    m.react('take');
    move(m, 0, 0.3, undefined, { goal });
    expect(m.mood).toBe('wow');
    move(m, 0, 2, undefined, { goal });
    expect(m.mood).toBe('way');
    move(m, 0, 0.1);
    expect(m.mood).toBe('calm');
  });
});

describe('the outfit', () => {
  const root = new THREE.Group();
  const outfit = buildOutfit(root);

  it('hangs on every bone, and each corner on exactly one', () => {
    const [index, weight] = [outfit.geometry.getAttribute('skinIndex'), outfit.geometry.getAttribute('skinWeight')];
    expect(outfit.bones.map(b => b.name).sort()).toEqual([...BONES].sort());
    const used = new Set<string>();
    for (let i = 0; i < index.count; i++) {
      used.add(outfit.bones[index.getX(i)]!.name);
      if (weight.getX(i) !== 1) throw new Error(`corner ${i} hangs on more than one bone`);
    }
    // The chest breathes, the spine only carries.
    expect([...used].sort()).toEqual(BONES.filter(b => b !== 'spine').sort());
  });

  it('stays affordable: one picture, and fewer triangles than a street of shops', () => {
    expect(outfit.geometry.getAttribute('position').count / 3).toBeLessThan(9000);
    expect(outfit.sheet.width).toBeLessThanOrEqual(256);
    expect(outfit.sheet.height).toBeLessThanOrEqual(256);
  });

  it('stands on the ground, about as tall as a small person', () => {
    const model = new CourierModel(false);
    for (let i = 0; i < 120; i++) model.update(DT, standing);
    model.root.updateMatrixWorld(true);
    model.mesh.skeleton.update();
    const box = new THREE.Box3();
    const p = new THREE.Vector3();
    for (let i = 0; i < model.mesh.geometry.getAttribute('position').count; i++) box.expandByPoint(model.mesh.getVertexPosition(i, p));
    expect(box.min.y).toBeGreaterThan(-0.02);
    expect(box.min.y).toBeLessThan(0.02);
    expect(box.max.y).toBeGreaterThan(1.5);
    expect(box.max.y).toBeLessThan(1.85);
  });

  it('holds the umbrella upright, whatever the arm does', () => {
    const model = new CourierModel(false);
    const up = new THREE.Vector3();
    for (let i = 0; i < 240; i++) {
      model.update(DT, { ...standing, yaw: 2, speed: PLAYER.sprintSpeed, umbrella: 1 });
      model.root.updateMatrixWorld(true);
      up.set(0, 1, 0).transformDirection(model.outfit.bone.umbrella.matrixWorld);
      expect(up.y).toBeGreaterThan(0.8);
    }
  });
});
