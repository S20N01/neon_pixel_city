/** AFTERGLOW: a floor of light, DJ MOTH on the stage, a bar and somewhere to sit down. */
import * as THREE from 'three';
import { NEON } from '../../config';
import { Rng } from '../../core/rng';
import { bevel, corners, neon, paint, scuff } from '../../render/brushes';
import { darker, lighter, mixHex, Picture, TICKER } from '../../render/picture';
import { pictureTexture } from '../../render/materials';
import { LOOKS, type Look } from '../../render/sprites';
import { INK, MOTH } from '../../render/stamps';
import { MIRROR_LAYER } from '../../render/wetGround';
import type { Room } from '../room';
import { BACK, LEFT, RIGHT, type RoomKit } from '../RoomKit';
import { BEAT, createBeamMaterial } from '../roomMaterials';

const PANEL = 0x3a4078;

/** The mirror ball, high enough to leave the view of the DJ free. */
const BALL = new THREE.Vector3(0, 3.95, -1.6);

const DJ: Look = { skin: 0xc98b66, hair: 0xf4f0ff, style: 'spiky', top: 0x1a1430, longCoat: false, pants: 0x15121c, shoes: 0xe8e6f0, trim: 0x42e8e0, visor: true, backpack: false, mask: false, pose: 'stand', headphones: 0xf04fa8 };
const BARTENDER: Look = { skin: 0x7a4a34, hair: 0x15121c, style: 'bun', top: 0xe4dccc, longCoat: false, pants: 0x15121c, shoes: 0x15121c, trim: 0x2a2440, visor: false, backpack: false, mask: false, pose: 'stand', apron: 0x2a2440 };

export const club: Room = {
  shape: { w: 18, d: 12, h: 4.6, gloss: 0.8 },
  build(k, h) {
    const rng = new Rng(124);
    k.ambient(0x4a4690, 0x2c2a5c, 0.95);
    const washes = [k.light(NEON.magenta, 2.2, -3.2, 3.9, 0.6, 8.5), k.light(NEON.cyan, 2.2, 3.2, 3.9, 0.6, 8.5)];
    const wall = k.light(0x8fe8ff, 1.6, 0, 2.6, -3.9, 7);
    k.light(0xffa860, 1.9, -7.2, 2.5, -0.6, 4.8); // the bar
    k.light(NEON.purple, 1.7, 7.2, 1.9, 0.6, 4.8); // the sofas
    k.light(NEON.cyan, 0.7, 0, 2, 6.2, 5);
    k.uniforms.uBall.value.set(BALL.x, BALL.y, BALL.z, 4.5);

    floorAndWalls(k, rng);
    stage(k, rng);
    bar(k, rng);
    lounge(k, rng);
    dancers(k, rng);
    const beams = effects(k);

    const color = new THREE.Color();
    k.every((t, dt) => {
      const drop = k.uniforms.uDrop;
      drop.value = Math.max(0, drop.value - dt / 4);
      const beat = t * BEAT;
      const kick = Math.exp(-3 * (beat % 1));
      washes.forEach((set, i) => set(color.setHSL((Math.floor(beat / 4) * 0.13 + i * 0.42) % 1, 0.85, 0.55), 1.3 + 1.1 * kick + drop.value));
      wall(color.setHSL((0.5 + Math.floor(beat) * 0.07) % 1, 0.7, 0.6), 1 + 0.8 * kick);
      beams.forEach((b, i) => {
        b.mesh.rotation.set(0.55 + 0.35 * Math.sin(beat * 0.39 + i * 1.3), 0, 0.5 * Math.sin(beat * 0.31 + i * 2.2));
        // Two take turns on the beat; everything fires when the bass drops.
        const on = drop.value > 0 ? (Math.floor(t * 10) + i) % 2 : (Math.floor(beat) + i) % 2;
        b.color.setHSL((Math.floor(beat / 4) * 0.13 + i * 0.21) % 1, 0.9, 0.55).multiplyScalar(on ? 0.34 + 0.2 * kick : 0.1);
      });
    });

    k.interact(0, -3.2, 'DROP THE BASS', () => {
      k.uniforms.uDrop.value = 1;
      h.sfx('drop');
      h.toast('THE FLOOR ERUPTS. EVERYONE SCREAMS YOUR NAME.');
    }, 2.2);
    k.interact(-5.4, -0.4, 'ORDER A DRINK', () => {
      h.sfx('blip');
      h.toast(`ONE ${['NEON SUNRISE', 'GLASS OF STATIC', 'VIOLET HOUR', 'TAP WATER, ON FIRE'][Math.floor(Math.random() * 4)]}.`);
    }, 1.9);
  },
};

