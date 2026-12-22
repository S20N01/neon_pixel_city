/**
 * Pixel-art character sprites, painted procedurally at boot (no image files).
 *
 * Every character is drawn pixel by pixel from body parts on a 24×40 grid,
 * then two classic pixel-art passes are applied:
 *   1. per-part bevel: light from the top-left, shade toward the bottom-right
 *   2. selective outline: each edge pixel gets a darker shade of its neighbour
 * Glowing pixels (visors, neon trims) are also written to an emissive atlas so
 * they bloom in the 3D scene.
 *
 * Atlas layout: one row per character variant; columns are
 *   [front f0..f3][back f0..f3][side(right) f0..f3]
 * Left-facing is the side frame mirrored in the shader.
 */
import * as THREE from 'three';
import { NEON } from '../config';

export const FRAME_W = 24;
export const FRAME_H = 40;
export const DIRS = 3;
export const FRAMES = 4;
/** Sprite pixels per world metre: a 40 px frame is a 1.74 m tall cell. */
export const SPRITE_PX_PER_M = 23;
/** Umbrella colours; row 0 is the courier's. */
export const UMBRELLA_COLORS = [NEON.cyan, NEON.magenta, NEON.yellow, NEON.purple, NEON.orange, NEON.green, NEON.blue, NEON.red];

type Hair = 'short' | 'long' | 'bun' | 'spiky' | 'hood' | 'cap';

/**
 * What the four frames show. `walk` is a stride. The others are for people
 * indoors: in `stand` and `sit`, frames 0 and 1 breathe and 2 and 3 have the
 * hands busy (a till, a keyboard, a bowl of noodles); `dance` is one bar.
 */
export type Pose = 'walk' | 'stand' | 'sit' | 'dance';

export interface Look {
  skin: number;
  hair: number;
  style: Hair;
  top: number;
  longCoat: boolean;
  pants: number;
  shoes: number;
  /** Neon trim colour (emissive). */
  trim: number;
  visor: boolean;
  backpack: boolean;
  mask: boolean;
  pose?: Pose;
  /** A cat instead of a person, in the colours of `top` (fur), `hair` (stripes) and `shoes` (paws and bib). */
  cat?: 'walk' | 'sit' | 'sleep';
  /** Cat ears on the hood, a white yoke, and a box with a face on the back: the outfit of src/courier. */
  courier?: true;
  apron?: number;
  headband?: number;
  headphones?: number;
}

/** Variant 0 is the player courier; the rest are townsfolk. */
export const LOOKS: Look[] = [
  { skin: 0xffb890, hair: 0x35235c, style: 'hood', top: 0x944fe0, longCoat: false, pants: 0x2f3468, shoes: 0xf6f2ff, trim: 0xff5fae, visor: false, backpack: false, mask: false, courier: true },
  { skin: 0xe9a57e, hair: 0xf04fa8, style: 'bun', top: 0x2f5a6a, longCoat: true, pants: 0x23263f, shoes: 0x3a2a2a, trim: 0x42e8e0, visor: false, backpack: false, mask: false },
  { skin: 0x9a6648, hair: 0x15121c, style: 'short', top: 0xb8483e, longCoat: false, pants: 0x2a2d52, shoes: 0x15121c, trim: 0xf8df5b, visor: false, backpack: true, mask: true },
  { skin: 0xf3c7a1, hair: 0xd8d2e8, style: 'long', top: 0x3b2c4a, longCoat: true, pants: 0x15182c, shoes: 0x9b5de5, trim: 0x9b5de5, visor: false, backpack: false, mask: false },
  { skin: 0xc98b66, hair: 0x42e8e0, style: 'spiky', top: 0x23264a, longCoat: false, pants: 0x4a2a3a, shoes: 0xe8e6f0, trim: 0x65d68a, visor: true, backpack: false, mask: false },
  { skin: 0x7a4a34, hair: 0x2a1d1a, style: 'cap', top: 0xe08a3c, longCoat: false, pants: 0x2f3f5a, shoes: 0x2a2d52, trim: 0xff955c, visor: false, backpack: true, mask: false },
  { skin: 0xf0b48a, hair: 0x7a3f55, style: 'long', top: 0x55406a, longCoat: true, pants: 0x1d1a2a, shoes: 0x7a3f55, trim: 0xf04fa8, visor: false, backpack: false, mask: true },
  { skin: 0xe2a47c, hair: 0xf8df5b, style: 'short', top: 0x4a4f8a, longCoat: false, pants: 0x50506a, shoes: 0xb8483e, trim: 0x3979d8, visor: false, backpack: false, mask: false },
];

