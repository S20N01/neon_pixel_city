/** NULL SPACE: racks, a wall of screens, and people who haven't seen daylight since the last patch. */
import { NEON } from '../../config';
import { Rng } from '../../core/rng';
import { bevel, corners, neon, paint, panel, scuff, slips, tx } from '../../render/brushes';
import { darker, lighter, LIVE, mixHex, Picture } from '../../render/picture';
import { LOOKS, type Look } from '../../render/sprites';
import { INK, poster, SKULL } from '../../render/stamps';
import type { Room } from '../room';
import { BACK, LEFT, RIGHT, type RoomKit } from '../RoomKit';

const GREEN = 0x65f090;
const CONCRETE = 0x4e5864;
const DARK = 0x1a2028;

const ROOT: Look = { ...LOOKS[0]!, top: 0x26332f, pants: 0x15181c, shoes: 0x2a2d32, trim: GREEN, visor: false, backpack: false, pose: 'sit', headphones: GREEN };
const ADMIN: Look = { skin: 0x9a6648, hair: 0xf04fa8, style: 'long', top: 0x2f3a44, longCoat: true, pants: 0x15181c, shoes: 0x9b5de5, trim: 0x42e8e0, visor: true, backpack: false, mask: false, pose: 'stand' };

export const hacker: Room = {
  shape: { w: 14, d: 10, h: 4, gloss: 0.4 },
  build(k, h) {
    const rng = new Rng(404);
    k.ambient(0x4a6064, 0x1e2a30, 0.8);
    k.light(GREEN, 2, 2, 2.6, -3.2, 7); // the screens
    k.light(0x8ff0c0, 1.6, -4.6, 2.8, -2.6, 6); // racks
    k.light(0xffc890, 1.7, 5.4, 2.4, 0.9, 4.6); // workbench lamp
    k.light(0x9fd8c8, 1.3, 0, 3.5, 1.8, 7.5); // bulb in the middle
    k.light(NEON.magenta, 1.3, -5.6, 1.7, 2.6, 4.2); // sofa corner
    k.light(NEON.green, 0.8, 0, 2, 5.2, 5);

    floorAndWalls(k, rng);
    racks(k, rng);
    command(k, rng);
    workbench(k, rng);
    sofa(k, rng);
    overhead(k, rng);

    const lines = [
      'ACCESS GRANTED: city.grid/pulse',
      'DECRYPTING RAIN... 98% WET',
      'TRACE ROUTE: 127.0.0.1 → HOME',
      'FOUND: 1 STRAY CAT IN SECTOR 7',
      'sudo make me a sandwich → OK',
      'UPLINK STABLE. THE CITY HUMS.',
    ];
    let n = 0;
    k.interact(3.2, -1.5, 'JACK IN', () => {
      h.sfx('hack');
      h.toast(lines[n++ % lines.length]!);
    }, 1.9);
    k.interact(4.9, 1, 'POKE THE DRONE', () => {
      h.sfx('blip');
      h.toast('IT WAKES UP, LOOKS AT YOU, AND GOES BACK TO SLEEP.');
    }, 1.5);
  },
};

