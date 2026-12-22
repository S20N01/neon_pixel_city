/**
 * The neon gates over the four streets that lead away from the plaza. Each
 * has a name, a colour and a thing on top, so you can tell from afar which
 * way you are going.
 */
import * as THREE from 'three';
import { NEON, type NeonKey } from '../config';
import { paint, TX } from '../render/brushes';
import { kana, kanaWidth } from '../render/kana';
import { Modeller, type Model } from '../render/Modeller';
import { createPaintedMaterial } from '../render/paintedMaterial';
import { blink, darker, lighter, mixHex, Picture, textWidth, type Swatch } from '../render/picture';
import { INK } from '../render/stamps';
import { GATE_POST, SIDEWALK_HEIGHT, type GateId } from './cityLayout';
import type { Stage } from './stage';

interface Look {
  kana: string;
  name: string;
  color: NeonKey;
  /** Of the kana. Yellow blooms long before the others do. */
  glow?: number;
  /** 20×20, `#` in the gate's colour, `+` lighter, `o` dark. */
  crest: readonly string[];
}

const GATES: Record<GateId, Look> = {
  neon: {
    kana: 'ネオンドリ', name: 'NEON STREET', color: 'magenta',
    crest: [
      '....................', '.........##.........', '.......######.......', '..##.....##.....##..', '..####..####..####..', '..######.##.######..', '..#+++##.##.##+++#..', '..#++++#.##.#++++#..', '..##+++######+++##..', '...#++++####++++#...',
      '....##############..', '.....####.##.####...', '....##+++.##.+++##..', '....#+++#.##.#+++#..', '....#++#..##..#++#..', '....###...##...###..', '..........##........', '....................', '....................', '....................',
    ],
  },
  cat: {
    kana: 'ネコドリ', name: 'CAT STREET', color: 'cyan',
    crest: [
      '....................', '..##............##..', '..###..........###..', '..####........####..', '..#++##......##++#..', '..#+++########+++#..', '..#++##########++#..', '..################..', '.##################.', '.###++######++#####.',
      '.##+oo+####+oo+####.', '.##+oo+####+oo+####.', '.###++######++#####.', '.########++########.', '.#########+########.', '..####+##++##+####..', '...####++##++####...', '....############....', '......########......', '....................',
    ],
  },
  rain: {
    kana: 'アメドリ', name: 'RAIN STREET', color: 'blue',
    crest: [
      '.........##.........', '.........##.........', '......########......', '....####++++####....', '...###++++++++###...', '..###++++++++++###..', '.###++++++++++++###.', '.##++++++++++++++##.', '####################', '#..###..####..###..#',
      '.........##.........', '.........##.........', '....+....##.....+...', '....+....##.....+...', '..+......##..+......', '..+......##..+......', '.........##....+....', '.....##..##....+....', '.....##.###.........', '......####..........',
    ],
  },
  star: {
    kana: 'ホシドリ', name: 'STAR STREET', color: 'yellow', glow: 1.18,
    crest: [
      '.........##.........', '.........##.........', '........####........', '........####........', '.......##++##.......', '.......##++##.......', '####################', '.##++++++++++++++##.', '..###++++++++++###..', '....##++++++++##....',
      '.....##++++++##.....', '.....##++++++##.....', '....###++++++###....', '....##++####++##....', '...###+##..##+###...', '...###.......###....', '...##..........##...', '....................', '....................', '....................',
    ],
  },
};

/** Underside of the beam over the road, and its height. */
const BEAM = { y: 5.35, h: 1.75, d: 0.42 } as const;
const POST = 0.42;