const OUTLINE_DARK = 0.38;

interface Cell {
  color: number;
  part: number;
  glow: boolean;
}

/** One 24×40 frame being painted. */
class Frame {
  readonly cells: (Cell | null)[] = new Array(FRAME_W * FRAME_H).fill(null);

  px(x: number, y: number, color: number, part: number, glow = false): void {
    if (x < 1 || y < 1 || x >= FRAME_W - 1 || y >= FRAME_H - 1) return; // keep 1px for the outline
    this.cells[y * FRAME_W + x] = { color, part, glow };
  }

  rect(x: number, y: number, w: number, h: number, color: number, part: number, glow = false): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, color, part, glow);
  }

  clear(x: number, y: number): void {
    if (x >= 0 && y >= 0 && x < FRAME_W && y < FRAME_H) this.cells[y * FRAME_W + x] = null;
  }

  at(x: number, y: number): Cell | null {
    if (x < 0 || y < 0 || x >= FRAME_W || y >= FRAME_H) return null;
    return this.cells[y * FRAME_W + x] ?? null;
  }
}

const P = { leg: 1, legBack: 2, shoe: 3, torso: 4, arm: 5, armBack: 6, hand: 7, head: 8, hair: 9, face: 10, pack: 11, trim: 12 } as const;

/**
 * Hue-shifted shading in sRGB, the pixel-artist way: highlights drift toward
 * warm light, shadows toward neon-night violet instead of plain black.
 */
function shade(hex: number, k: number): number {
  let r = (hex >> 16) & 255;
  let g = (hex >> 8) & 255;
  let b = hex & 255;
  if (k > 0) {
    r += (255 - r) * k;
    g += (240 - g) * k;
    b += (226 - b) * k;
  } else {
    const d = 1 + k;
    r = r * d + 46 * -k * d;
    g = g * d + 18 * -k * d;
    b = b * d + 92 * -k * d;
  }
  const c = (v: number): number => Math.max(0, Math.min(255, Math.round(v)));
  return (c(r) << 16) | (c(g) << 8) | c(b);
}

/** Arms of everyone who isn't walking. `top` is the row of the crown, `hip` where the legs start. */
function poseArms(f: Frame, look: Look, pose: Pose, dir: number, frame: number, top: number): void {
  const sleeve = shade(look.top, -0.1);
  const y = top + 12;
  const busy = frame >= 2;
  if (pose === 'dance') {
    // One arm up, swap, with both hands at the shoulders in between.
    if (dir === 2) {
      const up = frame % 2 === 0;
      f.rect(frame === 2 ? 9 : 12, up ? top + 4 : y, 3, up ? 9 : 5, sleeve, P.arm);
      f.rect(frame === 2 ? 9 : up ? 12 : 15, up ? top + 2 : y + 3, 3, 2, look.skin, P.hand);
      return;
    }
    for (const side of [-1, 1]) {
      const x = side < 0 ? 4 : 18;
      const up = (frame === 0 && side < 0) || (frame === 2 && side > 0);
      if (up) {
        f.rect(x, top + 4, 2, 10, sleeve, P.arm);
        f.rect(x, top + 2, 2, 2, look.skin, P.hand);
      } else {
        f.rect(x, y, 2, 6, sleeve, P.arm);
        f.rect(side < 0 ? x - 1 : x + 1, y + 1, 2, 4, sleeve, P.arm);
        f.rect(side < 0 ? x - 1 : x + 1, y - 1, 2, 2, look.skin, P.hand);
      }
    }
    return;
  }
  if (!busy && pose === 'stand') {
    // Hanging down, like the passing frames of a walk.
    if (dir === 2) {
      f.rect(11, y, 3, 10, sleeve, P.arm);
      f.rect(11, y + 10, 3, 2, look.skin, P.hand);
      return;
    }
    for (const x of [4, 18]) {
      f.rect(x, y, 2, 10, sleeve, P.arm);
      f.rect(x, y + 10, 2, 2, look.skin, P.hand);
    }
    return;
  }
  // Hands in front: on the table, or (frame 3, and 2 when sitting) one of them raised.
  const raised = busy && (pose === 'sit' || frame === 3);
  if (dir === 2) {
    f.rect(11, y, 3, 6, sleeve, P.arm);
    f.rect(13, raised ? y : y + 4, 4, 2, sleeve, P.arm);
    f.rect(17, raised ? y - 2 : y + 4, 2, 2, look.skin, P.hand);
  } else if (dir === 0) {
    for (const x of [4, 18]) f.rect(x, y, 2, 7, sleeve, P.arm);
    f.rect(6, y + 6, 4, 2, sleeve, P.arm);
    f.rect(10, y + 6, 1, 2, look.skin, P.hand);
    f.rect(14, raised ? y + 1 : y + 6, 4, 2, sleeve, P.arm);
    f.rect(13, raised ? y - 1 : y + 6, 2, 2, look.skin, P.hand);
  } else {
    f.rect(4, y, 2, 7, sleeve, P.arm);
    f.rect(18, raised ? y - 1 : y, 2, raised ? 6 : 7, sleeve, P.arm);
  }
}

