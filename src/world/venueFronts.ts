/**
 * The street-level front of each venue, hand-painted in texels (16 per metre,
 * like every facade): shop windows, posters, bicycles, and the door you walk
 * through. The neon door frame, awning and sign in front of it are 3D.
 *
 * Coordinates are texels from the bottom-left corner as seen from the street.
 * Pure module; CityLevel turns the pictures into textures.
 */
import type { LandmarkId } from '../config';
import { Rng } from '../core/rng';
import { darker, GLYPH_H, lighter, LIVE, mixHex, Picture, textWidth, TICKER } from '../render/picture';
import { BOWL, CAT, CRAB, glare, INK, MOTH, ONIGIRI, pane, person, plant, poster, shelf, SKULL, solid, SQUID, type Person } from '../render/stamps';
import { FACADE } from './facade';

/** The front covers the ground floor of a 20 m wide building. */
export const FRONT = {
  width: 20 * FACADE.texels,
  height: Math.floor(FACADE.groundH * FACADE.texels),
  /** The doorway, centred, inside the neon frame. */
  door: { x: 141, w: 38, h: 49 },
  /** Bottom row of the LED ticker's text. */
  tickerY: 61,
} as const;

/** Texture rows: the front, then the ticker's message, which the shader scrolls through. */
export const FRONT_ROWS = FRONT.height + GLYPH_H + 1;

const W = FRONT.width;
const H = FRONT.height;
const DOOR = FRONT.door;
/** Free wall left and right of the door frame. */
const SIDES = [
  { x: 0, w: 138 },
  { x: 182, w: 138 },
] as const;
/** The awning hides the rows from here to its top, so the fascia starts above it. */
const FASCIA = 58;

// ── Shared pieces ───────────────────────────────────────────────

/** LED panel above the awning; the shader scrolls `message` through it. */
function ticker(p: Picture, x: number, w: number, message: string, color: number): void {
  p.rect(x - 2, FRONT.tickerY - 3, w + 4, GLYPH_H + 5, 0x23253a);
  p.rect(x - 1, FRONT.tickerY - 2, w + 2, GLYPH_H + 3, INK);
  p.rect(x, FRONT.tickerY, w, GLYPH_H, color, TICKER);
  // The message repeats until it fills the spare rows.
  const period = Math.ceil(W / Math.floor(W / (textWidth(message) + 13)));
  for (let at = 0; at < W; at += period) p.text(at, H, message, 0xffffff, 1);
}

// ── The venues ──────────────────────────────────────────────────

