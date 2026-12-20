/** PIXEL PALACE: rows of cabinets that all run, a dance machine, and a wall of prizes. */
import { NEON } from '../../config';
import { Rng } from '../../core/rng';
import { bevel, corners, neon, neonAcross, paint, scuff } from '../../render/brushes';
import { darker, lighter, mixHex, Picture, TICKER } from '../../render/picture';
import { LOOKS, type Look } from '../../render/sprites';
import { CRAB, INK, poster, solid, SQUID } from '../../render/stamps';
import type { InteriorHooks, Room } from '../room';
import { BACK, LEFT, RIGHT, type RoomKit } from '../RoomKit';
import type { ScreenKind } from '../roomMaterials';

const HUES = [NEON.cyan, NEON.magenta, NEON.yellow, NEON.purple, NEON.green, NEON.orange] as const;

interface Game {
  kind: ScreenKind;
  name: string;
  hue: number;
}
const GAMES: readonly Game[] = [
  { kind: 'invaders', name: 'CRABS', hue: NEON.green },
  { kind: 'race', name: 'TURBO', hue: NEON.orange },
  { kind: 'blocks', name: 'STAX', hue: NEON.cyan },
  { kind: 'maze', name: 'MUNCH', hue: NEON.yellow },
  { kind: 'duel', name: 'FIST 2', hue: NEON.magenta },
];

const STAFF: Look = { skin: 0x9a6648, hair: 0x42e8e0, style: 'bun', top: 0xb8428c, longCoat: false, pants: 0x1d1433, shoes: 0xe8e6f0, trim: 0xf8df5b, visor: false, backpack: false, mask: false, pose: 'stand' };

export const arcade: Room = {
  shape: { w: 16, d: 11, h: 4, gloss: 0.42 },
  build(k, h) {
    const rng = new Rng(88);
    k.ambient(0x5a3a86, 0x2c1a52, 0.8);
    k.light(NEON.magenta, 2, -4.6, 3.2, 0.6, 8);
    k.light(NEON.cyan, 1.9, 3.2, 3.2, 0.9, 8);
    k.light(0xb080ff, 1.8, 0, 3.1, -3.6, 7);
    k.light(0xffb0e0, 1.6, 6.4, 2.4, -3.2, 4.6); // prizes
    k.light(NEON.yellow, 0.9, -6.6, 1.8, -3.4, 4); // crane games
    k.light(NEON.cyan, 0.8, 0, 2, 5.6, 5);

    floorAndWalls(k, rng);

    let best = 41_230;
    const play = (): void => {
      const score = Math.floor(Math.random() * 60_000);
      h.sfx('coin');
      if (score > best) {
        best = score;
        h.toast(`SCORE ${score.toLocaleString('en-US')}  NEW HIGH SCORE!`);
      } else h.toast(`SCORE ${score.toLocaleString('en-US')}  BEST ${best.toLocaleString('en-US')}`);
    };
    const art = GAMES.map(g => cabinetArt(g, rng));
    const machine = (i: number, x: number, z: number, turn: number): void => {
      cabinet(k, GAMES[i % GAMES.length]!, art[i % GAMES.length]!, x, z, turn, i);
      k.interact(x + Math.sin(turn) * 1.05, z + Math.cos(turn) * 1.05, 'INSERT COIN', play, 0.95);
    };
    // Along the back wall, and an island of two rows back to back.
    for (let i = 0; i < 8; i++) machine(i + 1, -3.5 + i * 0.95, -4.95, 0);
    for (let i = 0; i < 5; i++) {
      machine(i * 2, -2.3 + i * 0.95, -0.6, 0);
      machine(i * 2 + 1, -2.3 + i * 0.95, -1.45, Math.PI);
    }
    players(k, rng);
    crane(k, rng, -7.1, -4.1);
    crane(k, rng, -7.1, -2.9);
    racers(k);
    danceMachine(k, h);
    prizes(k, rng, h);
  },
};