/** The courier's box, seen from behind or from the side. The face on it is lit. */
function paintBox(f: Frame, dir: number, top: number): void {
  const [yellow, lid, screen] = [0xffb31f, 0xff9a2e, 0x1c1732];
  if (dir === 1) {
    f.rect(5, top + 11, 14, 12, yellow, P.pack), f.rect(5, top + 10, 14, 2, lid, P.trim);
    f.rect(6, top + 13, 12, 9, screen, P.face);
    for (const x of [8, 14]) f.rect(x, top + 14, 2, 3, NEON.cyan, P.face, true);
    f.rect(10, top + 20, 4, 1, NEON.cyan, P.face, true), f.px(9, top + 19, NEON.cyan, P.face, true), f.px(14, top + 19, NEON.cyan, P.face, true);
  } else if (dir === 2) {
    f.rect(2, top + 11, 7, 12, yellow, P.pack), f.rect(2, top + 10, 7, 2, lid, P.trim);
    f.rect(1, top + 13, 1, 9, screen, P.face);
    f.rect(5, top + 14, 1, 3, screen, P.pack), f.rect(4, top + 16, 1, 3, screen, P.pack);
  }
}

/** Legs of someone on a chair, hips at row `hip`. From behind, the seat hides them. */
function sitLegs(f: Frame, look: Look, dir: number, hip: number): void {
  if (dir === 1) {
    f.rect(6, hip - 1, 12, 3, look.pants, P.leg);
  } else if (dir === 0) {
    for (const x of [6, 13]) {
      f.rect(x, hip - 1, 5, 3, shade(look.pants, 0.1), P.leg);
      f.rect(x + 1, hip + 2, 3, 6, look.pants, P.legBack);
      f.rect(x, hip + 8, 4, 2, look.shoes, P.shoe);
    }
  } else {
    f.rect(9, hip - 2, 10, 3, look.pants, P.leg);
    f.rect(16, hip + 1, 3, 7, look.pants, P.leg);
    f.rect(16, hip + 8, 4, 2, look.shoes, P.shoe);
  }
}