function floorAndWalls(k: RoomKit, rng: Rng): void {
  const f = k.floor;
  f.rect(0, 0, f.width, f.height, CONCRETE);
  for (let i = 0; i < 2600; i++) f.tone(rng.int(0, f.width), rng.int(0, f.height), rng.int(1, 4), rng.int(1, 2), rng.chance(0.55) ? 0x2c343e : 0x6f7c8a, 0.3);
  for (let x = 0; x < f.width; x += 40) f.rect(x, 0, 1, f.height, 0x2c343e);
  for (let y = 0; y < f.height; y += 40) f.rect(0, y, f.width, 1, 0x2c343e);
  // Water that gets in somewhere, and what it has done to the floor.
  for (const [x, z, r] of [[-1.9, 3, 12], [1.2, 1.6, 7], [5.6, 3.9, 10]] as const) {
    const [cx, cy] = k.on(x, z);
    for (let y = -r; y <= r; y++) {
      for (let dx = -r * 2; dx <= r * 2; dx++) {
        const d = Math.hypot(dx / 1.7, y) + Math.sin(dx * 0.4) * 1.2 + Math.cos(y * 0.7 + dx * 0.2) * 1.1;
        if (d < r - 2) f.px(cx + dx, cy + y, d > r - 3.2 && y > 0 ? 0x8ba4ae : 0x4a606c, LIVE);
        else if (d < r) f.tone(cx + dx, cy + y, 1, 1, INK, 0.35);
      }
    }
  }
  // Hazard tape around the racks, cables to the desk.
  const [x0, y0] = k.on(-6.8, -0.6);
  const [x1] = k.on(-2.6, -0.6);
  for (let x = x0; x < x1; x++) for (let y = 0; y < 3; y++) f.px(x, y0 + y, (x + y) % 8 < 4 ? 0xe8b02e : INK);
  for (let y = y0; y < f.height; y++) for (let x = 0; x < 3; x++) f.px(x1 + x, y, (x + y) % 8 < 4 ? 0xe8b02e : INK);
  for (const [c, off] of [[0x14181e, 0], [0x1f5a3c, 3], [0x14181e, 5], [0x5a2a4a, 8]] as const) {
    for (let i = 0; i <= 100; i++) {
      const t = i / 100;
      const [px, py] = k.on(-3.2 + t * 4.4, -2.4 + off * 0.06 + Math.sin(t * 7 + off) * 0.22);
      f.rect(px, py, 2, 1, c);
    }
  }
  const [gx, gy] = k.on(-0.9, 0.9);
  f.rect(gx, gy, 18, 12, INK);
  for (let x = 0; x < 18; x += 3) f.rect(gx + x, gy + 1, 2, 10, GREEN, 0.3);
  f.box(gx, gy, 18, 12, 0x7a8894);

  for (const wall of k.walls) {
    wall.rect(0, 0, wall.width, wall.height, CONCRETE);
    for (let i = 0; i < 1500; i++) wall.tone(rng.int(0, wall.width), rng.int(0, wall.height), rng.int(1, 3), 1, rng.chance(0.6) ? 0x2c343e : 0x6f7c8a, 0.28);
    for (let x = 0; x < wall.width; x += 32) wall.rect(x, 0, 1, wall.height, 0x2c343e), wall.rect(x + 1, 0, 1, wall.height, 0x66727e);
    for (let i = 0; i < 12; i++) wall.tone(rng.int(0, wall.width), rng.int(8, 30), rng.int(1, 3), rng.int(14, 34), 0x1f262f, 0.3);
    // Pipes along the top.
    for (const [y, c] of [[wall.height - 8, 0x7a5a3c], [wall.height - 13, 0x5d6874]] as const) {
      wall.rect(0, y, wall.width, 3, c);
      wall.rect(0, y + 2, wall.width, 1, lighter(c, 0.25));
      wall.rect(0, y, wall.width, 1, darker(c, 0.45));
      for (let x = 12; x < wall.width; x += 44) wall.rect(x, y - 1, 3, 5, darker(c, 0.2));
    }
    wall.rect(0, 0, wall.width, 3, DARK);
  }
  const b = k.walls[BACK]!;
  neon(b, 8, 46, 'NULL SPACE', GREEN, 2, 1.5);

  const l = k.walls[LEFT]!;
  // The skull, in tubes, over the sofa.
  l.tone(22, 22, 40, 34, GREEN, 0.16);
  l.sprite(24, 30, SKULL, { '#': [0x9effc0, 1.1] });
  for (const [x, n] of [[27, 5], [32, 8], [39, 4]] as const) l.rect(x, 30 - n, 1, n, GREEN, 0.8);
  l.text(44, 34, '/DEV/NULL', 0xff6ac0, 0.6);
  poster(l, 84, 20, 22, 16, 0xe8b02e);
  l.text(87, 29, 'KEEP', INK);
  l.text(89, 22, 'OUT!', INK);

  const r = k.walls[RIGHT]!;
  // Pegboard of tools over the bench, then the whiteboard with the plan.
  poster(r, 70, 22, 54, 20, 0x9a7a54);
  for (let x = 72; x < 122; x += 4) for (let y = 24; y < 41; y += 4) r.px(x, y, 0x5a4430);
  for (const [x, h, c] of [[75, 12, 0xd8402f], [81, 9, 0x8f96b2], [87, 13, 0xe8b02e], [94, 8, 0x8f96b2], [101, 12, 0x3f6fa8], [108, 10, 0x8f96b2], [115, 13, 0xd8402f]] as const) {
    r.rect(x, 25, 2, h, c);
    r.rect(x - 1, 25 + h - 3, 4, 3, 0xb8c0cc);
  }
  poster(r, 16, 18, 42, 26, 0xe4e8ec);
  for (const [x, y, w, h] of [[20, 34, 9, 6], [42, 36, 10, 5], [30, 22, 10, 6]] as const) r.box(x, y, w, h, 0x3f6fa8);
  r.line(29, 36, 42, 38, 0xd8402f);
  r.line(46, 36, 36, 28, 0xd8402f);
  r.line(24, 34, 33, 28, 0xd8402f);
  r.text(44, 21, '???', 0xd8402f);
  slips(r, rng, 20, 21, 1, 5, 6, [0xf8df5b]);
  for (const wall of k.walls) corners(wall);

  k.ceiling.rect(0, 0, k.ceiling.width, k.ceiling.height, 0x1f262f);
  for (const y of [34, 82, 124]) for (const x of [26, 98, 170]) k.ceiling.rect(x, y, 30, 3, 0xd8fff0, 0.8);
}