/** 24/7 MART: a bright convenience store with goods up to the glass. */
function shop(p: Picture, rng: Rng): void {
  const GOODS = [0xe8483e, 0xf8a53a, 0xf8df5b, 0x65d68a, 0x3fa8e0, 0xf07ab8, 0xfff6e0, 0x8a5ac8, 0x2f8f6a];
  const steel = 0x7d88a4;
  // White tiles.
  p.rect(0, 0, W, H, 0x8f96b2);
  for (let y = 3; y < H; y += 6) p.rect(0, y, W, 1, 0x757b98);
  for (let x = 0; x < W; x += 8) p.rect(x, 3, 1, H, 0x7f86a4);
  p.rect(0, 0, W, 3, 0x34374e);

  // Lit fascia in the chain's colours.
  p.rect(0, 50, W, H - 50, 0xe9e4cc, 0.28);
  p.rect(0, 50, W, 2, 0xf8c53a, 0.7);
  p.rect(0, 53, W, 1, 0x2fb8a8, 0.7);
  p.rect(0, H - 4, W, 2, 0xf8c53a, 0.7);
  p.rect(0, H - 6, W, 1, 0x2fb8a8, 0.7);
  for (const x of [10, 276]) p.text(x, FASCIA - 1, '24/7', 0xd8402f, 0.5, 2);
  ticker(p, 70, 180, 'OPEN ALL NIGHT * HOT ONIGIRI 2 FOR 1 * UMBRELLAS 9 CR', 0xf8df5b);

  const PANE = 31;
  const glow = 0.5;
  const inside = (x: number): void => {
    pane(p, x, 5, PANE, 42, steel, 0xcfe4dc, 0.42);
    p.rect(x, 5, PANE, 10, 0xa8c0bc, 0.4);
    p.rect(x + 2, 44, PANE - 4, 2, 0xffffff, 1.1); // ceiling lamps
  };
  const goods = (x: number): void => {
    inside(x);
    for (const y of [5, 15, 25]) shelf(p, rng, x, y, PANE, 7, GOODS, glow);
    shelf(p, rng, x, 35, PANE, 5, GOODS, glow);
  };
  const fridge = (x: number): void => {
    inside(x);
    p.rect(x, 5, PANE, 39, 0x9fdcf4, 0.55);
    for (const y of [6, 16, 26, 35]) {
      p.rect(x, y - 1, PANE, 1, 0x5f7f98, glow);
      for (let at = x + 1; at + 2 < x + PANE; ) {
        const c = rng.pick([0x3d9a4a, 0xe8483e, 0x8a4a24, 0xf8a53a, 0xfff6e0, 0x3fa8e0]);
        for (let n = rng.int(2, 3); n > 0 && at + 2 < x + PANE; n--, at += 3) {
          p.rect(at, y, 2, 5, c, glow);
          p.px(at, y + 5, 0xffffff, glow);
          p.px(at, y + 3, 0xffffff, glow);
        }
      }
    }
    p.rect(x + 15, 5, 1, 39, steel);
    p.rect(x + 13, 18, 1, 10, 0xeaf2ff, 0.4);
    p.rect(x + 17, 18, 1, 10, 0xeaf2ff, 0.4);
  };

  // Left: shelves, then the till next to the door.
  goods(4);
  goods(37);
  goods(70);
  poster(p, 79, 8, 18, 17, 0xf8c53a, 0.4);
  p.rect(80, 9, 16, 12, 0xd8402f, 0.4);
  p.sprite(81, 10, ONIGIRI, { w: [0xfffaf0, 0.55], n: [0x1d2a24, 0.2] });
  p.text(81, 20, '2X1', 0xd8402f, 0.4);
  inside(103);
  for (const y of [27, 32, 37]) {
    p.rect(103, y - 1, PANE, 1, 0x6a7488, glow);
    for (let x = 104; x < 133; x += 3) p.rect(x, y, 2, 4, rng.pick([0xd8402f, 0xfffaf0, 0x3979d8, 0x2f8f6a, 0xf8c53a]), glow);
  }
  person(p, 108, 15, { hair: 0x2a1d1a, top: 0x2f9a8a, hat: 0xf8c53a }, glow);
  p.rect(103, 5, PANE, 13, 0xe8e2d0, glow);
  p.rect(103, 14, PANE, 2, 0xf8c53a, glow);
  p.rect(103, 18, PANE, 1, 0xffffff, 0.6);
  p.rect(123, 19, 9, 7, 0x2b3044, 0.3); // till
  p.rect(124, 22, 5, 2, 0x65d68a, 1);

  // Right: magazines and someone reading them in the dry, then the fridges.
  goods(186);
  p.tone(186, 5, PANE, 39, 0x8fb0b4, 0.35);
  person(p, 197, 14, { hair: 0xf04fa8, top: 0x4a4f8a }, glow);
  for (const [y, n] of [[13, 5], [5, 5]] as const) {
    for (let k = 0; k < n; k++) {
      const c = rng.pick(GOODS);
      p.rect(186 + k * 6 + 1, y, 5, 8, c, glow);
      p.rect(186 + k * 6 + 1, y + 6, 5, 2, lighter(c, 0.7), glow);
      p.rect(186 + k * 6 + 2, y + 2, 2, 3, darker(c, 0.35), glow);
    }
    p.rect(186, y - 1, PANE, 1, 0x3a4258, 0.2);
  }
  for (const x of [219, 252, 285]) fridge(x);
  for (const x of [4, 37, 70, 103, 186, 219, 252, 285]) glare(p, x, 5, PANE, 42, 0.16);

  // Sliding doors: the aisle inside, a safety stripe across the glass.
  pane(p, DOOR.x, 0, DOOR.w, DOOR.h, steel, 0xd6ebe2, 0.5);
  p.rect(DOOR.x, 0, DOOR.w, 13, 0xb8ccc8, 0.45);
  for (let k = 0; k < 6; k++) p.line(160 - 2 - k, 12, 160 - 3 - k * 4, 0, 0x93aaa8, 0.4), p.line(160 + 1 + k, 12, 160 + 2 + k * 4, 0, 0x93aaa8, 0.4);
  shelf(p, rng, DOOR.x, 13, 13, 9, GOODS, glow);
  shelf(p, rng, DOOR.x, 25, 13, 9, GOODS, glow);
  shelf(p, rng, DOOR.x + 25, 13, 13, 9, GOODS, glow);
  shelf(p, rng, DOOR.x + 25, 25, 13, 9, GOODS, glow);
  p.rect(DOOR.x + 2, 44, DOOR.w - 4, 2, 0xffffff, 1.2);
  p.rect(DOOR.x, 21, DOOR.w, 1, 0xf8c53a, 0.9);
  p.rect(DOOR.x, 19, DOOR.w, 1, 0x2fb8a8, 0.9);
  p.rect(159, 0, 2, DOOR.h, steel);
  p.rect(156, 14, 1, 12, 0xffffff, 0.6);
  p.rect(163, 14, 1, 12, 0xffffff, 0.6);
  glare(p, DOOR.x, 0, DOOR.w, DOOR.h, 0.2);
}