/** The cat, as rows of pixels: o fur, s stripe, w white, p pink, k closed eye, e open eye (it glows). */
const CAT = {
  face: ['oo.....oo', 'opo...opo', 'ooososooo', 'ooososooo', 'oeoooooeo', 'oeowpwoeo', '.owwwwwo.'],
  asleep: ['oo.....oo', 'opo...opo', 'ooososooo', 'ooososooo', 'okkoookko', 'ooowpwooo', '.owwwwwo.'],
  nape: ['oo.....oo', 'ooo...ooo', 'ooososooo', 'ooososooo', 'ooooooooo', 'ooosssooo', '.ooooooo.'],
  profile: ['.o...o...', '.oo.opo..', '.oosooso.', 'oosoosoo.', 'oooooeoo.', 'oooooeowp', 'ooooowwww', '.oooowww.'],
  chest: ['..ooooo..', '.oowwwoo.', '.oowwwoo.', 'ooowwwooo', 'ooowwwooo', 'oooowoooo', 'oowwowwoo', 'owwwowwwo'],
  spine: ['..ooooo..', '.oosssoo.', '.ooooooo.', 'ooosssooo', 'ooooooooo', 'oosssssoo', 'ooooooooo', 'ooooooooo'],
  haunch: ['....oooo..', '...ooooww.', '..oosoooww', '.oosoosoww', '.oosoosooo', 'oosoosoooo', 'oosooooooo', 'ooooooo.oo', 'oowwwoo.ww'],
  flank: ['.oosoosoosoo.', 'oosoosoosoooo', 'ooooooooooooo', 'ooooooooooooo', '.oowwwwwwwoo.'],
  curl: ['....ooooooo....', '..oosoosoosoo..', '.oosoosoosooso.', 'ooosoosoosoosoo'],
  wrap: ['wsoossoossoo', 'wsoossoossoo'],
} as const;

/** A cat, some 70 cm from nose to tail, at the bottom of the frame. */
function paintCat(f: Frame, look: Look, dir: number, frame: number): void {
  const fur = look.top;
  const stripe = look.hair;
  const white = look.shoes;
  const palette: Record<string, number> = { o: fur, s: stripe, w: white, p: 0xff8aa0, k: shade(stripe, -0.5), e: 0xb8ff70 };
  const draw = (x: number, y: number, rows: readonly string[], part: number): void => {
    rows.forEach((row, j) => [...row].forEach((ch, i) => palette[ch] !== undefined && f.px(x + i, y + j, palette[ch], part, ch === 'e')));
  };
  if (look.cat === 'sleep') {
    // Curled up with the tail around the paws; the back rises and falls.
    f.rect(6, 35, 15, 4, fur, P.torso);
    draw(6, frame % 4 < 2 ? 31 : 32, CAT.curl, P.torso);
    draw(9, 37, CAT.wrap, P.armBack);
    draw(2, 32, CAT.asleep, P.head);
    return;
  }
  if (look.cat === 'sit') {
    // Only the tip of the tail has anything to do.
    const swish = [0, 1, 2, 1][frame]!;
    const side = dir === 2 ? 2 : 19;
    f.rect(dir === 2 ? 3 : 16, 37, 5, 2, fur, P.armBack);
    f.rect(side, 35 - swish, 2, 3 + swish, stripe, P.armBack);
    if (dir === 2) draw(6, 30, CAT.haunch, P.torso), draw(10, 23, CAT.profile, P.head);
    else draw(8, 31, dir === 1 ? CAT.spine : CAT.chest, P.torso), draw(8, 24, dir === 1 ? CAT.nape : CAT.face, P.head);
    return;
  }
  const step = [2, 0, -2, 0][frame]!;
  const sway = frame % 2;
  if (dir === 2) {
    // Far legs first, then the body, then the near ones: a trot.
    for (const [x, s, near] of [[8, -step, false], [15, step, false], [6, step, true], [13, -step, true]] as const) {
      const coat = near ? fur : shade(fur, -0.3);
      f.rect(x + s / 2, 34, 2, 3, coat, near ? P.leg : P.legBack);
      f.rect(x + s, 37, 2, 1, coat, near ? P.leg : P.legBack);
      f.rect(x + s, 38, 2, 1, near ? white : shade(white, -0.3), P.shoe);
    }
    f.rect(2 + sway, 23, 2, 3, stripe, P.armBack);
    f.rect(2, 26, 2, 3, fur, P.armBack);
    f.rect(3, 29, 3, 2, fur, P.armBack);
    draw(5, 30, CAT.flank, P.torso);
    draw(13, 23 + sway, CAT.profile, P.head);
    return;
  }
  for (const [x, s] of [[9, step], [14, -step]] as const) {
    f.rect(x, 35, 2, s < 0 ? 2 : 3, fur, P.leg);
    f.rect(x, s < 0 ? 37 : 38, 2, 1, white, P.shoe);
  }
  if (dir === 1) {
    draw(8, 22 + sway, CAT.nape, P.head);
    draw(8, 28, CAT.spine, P.torso);
    f.rect(11 + sway, 25, 2, 3, stripe, P.arm);
    f.rect(11, 28, 2, 4, fur, P.arm);
  } else {
    f.rect(11 - sway, 20, 2, 3, stripe, P.armBack);
    f.rect(11, 23, 2, 4, fur, P.armBack);
    draw(8, 29, CAT.chest.slice(0, 6), P.torso);
    draw(8, 24 + sway, CAT.face, P.head);
  }
}