/** Two rows of racks, all of them busy. */
function racks(k: RoomKit, rng: Rng): void {
  const face = (): Picture => paint(0.95, 2.3, (p, w, h) => {
    p.rect(0, 0, w, h, 0x14181e);
    for (let y = 2; y < h - 3; ) {
      const kind = rng.int(0, 3);
      const tall = kind === 2 ? 5 : 3;
      bevel(p, 1, y, w - 2, tall, 0x39434e);
      if (kind === 0) for (let x = 3; x < w - 3; x += 2) p.px(x, y + 1, rng.pick([GREEN, GREEN, NEON.cyan, 0xffb454]), LIVE);
      else if (kind === 1) p.rect(3, y + 1, 5, 1, 0x1a2028), p.px(w - 4, y + 1, GREEN, LIVE), p.px(w - 6, y + 1, 0xff4a4a, LIVE);
      else if (kind === 2) for (let x = 3; x < w - 3; x += 3) p.rect(x, y + 1, 2, 3, 0x232b34), p.px(x, y + 3, rng.chance(0.8) ? GREEN : 0xffb454, LIVE);
      else for (let x = 2; x < w - 2; x += 2) p.rect(x, y + 1, 1, 1, 0x1a2028);
      y += tall;
    }
    p.box(0, 0, w, h, 0x55616d);
    p.rect(0, h - 2, w, 1, GREEN, 0.9);
  });
  const side = paint(0.9, 2.3, (p, w, h) => {
    bevel(p, 0, 0, w, h, 0x2c343e);
    for (let y = 6; y < h - 6; y += 3) p.rect(3, y, w - 6, 1, DARK);
  });
  for (const z of [-4.45, -1.5]) {
    for (let i = 0; i < 4; i++) {
      const x = -6.35 + i * 1.0;
      k.box(0.95, 2.3, 0.9, x, 0, z, { front: face(), back: face(), sides: side, top: 0x2c343e });
      // Cables spilling over the top.
      for (let n = 0; n < 3; n++) k.box(0.05, 0.05, 0.7, x - 0.25 + n * 0.22, 2.3, z - 0.1, [0x1f5a3c, 0x14181e, 0x5a2a4a][n]!, false);
    }
  }
  const admin = k.person(ADMIN, -4.3, -3.3, 0);
  const home = admin.x;
  k.every(t => {
    // Reads one rack after the other.
    const leg = (t * 0.11) % 2;
    const goal = home + [0, -1.2, 0.6, -0.5][Math.floor(t * 0.11) % 4]!;
    const gap = goal - admin.x;
    const walking = Math.abs(gap) > 0.03;
    if (walking) admin.x += Math.sign(gap) * Math.min(Math.abs(gap), 0.012);
    admin.yaw = walking ? (gap > 0 ? -Math.PI / 2 : Math.PI / 2) : leg > 1.4 ? Math.PI : 0;
    admin.frame = walking ? Math.floor(t * 5) % 2 : 2 + (Math.floor(t * 1.6) % 2);
  });
}