/** PIXEL PALACE: rows of cabinets glowing behind dark glass. */
function arcade(p: Picture, rng: Rng): void {
  const HUES = [0x42e8e0, 0xf04fa8, 0xf8df5b, 0x9b5de5, 0x65d68a, 0xff955c];
  p.rect(0, 0, W, H, 0x33234f);
  for (let x = 0; x < W; x += 16) p.rect(x, 0, 1, H, 0x251838);
  p.rect(0, 48, W, 2, 0x4c3672);
  p.rect(0, 0, W, 3, 0x17122a);
  // A checkerboard skirt.
  for (let x = 0; x < W; x += 3) for (let k = 0; k < 2; k++) if ((x / 3 + k) % 2 === 0) p.rect(x, 3 + k * 3, 3, 3, 0xb8428c);

  p.rect(0, FASCIA - 1, W, 12, 0x1d1433);
  ticker(p, 70, 180, 'HI-SCORE 999 990 AAA * CRANE GAME 3 CR * BEAT THE BOSS!', 0xf04fa8);
  for (const [x, s, c] of [[8, CRAB, 0x42e8e0], [28, SQUID, 0xf8df5b], [46, CRAB, 0xf04fa8], [262, CRAB, 0xf04fa8], [282, SQUID, 0xf8df5b], [300, CRAB, 0x42e8e0]] as const) {
    p.sprite(x, FASCIA + 1, s, solid(c, 1.6));
  }

  /** A cabinet, 14 wide: marquee, live screen, stick and buttons, coin door. */
  const cabinet = (x: number, y: number, hue: number): void => {
    const body = mixHex(hue, 0x1d1433, 0.62);
    p.rect(x, y, 14, 33, body, 0.25);
    p.rect(x, y, 1, 33, lighter(body, 0.25), 0.25);
    p.rect(x + 13, y, 1, 33, darker(body, 0.45), 0.25);
    p.rect(x + 1, y + 28, 12, 4, hue, 1.3);
    for (let k = 0; k < 3; k++) p.rect(x + 3 + k * 3, y + 29, 2, 2, lighter(hue, 0.75), 1.6);
    p.rect(x + 1, y + 16, 12, 11, INK);
    p.rect(x + 3, y + 18, 8, 8, hue, LIVE);
    p.rect(x, y + 12, 14, 3, lighter(body, 0.2), 0.3);
    p.rect(x + 3, y + 14, 1, 2, 0xe8483e, 0.6);
    p.px(x + 8, y + 13, 0xf8df5b, 0.8);
    p.px(x + 10, y + 13, 0x42e8e0, 0.8);
    p.rect(x + 4, y + 3, 6, 6, darker(body, 0.5), 0.2);
    p.px(x + 5, y + 6, 0xff955c, 1.4);
    p.px(x + 8, y + 6, 0xff955c, 1.4);
  };
  /** A crane game full of plushies, 27 wide. */
  const crane = (x: number): void => {
    p.rect(x, 4, 27, 43, 0x8a2f74, 0.3);
    p.box(x, 4, 27, 43, 0xff8ad0, 1.1);
    p.rect(x + 2, 17, 23, 24, 0xffc4ea, 0.55);
    p.rect(x + 2, 41, 23, 5, 0xf04fa8, 0.9);
    p.text(x + 4, 41, 'PLUSH', 0xffffff, 1.3);
    for (let k = 0; k < 16; k++) {
      const px = x + 4 + rng.int(0, 18);
      const py = 18 + rng.int(0, 5);
      const c = rng.pick([0xfff0b0, 0x8ad8f0, 0xff9ac8, 0xb8f0b8, 0xd0b0ff, 0xffffff]);
      p.disc(px, py, 2.3, c, 0.5);
      p.px(px - 1, py + 2, c, 0.5);
      p.px(px + 1, py + 2, c, 0.5);
      p.px(px - 1, py, INK, 0.2);
      p.px(px + 1, py, INK, 0.2);
    }
    p.rect(x + 16, 31, 1, 10, 0x8a7a9a, 0.4);
    p.rect(x + 14, 30, 5, 1, 0x5a4a6a, 0.4);
    p.rect(x + 14, 28, 1, 2, 0x5a4a6a, 0.4);
    p.rect(x + 18, 28, 1, 2, 0x5a4a6a, 0.4);
    p.rect(x + 2, 13, 23, 3, 0xd05aa8, 0.4);
    p.rect(x + 6, 15, 1, 2, 0x42e8e0, 1);
    p.rect(x + 11, 14, 2, 2, 0xf8df5b, 1);
    p.rect(x + 8, 6, 11, 5, 0x3a1638);
  };

  for (const side of SIDES) {
    const left = side.x === 0;
    crane(left ? 6 : 287);
    const x0 = left ? 41 : 189;
    pane(p, x0, 8, 90, 39, 0x5a4086, 0x1b1130, 0.15);
    p.rect(x0, 8, 90, 5, 0x3c1d52, 0.3);
    p.rect(x0, 44, 90, 1, 0x9b5de5, 1.1);
    const hues = left ? [0, 1, 2, 3, 4] : [5, 3, 0, 2, 1];
    hues.forEach((h, k) => cabinet(x0 + 5 + k * 16 + 1, 9, HUES[h]!));
    // Two regulars, backs to the street.
    person(p, x0 + (left ? 22 : 54), 9, { hair: left ? 0x42e8e0 : 0x2a1d3a, top: left ? 0x23264a : 0xb8483e, back: true }, 0.22);
    glare(p, x0, 8, 90, 39, 0.12);
  }

  // Doors: a carpet of neon squiggles leading in.
  pane(p, DOOR.x, 0, DOOR.w, DOOR.h, 0x8a5ab8, 0x4a1a5c, 0.5);
  for (let y = 0; y < 18; y++) p.rect(DOOR.x, y, DOOR.w, 1, mixHex(0x2a1050, 0x7a2a80, y / 18), 0.6);
  for (let k = 0; k < 26; k++) {
    const x = DOOR.x + rng.int(1, DOOR.w - 5);
    const y = rng.int(0, 15);
    const c = rng.pick(HUES);
    p.px(x, y, c, 1);
    p.px(x + 1, y + 1, c, 1);
    p.px(x + 2, y, c, 1);
  }
  for (let y = 18; y < DOOR.h; y++) p.rect(DOOR.x, y, DOOR.w, 1, mixHex(0xd03a94, 0xff8ad0, (y - 18) / 31), 0.75);
  cabinet(143, 15, HUES[0]!);
  cabinet(163, 15, HUES[2]!);
  p.rect(159, 0, 2, DOOR.h, 0x8a5ab8);
  p.rect(155, 14, 2, 10, 0xffe0f4, 0.9);
  p.rect(163, 14, 2, 10, 0xffe0f4, 0.9);
  glare(p, DOOR.x, 0, DOOR.w, DOOR.h, 0.16);
}