/** Paints one frame of a look facing `dir` (0 front, 1 back, 2 right) at walk `frame`. */
function paint(look: Look, dir: number, frame: number): Frame {
  const f = new Frame();
  if (look.cat) {
    paintCat(f, look, dir, frame);
    return f;
  }
  const pose = look.pose ?? 'walk';
  const moving = frame % 2 === 0; // frames 0 and 2 are the stride poses
  const bob = moving ? 0 : pose === 'dance' ? 1 : -1; // passing poses lift the body one pixel, dancers dip
  const swing = pose === 'stand' || pose === 'sit' ? 0 : frame === 0 ? 1 : frame === 2 ? -1 : 0;
  const top = 3 + 1 + bob; // top of head
  const hip = 28;

  // ── Legs & shoes ────────────────────────────────────
  if (pose === 'sit') sitLegs(f, look, dir, hip);
  else if (dir === 2) {
    // Side view: legs scissor forward and back.
    for (const [sgn, part, col] of [[-swing, P.legBack, shade(look.pants, -0.25)], [swing, P.leg, look.pants]] as const) {
      for (let y = hip; y <= 36; y++) {
        const off = Math.round((sgn * 3 * (y - hip)) / 9);
        f.rect(10 + off, y + bob * 0, 3, 1, col, part);
      }
      const off = Math.round(sgn * 3);
      f.rect(10 + off, 37, 4, 2, part === P.legBack ? shade(look.shoes, -0.25) : look.shoes, P.shoe);
    }
  } else {
    const lift = (side: number): number => (swing === side ? -1 : 0);
    f.rect(8, hip, 3, 9 + lift(1), look.pants, P.leg);
    f.rect(13, hip, 3, 9 + lift(-1), look.pants, P.leg);
    f.rect(7, 37 + lift(1), 4, 2, look.shoes, P.shoe);
    f.rect(13, 37 + lift(-1), 4, 2, look.shoes, P.shoe);
  }

  // ── Torso ───────────────────────────────────────────
  const tx = dir === 2 ? 8 : 6;
  const tw = dir === 2 ? 8 : 12;
  const coatEnd = look.longCoat ? 32 : 28;
  f.rect(tx, top + 11, tw, coatEnd - (top + 11), look.top, P.torso);
  // Sloped shoulders instead of a box.
  f.clear(tx, top + 11);
  f.clear(tx + tw - 1, top + 11);
  if (dir === 0) {
    // Zip/opening and neon trim down the front.
    f.rect(11, top + 12, 2, coatEnd - top - 12, shade(look.top, -0.2), P.torso);
    f.rect(tx, coatEnd - 1, tw, 1, look.trim, P.trim, true);
    if (look.longCoat) f.rect(11, top + 18, 2, coatEnd - top - 18, shade(look.top, -0.35), P.torso);
  } else if (dir === 1) {
    f.rect(tx, coatEnd - 1, tw, 1, look.trim, P.trim, true);
    if (look.backpack) {
      f.rect(8, top + 13, 8, 9, 0x23264a, P.pack);
      f.rect(11, top + 14, 2, 7, look.trim, P.trim, true);
    }
  } else {
    f.rect(tx, coatEnd - 1, tw, 1, look.trim, P.trim, true);
    if (look.backpack) f.rect(tx - 2, top + 13, 3, 9, 0x23264a, P.pack);
  }

  if (look.courier) {
    f.rect(tx, top + 12, tw, 3, 0xf1eaff, P.torso), f.rect(tx, top + 15, tw, 1, look.trim, P.trim);
    if (dir === 2) paintBox(f, dir, top);
  }

  if (look.apron !== undefined) {
    if (dir === 1) f.rect(tx, top + 19, tw, 1, look.apron, P.torso);
    else f.rect(dir === 0 ? 8 : 12, top + 14, dir === 0 ? 8 : 4, coatEnd + 3 - top - 14, look.apron, P.torso);
  }

  // ── Arms ────────────────────────────────────────────
  if (pose !== 'walk') poseArms(f, look, pose, dir, frame, top);
  else if (dir === 2) {
    const ax = 11 + swing;
    for (let y = top + 12; y < top + 22; y++) {
      const off = Math.round((swing * 2 * (y - top - 12)) / 10);
      f.rect(ax + off, y, 3, 1, shade(look.top, -0.1), P.arm);
    }
    f.rect(ax + swing * 2, top + 22, 3, 2, look.skin, P.hand);
  } else {
    const ay = (side: number): number => (swing === side ? 1 : swing === -side ? -1 : 0);
    f.rect(4, top + 12 + ay(1), 2, 10, shade(look.top, -0.1), P.arm);
    f.rect(18, top + 12 + ay(-1), 2, 10, shade(look.top, -0.1), P.arm);
    f.rect(4, top + 22 + ay(1), 2, 2, look.skin, P.hand);
    f.rect(18, top + 22 + ay(-1), 2, 2, look.skin, P.hand);
  }

  if (look.courier && dir === 1) paintBox(f, dir, top);

  // ── Head ────────────────────────────────────────────
  const hx = dir === 2 ? 8 : 7;
  const hw = dir === 2 ? 10 : 10;
  f.rect(hx, top + 1, hw, 9, look.skin, P.head);
  // Rounded jaw.
  f.clear(hx, top + 9);
  f.clear(hx + hw - 1, top + 9);
  f.rect(10, top + 10, 4, 1, shade(look.skin, -0.2), P.head); // neck shadow
  if (dir !== 1) {
    const ex = dir === 2 ? [15] : [9, 14];
    for (const x of ex) f.rect(x, top + 5, 1, 2, 0x1a1428, P.face);
    if (dir === 0) f.px(9, top + 8, shade(look.skin, -0.15), P.face), f.px(14, top + 8, shade(look.skin, -0.15), P.face);
    if (look.mask) f.rect(dir === 2 ? 13 : 8, top + 7, dir === 2 ? 5 : 8, 3, 0x23264a, P.face);
    if (look.visor) f.rect(dir === 2 ? 12 : 8, top + 5, dir === 2 ? 6 : 8, 2, 0x42e8e0, P.face, true);
  }

  // ── Hair / headwear ─────────────────────────────────
  const hair = look.courier ? 0xac78ff : look.style === 'hood' ? look.top : look.hair;
  const hp = P.hair;
  switch (look.style) {
    case 'hood':
      f.rect(hx - 1, top, hw + 2, 3, hair, hp);
      f.rect(hx - 1, top + 3, 2, 8, hair, hp);
      f.rect(hx + hw - 1, top + 3, 2, 8, hair, hp);
      if (dir === 1) f.rect(hx - 1, top, hw + 2, 11, hair, hp);
      if (dir === 2) f.rect(hx - 1, top, 5, 11, hair, hp);
      if (look.courier) {
        // Ears, pink inside, and a strand of hair in the face.
        for (const [x, tip] of dir === 2 ? [[hx + 2, 1]] as const : [[hx - 1, 0], [hx + hw - 2, 2]] as const) {
          f.rect(x, top - 1, 3, 2, hair, hp), f.px(x + tip, top - 2, hair, hp);
          if (dir === 0) f.px(x + 1, top, look.trim, P.trim);
        }
        if (dir === 0) f.rect(hx + 1, top + 3, hw - 2, 1, look.hair, P.face), f.rect(hx + 5, top + 3, 2, 2, look.trim, P.face);
      } else f.rect(hx, top + 1, hw, 1, look.trim, P.trim, true);
      break;
    case 'cap':
      f.rect(hx, top, hw, 3, hair, hp);
      f.rect(dir === 2 ? hx + 4 : hx - 1, top + 3, dir === 2 ? 8 : hw + 2, 1, shade(hair, -0.3), hp);
      if (dir === 1) f.rect(hx, top, hw, 6, hair, hp);
      break;
    case 'long':
      f.rect(hx - 1, top, hw + 2, 3, hair, hp);
      f.rect(hx - 1, top + 3, 2, 12, hair, hp);
      f.rect(hx + hw - 1, top + 3, 2, 12, hair, hp);
      if (dir === 1) f.rect(hx - 1, top, hw + 2, 15, hair, hp);
      if (dir === 2) f.rect(hx - 1, top, 6, 15, hair, hp);
      break;
    case 'bun':
      f.rect(hx, top, hw, 3, hair, hp);
      f.rect(hx + 3, top - 2, 4, 2, hair, hp);
      f.rect(hx - 1, top + 2, 2, 4, hair, hp);
      f.rect(hx + hw - 1, top + 2, 2, 4, hair, hp);
      if (dir === 1) f.rect(hx - 1, top, hw + 2, 9, hair, hp);
      if (dir === 2) f.rect(hx - 1, top, 6, 8, hair, hp);
      break;
    case 'spiky':
      for (let k = 0; k < hw + 2; k += 2) f.rect(hx - 1 + k, top - 1 - (k % 4 === 0 ? 1 : 0), 2, 4, hair, hp);
      if (dir === 1) f.rect(hx - 1, top, hw + 2, 8, hair, hp);
      if (dir === 2) f.rect(hx - 1, top, 5, 8, hair, hp);
      break;
    default: // short
      f.rect(hx, top, hw, 3, hair, hp);
      f.rect(hx - 1, top + 1, 2, 4, hair, hp);
      f.rect(hx + hw - 1, top + 1, 2, 4, hair, hp);
      if (dir === 1) f.rect(hx - 1, top, hw + 2, 8, hair, hp);
      if (dir === 2) f.rect(hx - 1, top, 5, 7, hair, hp);
  }
  if (look.style !== 'hood') {
    combHair(f, top);
    if (look.style !== 'spiky' && look.style !== 'cap') {
      f.clear(hx - 1, top);
      f.clear(hx + hw, top);
    }
  }
  if (look.headband !== undefined) f.rect(hx - 1, top + 3, hw + 2, 1, look.headband, P.trim);
  if (look.headphones !== undefined) {
    f.rect(hx, top - 1, hw, 1, 0x23264a, P.pack);
    for (const x of dir === 2 ? [11] : [hx - 2, hx + hw]) {
      f.rect(x, top + 3, dir === 2 ? 4 : 2, 4, 0x23264a, P.pack);
      f.rect(dir === 2 ? x + 1 : x, top + 4, 2, 2, look.headphones, P.trim, true);
    }
  }
  return f;
}

