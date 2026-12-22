/**
 * The street cats in 3D (see strays.ts). They sit in the rain as if it were
 * their idea, swish their tails, and turn their heads when you come near.
 * Their eyes shine, which is how you find them.
 */
import * as THREE from 'three';
import { dissolve } from '../render/cutaway';
import { instanced } from '../render/geometry';
import { createPaintedMaterial } from '../render/paintedMaterial';
import { Modeller, type Model, type Paint, type Vec } from '../render/Modeller';
import { PAINT, Picture } from '../render/picture';
import type { Stage } from './stage';
import { STRAYS, type Perch } from './strays';

const FUR = 0xe8e8e8;
const SHADE = 0xb0b0b0;
const SIZE = 1.3;
/** Where the head and the tail are joined on, and where the eyes sit in the head. */
export const JOINTS = {
  neck: new THREE.Vector3(0, 0.27, 0.05),
  rump: new THREE.Vector3(0.02, 0.05, -0.11),
  eyes: new THREE.Vector3(0, 0.082, 0.102),
} as const;
/** They notice you from this far, and turn their heads by this much at most. */
const NOTICE = 9;
const TURN = 1.25;
/** Seconds a heart takes to rise. */
const HEART = 1.6;

const blank = (w: number, h: number, draw: (p: Picture) => void): Picture => {
  const p = new Picture(w, h);
  p.rect(0, 0, w, h, FUR, PAINT);
  draw(p);
  return p;
};

export type CatPart = 'body' | 'bib' | 'head' | 'tail' | 'eyes';

/** A cat in parts. PAINT is fur, except on the bib and the eyes, which bring colours of their own. */
export function catModel(): Record<CatPart, Model> {
  const make = (draw: (m: Modeller) => void): Model => {
    const m = new Modeller();
    draw(m);
    return m.model();
  };
  const fur = blank(12, 8, p => {
    for (const [x, y, w] of [[1, 5, 3], [7, 6, 3], [4, 3, 3], [9, 3, 2], [2, 1, 3]] as const) p.rect(x, y, w, 1, SHADE, PAINT);
  });
  const body = make(m => {
    m.blob(0, 0.15, -0.03, 0.135, 1.14, fur, 0.05, () => 0, 8, 5);
    m.blob(0, 0.09, -0.02, 0.15, 0.6, fur, 0, () => 0, 8, 4);
  });
  const bib = make(m => {
    m.blob(0, 0.17, 0.045, 0.085, 1.15, [FUR, PAINT], 0, () => 0, 6, 4);
    for (const x of [-0.05, 0.05]) m.box(0.05, 0.12, 0.05, x, 0, 0.085, [FUR, PAINT]), m.box(0.06, 0.04, 0.09, x, 0, 0.1, [FUR, PAINT]);
  });
  const face = blank(12, 9, p => {
    p.rect(4, 1, 4, 2, 0xffffff, 0), p.rect(5, 3, 2, 1, 0xf08a9a, 0.1), p.px(5, 1, 0x4a3440), p.px(6, 1, 0x4a3440);
    p.rect(0, 0, 12, 1, SHADE, PAINT), p.rect(4, 8, 1, 1, SHADE, PAINT), p.rect(7, 8, 1, 1, SHADE, PAINT);
    // Sockets: what is left when the eyes are closed.
    for (const x of [1, 8]) p.rect(x, 4, 3, 1, 0x1a1420);
  });
  const head = make(m => {
    m.box(0.2, 0.15, 0.16, 0, 0, 0.02, { front: face, all: [FUR, PAINT], bottom: [SHADE, PAINT] });
    for (const x of [-0.064, 0.064]) {
      // Ears are little pyramids that lean outward, pink inside.
      const tip: Vec = [x * 1.25, 0.24, 0.01];
      const [l, r, f, b] = [x - 0.042, x + 0.042, 0.045, -0.02];
      const side = (p: Vec, q: Vec, wear: Paint): void => m.face([p, q, tip], [[0, 0], [1, 0], [0.5, 1]], wear);
      side([l, 0.15, f], [r, 0.15, f], [FUR, PAINT]), side([r, 0.15, f], [r, 0.15, b], [FUR, PAINT]);
      side([r, 0.15, b], [l, 0.15, b], [SHADE, PAINT]), side([l, 0.15, b], [l, 0.15, f], [FUR, PAINT]);
      m.face([[x - 0.02, 0.152, f + 0.004], [x + 0.02, 0.152, f + 0.004], [x * 1.12, 0.203, 0.033]], [[0, 0], [1, 0], [0.5, 1]], 0xe88a9c);
    }
  });
  const tail = make(m => {
    m.limb([0, 0, 0], [0.02, 0.02, -0.12], 0.028, 0.028, [FUR, PAINT], 5), m.limb([0.02, 0.02, -0.12], [0.02, 0.15, -0.2], 0.028, 0.026, [FUR, PAINT], 5);
    m.limb([0.02, 0.15, -0.2], [0.02, 0.28, -0.16], 0.026, 0.022, [FUR, PAINT], 5), m.limb([0.02, 0.28, -0.16], [0.02, 0.33, -0.12], 0.022, 0.012, [SHADE, PAINT], 5);
  });
  const eyes = make(m => {
    for (const x of [-0.058, 0.058]) m.quad([x - 0.023, -0.025, 0.003], [x + 0.023, -0.025, 0.003], [x + 0.023, 0.025, 0.003], [x - 0.023, 0.025, 0.003], [0xffffff, PAINT]);
  });
  return { body, bib, head, tail, eyes };
}