/** NEON NOODLES: a wooden ramen counter behind red curtains. */
function noodle(p: Picture, rng: Rng): void {
  const wood = 0x6b3f2a;
  const red = 0xc2362e;
  // Upright planks on a stone footing, under a beam.
  for (let x = 0; x < W; x += 7) {
    const c = mixHex(0x54301f, 0x6f4430, rng.next());
    p.rect(x, 0, 7, H, c);
    p.rect(x, 0, 1, H, 0x2c1812);
    if (rng.chance(0.4)) p.rect(x + 3, rng.int(8, 44), 1, rng.int(4, 12), darker(c, 0.25));
  }
  p.rect(0, 0, W, 5, 0x4b4760);
  for (let x = 0; x < W; x += 12) p.rect(x, 0, 1, 5, 0x302c44);
  p.rect(0, 4, W, 1, 0x676286);
  p.rect(0, 50, W, 5, 0x3e2318);
  p.rect(0, 54, W, 1, 0x7c4c34);
  p.rect(0, FASCIA - 1, W, 12, 0x3e2318);
  ticker(p, 70, 180, 'TONIGHT: BLACK GARLIC RAMEN * EXTRA EGG FREE IN THE RAIN', 0xff955c);
  for (const x of [8, 34, 264, 292]) p.sprite(x, FASCIA + 1, BOWL, { w: [0xfff0dc, 0.8], r: [0xe8483e, 0.9], '~': [0xffc070, 1], '/': [0xc08a5a, 0.5] });

  for (const side of SIDES) {
    const left = side.x === 0;
    const x = side.x + (left ? 8 : 12);
    const w = 118;
    pane(p, x, 15, w, 32, wood, 0xffb868, 0.5);
    // Back wall: shelves of bowls and bottles, and the menu on paper strips.
    for (let at = x; at < x + w; at += 14) p.rect(at, 15, 1, 32, 0xd08a48, 0.45);
    p.rect(x, 33, w, 1, 0x8a5230, 0.4);
    for (let at = x + 3; at < x + w - 6; at += rng.int(6, 9)) {
      if (rng.chance(0.6)) {
        const c = rng.pick([0xfff0dc, 0x3f6fa8, 0xc2362e]);
        const n = rng.int(1, 3);
        for (let k = 0; k < n; k++) p.rect(at, 34 + k * 2, 5, 1, k % 2 ? darker(c, 0.2) : c, 0.45), p.rect(at + 1, 34 + k * 2 + 1, 3, 1, darker(c, 0.35), 0.4);
      } else {
        const c = rng.pick([0x2f6a4a, 0x8a4a24, 0x3f4f88]);
        p.rect(at, 34, 3, 5, c, 0.4);
        p.rect(at + 1, 39, 1, 2, c, 0.4);
        p.rect(at, 35, 3, 2, 0xfff0dc, 0.45);
      }
    }
    // The pot, steaming, and the cook next to it.
    const potX = x + (left ? 78 : 22);
    const cookX = x + (left ? 60 : 42);
    p.rect(potX - 1, 25, 15, 12, 0xffd49a, LIVE);
    p.rect(potX, 18, 13, 7, 0x8f93a8, 0.35);
    p.rect(potX - 1, 24, 15, 1, 0xd8dcea, 0.5);
    p.rect(potX + 10, 18, 2, 6, 0x666a80, 0.3);
    person(p, cookX, 18, { hair: 0x2a1d1a, top: 0xf4ece0, hat: 0xffffff }, 0.5);
    p.rect(cookX + 3, 18 + 14, 6, 1, red, 0.6); // headband
    // Counter, bowls on it, and customers with their backs to the rain.
    p.rect(x, 15, w, 4, 0xa8663c, 0.4);
    p.rect(x, 18, w, 1, 0xe0a060, 0.5);
    const guests: readonly (Person & { at: number })[] = left
      ? [{ at: 10, hair: 0xd8d2e8, top: 0x3b2c4a }, { at: 34, hair: 0x15121c, top: 0x2f5a6a }, { at: 100, hair: 0xf04fa8, top: 0x2a2d52 }]
      : [{ at: 4, hair: 0x7a3f55, top: 0x55406a }, { at: 66, hair: 0xf8df5b, top: 0x4a4f8a }, { at: 92, hair: 0x42e8e0, top: 0x23264a }];
    for (const g of guests) {
      person(p, x + g.at, 15, { ...g, back: true }, 0.16);
      p.rect(x + g.at + 13, 19, 6, 2, 0xfff0dc, 0.5);
      p.rect(x + g.at + 14, 18, 4, 1, red, 0.5);
    }
    // Noren: short curtains, backlit, with the shop's bowl on them.
    for (let k = 0; k < 7; k++) {
      const nx = x + 1 + k * 17;
      p.rect(nx, 37, 15, 10, red, 0.42);
      p.rect(nx, 46, 15, 1, 0x7a1f1c, 0.2);
      p.rect(nx, 37, 15, 1, darker(red, 0.35), 0.3);
      p.rect(nx + 4, 37, 1, 9, darker(red, 0.2), 0.36);
      p.rect(nx + 10, 37, 1, 9, darker(red, 0.2), 0.36);
      if (k % 2 === 0) p.disc(nx + 7, 41.5, 3.2, 0xfff0dc, 0.6), p.rect(nx + 5, 41, 5, 1, red, 0.5), p.rect(nx + 6, 40, 3, 1, red, 0.5);
    }
    // Menu strips beside the window, a crate of bottles below it.
    const mx = left ? x + w + 3 : x - 9;
    for (const [k, c] of [0xfff0dc, 0xffe08a].entries()) {
      p.rect(mx + k * 4 - 1, 20, 3, 24, c, 0.3);
      for (let y = 22; y < 42; y += 3) p.px(mx + k * 4, y, 0x8a1f1c, 0.1), p.px(mx + k * 4 + (y % 2), y + 1, 0x8a1f1c, 0.1);
    }
    for (const [k, c] of [0x8a5a2c, 0x77491f].entries()) {
      const cx = x + (left ? 14 : 82) + k * 18;
      p.rect(cx, 3, 16, 9, c);
      p.rect(cx, 7, 16, 1, darker(c, 0.5));
      p.box(cx, 3, 16, 9, darker(c, 0.35));
      for (let b = 0; b < 4; b++) p.rect(cx + 2 + b * 3, 12, 2, 2, 0x2f6a4a);
    }
  }

  // Sliding lattice door with glowing paper, under its own curtain.
  pane(p, DOOR.x, 0, DOOR.w, DOOR.h, wood, 0xffcf90, 0.85);
  for (let x = DOOR.x; x < DOOR.x + DOOR.w; x += 6) p.rect(x, 0, 1, DOOR.h, 0x8a5230, 0.15);
  for (let y = 9; y < 34; y += 8) p.rect(DOOR.x, y, DOOR.w, 1, 0x8a5230, 0.15);
  p.rect(DOOR.x, 0, DOOR.w, 9, 0x7a482c, 0.1);
  p.rect(DOOR.x, 8, DOOR.w, 1, 0xa8663c, 0.1);
  p.rect(158, 0, 4, 36, 0x5a3320);
  p.rect(155, 16, 2, 6, 0x2c1812);
  p.rect(163, 16, 2, 6, 0x2c1812);
  for (let k = 0; k < 4; k++) {
    const nx = DOOR.x + k * 10 - (k > 1 ? 1 : 0);
    p.rect(nx, 33, 9, 16, red, 0.5);
    p.rect(nx, 33, 9, 1, darker(red, 0.4), 0.3);
    p.rect(nx + 8, 33, 1, 16, darker(red, 0.3), 0.35);
  }
  p.sprite(153, 37, BOWL, { w: [0xfff0dc, 0.9], r: [0xfff0dc, 0.9], '~': [0xfff0dc, 0.9], '/': [0xfff0dc, 0.9] });
}