/** Strands and a band of shine over the hair, so a head seen from behind is more than a slab of colour. */
function combHair(f: Frame, top: number): void {
  for (let y = 0; y < FRAME_H; y++) {
    for (let x = 0; x < FRAME_W; x++) {
      const c = f.at(x, y);
      if (c?.part !== P.hair) continue;
      const row = y - top;
      if (row === 2 && x > 7 && x < 14) c.color = shade(c.color, 0.22);
      else if (row === 3 && x > 8 && x < 12) c.color = shade(c.color, 0.12);
      else if (row > 4 && (x * 5 + (row >> 2) * 3) % 7 < 2) c.color = shade(c.color, -0.2);
      else if (row > 9) c.color = shade(c.color, -0.1);
    }
  }
}

/** Bevel + selective outline, then write into the colour and emissive images. */
function rasterise(f: Frame, color: ImageData, glow: ImageData, ox: number, oy: number): void {
  const put = (img: ImageData, x: number, y: number, hex: number, a = 255): void => {
    const i = ((oy + y) * img.width + ox + x) * 4;
    img.data[i] = (hex >> 16) & 255;
    img.data[i + 1] = (hex >> 8) & 255;
    img.data[i + 2] = hex & 255;
    img.data[i + 3] = a;
  };
  for (let y = 0; y < FRAME_H; y++) {
    for (let x = 0; x < FRAME_W; x++) {
      const c = f.at(x, y);
      if (c) {
        let hex = c.color;
        if (!c.glow) {
          const up = f.at(x, y - 1);
          const left = f.at(x - 1, y);
          const down = f.at(x, y + 1);
          const right = f.at(x + 1, y);
          // Light from the top-left: rim-light the top/left edge of each part, shade the opposite edge.
          if (!up || up.part !== c.part) hex = shade(hex, 0.18);
          else if (!left || left.part !== c.part) hex = shade(hex, 0.08);
          if (!down || down.part !== c.part) hex = shade(hex, -0.22);
          else if (!right || right.part !== c.part) hex = shade(hex, -0.14);
        }
        put(color, x, y, hex);
        if (c.glow) put(glow, x, y, c.color);
        continue;
      }
      // Selective outline: darkest shade of the neighbouring colour.
      const n = [f.at(x + 1, y), f.at(x - 1, y), f.at(x, y + 1), f.at(x, y - 1)].find(Boolean);
      if (n) put(color, x, y, shade(n.color, -1 + OUTLINE_DARK * 0.5));
    }
  }
}