/** The wall of screens and the desk in front of it. */
function command(k: RoomKit, rng: Rng): void {
  k.hang(BACK, () => {
    const screens: readonly (readonly [kind: 'map' | 'code' | 'graph' | 'tv', w: number, h: number, x: number, y: number, tint: number])[] = [
      ['map', 3.7, 1.95, 2.1, 2.1, GREEN],
      ['graph', 1.55, 0.92, -0.65, 2.62, NEON.cyan],
      ['code', 1.55, 0.92, -0.65, 1.58, GREEN],
      ['code', 1.55, 0.92, 4.85, 2.62, 0xffb454],
      ['tv', 1.55, 0.92, 4.85, 1.58, GREEN],
    ];
    screens.forEach(([kind, w, h, x, y, tint], i) => {
      k.box(w + 0.1, h + 0.08, 0.14, x, y - h / 2 - 0.04, 0.09, 0x0e1216);
      k.screen(kind, w, h, x, y, 0.17, { tint, seed: i * 2 + 1, texels: 20 });
    });
  });

  k.place(2.1, -2.75, 0, () => {
    k.box(5, 0.07, 1, 0, 0.74, 0, { top: paint(5, 1, (p, w, h) => (bevel(p, 0, 0, w, h, 0x39434e), scuff(p, rng, 60, 0.25))), all: DARK }, true);
    for (const x of [-2.4, -0.8, 0.8, 2.4]) k.box(0.07, 0.74, 0.9, x, 0, 0, DARK);
    ([['code', -1.55, 0.35, GREEN], ['graph', -0.45, 0.1, NEON.cyan], ['code', 0.68, -0.1, 0xff8ad0], ['code', 1.78, -0.35, GREEN]] as const).forEach(([kind, x, turn, tint], i) => {
      k.place(x, -0.12 + Math.abs(x) * 0.07, turn, () => {
        k.box(1.06, 0.66, 0.07, 0, 1, 0, 0x0e1216);
        k.screen(kind, 0.98, 0.58, 0, 1.33, 0.04, { tint, seed: i * 5 + 2, texels: 28 });
        k.box(0.12, 0.2, 0.12, 0, 0.8, -0.03, 0x2c343e);
      });
    });
    for (const [x, c] of [[-0.95, GREEN], [0.55, NEON.magenta]] as const) {
      k.box(0.7, 0.03, 0.22, x, 0.81, 0.33, { top: paint(0.7, 0.22, (p, w, h) => {
        for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) p.px(i, j, (i + j) % 2 ? c : INK, (i + j) % 2 ? 0.6 : 0);
      }), all: INK });
    }
    // Fuel.
    for (const [x, z, c] of [[-0.35, 0.36, NEON.yellow], [-0.2, 0.28, NEON.cyan], [1.15, 0.3, NEON.magenta], [1.3, 0.38, NEON.yellow], [2.2, 0.2, NEON.green]] as const) k.tube(0.05, 0.05, 0.15, x, 0.81, z, [c, 0.1], 0xd8dcea, 8);
    k.tube(0.08, 0.1, 0.16, 1.75, 0.81, 0.34, 0xf4ece0, 0xe8a04c, 10);
    k.steam(1.75, 0.98, 0.34, 0.05, 5);

    for (const x of [-0.9, 0.65]) {
      k.place(x, 1.02, x > 0 ? -0.5 : 0, () => {
        k.tube(0.3, 0.3, 0.05, 0, 0, 0, DARK, 0x2c343e, 5);
        k.tube(0.04, 0.04, 0.38, 0, 0.05, 0, 0x8f93a8, null, 6);
        k.box(0.56, 0.1, 0.54, 0, 0.43, 0, { all: 0x232b34, top: 0x39434e });
        k.box(0.52, 0.72, 0.1, 0, 0.58, 0.3, { all: 0x232b34, back: paint(0.52, 0.72, (p, w, h) => (bevel(p, 0, 0, w, h, 0x2c343e), p.rect(3, 2, 2, h - 4, GREEN, 0.5))) });
        k.block(-0.28, 0.28, -0.28, 0.35, 1.2);
      });
    }
    const root = k.person(ROOT, -0.9, 1, 0, { lift: -0.04, solid: false });
    k.every(t => (root.frame = Math.sin(t * 0.6) > 0.85 ? 0 : 1 + (Math.floor(t * 7) % 2)));
  });
}