/** AFTERGLOW: black panels, a wall of LED bars that follows the beat, a tunnel of light. */
function club(p: Picture): void {
  p.rect(0, 0, W, H, 0x1a1d36);
  for (let x = 0; x < W; x += 20) {
    p.rect(x, 0, 1, H, 0x0d0f20);
    p.rect(x + 1, 0, 1, H, 0x272b4c);
  }
  p.rect(0, 0, W, 3, 0x0c0d1b);
  p.rect(0, 49, W, 1, 0x42e8e0, 1.5);
  p.rect(0, FASCIA - 1, W, 12, 0x0f1124);
  ticker(p, 70, 180, 'TONIGHT: DJ MOTH * DOORS 22:00 * FOLLOW THE LIGHT', 0x42e8e0);

  for (const side of SIDES) {
    const left = side.x === 0;
    const x0 = left ? 5 : 220;
    p.rect(x0 - 2, 6, 99, 41, 0x0a0b18);
    p.box(x0 - 2, 6, 99, 41, 0x343a62);
    for (let x = x0; x < x0 + 95; x += 5) {
      for (let y = 8; y < 45; y += 3) p.rect(x, y, 4, 2, mixHex(0x42e8e0, 0xf04fa8, Math.max(0, (y - 14) / 30)), LIVE);
    }
    // Tonight's poster.
    const px = left ? 108 : 190;
    poster(p, px, 15, 22, 30, 0x2a1250, 0.45);
    for (let y = 0; y < 18; y++) p.rect(px, 27 + y, 22, 1, mixHex(0xf04fa8, 0x351470, y / 18), 0.6);
    p.disc(px + 10.5, 35, 7, 0xf8df5b, 0.9);
    for (const y of [30, 32, 35]) p.rect(px, y, 22, 1, 0x8a2f9a, 0.5);
    p.sprite(px + 5, 31, MOTH, solid(0x160a2c, 0.1));
    p.text(px + 8, 21, 'DJ', 0x42e8e0, 1.1);
    p.text(px + 4, 16, 'MOTH', 0xffffff, 1);
    // Velvet rope.
    const posts = left ? [104, 119, 134] : [185, 200, 215];
    posts.forEach((x, k) => {
      p.rect(x - 1, 1, 4, 1, 0xa87a2c);
      p.rect(x, 2, 2, 11, 0xd8a53e);
      p.rect(x, 2, 1, 11, 0xffdc8a, 0.2);
      p.rect(x, 13, 2, 2, 0xffe9b0, 0.3);
      const next = posts[k + 1];
      if (next === undefined) return;
      for (let i = x + 2; i < next; i++) {
        const t = (i - x) / (next - x);
        const y = Math.round(12 - Math.sin(t * Math.PI) * 4);
        p.rect(i, y - 1, 1, 2, 0xc22a4a, 0.12);
      }
    });
  }

  // The way in: neon frames shrinking toward the dance floor.
  pane(p, DOOR.x, 0, DOOR.w, DOOR.h, 0x0d0f20, 0x10122a, 0.3);
  for (let k = 0; k < 7; k++) {
    const inset = k * 2;
    const c = mixHex(0x42e8e0, 0xf04fa8, k / 6);
    const x = DOOR.x + inset;
    const w = DOOR.w - inset * 2;
    const base = k;
    const h = DOOR.h - k - Math.round(k * 2.2) - 1;
    p.rect(x, base, w, h, darker(c, 0.72), 0.5);
    p.rect(x, base, 1, h, c, 0.5 + k * 0.16);
    p.rect(x + w - 1, base, 1, h, c, 0.5 + k * 0.16);
    p.rect(x, base + h - 1, w, 1, c, 0.5 + k * 0.16);
  }
  p.rect(155, 7, 10, 26, 0xeaffff, 1.1);
  p.rect(155, 7, 10, 5, 0x9ff4f0, 0.9);
  // Dancers against the light.
  for (const [x, y, up] of [[150, 6, true], [157, 7, false], [165, 6, true]] as const) {
    p.rect(x, y, 4, 9, INK);
    p.rect(x + 1, y + 10, 2, 3, INK);
    p.rect(x, y + 9, 4, 1, INK);
    if (up) p.line(x + 3, y + 8, x + 5, y + 13, INK), p.line(x, y + 8, x - 1, y + 13, INK);
  }
}