function floorAndWalls(k: RoomKit, rng: Rng): void {
  // The carpet: squiggles, stars and planets under black light.
  const f = k.floor;
  f.rect(0, 0, f.width, f.height, 0x33246a);
  for (let i = 0; i < 2600; i++) f.px(rng.int(0, f.width), rng.int(0, f.height), rng.chance(0.5) ? 0x44338a : 0x261a52);
  for (let i = 0; i < 260; i++) {
    const x = rng.int(2, f.width - 14);
    const y = rng.int(2, f.height - 10);
    const c = mixHex(rng.pick(HUES), 0x33246a, 0.35);
    const glow = 0.1;
    switch (i % 5) {
      case 0: // squiggle
        for (let n = 0; n < 10; n++) f.rect(x + n, y + Math.round(Math.sin(n * 1.1) * 1.6) + 2, 1, 2, c, glow);
        break;
      case 1: // zigzag
        for (let n = 0; n < 9; n++) f.px(x + n, y + Math.abs((n % 4) - 2), c, glow), f.px(x + n, y + Math.abs((n % 4) - 2) + 1, c, glow);
        break;
      case 2: // planet
        f.disc(x + 3, y + 3, 2.4, c, glow);
        f.line(x - 1, y + 1, x + 7, y + 5, lighter(c, 0.4), glow);
        break;
      case 3: // confetti
        f.rect(x, y, 2, 2, c, glow);
        f.px(x + 4, y + 3, lighter(c, 0.4), glow);
        break;
      default: // triangle
        f.line(x, y, x + 5, y, c, glow);
        f.line(x, y, x + 2, y + 4, c, glow);
        f.line(x + 5, y, x + 3, y + 4, c, glow);
    }
  }

  for (const wall of k.walls) {
    wall.rect(0, 0, wall.width, wall.height, 0x3a2862);
    for (let x = 0; x < wall.width; x += 16) wall.rect(x, 0, 1, wall.height, 0x2a1c4a);
    // Checkers along the bottom, a marquee of bulbs along the top.
    for (let x = 0; x < wall.width; x += 4) for (let y = 0; y < 2; y++) wall.rect(x, 2 + y * 4, 4, 4, ((x >> 2) + y) % 2 ? 0xb8428c : 0x1d1433);
    wall.rect(0, 0, wall.width, 2, INK);
    wall.rect(0, 10, wall.width, 1, NEON.magenta, 0.9);
    wall.rect(0, wall.height - 7, wall.width, 5, 0x1d1433);
    for (let x = 1; x < wall.width; x += 3) wall.px(x, wall.height - 5, 0xffe08a, TICKER), wall.px(x + 1, wall.height - 5, 0xffe08a, TICKER);
  }
  const b = k.walls[BACK]!;
  neonAcross(b, 38, 'PIXEL PALACE', NEON.magenta, 3, 1.5);
  big(b, 20, 34, CRAB, NEON.cyan, 2);
  big(b, b.width - 46, 34, CRAB, NEON.yellow, 2);

  const l = k.walls[LEFT]!;
  poster(l, 74, 16, 46, 38, 0x140c26);
  l.text(80, 46, 'HI-SCORE', 0xf8df5b, 1);
  ['AAA 99990', 'KOI 88120', 'ZOE 71450', 'MOT 60210', 'YOU 41230'].forEach((line, i) => l.text(79, 38 - i * 5, line, HUES[i]!, 0.8));
  big(l, 138, 24, SQUID, NEON.green, 3);
  big(l, 24, 28, SQUID, NEON.purple, 3);

  const r = k.walls[RIGHT]!;
  neon(r, 16, 48, 'PRIZES', NEON.yellow, 2, 1.5);
  big(r, 130, 26, CRAB, NEON.magenta, 3);
  for (const wall of k.walls) corners(wall);

  const c = k.ceiling;
  c.rect(0, 0, c.width, c.height, 0x120c24);
  // Neon tubes in a maze pattern.
  for (let i = 0; i < 7; i++) {
    const hue = HUES[i % HUES.length]!;
    c.box(14 + i * 11, 10 + i * 11, c.width - 28 - i * 22, Math.max(2, c.height - 20 - i * 22), hue, i % 2 ? 1.5 : 0.5);
  }
  scuff(f, rng, 60, 0.15);
}