function floorAndWalls(k: RoomKit, rng: Rng): void {
  const f = k.floor;
  f.rect(0, 0, f.width, f.height, 0x2e325a);
  for (let x = 0; x < f.width; x += 32) f.rect(x, 0, 1, f.height, 0x1a1c36), f.rect(x + 1, 0, 1, f.height, 0x3c4170);
  for (let y = 0; y < f.height; y += 32) f.rect(0, y, f.width, 1, 0x1a1c36), f.rect(0, y + 1, f.width, 1, 0x3c4170);
  scuff(f, rng, 260, 0.2);
  // Eight by six metres of lamps, with a lit edge. One tile is one metre, so it starts on a whole one.
  f.rect(78, 46, 132, 100, 0xffffff, 0.9);
  f.rect(79, 47, 130, 98, INK);
  f.rect(80, 48, 128, 96, 0xffffff, TICKER);

  k.walls.forEach((wall, side) => {
    wall.rect(0, 0, wall.width, wall.height, PANEL);
    for (let x = 0; x < wall.width; x += 24) {
      wall.rect(x, 0, 1, wall.height, 0x1c2046);
      wall.rect(x + 1, 0, 1, wall.height, 0x525a9c);
      // Quilted panels: they keep the neighbours asleep.
      for (let y = 10; y < wall.height; y += 12) wall.rect(x + 2, y, 22, 1, 0x2c3162), wall.rect(x + 2, y + 1, 22, 1, 0x484f8e);
    }
    wall.rect(0, 0, wall.width, 4, 0x0c0d1b);
    wall.rect(0, 4, wall.width, 1, side % 2 ? NEON.magenta : NEON.cyan, 1);
    if (side === BACK) return;
    // Light tubes climbing the panels.
    for (let x = 12; x < wall.width; x += 24) {
      const tall = 18 + ((x * 7) % 30);
      const c = mixHex(NEON.cyan, NEON.magenta, x / wall.width);
      wall.rect(x, wall.height - 6 - tall, 2, tall, c, 0.8);
      wall.tone(x - 2, wall.height - 8 - tall, 6, tall + 4, c, 0.2);
    }
  });
  neon(k.walls[LEFT]!, 62, 52, 'AFTERGLOW', NEON.cyan, 2, 1.5);
  const r = k.walls[RIGHT]!;
  r.tone(66, 34, 48, 32, NEON.magenta, 0.2);
  MOTH.forEach((row, j) => [...row].forEach((ch, i) => ch === '#' && r.rect(72 + i * 3, 36 + (MOTH.length - 1 - j) * 3, 3, 3, lighter(NEON.magenta, 0.25), 1.2)));
  for (const wall of k.walls) corners(wall);

  const c = k.ceiling;
  c.rect(0, 0, c.width, c.height, 0x0c0d1b);
  for (let x = 40; x < c.width - 30; x += 52) c.rect(x, 30, 3, c.height - 60, mixHex(NEON.cyan, NEON.magenta, x / c.width), 1.2);
}