/** A drone in pieces, a printer at work, solder smoke. */
function workbench(k: RoomKit, rng: Rng): void {
  k.place(6.5, 0.9, -Math.PI / 2, () => {
    const L = 3.6;
    k.box(L, 0.9, 0.8, 0, 0, 0, { front: paint(L, 0.9, (p, w, h) => {
      p.rect(0, 0, w, h, DARK);
      for (let x = 0; x < w; x += 19) for (const y of [1, 6]) bevel(p, x, y, 18, 5, [0x9a3a2c, 0x39434e, 0x9a3a2c][Math.floor(x / 19) % 3]!), p.rect(x + 7, y + 2, 5, 1, 0xb8c0cc);
    }), top: paint(L, 0.8, (p, w, h) => {
      p.rect(0, 0, w, h, 0x8a6a48);
      scuff(p, rng, 120, 0.3);
      p.rect(14, 2, 22, 9, 0x2f6a5a);
      for (let x = 14; x < 36; x += 4) p.rect(x, 2, 1, 9, 0x3f8a74);
    }), all: DARK });
    // The drone.
    k.box(0.36, 0.1, 0.26, 0, 0.94, 0, { all: 0xd8dcea, front: [0xff4a4a, 0.5] });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      k.box(0.2, 0.03, 0.04, sx * 0.24, 0.99, sz * 0.15, 0x55616d);
      k.tube(0.13, 0.13, 0.015, sx * 0.36, 1.04, sz * 0.18, [GREEN, 0.25], 0x39434e, 10);
    }
    k.steam(0.62, 0.95, 0.05, 0.02, 4);
    k.tube(0.02, 0.03, 0.14, 0.62, 0.9, 0.05, 0xffb454, [0xff7a2a, 1.5], 6);
    // The printer, halfway through a small skull.
    const X = -1.25;
    for (const s of [-1, 1]) k.box(0.05, 0.62, 0.05, X + s * 0.27, 0.9, -0.2, 0xb8c0cc), k.box(0.05, 0.62, 0.05, X + s * 0.27, 0.9, 0.2, 0xb8c0cc);
    k.box(0.6, 0.06, 0.5, X, 0.9, 0, 0x2c343e);
    k.box(0.6, 0.06, 0.5, X, 1.5, 0, { all: 0x2c343e, bottom: [GREEN, 1.2] });
    k.box(0.56, 0.04, 0.06, X, 1.28, 0, 0xb8c0cc);
    k.box(0.16, 0.16, 0.14, X, 0.97, 0, { all: [0x9effc0, 0.2], front: paint(0.3, 0.3, (p) => (p.rect(0, 0, 5, 5, 0x9effc0, 0.2), p.px(1, 3, INK), p.px(3, 3, INK), p.px(2, 1, INK))) });
    k.box(0.5, 0.26, 0.3, 1.3, 0.9, -0.1, { all: panel(0.5, 0.26, 0xd8402f), top: 0x9a2a20 });
    // Lamp on an arm.
    k.box(0.03, 0.6, 0.03, 0.85, 0.9, -0.3, 0x8f93a8);
    k.box(0.03, 0.03, 0.45, 0.85, 1.48, -0.1, 0x8f93a8);
    k.tube(0.12, 0.05, 0.1, 0.85, 1.4, 0.12, 0xe8b02e, 0xe8b02e, 8);
    k.box(0.14, 0.02, 0.14, 0.85, 1.39, 0.12, { all: [0xfff0d0, 1.6] });
  });
}