/** A sprite in neon, each pixel `scale` texels wide. */
function big(p: Picture, x: number, y: number, rows: readonly string[], color: number, scale: number): void {
  p.tone(x - 2, y - 2, rows[0]!.length * scale + 4, rows.length * scale + 4, color, 0.14);
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] === '#') p.rect(x + i * scale, y + (rows.length - 1 - j) * scale, scale, scale, lighter(color, 0.15), 1.1);
  });
}

interface Art {
  marquee: Picture;
  side: Picture;
  panel: Picture;
  door: Picture;
  bezel: Picture;
  body: number;
}

function cabinetArt({ name, hue }: Game, rng: Rng): Art {
  const body = mixHex(hue, 0x1d1433, 0.6);
  const marquee = new Picture(26, 9);
  for (let y = 0; y < 9; y++) marquee.rect(0, y, 26, 1, mixHex(hue, 0xffffff, y / 16), 0.8);
  marquee.box(0, 0, 26, 9, darker(hue, 0.5), 0.3);
  marquee.text(Math.round(13 - (name.length * 4 - 1) / 2), 2, name, 0x1a0f2c, 0);

  // Stripes sweeping up the side, with the mascot on them.
  const side = new Picture(22, 42);
  for (let y = 0; y < 42; y++) {
    for (let x = 0; x < 22; x++) {
      const d = y - x * 0.8 - Math.sin(x * 0.2) * 3;
      const c = d > 18 ? darker(body, 0.35) : d > 13 ? hue : d > 9 ? lighter(hue, 0.5) : d > 5 ? darker(hue, 0.35) : body;
      side.px(x, y, c, d > 9 && d <= 18 ? 0.12 : 0);
    }
  }
  side.box(0, 0, 22, 42, darker(body, 0.4));
  side.sprite(6, 5, rng.chance(0.5) ? CRAB : SQUID, solid(lighter(hue, 0.6), 0.2));

  const panel = new Picture(24, 9);
  bevel(panel, 0, 0, 24, 9, lighter(body, 0.12), 0.1);
  panel.rect(5, 2, 3, 2, INK);
  panel.rect(6, 3, 1, 4, 0xd8dcea);
  panel.disc(6, 7, 1.2, 0xe8483e, 0.5);
  [[14, 3, 0xf8df5b], [17, 4, 0x42e8e0], [20, 3, 0xf04fa8], [15, 6, 0x65d68a], [18, 7, 0xff955c]].forEach(([x, y, c]) => panel.rect(x!, y!, 2, 1, c!, 0.9));

  const door = new Picture(12, 12);
  bevel(door, 0, 0, 12, 12, darker(body, 0.1));
  bevel(door, 3, 2, 6, 7, 0x2a2440);
  door.px(4, 7, 0xff955c, 1.5);
  door.px(7, 7, 0xff955c, 1.5);
  door.rect(4, 3, 4, 2, INK);

  const bezel = new Picture(12, 8);
  bezel.rect(0, 0, 12, 8, INK);
  bezel.rect(0, 0, 12, 1, darker(hue, 0.3), 0.3);
  return { marquee, side, panel, door, bezel, body };
}

/** An upright cabinet, its back at z − 0.42. */
function cabinet(k: RoomKit, game: Game, art: Art, x: number, z: number, turn: number, seed: number): void {
  k.place(x, z, turn, () => {
    k.prism(
      0.8,
      [[0.36, 0], [0.36, 0.74], [0.44, 0.84], [0.14, 0.98], [0.02, 1.46], [0.22, 1.5], [0.2, 1.78], [-0.42, 1.78], [-0.42, 0]],
      [art.door, darker(art.body, 0.4), art.panel, art.bezel, [lighter(game.hue, 0.5), 0.6], art.marquee, darker(art.body, 0.3), darker(art.body, 0.5), null],
      art.side,
    );
    // The screen leans back with the bezel.
    k.screen(game.kind, 0.62, 0.42, 0, 1.22, 0.085, { tint: game.hue, seed, tilt: 0.245, texels: 30 });
    k.box(0.03, 0.14, 0.03, -0.2, 0.92, 0.3, 0xd8dcea);
    k.box(0.07, 0.06, 0.07, -0.2, 1.04, 0.3, [0xe8483e, 0.3]);
  });
}