/** The LED wall, the booth and the speakers. */
function stage(k: RoomKit, rng: Rng): void {
  k.hang(BACK, () => {
    k.box(9.6, 3.3, 0.1, 0, 1.05, 0.05, INK);
    k.screen('visuals', 9.3, 3, 0, 2.7, 0.11, { texels: 16 });
  });
  const lip = paint(10, 0.5, (p, w, h) => {
    p.rect(0, 0, w, h, 0x14162c);
    for (let x = 0; x < w; x += 2) p.rect(x, h - 3, 1, 1, NEON.cyan, TICKER);
    for (let x = 4; x < w; x += 12) p.rect(x, 1, 8, 2, 0x2c3158);
  });
  k.box(10, 0.5, 2, 0, 0, -5, { front: lip, top: paint(10, 2, (p, w, h) => {
    p.rect(0, 0, w, h, 0x1d2040);
    for (let x = 0; x < w; x += 16) p.rect(x, 0, 1, h, 0x12142a);
    for (const x of [70, 88]) p.rect(x, 6, 4, 1, 0xf8df5b);
  }), all: 0x14162c });

  // The booth: a moth between two columns of LEDs.
  const booth = paint(2.8, 0.95, (p, w, h) => {
    p.rect(0, 0, w, h, 0x1a1430);
    for (let i = 0; i < 5; i++) {
      for (const x of [1 + i * 3, w - 3 - i * 3]) for (let y = 1; y < h - 1; y += 2) p.rect(x, y, 2, 1, mixHex(NEON.cyan, NEON.magenta, y / h), TICKER);
    }
    p.tone(16, 1, 13, 12, NEON.yellow, 0.16);
    p.sprite(17, 3, MOTH, { '#': [0xfff0c8, 1.2] });
    p.rect(0, h - 1, w, 1, 0xffffff, 1.2);
  });
  k.box(2.8, 0.95, 0.75, 0, 0.5, -4.5, { front: booth, top: 0x2c2a4a, all: 0x1a1430 }, true);
  for (const s of [-1, 1]) {
    k.box(0.72, 0.07, 0.6, s * 0.92, 1.45, -4.52, 0x14121f);
    k.tube(0.25, 0.25, 0.03, s * 0.98, 1.52, -4.5, INK, vinyl(s > 0 ? NEON.magenta : NEON.cyan), 14);
    k.box(0.03, 0.03, 0.3, s * 0.68, 1.55, -4.5, 0xd8dcea);
  }
  k.box(0.6, 0.08, 0.6, 0, 1.45, -4.52, { top: paint(0.6, 0.6, (p, w, h) => {
    p.rect(0, 0, w, h, 0x2c2a4a);
    for (let i = 0; i < 18; i++) p.px(1 + (i % 6) * 1.5, 1 + Math.floor(i / 6) * 3, rng.pick([NEON.green, NEON.red, NEON.yellow]), 1.6);
  }), all: 0x14121f });

  const stack = paint(1.3, 2.7, (p, w, h) => {
    bevel(p, 0, 0, w, h, 0x1c1d30);
    const cone = (x: number, y: number, r: number): void => {
      p.disc(x, y, r, 0x0a0a14);
      p.disc(x, y, r - 1.2, 0x3a3d58);
      p.disc(x, y, r * 0.45, 0x55597a);
      p.disc(x, y, r + 0.6, NEON.cyan, 0.7, r - 0.3);
    };
    cone(10, 10, 7);
    cone(10, 27, 7);
    cone(5, 38, 2.6);
    cone(15, 38, 2.6);
    p.rect(0, 18, w, 1, INK);
    p.rect(0, 35, w, 1, INK);
  });
  for (const s of [-1, 1]) k.box(1.3, 2.7, 1, s * 5.9, 0, -5.1, { front: stack, all: 0x1c1d30 });

  const dj = k.person(DJ, 0, -5.25, Math.PI, { lift: 0.5 });
  k.every(t => {
    const b = Math.floor(t * BEAT);
    // Hands on the decks; one in the air before every eighth bar.
    dj.frame = b % 32 >= 28 ? 3 : b % 2 ? 2 : 1;
    dj.lift = 0.5 + 0.05 * Math.abs(Math.sin(t * BEAT * Math.PI));
    dj.x = 0.35 * Math.sin(t * 0.3);
  });
}

function vinyl(label: number): Picture {
  const p = new Picture(14, 14);
  p.rect(0, 0, 14, 14, 0x14121f);
  p.disc(6.5, 6.5, 5.6, 0x2a2838, 0, 4.6);
  p.disc(6.5, 6.5, 2.2, label, 0.5);
  p.line(7, 12, 9, 10, 0x8a88a8);
  return p;
}