/** Faces ±z and spans the road along x; stands on the pavements. */
export function gateModel(id: GateId): Model {
  const { kana: word, name, color: key, glow = 1.35, crest } = GATES[id];
  const color = NEON[key];
  const m = new Modeller();
  const span = GATE_POST * 2 + POST;

  const board = paint(span, BEAM.h, (p, w, h) => {
    p.rect(0, 0, w, h, mixHex(0x120c28, color, 0.1));
    for (let x = 23; x < w; x += 24) p.rect(x, 0, 1, h, 0x0a0718);
    p.box(1, 1, w - 2, h - 2, color, 1.5), p.box(2, 2, w - 4, h - 4, darker(color, 0.55), 0.25);
    const kw = kanaWidth(word, 2);
    const x = Math.round((w - kw) / 2);
    for (const [dx, dy] of [[-1, 0], [2, 0], [0, -1], [0, 2]] as const) kana(p, x + dx, 9 + dy, word, darker(color, 0.4), 0.3, 2);
    kana(p, x, 9, word, lighter(color, 0.5), glow, 2);
    p.text(Math.round((w - textWidth(name)) / 2), 3, name, 0xfff4e0, 1.1);
    // Bulbs run toward the middle from both sides.
    for (let k = 0; k * 5 < x - 14; k++) {
      const bulb = (turn: number): Swatch => [0xffe0a0, blink((3 - ((k + turn) % 4)) as 0)];
      for (const at of [6 + k * 5, w - 8 - k * 5]) p.rect(at, 12, 2, 2, ...bulb(0)), p.rect(at, 17, 2, 2, ...bulb(2));
    }
  });
  const under = paint(span, BEAM.d, (p, w, h) => {
    p.rect(0, 0, w, h, 0x171030);
    for (let x = 6; x < w - 4; x += 10) p.rect(x, 2, 4, h - 4, 0xffe0a8, 1.4);
  });
  m.box(span, BEAM.h, BEAM.d, 0, BEAM.y, 0, { front: board, back: board, all: darker(color, 0.8), bottom: under });
  // A thin tube along the top edge, and shoulders that lead up to the crest.
  m.box(span, 0.07, 0.1, 0, BEAM.y + BEAM.h, 0, [color, 1.6]);
  for (const [w, y] of [[3.6, 0.07], [2.8, 0.32], [2.2, 0.57]] as const) {
    const step = paint(w, 0.25, (p, pw, ph) => (p.rect(0, 0, pw, ph, darker(color, 0.8), 0.1), p.rect(0, ph - 1, pw, 1, color, 1.4), p.rect(0, 0, 1, ph, color, 1.4), p.rect(pw - 1, 0, 1, ph, color, 1.4)));
    m.box(w, 0.25, 0.3, 0, BEAM.y + BEAM.h + y, 0, { front: step, back: step, all: [color, 1.2] });
  }

  const disc = new Picture(28, 28);
  disc.disc(13.5, 13.5, 13.9, color, 1.6), disc.disc(13.5, 13.5, 12.6, mixHex(0x140e2c, color, 0.16), 0.2);
  disc.sprite(4, 4, crest, { '#': [color, 1.25], '+': [lighter(color, 0.6), 1.4], o: [INK, 0] });
  const top = BEAM.y + BEAM.h + 0.72;
  const size = disc.width / TX;
  // The disc is as thick as the sign: its rim is a ring of short boxes.
  for (const z of [0.1, -0.1]) m.quad(...(z > 0 ? ([[-size / 2, top, z], [size / 2, top, z], [size / 2, top + size, z], [-size / 2, top + size, z]] as const) : ([[size / 2, top, z], [-size / 2, top, z], [-size / 2, top + size, z], [size / 2, top + size, z]] as const)), disc);
  for (let k = 0; k < 20; k++) {
    const [a, b] = [(k / 20) * Math.PI * 2, ((k + 1) / 20) * Math.PI * 2];
    const at = (t: number, z: number): readonly [number, number, number] => [Math.sin(t) * (size / 2 - 0.02), top + size / 2 + Math.cos(t) * (size / 2 - 0.02), z];
    m.quad(at(a, 0.1), at(b, 0.1), at(b, -0.1), at(a, -0.1), [darker(color, 0.5), 0.4]);
  }

  // Posts with a ribbon of light winding up.
  const post = paint(POST, BEAM.y, (p, w, h) => {
    p.rect(0, 0, w, h, 0x2a2450);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((x + y) % 14 < 3) p.px(x, y, color, 1.35);
    p.rect(0, 0, w, 14, 0x3a3466), p.rect(0, 13, w, 2, lighter(color, 0.3), 1.2), p.rect(0, 0, w, 2, 0x17122c);
    p.rect(1, 4, w - 2, 6, 0x231d44);
  });
  for (const s of [-1, 1]) {
    m.box(POST, BEAM.y, POST, s * GATE_POST, 0, 0, { sides: post, top: null });
    m.box(POST + 0.14, 0.2, POST + 0.14, s * GATE_POST, 0, 0, 0x1c1736);
    // Little lanterns under the beam, next to the posts.
    for (const k of [0.75, 1.35]) {
      m.lathe([[0.08, BEAM.y - 0.56], [0.17, BEAM.y - 0.46], [0.17, BEAM.y - 0.22], [0.08, BEAM.y - 0.12]], s * (GATE_POST - k), 0, [lighter(color, 0.25), 1.2], 0x1c1736, 7);
      m.box(0.03, 0.14, 0.03, s * (GATE_POST - k), BEAM.y - 0.13, 0, INK);
    }
  }
  return m.model();
}

export function buildGates({ layout, scene, uniforms, shine }: Stage): void {
  for (const g of layout.gates) {
    const { geometry, skin } = gateModel(g.id);
    const mesh = new THREE.Mesh(geometry, createPaintedMaterial(uniforms, skin, { cut: 'fixture' }));
    mesh.position.set(g.x, SIDEWALK_HEIGHT, g.z);
    mesh.rotation.y = g.rotY;
    scene.add(mesh);
    shine({ pos: new THREE.Vector3(g.x, 4.2, g.z), color: NEON[GATES[g.id].color], intensity: 22, distance: 15 });
  }
}