/** People who should have gone home an hour ago. */
function players(k: RoomKit, rng: Rng): void {
  const at: readonly (readonly [look: number, x: number, z: number, yaw: number])[] = [
    [4, -2.3, 0.35, 0],
    [2, 0.55, 0.35, 0],
    [5, -1.6, -4.05, 0],
    [1, 1.25, -4.05, 0],
    [7, -0.4, -2.4, Math.PI],
  ];
  at.forEach(([look, x, z, yaw], i) => {
    const who = k.person({ ...LOOKS[look]!, backpack: false, pose: 'stand' }, x, z, yaw);
    const pace = rng.range(3, 6);
    k.every(t => {
      // Hammering the buttons, with a breather between rounds.
      const resting = Math.sin(t * 0.35 + i * 2.1) > 0.82;
      who.frame = resting ? Math.floor(t * 1.2) % 2 : Math.floor(t * pace) % 3 === 0 ? 1 : 2;
    });
  });
}

function crane(k: RoomKit, rng: Rng, x: number, z: number): void {
  k.place(x, z, Math.PI / 2, () => {
    const pink = 0xd05aa8;
    k.box(1, 0.8, 1, 0, 0, 0, { front: paint(1, 0.8, (p, w, h) => {
      bevel(p, 0, 0, w, h, 0x8a2f74);
      p.rect(2, 2, 5, 5, INK);
      p.rect(0, h - 2, w, 1, 0xff8ad0, 1.2);
      p.rect(10, 8, 2, 2, NEON.cyan, 1.2);
      p.rect(13, 8, 1, 2, NEON.yellow, 1.2);
    }), all: 0x6a2258 });
    // Plushies heaped inside, lit from above.
    for (let i = 0; i < 26; i++) {
      const c = rng.pick([0xfff0b0, 0x8ad8f0, 0xff9ac8, 0xb8f0b8, 0xd0b0ff, 0xffffff]);
      const s = rng.range(0.13, 0.19);
      const px = rng.range(-0.36, 0.36);
      const pz = rng.range(-0.36, 0.36);
      const py = 0.8 + rng.range(0, 0.22) * (1 - Math.hypot(px, pz));
      k.box(s, s, s, px, py, pz, { all: [c, 0.15], front: plush(c) }, false);
      k.box(0.04, 0.05, 0.04, px - s / 3, py + s, pz, [c, 0.15], false);
      k.box(0.04, 0.05, 0.04, px + s / 3, py + s, pz, [c, 0.15], false);
    }
    // The glass box's frame, the claw, and the lit top.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.05, 1, 0.05, sx * 0.47, 0.8, sz * 0.47, pink, false);
    k.box(1, 1, 0.02, 0, 0.8, -0.48, [0xffc4ea, 0.35], false);
    k.box(0.03, 0.42, 0.03, 0.1, 1.38, 0.05, 0xd8dcea, false);
    k.box(0.16, 0.05, 0.16, 0.1, 1.34, 0.05, 0x8a8ea6, false);
    for (const s of [-1, 1]) k.box(0.02, 0.12, 0.02, 0.1 + s * 0.07, 1.24, 0.05, 0xd8dcea, false);
    k.box(1.04, 0.3, 1.04, 0, 1.8, 0, { front: paint(1.04, 0.3, (p, w, h) => {
      p.rect(0, 0, w, h, NEON.magenta, 0.7);
      for (let i = 1; i < w; i += 2) p.px(i, h - 1, 0xfff0b0, TICKER), p.px(i, 0, 0xfff0b0, TICKER);
    }), all: [0xb03a84, 0.2], top: 0x8a2f74 }, false);
  });
}

function plush(c: number): Picture {
  const p = new Picture(5, 5);
  p.rect(0, 0, 5, 5, c, 0.15);
  p.px(1, 3, INK);
  p.px(3, 3, INK);
  p.px(2, 2, 0xff6a8a, 0.2);
  p.rect(0, 0, 5, 1, darker(c, 0.25), 0.1);
  return p;
}