/** HOME / 08: brick, mailboxes, somebody's bicycle, and a cat in the window. */
function apartment(p: Picture, rng: Rng): void {
  p.rect(0, 0, W, H, 0x33284c);
  for (let y = 0, row = 0; y < H; y += 3, row++) {
    for (let x = row % 2 ? -4 : 0; x < W; x += 8) p.rect(x, y + 1, 7, 2, mixHex(0x54406c, 0x6b5488, rng.next() * rng.next() + 0.1));
  }
  p.rect(0, 0, W, 5, 0x4b4668);
  p.rect(0, 4, W, 1, 0x6c668e);
  p.rect(0, 50, W, 5, 0x6a648c);
  p.rect(0, 54, W, 1, 0x8f89b4);
  p.rect(0, 50, W, 1, 0x3c3658);
  // House numbers on the stone band's ends, small arched vents between.
  for (const x of [14, 290]) {
    p.rect(x - 3, FASCIA, 21, 10, 0x2b2340);
    p.box(x - 3, FASCIA, 21, 10, 0x8f89b4);
    p.text(x, FASCIA + 3, 'NO.8', 0xc9a6ff, 1);
  }

  // Left: the stairwell, lit all night.
  pane(p, 12, 13, 62, 34, 0x3a3054, 0xffc88a, 0.5);
  p.rect(12, 13, 62, 12, 0xd89a60, 0.45);
  for (let k = 0; k < 9; k++) {
    p.rect(30 + k * 5, 13, 44 - k * 5, 3 + k * 3, 0xa8643c, 0.4);
    p.rect(30 + k * 5, 15 + k * 3, 5, 1, 0xe8b074, 0.5);
    p.rect(32 + k * 5, 16 + k * 3, 1, Math.min(9, 31 - k * 3), 0x5a3550, 0.2);
  }
  p.line(32, 25, 68, 46, 0x5a3550, 0.2);
  p.rect(19, 41, 1, 6, 0x5a3550, 0.2);
  p.rect(16, 39, 7, 2, 0x5a3550, 0.2);
  p.rect(17, 37, 5, 2, 0xfff4c8, 1.6);
  for (const x of [32, 53]) p.rect(x, 13, 1, 34, 0x3a3054);
  p.sprite(14, 13, CAT, { k: [0x1b1424, 0.05], y: [0xf8df5b, 1] });
  glare(p, 12, 13, 62, 34, 0.14);
  p.rect(8, 11, 70, 2, 0x8f89b4);
  p.rect(8, 10, 70, 1, 0x3c3658);

  // A bicycle leaning on the wall.
  const teal = 0x3fb8b0;
  for (const cx of [91, 111]) {
    p.disc(cx, 8, 6.4, 0x14111f, 0, 4.9);
    p.line(cx - 4, 8, cx + 4, 8, 0x6f6a8a);
    p.line(cx, 4, cx, 12, 0x6f6a8a);
    p.px(cx, 8, 0xd8d4ea);
  }
  p.line(91, 8, 96, 16, teal);
  p.line(96, 16, 108, 16, teal);
  p.line(100, 8, 108, 16, teal);
  p.line(91, 8, 100, 8, teal);
  p.line(96, 17, 100, 8, teal);
  p.line(111, 8, 108, 19, teal);
  p.rect(93, 18, 6, 1, 0x1b1424);
  p.rect(106, 20, 5, 1, 0x1b1424);
  p.rect(108, 16, 7, 4, 0xa8763c);
  p.box(108, 16, 7, 4, 0x7a5228);
  p.px(89, 12, 0xff4a4a, 1.6);

  // The door: warm wood, two glass panes, the number over it.
  pane(p, DOOR.x, 0, DOOR.w, DOOR.h, 0x3a3054, 0x7c4a80, 0.2);
  p.rect(DOOR.x, 41, DOOR.w, 8, 0xd8b0ff, 0.9);
  p.text(160 - textWidth('08') / 2, 42, '08', 0x4a2472, 0.2);
  p.rect(DOOR.x, 40, DOOR.w, 1, 0x3a3054);
  for (const x of [DOOR.x + 1, 161]) {
    p.box(x, 1, 18, 38, 0x5c3462, 0.1);
    p.rect(x + 3, 15, 12, 21, 0xffd09a, 0.85);
    p.rect(x + 3, 15, 12, 7, 0xe8a064, 0.7);
    p.rect(x + 3, 25, 12, 1, 0x7c4a80, 0.2);
    p.rect(x + 9, 15, 1, 21, 0x7c4a80, 0.2);
    p.box(x + 3, 4, 12, 8, 0x5c3462, 0.1);
  }
  p.rect(159, 0, 2, 40, 0x3a2248);
  p.rect(156, 16, 2, 7, 0xffd86b, 0.5);
  p.rect(162, 16, 2, 7, 0xffd86b, 0.5);
  p.rect(DOOR.x + 4, 0, DOOR.w - 8, 1, 0x8a5a3a);
  glare(p, DOOR.x, 14, DOOR.w, 24, 0.14);

  // Intercom, mailboxes, the notice board.
  p.rect(186, 16, 13, 25, 0x8f93b0);
  p.box(186, 16, 13, 25, 0x5f6380);
  p.rect(188, 34, 9, 4, 0x23263c);
  p.rect(189, 35, 4, 2, 0x65d68a, 0.8);
  for (let k = 0; k < 10; k++) p.rect(189 + (k % 2) * 5, 18 + Math.floor(k / 2) * 3, 2, 2, k === 7 ? 0xff6a5a : 0xffe0a0, k === 7 ? 1.4 : 0.8);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const x = 206 + col * 13;
      const y = 10 + row * 9;
      const steel = mixHex(0x7c809e, 0x9498b6, rng.next());
      p.rect(x, y, 12, 8, steel);
      p.rect(x, y + 7, 12, 1, lighter(steel, 0.35));
      p.rect(x + 11, y, 1, 8, darker(steel, 0.45));
      p.rect(x + 2, y + 4, 7, 1, 0x23263c);
      p.px(x + 9, y + 1, 0x23263c);
      if (rng.chance(0.35)) p.rect(x + 3, y + 5, 5, 2, 0xfff6e0), p.px(x + 5, y + 5, 0xe8483e);
      if (row === 1 && col === 3) p.text(x + 3, y + 1, '*', 0xf04fa8, 0.6);
    }
  }
  p.rect(204, 8, 55, 2, 0x4b4668);
  p.rect(268, 14, 34, 28, 0x9a6a44);
  p.box(268, 14, 34, 28, 0x5c3a2c);
  for (const [x, y, w, h, c] of [[271, 29, 9, 10, 0xfff6e0], [282, 31, 8, 8, 0xf8df5b], [292, 27, 7, 12, 0x9fe4e0], [271, 17, 12, 9, 0xff9ac8], [285, 17, 6, 10, 0xfff6e0], [293, 17, 6, 7, 0xb8f0b8]] as const) {
    p.rect(x, y, w, h, c, 0.06);
    for (let j = y + 2; j < y + h - 2; j += 2) p.rect(x + 1, j, w - 3, 1, darker(c, 0.35));
    p.px(x + (w >> 1), y + h - 1, 0xe8483e, 0.2);
  }
  plant(p, rng, 125, 1);
  plant(p, rng, 305, 1);
}