const HEART_ROWS = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];

/** Puts the cats on their perches. `pet` is told whenever you pet one. */
export function buildStreetCats({ layout, scene, uniforms, animate, offer }: Stage, viewer: () => THREE.Vector3, pet: (index: number) => void): void {
  const cats = layout.strays.map((at: Perch, i) => ({ ...at, i, look: 0, purr: -1, who: STRAYS[i]! }));
  const model = catModel();
  const root = (at: Perch, o: THREE.Object3D): void => {
    o.position.set(at.x, at.y, at.z);
    o.rotation.y = at.rotY;
    o.scale.setScalar(SIZE);
  };
  const part = (name: Exclude<CatPart, 'eyes'>, color: (c: (typeof cats)[number]) => number): THREE.InstancedMesh => {
    const { geometry, skin } = model[name];
    const mesh = instanced(geometry, createPaintedMaterial(uniforms, skin, { cut: 'prop' }), cats, (c, o) => {
      root(c, o);
      return new THREE.Color(color(c));
    });
    scene.add(mesh);
    return mesh;
  };
  part('body', c => c.who.fur), part('bib', c => c.who.bib);
  const heads = part('head', c => c.who.fur);
  const tails = part('tail', c => c.who.fur);
  const shine = new THREE.MeshBasicMaterial();
  dissolve(shine, 'prop');
  const eyes = instanced(model.eyes.geometry, shine, cats, (c, o) => {
    root(c, o);
    return new THREE.Color(c.who.eyes).multiplyScalar(1.3);
  });

  const heart = new Picture(7, 6);
  heart.sprite(0, 0, HEART_ROWS, { '#': [0xff5a9a, 1.6] });
  const m = new Modeller();
  m.cutout(heart, 0, 0, 0);
  const pulse = m.model();
  const love = new THREE.Mesh(pulse.geometry, createPaintedMaterial(uniforms, pulse.skin, { cut: 'prop' }));
  love.visible = false;
  scene.add(eyes, love);

  for (const c of cats) {
    offer({
      x: c.x, y: c.y + 0.4, z: c.z, radius: 1.9, label: `PET ${c.who.name}`,
      use: () => {
        c.purr = 0;
        pet(c.i);
      },
    });
  }

  const moving = [heads, tails, eyes];
  for (const mesh of moving) mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const base = new THREE.Matrix4();
  const at = new THREE.Matrix4();
  const blink = new THREE.Matrix4();
  const turn = new THREE.Euler();
  const spin = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const lid = new THREE.Vector3();
  const spot = new THREE.Vector3();
  let last = 0;
  animate(time => {
    const dt = Math.min(0.1, Math.max(0, time - last));
    last = time;
    const p = viewer();
    love.visible = false;
    for (const c of cats) {
      const [dx, dz] = [p.x - c.x, p.z - c.z];
      const d = Math.hypot(dx, dz);
      if (d > 60 && c.purr < 0) continue;
      // Where you are, seen from the cat; when you are nobody, something else is interesting.
      const angle = Math.atan2(Math.sin(Math.atan2(dx, dz) - c.rotY), Math.cos(Math.atan2(dx, dz) - c.rotY));
      const idle = Math.sin(time * 0.31 + c.i * 2.1) * Math.sin(time * 0.17 + c.i) * 1.1;
      const want = d < NOTICE && Math.abs(angle) < 2.2 ? Math.max(-TURN, Math.min(TURN, angle)) : idle;
      c.look += (want - c.look) * (1 - Math.exp(-5 * dt));

      base.compose(spot.set(c.x, c.y, c.z), spin.setFromEuler(turn.set(0, c.rotY, 0)), one.setScalar(SIZE));
      const nod = c.purr >= 0 ? Math.sin(c.purr * 9) * 0.12 : Math.sin(time * 0.9 + c.i) * 0.03;
      const skull = at.makeRotationFromEuler(turn.set(nod, c.look, 0, 'YXZ')).setPosition(JOINTS.neck).premultiply(base);
      heads.setMatrixAt(c.i, skull);
      // Eyes shut now and then, and all the time while being petted.
      const beat = (time * 0.27 + c.i * 0.37) % 1;
      const shut = c.purr >= 0 || beat < 0.035;
      skull.multiply(blink.compose(JOINTS.eyes, spin.identity(), lid.set(1, shut ? 0.12 : 1, 1)));
      eyes.setMatrixAt(c.i, skull);
      const swish = Math.sin(time * (c.purr >= 0 ? 4 : 1.3) + c.i * 1.9);
      tails.setMatrixAt(c.i, at.makeRotationFromEuler(turn.set(0, swish * 0.35, swish * 0.3, 'YXZ')).setPosition(JOINTS.rump).premultiply(base));

      if (c.purr >= 0) {
        love.visible = true;
        love.position.set(c.x, c.y + 0.62 + c.purr * 0.45, c.z);
        love.rotation.y = Math.atan2(dx, dz);
        love.scale.setScalar(Math.min(1, c.purr * 5) * Math.min(1, (HEART - c.purr) * 4) * 0.8);
        c.purr = c.purr + dt > HEART ? -1 : c.purr + dt;
      }
    }
    for (const mesh of moving) mesh.instanceMatrix.needsUpdate = true;
  });
}