/** Somewhere to crash. */
function sofa(k: RoomKit, rng: Rng): void {
  const cloth = 0x5a3a5e;
  k.place(-6.4, 2.4, Math.PI / 2, () => {
    const L = 2.6;
    const seat = (h: number): Picture => paint(L, h, (p, w, hh) => {
      for (let x = 0; x < w; x += 21) bevel(p, x, 0, 21, hh, cloth);
      scuff(p, rng, 14, 0.3);
      p.rect(27, hh >> 1, 4, 3, 0x8a8478); // gaffer tape
    });
    k.box(L, 0.4, 0.9, 0, 0, 0, { front: seat(0.4), top: seat(0.9), all: cloth });
    k.box(L, 0.9, 0.28, 0, 0, -0.45, { front: seat(0.9), top: lighter(cloth, 0.12), all: darker(cloth, 0.2) });
    for (const s of [-1, 1]) k.box(0.28, 0.58, 0.9, s * (L / 2), 0, 0, { all: cloth, top: lighter(cloth, 0.12) });
    const guest = k.person({ ...LOOKS[4]!, pose: 'sit' }, 0.55, 0.05, Math.PI, { lift: -0.08, solid: false });
    k.every(t => (guest.frame = Math.floor(t * 2.6) % 7 === 0 ? 1 : 2 * (Math.floor(t * 5) % 2)));
    // Crate, pizza tower, and every can since Monday.
    k.box(1.1, 0.36, 0.6, 0, 0, 1.25, { all: paint(1.1, 0.36, (p, w, h) => (bevel(p, 0, 0, w, h, 0x9a7a54), p.rect(0, 3, w, 1, 0x5a4430))), top: 0xa88a60 });
    for (let i = 0; i < 4; i++) k.box(0.46, 0.06, 0.46, -0.2 + (i % 2) * 0.03, 0.36 + i * 0.065, 1.25, { all: i % 2 ? 0xd8c094 : 0xc8a878, top: pizza() });
    for (let row = 0; row < 3; row++) for (let i = 0; i < 3 - row; i++) k.tube(0.05, 0.05, 0.14, 0.2 + row * 0.055 + i * 0.11, 0.36 + row * 0.14, 1.2, rng.pick([NEON.cyan, NEON.magenta, NEON.yellow, NEON.green]), 0xd8dcea, 8);
  });
  // A humming fridge with stickers on it.
  k.box(0.8, 1.2, 0.7, -6.5, 0, 4.4, { all: paint(0.8, 1.2, (p, w, h) => {
    bevel(p, 0, 0, w, h, 0xb8c0cc);
    for (const [x, y, c] of [[3, 12, GREEN], [8, 8, NEON.magenta], [4, 4, NEON.yellow], [9, 14, NEON.cyan]] as const) p.rect(x, y, 3, 3, c);
  }), top: 0x8f96a2 });
}

function pizza(): Picture {
  const p = new Picture(8, 8);
  p.rect(0, 0, 8, 8, 0xd8c094);
  p.disc(3.5, 3.5, 3, 0xd8402f);
  p.disc(3.5, 3.5, 1.6, 0xf8df9a);
  return p;
}

/** Bulbs, trays and cables that nobody dares to unplug. */
function overhead(k: RoomKit, rng: Rng): void {
  for (const [x, z] of [[0, 1.8], [-3.2, 3.2], [3, 3.4]] as const) {
    k.box(0.02, 0.9, 0.02, x, 3.1, z, INK);
    k.tube(0.05, 0.05, 0.08, x, 3.04, z, DARK, null, 6);
    k.tube(0.07, 0.07, 0.12, x, 2.92, z, [0xfff0d0, 1.5], [0xfff0d0, 1.5], 8);
  }
  // Cables hanging between the racks and the screens.
  for (let n = 0; n < 4; n++) {
    const c = [0x14181e, 0x1f5a3c, 0x14181e, 0x5a2a4a][n]!;
    const [ax, bx, z] = [-3.4, -1.2 + n * 0.3, -4.2 + n * 0.25] as const;
    const N = 12;
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N;
      const y = 2.6 - Math.sin(t * Math.PI) * (0.5 + n * 0.12) + t * 0.5;
      k.box((bx - ax) / N + 0.03, 0.05, 0.05, ax + (bx - ax) * t, y, z, c, false);
    }
  }
  k.hang(BACK, () => k.box(tx(1) / 16, 0.3, 0.2, 6.3, 0.8, 0.1, { front: paint(1, 0.3, (p, w, h) => {
    p.rect(0, 0, w, h, mixHex(CONCRETE, DARK, 0.5));
    for (let x = 1; x < w; x += 2) p.px(x, 2, rng.chance(0.7) ? GREEN : 0xff4a4a, LIVE);
  }), all: DARK }));
}