/** NULL SPACE: a concrete bunker of cables, half-shut blinds and live terminals. */
function hacker(p: Picture, rng: Rng): void {
  const green = 0x65f090;
  p.rect(0, 0, W, H, 0x3b4450);
  for (let k = 0; k < 900; k++) p.tone(rng.int(0, W), rng.int(0, H), rng.int(1, 3), 1, rng.chance(0.6) ? 0x262d38 : 0x566170, 0.35);
  for (let x = 0; x < W; x += 40) p.rect(x, 0, 1, H, 0x262d38), p.rect(x + 1, 0, 1, H, 0x4d5866);
  // Water stains from the fascia.
  for (let k = 0; k < 22; k++) p.tone(rng.int(0, W), rng.int(20, 34), rng.int(1, 3), 22, 0x1f262f, 0.35);
  p.rect(0, 0, W, 3, 0x20262f);
  p.rect(0, 50, W, 3, 0x2a323d);
  p.rect(0, FASCIA - 1, W, 12, 0x1c222b);

  // A rolling shutter with a tag sprayed on it.
  p.rect(8, 2, 60, 46, 0x59646f);
  for (let y = 2; y < 48; y += 3) p.rect(8, y, 60, 1, 0x39424c), p.rect(8, y + 2, 60, 1, 0x707c88);
  p.rect(6, 2, 2, 48, 0x2a323d);
  p.rect(68, 2, 2, 48, 0x2a323d);
  p.rect(6, 47, 64, 4, 0x4a5561);
  p.sprite(14, 17, SKULL, solid(green, 0.75));
  for (const [x, n] of [[16, 5], [21, 8], [29, 4]] as const) p.rect(x, 17 - n + 3, 1, n, green, 0.6);
  p.text(36, 28, 'NULL', 0xf04fa8, 0.8, 1);
  p.text(40, 21, '/DEV', 0x42e8e0, 0.7, 1);
  p.rect(36, 26, 17, 1, 0xf04fa8, 0.6);

  // Blinds, not quite shut.
  pane(p, 78, 14, 52, 33, 0x232a33, green, 0.5);
  person(p, 98, 16, { hair: 0x14201a, top: 0x1c2c24, skin: 0x8fe8b4 }, 0.3);
  for (let y = 14; y < 47; y += 3) {
    for (let x = 78; x < 130; x++) {
      // Somebody is holding two slats apart to look out.
      if (y > 26 && y < 33 && Math.abs(x - 103.5) < 9 - Math.abs(y - 29.5)) continue;
      p.px(x, y, 0x26332f);
      p.px(x, y + 1, 0x3c5048);
    }
  }
  p.rect(126, 18, 1, 28, 0x8fa89a);

  // Right: a wall of old monitors, all busy. 24 texels apart, as the shader expects.
  const mx = 192;
  pane(p, mx - 2, 6, 76, 41, 0x232a33, 0x0d1512, 0.1);
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const x = mx + col * 24;
      const y = 8 + row * 19;
      const shell = [0x8a8672, 0x6f7480, 0x5d6656][(row + col) % 3]!;
      p.rect(x, y, 23, 17, shell, 0.06);
      p.rect(x, y + 16, 23, 1, lighter(shell, 0.3), 0.06);
      p.rect(x + 22, y, 1, 17, darker(shell, 0.4));
      p.rect(x + 2, y + 4, 19, 11, 0x0a1a10);
      p.rect(x + 3, y + 5, 17, 9, row === 1 && col === 1 ? 0xffb454 : green, LIVE);
      p.rect(x + 3, y + 1, 6, 1, darker(shell, 0.5));
      p.px(x + 18, y + 1, 0xff4a4a, 1.5);
    }
  }
  glare(p, mx - 2, 6, 76, 41, 0.1);

  // Fan, breaker box, warnings.
  p.disc(290, 36, 11.5, 0x2a323d);
  p.disc(290, 36, 9.5, 0x10151b);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.3;
    p.line(290, 36, Math.round(290 + Math.cos(a) * 8), Math.round(36 + Math.sin(a) * 8), 0x5d6874);
    p.line(291, 36, Math.round(290 + Math.cos(a + 0.2) * 8), Math.round(36 + Math.sin(a + 0.2) * 8), 0x47515c);
  }
  p.disc(290, 36, 1.6, 0x8a96a2);
  p.rect(278, 4, 25, 18, 0x6f5a1c);
  p.rect(279, 5, 23, 16, 0xe8b02e);
  p.text(281, 14, 'KEEP', INK);
  p.text(283, 7, 'OUT!', INK);

  // Cables: drooping between brackets, with status lights.
  for (const [x0, x1, y, sag, c] of [[0, 78, 54, 4, 0x11161c], [70, 141, 53, 6, 0x17342a], [182, 262, 54, 5, 0x11161c], [240, W, 53, 7, 0x17342a], [176, 320, 49, 3, 0x11161c]] as const) {
    for (let x = x0; x < x1; x++) {
      const t = (x - x0) / (x1 - x0);
      p.px(x, Math.round(y - Math.sin(t * Math.PI) * sag), c);
    }
  }
  p.rect(134, 3, 2, 47, 0x566170);
  p.rect(134, 3, 1, 47, 0x74808c);
  for (const y of [12, 28, 44]) p.rect(133, y, 4, 2, 0x2a323d);
  for (let x = 6; x < W; x += 13) p.px(x, FASCIA + 4 + (x % 3), rng.pick([green, green, 0xff4a4a, 0xf8df5b]), 1.8);
  for (const x of [20, 60, 250, 300]) {
    p.rect(x, FASCIA, 14, 9, 0x46515e);
    p.box(x, FASCIA, 14, 9, 0x2a323d);
    for (let k = 0; k < 4; k++) p.rect(x + 2 + k * 3, FASCIA + 5, 1, 2, k === (x / 10) % 4 ? 0xff4a4a : green, 1.6);
    p.rect(x + 2, FASCIA + 2, 10, 1, 0x1c222b);
  }

  // A steel door, left ajar: the light inside gets out.
  pane(p, DOOR.x, 0, DOOR.w, DOOR.h, 0x20262f, 0x4e5a66, 0.06);
  for (const x of [DOOR.x + 1, 165]) {
    const w = x === 165 ? 13 : 18;
    p.box(x, 1, w, 46, 0x39434e);
    p.rect(x + 1, 46, w - 2, 1, 0x7c8894);
    for (const y of [4, 23, 43]) p.px(x + 2, y, 0x93a0ac), p.px(x + w - 3, y, 0x93a0ac);
    p.rect(x + 3, 32, w - 6, 6, INK);
    p.rect(x + 4, 33, w - 8, 4, green, 0.9);
    for (let i = x + 5; i < x + w - 4; i += 3) p.rect(i, 33, 1, 4, 0x1c2c24);
  }
  p.rect(160, 0, 5, DOOR.h, 0xc8ffd8, 1.2);
  p.rect(160, 0, 1, DOOR.h, green, 0.9);
  for (let x = DOOR.x; x < DOOR.x + DOOR.w; x++) {
    for (let y = 0; y < 5; y++) if (x < 160 || x > 164) p.px(x, y, (x - y + 6) % 6 < 3 ? 0xf8c53a : INK);
  }
  p.rect(155, 17, 2, 8, 0xa8b4c0);
  // Keypad, and the camera that watches it.
  p.rect(183, 18, 7, 11, 0x20262f);
  for (let k = 0; k < 6; k++) p.rect(184 + (k % 2) * 3, 19 + Math.floor(k / 2) * 3, 2, 2, k === 4 ? 0xf8df5b : green, 1.1);
}