/** Bottles against a lit wall, the counter, whoever is waiting. */
function bar(k: RoomKit, rng: Rng): void {
  k.hang(LEFT, () => {
    const glow = paint(5, 1.7, (p, w, h) => {
      for (let x = 0; x < w; x++) p.rect(x, 0, 1, h, mixHex(0xff9a4a, 0xf04fa8, Math.abs(x / w - 0.5) * 1.6), 0.45);
      for (let x = 0; x < w; x += 20) p.rect(x, 0, 1, h, 0x3a1a30);
    });
    k.box(5, 1.7, 0.06, 0.6, 1.1, 0.03, { front: glow, all: INK });
    for (const y of [1.15, 1.7, 2.25]) {
      k.box(5, 0.04, 0.3, 0.6, y, 0.2, 0x2a2440);
      for (let x = -1.75; x < 2.95; x += rng.range(0.13, 0.2)) {
        if (rng.chance(0.12)) continue;
        const c = rng.pick([0x3d9a4a, 0xe8a03a, 0x8a3a1a, 0x9fe4e0, 0xf07ab8, 0xfff0d0, 0x5a6ad8]);
        const tall = rng.range(0.22, 0.34);
        k.tube(0.05, 0.045, tall * 0.7, x, y + 0.04, 0.2, [c, 0.2], [c, 0.2], 6);
        k.tube(0.02, 0.02, tall * 0.3, x, y + 0.04 + tall * 0.7, 0.2, [lighter(c, 0.3), 0.2], 0x1a1626, 5);
      }
    }
  });
  k.place(-6.9, -0.6, Math.PI / 2, () => {
    const L = 5.4;
    const front = paint(L, 1.05, (p, w, h) => {
      for (let x = 0; x < w; x++) {
        const c = mixHex(NEON.cyan, NEON.magenta, x / w);
        for (let y = 0; y < h; y++) p.px(x, y, darker(c, 0.35 + 0.4 * ((x >> 2) % 2)), 0.14 + 0.5 * (1 - y / h));
      }
      p.rect(0, h - 2, w, 1, 0xffffff, 1);
    });
    k.box(L, 1.05, 0.65, 0, 0, 0, { front, all: 0x1a1430 });
    k.box(L + 0.2, 0.07, 0.85, 0, 1.05, 0.03, { top: paint(L + 0.2, 0.85, (p, w, h) => (p.rect(0, 0, w, h, 0x2c2a4a), scuff(p, rng, 40, 0.2, 0x14121f, 0x8a88c8))), all: 0x14121f });
    k.block(-L / 2, L / 2, -2.1, 0.3);
    [-2, -0.9, 0.2, 1.3, 2.2].forEach((x, i) => {
      k.tube(0.2, 0.2, 0.04, x, 0, 0.95, 0x3a3d55, 0x55597a, 10);
      k.tube(0.035, 0.035, 0.64, x, 0.04, 0.95, 0x8f93a8, null, 6);
      k.tube(0.2, 0.24, 0.1, x, 0.66, 0.95, 0xb8428c, 0xf04fa8, 12);
      k.block(x - 0.2, x + 0.2, 0.75, 1.15, 0.7);
      const c = [NEON.cyan, NEON.yellow, NEON.magenta, NEON.green, NEON.orange][i]!;
      k.tube(0.02, 0.09, 0.16, x + 0.1, 1.12, 0.22, [c, 0.6], [lighter(c, 0.4), 0.8], 8);
      const look = [6, 0, 4, 0, 2][i]!;
      if (!look) return;
      const who = k.person({ ...LOOKS[look]!, backpack: false, mask: false, pose: 'sit' }, x, 0.95, 0, { lift: 0.22 });
      k.every(t => (who.frame = [0, 1, 0, 2, 3, 2][Math.floor(t * 0.9 + i * 1.9) % 6]!));
    });
    const tender = k.person(BARTENDER, -0.4, -0.8, Math.PI);
    const home = { x: tender.x, z: tender.z };
    k.every(t => {
      // Along the bar and back, shaking something on the way.
      tender.z = home.z + 1.3 * Math.sin(t * 0.35);
      const moving = Math.abs(Math.cos(t * 0.35)) > 0.45;
      tender.frame = moving ? Math.floor(t * 4) % 2 : 2 + (Math.floor(t * 8) % 2);
    });
  });
}

/** Velvet along the right wall, with low tables. */
function lounge(k: RoomKit, rng: Rng): void {
  const velvet = 0x7a2a6a;
  k.place(8.2, 0.7, -Math.PI / 2, () => {
    const L = 5.6;
    const cushions = (h: number): Picture => paint(L, h, (p, w, hh) => {
      for (let x = 0; x < w; x += 18) bevel(p, x, 0, 18, hh, velvet), p.px(x + 9, hh >> 1, darker(velvet, 0.5));
    });
    k.box(L, 0.42, 0.95, 0, 0, 0, { front: cushions(0.42), top: cushions(0.95), all: velvet });
    k.box(L, 0.95, 0.28, 0, 0, -0.5, { front: cushions(0.95), top: lighter(velvet, 0.15), all: darker(velvet, 0.2) });
    for (const s of [-1, 1]) k.box(0.3, 0.62, 0.95, s * (L / 2 + 0.1), 0, 0, { all: velvet, top: lighter(velvet, 0.15) });
    [1, 3, 5].forEach((look, i) => {
      const who = k.person({ ...LOOKS[look]!, backpack: false, pose: 'sit' }, [-1.9, -1.1, 1.5][i]!, 0.05, Math.PI + [-0.4, 0.4, 0.1][i]!, { lift: -0.06, solid: false });
      k.every(t => (who.frame = [0, 1, 2, 1, 0, 3][Math.floor(t * 0.8 + i * 2.3) % 6]!));
    });
    for (const x of [-1.5, 1.5]) {
      k.tube(0.16, 0.16, 0.04, x, 0, 1.15, 0x3a3d55, null, 10);
      k.tube(0.05, 0.05, 0.4, x, 0.04, 1.15, 0x8f93a8, null, 6);
      k.tube(0.42, 0.42, 0.05, x, 0.44, 1.15, [NEON.purple, 1.1], 0x2c2a4a, 14);
      k.block(x - 0.35, x + 0.35, 0.8, 1.5, 0.5);
      for (const [dx, dz, c] of [[-0.15, 0.1, NEON.yellow], [0.14, -0.06, NEON.cyan], [0.02, 0.2, NEON.magenta]] as const) {
        if (rng.chance(0.8)) k.tube(0.02, 0.07, 0.14, x + dx, 0.49, 1.15 + dz, [c, 0.6], [lighter(c, 0.4), 0.8], 8);
      }
    }
  });
}