/** Two sit-down racers against the left wall. */
function racers(k: RoomKit): void {
  [0.6, 2.3].forEach((z, i) => {
    k.place(-6.6, z, Math.PI / 2, () => {
      const hue = i ? NEON.cyan : NEON.red;
      const body = mixHex(hue, 0x1d1433, 0.45);
      k.prism(1.05, [[-0.35, 0], [-0.35, 0.8], [-0.2, 0.86], [-0.42, 0.98], [-0.55, 1.62], [-0.3, 1.68], [-0.32, 1.95], [-1, 1.95], [-1, 0]], [body, darker(body, 0.3), 0x2a2440, INK, [hue, 0.5], [lighter(hue, 0.3), 1], body, darker(body, 0.4), null], body);
      k.screen('race', 0.86, 0.58, 0, 1.3, -0.46, { tint: hue, seed: i * 3 + 1, tilt: 0.2, texels: 30 });
      // Wheel and bucket seat.
      k.box(0.3, 0.24, 0.04, 0, 0.86, -0.18, INK, false);
      k.box(0.2, 0.14, 0.05, 0, 0.91, -0.175, 0x8a8ea6, false);
      k.box(0.8, 0.16, 1.5, 0, 0, 0.35, darker(body, 0.35));
      k.box(0.6, 0.22, 0.6, 0, 0.16, 0.55, hue, false);
      k.box(0.6, 0.75, 0.16, 0, 0.3, 0.92, { all: hue, back: paint(0.6, 0.75, (p, w, h) => (bevel(p, 0, 0, w, h, hue), p.text(3, 4, `${i + 1}`, 0xffffff, 0.3))) }, false);
      if (i === 1) return;
      const who = k.person({ ...LOOKS[6]!, mask: false, pose: 'sit' }, 0, 0.5, 0, { lift: -0.12, solid: false });
      k.every(t => (who.frame = Math.floor(t * 3) % 2));
    });
  });
}

/** Arrows on the floor, a screen full of falling notes, and somebody who is very good at it. */
function danceMachine(k: RoomKit, h: InteriorHooks): void {
  k.place(6, 1.6, -Math.PI / 2, () => {
    const pad = paint(1.9, 1.5, (p, w, hh) => {
      p.rect(0, 0, w, hh, 0x2a2440);
      const arrows: readonly (readonly [x: number, y: number, dx: number, dy: number, c: number])[] = [[11, 1, 0, -1, NEON.cyan], [11, 15, 0, 1, NEON.cyan], [3, 8, -1, 0, NEON.magenta], [19, 8, 1, 0, NEON.magenta]];
      for (const [x, y, dx, dy, c] of arrows) {
        p.rect(x, y, 8, 7, darker(c, 0.6), 0.4);
        for (let i = 0; i < 3; i++) {
          const ax = x + 3 + dx * (2 - i);
          const ay = y + 3 + dy * (2 - i);
          if (dx) p.rect(ax, ay - i, 1, i * 2 + 1, lighter(c, 0.3), 1.2);
          else p.rect(ax - i, ay, i * 2 + 2, 1, lighter(c, 0.3), 1.2);
        }
      }
      p.box(0, 0, w, hh, 0xd8dcea);
    });
    k.box(1.9, 0.2, 1.5, 0, 0, 0, { top: pad, all: paint(1.9, 0.2, (p, w, hh) => (p.rect(0, 0, w, hh, 0x2a2440), p.rect(0, 1, w, 1, NEON.magenta, 1.4))) }, false);
    for (const s of [-1, 1]) k.box(0.06, 0.95, 0.06, s * 0.5, 0.2, 0.66, 0xd8dcea, false);
    k.box(1.06, 0.06, 0.06, 0, 1.12, 0.66, 0xd8dcea, false);
    // Console between two columns of speakers.
    const speaker = paint(0.55, 2.1, (p, w, hh) => {
      p.rect(0, 0, w, hh, 0x2a1c4a);
      for (const y of [6, 15]) p.disc(4, y, 3.6, INK), p.disc(4, y, 2.4, 0x55407a), p.disc(4, y, 1, NEON.yellow, 0.9);
      for (let y = 22; y < hh - 2; y += 3) p.rect(1, y, w - 2, 2, y % 2 ? NEON.cyan : NEON.magenta, 0.9);
    });
    for (const s of [-1, 1]) k.box(0.55, 2.1, 0.6, s * 0.95, 0, -1.2, { front: speaker, all: 0x2a1c4a });
    k.box(1.36, 2.3, 0.55, 0, 0, -1.22, { front: paint(1.36, 2.3, (p, w, hh) => {
      p.rect(0, 0, w, hh, 0x3a2862);
      p.rect(0, hh - 7, w, 7, NEON.yellow, 0.8);
      p.text(3, hh - 6, 'STEP!', 0xb8428c, 0.1);
    }), all: 0x3a2862 });
    k.screen('rhythm', 1.14, 0.84, 0, 1.3, -0.93, { seed: 4, texels: 24 });
    const star = k.person({ ...LOOKS[3]!, pose: 'dance' }, 0, 0.05, 0, { lift: 0.2 });
    k.every(t => {
      const step = Math.floor(t * 2.4);
      star.frame = step % 4;
      star.lift = 0.2 + Math.abs(Math.sin(t * 2.4 * Math.PI)) * 0.06;
    });
    k.interact(-1.3, 0.6, 'CHEER', () => {
      h.sfx('blip');
      h.toast('FULL COMBO. THE CROWD (YOU) GOES WILD.');
    }, 1.4);
  });
}