const PAINTERS: Record<LandmarkId, (p: Picture, rng: Rng) => void> = { shop, arcade, noodle, club, apartment, hacker };

/** A paper lantern, unrolled: ribs, a dark cap at either end, and ら (as in ramen) on two sides. */
export function paintLantern(): Picture {
  const p = new Picture(28, 11);
  for (let y = 0; y < p.height; y++) {
    // Brightest around the bulb in the middle.
    const bulb = 1 - Math.abs(y - 5) / 6;
    p.rect(0, y, p.width, 1, mixHex(0xc01c30, 0xff6a48, bulb), y % 2 ? 0.55 + bulb * 0.5 : 0.4 + bulb * 0.4);
  }
  for (const y of [0, 10]) p.rect(0, y, p.width, 1, 0x1a1626);
  for (const x of [4, 18]) {
    p.sprite(x, 2, ['.##..', '...#.', '.#...', '.###.', '.#..#', '....#', '.###.'], { '#': [0x2a0a14, 0.05] });
  }
  return p;
}

export function paintFront(id: LandmarkId): Picture {
  const p = new Picture(W, FRONT_ROWS);
  PAINTERS[id](p, new Rng(id.length * 101 + id.charCodeAt(0)));
  // The building keeps the ground floor out of the rain and the light: a soft shadow under the sign, dirt at the bottom.
  p.tone(0, H - 1, W, 1, INK, 0.5);
  p.tone(0, 0, DOOR.x - 1, 1, INK, 0.4);
  p.tone(DOOR.x + DOOR.w + 1, 0, W, 1, INK, 0.4);
  return p;
}