function dancers(k: RoomKit, rng: Rng): void {
  const at: readonly (readonly [x: number, z: number])[] = [[-3.2, -2], [-1.9, 0.2], [-1.3, -2.3], [-3.4, 1.6], [1.4, -2], [2.5, -0.5], [3.4, -2.2], [3.1, 1.7], [0.2, -0.9], [1.3, 1.1], [-2.5, 2.6]];
  at.forEach(([x, z], i) => {
    const look = LOOKS[1 + (i * 3) % (LOOKS.length - 1)]!;
    const who = k.person({ ...look, backpack: false, pose: 'dance' }, x, z, rng.range(-0.9, 0.9) + (i % 4 === 3 ? Math.PI : 0));
    const phase = rng.int(0, 3);
    const spin = rng.range(6, 14);
    const face = who.yaw;
    k.every(t => {
      const beat = t * BEAT;
      const wild = k.uniforms.uDrop.value > 0;
      who.frame = Math.floor(beat * (wild ? 4 : 2) + phase) % 4;
      who.lift = Math.abs(Math.sin(beat * Math.PI)) * (wild ? 0.3 : 0.07);
      // Now and then, a spin.
      const turn = (beat / spin + i * 0.37) % 1;
      who.yaw = face + (turn > 0.94 ? ((turn - 0.94) / 0.06) * Math.PI * 2 : 0);
    });
  });
}

interface Beam {
  mesh: THREE.Mesh;
  color: THREE.Color;
}

/** The truss with its moving heads, the beams they throw, and the mirror ball. */
function effects(k: RoomKit): Beam[] {
  const lattice = paint(10.4, 0.35, (p, w, h) => {
    p.rect(0, 0, w, 1, 0x7a7e9a);
    p.rect(0, h - 1, w, 1, 0x9a9eba);
    for (let x = 0; x < w; x += 5) p.line(x, 0, x + 4, h - 1, 0x5a5e7a);
  });
  for (const z of [-3.1, -3.4]) k.cutout(lattice, 0, 4.1, z);
  const cone = new THREE.CylinderGeometry(0.06, 0.95, 6, 16, 1, true).translate(0, -3, 0);
  const beams = [-3.6, -1.2, 1.2, 3.6].map(x => {
    k.box(0.22, 0.26, 0.22, x, 3.86, -3.25, 0x14121f);
    const color = new THREE.Color();
    const mesh = new THREE.Mesh(cone, createBeamMaterial(color));
    mesh.position.set(x, 3.86, -3.25);
    mesh.rotation.order = 'ZXY';
    mesh.renderOrder = 4;
    k.scene.add(mesh);
    return { mesh, color };
  });

  const mirrors = new Picture(20, 10);
  const rng = new Rng(9);
  for (let y = 0; y < 10; y++) for (let x = 0; x < 20; x++) mirrors.px(x, y, mixHex(0x2a3050, 0xffffff, rng.next() ** 2));
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 10), new THREE.MeshBasicMaterial({ map: pictureTexture(mirrors), color: new THREE.Color(1.5, 1.6, 1.9) }));
  ball.position.copy(BALL);
  ball.layers.enable(MIRROR_LAYER);
  k.scene.add(ball);
  k.box(0.02, 0.5, 0.02, BALL.x, BALL.y + 0.3, BALL.z, 0x7a7e9a);
  k.every(t => (ball.rotation.y = t * 0.8));
  return beams;
}