export interface SpriteAtlas {
  map: THREE.Texture;
  emissive: THREE.Texture;
  cols: number;
  rows: number;
}

function toTexture(img: ImageData): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  c.getContext('2d')!.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  return t;
}

/** Builds the character atlas: 288×320 px for all 8 looks (~370 KB of GPU memory). */
export function characterAtlas(looks: readonly Look[] = LOOKS): SpriteAtlas {
  const cols = DIRS * FRAMES;
  const rows = looks.length;
  const color = new ImageData(cols * FRAME_W, rows * FRAME_H);
  const glow = new ImageData(cols * FRAME_W, rows * FRAME_H);
  looks.forEach((look, r) => {
    for (let d = 0; d < DIRS; d++) for (let fr = 0; fr < FRAMES; fr++) rasterise(paint(look, d, fr), color, glow, (d * FRAMES + fr) * FRAME_W, r * FRAME_H);
  });
  return { map: toTexture(color), emissive: toTexture(glow), cols, rows };
}

export const UMBRELLA_W = 32;
export const UMBRELLA_H = 20;

/** Translucent umbrellas (one row per colour) with a glowing rim and handle. */
export function umbrellaAtlas(colors: readonly number[]): SpriteAtlas {
  const color = new ImageData(UMBRELLA_W, UMBRELLA_H * colors.length);
  const glow = new ImageData(UMBRELLA_W, UMBRELLA_H * colors.length);
  colors.forEach((hex, r) => {
    const oy = r * UMBRELLA_H;
    const set = (img: ImageData, x: number, y: number, h: number, a: number): void => {
      const i = ((oy + y) * UMBRELLA_W + x) * 4;
      img.data.set([(h >> 16) & 255, (h >> 8) & 255, h & 255, a], i);
    };
    // Dome: rows of a half-ellipse, lighter toward the top-left.
    for (let y = 1; y <= 9; y++) {
      const half = Math.round(14 * Math.sqrt(1 - Math.pow((9 - y) / 9, 2)));
      for (let x = 16 - half; x < 16 + half; x++) {
        const edge = x === 16 - half || x === 16 + half - 1 || y === 1;
        const lit = x < 14 && y < 6;
        const base = edge ? shade(hex, -0.45) : lit ? shade(hex, 0.25) : hex;
        set(color, x, y, base, 255);
        // Translucent LED canopy: a faint glow across the whole dome.
        if (!edge) set(glow, x, y, shade(hex, -0.72), 255);
      }
    }
    // Scalloped glowing rim and the ribs.
    for (let x = 2; x < 30; x++) {
      const y = 10 + (x % 6 === 0 ? 1 : 0);
      set(color, x, y, shade(hex, 0.4), 255);
      set(glow, x, y, hex, 255);
    }
    for (const x of [9, 16, 23]) for (let y = 3; y < 10; y++) set(color, x, y, shade(hex, -0.3), 200);
    // Glowing LED shaft.
    for (let y = 11; y < 20; y++) {
      set(color, 16, y, shade(hex, 0.5), 255);
      set(glow, 16, y, hex, 255);
    }
  });
  return { map: toTexture(color), emissive: toTexture(glow), cols: 1, rows: colors.length };
}