/** The prize counter in the back corner. */
function prizes(k: RoomKit, rng: Rng, h: InteriorHooks): void {
  k.place(6, -3.2, -Math.PI / 2, () => {
    const L = 3.4;
    k.box(L, 0.95, 0.65, 0, 0, 0, { front: paint(L, 0.95, (p, w, hh) => {
      p.rect(0, 0, w, hh, 0x5a3a8a);
      p.rect(2, 3, w - 4, hh - 5, 0xffd0f0, 0.45);
      for (let x = 4; x < w - 6; x += 6) {
        const c = rng.pick(HUES);
        p.rect(x, 3, 4, rng.int(3, 7), c, 0.4);
        p.px(x + 1, 5, 0xffffff, 0.5);
      }
      p.box(0, 0, w, hh, 0x8a5ab8);
    }), top: 0xc8a0f0, all: 0x5a3a8a });
    // Bowl of tickets, a bell, a stack of change.
    k.tube(0.12, 0.18, 0.1, -1, 0.95, 0.05, 0xd8dcea, [NEON.yellow, 0.4], 8);
    k.tube(0.07, 0.03, 0.06, 0.9, 0.95, 0.15, YELLOW_BELL, YELLOW_BELL, 8);
    const staff = k.person(STAFF, 0.3, -0.75, Math.PI);
    k.every(t => (staff.frame = Math.sin(t * 0.5) > 0.3 ? 2 + (Math.floor(t * 1.8) % 2) : Math.floor(t * 1.2) % 2));
    k.block(-L / 2, L / 2, -2, 0.3);
    k.interact(0, 0.95, 'TRADE YOUR TICKETS', () => {
      h.sfx('buy');
      h.toast(`YOU GET: ${['ONE (1) ERASER', 'A COMB THAT GLOWS', 'HALF A PLUSH CRAB', 'ANOTHER TICKET'][Math.floor(Math.random() * 4)]}`);
    }, 1.3);
  });
  // Shelves of things worth 5000 tickets each.
  k.hang(RIGHT, () => {
    for (const [y, size] of [[1.15, 0.34], [1.75, 0.28], [2.3, 0.36]] as const) {
      k.box(3.4, 0.05, 0.45, -3.2, y, 0.22, [0xf8a0e0, 0.3]);
      for (let x = -4.7; x < -1.7; x += size + 0.1) {
        const c = rng.pick([0xfff0b0, 0x8ad8f0, 0xff9ac8, 0xb8f0b8, 0xd0b0ff, 0xffa878]);
        k.box(size * 0.8, size * 0.75, 0.24, x, y + 0.05, 0.22, { front: plush(c), all: c });
        k.box(0.07, 0.09, 0.07, x - size * 0.26, y + 0.05 + size * 0.75, 0.22, c);
        k.box(0.07, 0.09, 0.07, x + size * 0.26, y + 0.05 + size * 0.75, 0.22, c);
      }
    }
  });
}

const YELLOW_BELL = 0xf8c53a;
