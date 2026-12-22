/**
 * Every sign on an ordinary building, painted at 16 texels per metre: boards
 * over the shops, tall signs that stick out over the pavement, the little ones
 * for whoever is upstairs, and the big advertisements. Pure module.
 */
import { Rng } from '../core/rng';
import { KANA, kana, kanaDown, kanaWidth, KANJI } from '../render/kana';
import { darker, lighter, mixHex, Picture, textWidth } from '../render/picture';
import { shopDef, type ShopId, type ShopSign } from './shops/catalogue';

/** A sign, by what is on it. */
export type SignArt =
  /** Over a shop's window, and sticking out next to it. */
  | { kind: 'board' | 'blade'; shop: ShopId }
  /** The big upright ones, the little ones at a stairway, and the screens high on the walls. */
  | { kind: 'tall' | 'tenant' | 'ad'; k: number };

const LETTER = 1.25;
const TUBE = 2;

const brightness = (c: number): number => (((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11) / 255;
/** A box with a lamp inside glows less the lighter it is, or white signs would drown all others. */
const lamp = (board: number): number => 1.1 - 0.45 * brightness(board);
const isKanji = (text: string): boolean => kanaWidth(text[0]!) >= KANJI - 1;

/** An acrylic box, brightest in the middle where the tube is, with a dark metal edge. */
function lightbox(p: Picture, color: number, upright = false): void {
  const { width: w, height: h } = p;
  const glow = lamp(color);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const off = Math.abs((upright ? (x + 0.5) / w : (y + 0.5) / h) - 0.5);
      p.px(x, y, off < 0.2 ? lighter(color, 0.08) : off > 0.36 ? darker(color, 0.16) : color, glow);
    }
  }
  p.box(0, 0, w, h, darker(color, 0.62));
}

/** A dark board with a tube running around it. */
function tubeboard(p: Picture, color: number, ink: number): void {
  p.rect(0, 0, p.width, p.height, color);
  p.box(1, 1, p.width - 2, p.height - 2, mixHex(color, ink, 0.35), 0.2);
  p.box(0, 0, p.width, p.height, ink, TUBE * 0.65);
}

const backing = (p: Picture, s: ShopSign, upright = false): void => (s.neon ? tubeboard(p, s.board, s.ink) : lightbox(p, s.board, upright));

/** Draws letters the way this sign makes them: a glow or a shadow first, then the letters themselves. */
function lettering(s: ShopSign, draw: (dx: number, dy: number, color: number, look: number) => void): void {
  if (s.neon) {
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) draw(dx, dy, mixHex(s.board, s.ink, 0.45), 0.25);
    draw(0, 0, lighter(s.ink, 0.18), TUBE);
  } else if (brightness(s.board) > brightness(s.ink)) {
    draw(0, 0, s.ink, 0.18);
  } else {
    draw(1, -1, darker(s.board, 0.6), 0.3);
    draw(0, 0, s.ink, LETTER);
  }
}

/** Colour and glow of small print. */
const print = (s: ShopSign): [number, number] => (s.neon ? [s.ink, 1.2] : brightness(s.board) > brightness(s.ink) ? [s.ink, 0.18] : [s.ink, LETTER]);

/** Height of the board over a shop, in texels. */
export const BOARD_H = 17;

/** Katakana over the name, or a kanji next to it. */
function paintBoard(s: ShopSign, w: number): Picture {
  const p = new Picture(w, BOARD_H);
  backing(p, s);
  const [kw, nw] = [kanaWidth(s.kana), textWidth(s.name)];
  if (isKanji(s.kana)) {
    const x = Math.round((w - kw - 3 - nw) / 2);
    lettering(s, (dx, dy, c, look) => kana(p, x + dx, 3 + dy, s.kana, c, look));
    p.text(x + kw + 3, 6, s.name, ...print(s));
  } else {
    lettering(s, (dx, dy, c, look) => kana(p, Math.round((w - kw) / 2) + dx, 8 + dy, s.kana, c, look));
    p.text(Math.round((w - nw) / 2), 2, s.name, ...print(s));
  }
  return p;
}

function bladeSize(text: string, k: number): { w: number; h: number } {
  const [glyphW, glyphH] = isKanji(text) ? [KANJI, KANJI] : [KANA - 1, KANA - 1];
  return { w: (glyphW + 2) * k + 4, h: ([...text].length * (glyphH + 2) - 2) * k + 8 };
}

/** Read from top to bottom, letters `k` times their size. */
function paintBlade(s: ShopSign, k: number): Picture {
  const { w, h } = bladeSize(s.kana, k);
  const p = new Picture(w, h);
  backing(p, s, true);
  lettering(s, (dx, dy, c, look) => void kanaDown(p, k + 2 + dx, h - 4 + dy, s.kana, c, look, k, 2));
  return p;
}

/** Whole buildings that want to be found. */
const TALL: readonly ShopSign[] = [
  { kana: 'ホテル', name: 'HOTEL', board: 0x1e1238, ink: 0xf07ad8, neon: true },
  { kana: 'ラーメン', name: 'RAMEN', board: 0xd0281e, ink: 0xfff4e0 },
  { kana: 'カラオケ', name: 'KARAOKE', board: 0xd8207e, ink: 0xffffff },
  { kana: 'パチンコ', name: 'PACHINKO', board: 0xf8c02a, ink: 0xc0261c },
  { kana: 'サイコロ', name: 'DICE', board: 0x0c2238, ink: 0x42e8e0, neon: true },
  { kana: 'アイドル', name: 'IDOL', board: 0x7a3ad0, ink: 0xffe45b },
  { kana: 'ゲーム', name: 'GAME', board: 0x0c2a20, ink: 0x65f0a0, neon: true },
  { kana: 'カメラ', name: 'CAMERA', board: 0x1f58c8, ink: 0xffffff },
  { kana: 'オデン', name: 'ODEN', board: 0xf06a28, ink: 0xffffff },
  { kana: 'ムーン', name: 'MOON', board: 0x161038, ink: 0xf8df5b, neon: true },
  { kana: 'スター', name: 'STAR', board: 0x0f8a90, ink: 0xffffff },
  { kana: 'バー', name: 'BAR', board: 0x200c14, ink: 0xff5a4a, neon: true },
];

/** Who else is in the building. */
const TENANTS: readonly ShopSign[] = [
  { kana: 'バー', name: 'BAR', board: 0xd02848, ink: 0xffffff },
  { kana: 'ネイル', name: 'NAILS', board: 0xffc8e4, ink: 0xc02870 },
  { kana: 'カラテ', name: 'KARATE', board: 0xf0ece0, ink: 0xb02a20 },
  { kana: 'スパ', name: 'SPA', board: 0x18a098, ink: 0xffffff },
  { kana: 'レトロ', name: 'RETRO', board: 0x1a1230, ink: 0x65f0a0, neon: true },
  { kana: 'サロン', name: 'HAIR', board: 0x5a3ab0, ink: 0xffe45b },
  { kana: 'メシ', name: 'EATS', board: 0xf06a28, ink: 0xffffff },
  { kana: 'カメラ', name: 'CAMERA', board: 0xf8d040, ink: 0x3a2410 },
  { kana: 'コイン', name: 'COINS', board: 0x1f7a48, ink: 0xfff0a0 },
  { kana: 'ラテ', name: 'LATTE', board: 0xf4dcb8, ink: 0x7a4426 },
  { kana: 'デンキ', name: 'VOLT', board: 0x101a38, ink: 0x42e8e0, neon: true },
  { kana: 'オカネ', name: 'LOANS', board: 0x2a50c0, ink: 0xffffff },
];
/** Texels of a tenant's sign. */
const TENANT = { w: 28, h: 13 } as const;

/** Every other one is written in our letters. */
function paintTenant(k: number): Picture {
  const s = TENANTS[k % TENANTS.length]!;
  const p = new Picture(TENANT.w, TENANT.h);
  backing(p, s);
  if (k >= TENANTS.length) p.text(Math.round((TENANT.w - textWidth(s.name)) / 2), 4, s.name, ...print(s));
  else lettering(s, (dx, dy, c, look) => kana(p, Math.round((TENANT.w - kanaWidth(s.kana)) / 2) + dx, 3 + dy, s.kana, c, look));
  return p;
}

// ── Advertisements ──────────────────────────────────────────────

/** Glow of a screen's background. */
const LIT = 0.85;
/** Texels of a big screen. */
export const AD = { w: 96, h: 48 } as const;

/** Colour from bottom to top, in bands, the way pixel art fades. */
function fade(p: Picture, bottom: number, top: number, glow: number, bands = 9): void {
  for (let y = 0; y < p.height; y++) p.rect(0, y, p.width, 1, mixHex(bottom, top, Math.floor((y / p.height) * bands) / (bands - 1)), glow);
}

/** Big letters with a hard shadow. */
function title(p: Picture, x: number, y: number, text: string, color: number, shadow: number, scale = 2): void {
  p.text(x + 1, y - 1, text, shadow, 0.3, scale);
  p.text(x, y, text, color, LETTER, scale);
}

const BURGER = [
  '........oooooooooo........',
  '.....ooooosoooooosoo......',
  '....oooosooooosoooooooo...',
  '...oooooooooosooooooosoo..',
  '..ooooooooooooooooooooooo.',
  '..OOOOOOOOOOOOOOOOOOOOOOO.',
  '.ggGgggGggggGgggGgggGgggg.',
  'gGg.gGg.gGggg.gGgg.gGgg.gg',
  '.rrrrrrrrrrrrrrrrrrrrrrrr.',
  '.yyyyyyyyyyyyyyyyyyyyyyyy.',
  '..yy..yyyy...yyy...yyyy...',
  '.mmmmmmmmmmmmmmmmmmmmmmmm.',
  '.MmmmMmmmmMmmmmMmmmmMmmmm.',
  '.MMMMMMMMMMMMMMMMMMMMMMMM.',
  '..oooooooooooooooooooooo..',
  '..OOOOOOOOOOOOOOOOOOOOOO..',
  '....OOOOOOOOOOOOOOOOOO....',
];
const GHOST = [
  '.....########.....',
  '...############...',
  '..##############..',
  '.################.',
  '.################.',
  '.###oo######oo###.',
  '.##oooo####oooo##.',
  '.##oooo####oooo##.',
  '.###oo######oo###.',
  '.################.',
  '.#######oo#######.',
  '.######oooo######.',
  '.#######oo#######.',
  '.################.',
  '.################.',
  '.################.',
  '.################.',
  '.###.#####.######.',
  '.##...###...####..',
  '..#....#.....##...',
];
const BIG_MOTH = [
  '..##........#..#........##..',
  '.####........##........####.',
  '######.......##.......######',
  '#######.....####.....#######',
  '##oo####....####....####oo##',
  '##oo#####..######..#####oo##',
  '##########.######.##########',
  '.##########.####.##########.',
  '..#########.####.#########..',
  '...########.####.########...',
  '.....######.####.######.....',
  '....#######..##..#######....',
  '...###oo###..##..###oo###...',
  '...###oo##...##...##oo###...',
  '....#####....##....#####....',
  '.....###............###.....',
];

/** One painter per advertisement. */
const ADS: readonly ((p: Picture, rng: Rng) => void)[] = [
  // Cola with a taste of static.
  (p, rng) => {
    fade(p, 0x5a1a90, 0xf0408c, LIT);
    p.disc(23, 24, 20, 0xff70b0, LIT), p.disc(23, 24, 16, 0xffa0c8, LIT);
    p.rect(14, 6, 18, 36, 0x18c8d8, 0.75), p.rect(14, 6, 3, 36, 0x8af4f8, 0.9), p.rect(29, 6, 3, 36, 0x0e7a98, 0.6);
    p.rect(15, 42, 16, 2, 0xe8f0f8, 0.9), p.rect(16, 4, 14, 2, 0x9ab0c0, 0.6), p.rect(20, 44, 6, 1, 0xe8f0f8, 0.9);
    p.rect(14, 16, 18, 14, 0xffffff, 0.9), p.text(16, 24, 'SYN', 0xd02878, 0.4), p.text(16, 18, 'TH', 0xd02878, 0.4), p.rect(25, 18, 5, 5, 0x18c8d8, 0.8);
    for (let k = 0; k < 16; k++) p.disc(rng.int(2, 44), rng.int(4, 44), rng.pick([0.6, 1, 1.6]), 0xffffff, 0.9);
    title(p, 50, 30, 'SYNTH', 0xffffff, 0x5a1a90), title(p, 50, 17, 'COLA', 0x8af8f8, 0x5a1a90);
    p.text(50, 7, 'TASTE THE', 0xffe45b, LETTER);
    for (let x = 88; x < 94; x += 2) for (let y = 7; y < 12; y++) if (rng.chance(0.5)) p.px(x, y, 0xffe45b, LETTER);
  },
  // A moon that sleeps better than you.
  p => {
    fade(p, 0x3a3aa8, 0x101440, LIT);
    for (const [x, y] of [[8, 40], [44, 42], [50, 30], [6, 12], [40, 6], [88, 42], [72, 44]] as const) p.px(x, y, 0xffffff, LETTER), p.px(x + 1, y, 0x8aa0f0, LIT);
    p.disc(25, 24, 17, 0xfff0b8, 0.85), p.disc(33, 28, 15, 0x1c2260, LIT);
    p.rect(13, 25, 5, 1, 0x8a6a3a, 0.4), p.px(12, 26, 0x8a6a3a, 0.4), p.px(18, 26, 0x8a6a3a, 0.4), p.rect(14, 18, 4, 1, 0x8a6a3a, 0.4);
    p.text(34, 30, 'Z', 0xb8c8ff, LETTER), p.text(39, 36, 'Z', 0xb8c8ff, LETTER, 1);
    title(p, 48, 28, 'DREAM', 0xffffff, 0x101440), title(p, 48, 15, 'OS', 0xffe45b, 0x101440), p.rect(66, 16, 24, 8, 0x58e0a0, 0.8), p.rect(66, 16, 17, 8, 0x9affd0, LETTER);
    p.text(26, 2, 'UPDATE YOUR SLEEP', 0xb8c8ff, LIT * 1.4);
  },
  // The bank with a pond in the lobby.
  p => {
    fade(p, 0x0e5a78, 0x0a2a58, LIT);
    for (const [r, c] of [[18, 0x1a8aa0], [14, 0x12688a], [9, 0x1a8aa0]] as const) p.disc(24, 25, r, c, LIT);
    const fish = (cx: number, cy: number, way: number, c: number): void => {
      for (let i = 0; i < 20; i++) {
        const half = 4.2 * Math.sin(Math.PI * Math.min(1, (i / 19) * 0.86 + 0.13)) * (1 - i * 0.022);
        const bend = Math.sin(i * 0.22) * 4;
        for (let j = -Math.round(half); j <= half; j++) p.px(Math.round(cx + way * (i - 10)), Math.round(cy + way * bend + j), Math.sin(i * 0.8 + j) > 0 ? c : 0xffffff, 0.85);
      }
      for (let k = 0; k < 5; k++) p.rect(Math.round(cx + way * (9 + k)), Math.round(cy + way * 3.8 - k), 1, 1 + k * 2, lighter(c, 0.3), 0.85);
    };
    fish(24, 31, 1, 0xff5a30), fish(24, 18, -1, 0xffb030);
    title(p, 50, 28, 'KOI', 0xffffff, 0x0a2040, 3), title(p, 50, 15, 'BANK', 0x8af0e0, 0x0a2040);
    p.text(15, 1, 'YOUR DATA. OUR POND', 0xbfe8ff, LETTER);
  },
  // Eight bits, one bun.
  p => {
    fade(p, 0xd02a1a, 0xf8a020, LIT);
    for (let a = 0; a < 12; a++) p.line(24, 24, Math.round(24 + Math.cos((a / 12) * 6.283) * 70), Math.round(24 + Math.sin((a / 12) * 6.283) * 70), 0xffc850, LIT);
    p.disc(24, 24, 19, 0xffd860, 0.75);
    p.sprite(11, 15, BURGER, { o: [0xe8903a, 0.8], O: [0xb8602a, 0.6], s: [0xfff0c0, 0.9], g: [0x58c048, 0.8], G: [0x9af070, 0.9], r: [0xf04030, 0.8], y: [0xffe050, 0.95], m: [0x7a3a20, 0.6], M: [0x54240f, 0.5] });
    title(p, 46, 30, 'BYTE', 0xffffff, 0x7a1a10), title(p, 46, 17, 'BURGER', 0xffe45b, 0x7a1a10);
    p.text(46, 7, '8 BITS 1 BUN', 0xfff4d0, LETTER);
  },
  // Always connected.
  (p, rng) => {
    fade(p, 0x06281c, 0x04140f, LIT);
    for (let x = 1; x < 96; x += 4) for (let y = rng.int(0, 47), n = rng.int(4, 14); n > 0; n--) p.px(x + (n % 2), (y + n * 2) % 48, 0x1f8a58, 0.3 + n * 0.05);
    p.sprite(12, 15, GHOST, { '#': [0xd8ffe8, 0.9], o: [0x06281c, 0.1] });
    for (const r of [6, 9, 12]) for (let a = 0.6; a < 2.6; a += 0.06) p.px(Math.round(21 + Math.cos(a) * r), Math.round(33 + Math.sin(a) * r), 0x58ffa8, LETTER);
    title(p, 40, 29, 'GHOST', 0x9affc8, 0x04140f), title(p, 40, 16, 'NET', 0xffffff, 0x04140f), p.box(68, 15, 24, 12, 0x58ffa8, LETTER), p.text(71, 19, 'FREE', 0x58ffa8, LETTER);
    p.text(40, 6, 'WE SEE YOU', 0x58ffa8, LIT * 1.6);
  },
  // Fly the night.
  p => {
    fade(p, 0xf07a8a, 0x3a2a90, LIT);
    p.disc(26, 18, 22, 0xffe8c8, 0.8);
    for (const [x, y, r] of [[18, 24, 4], [34, 12, 5], [30, 28, 2.4], [14, 10, 2.6]] as const) p.disc(x, y, r, 0xf4c8a8, 0.7);
    p.sprite(12, 26, ['..kk......................', '..kkkk....................', '...kkkkkkkkkkkkkkkkkkkk...', '....kkykykykykykykykykkkk.', '.....kkkkkkkkkkkkkkkkkkkk.', '..........kkkkkk..........', '.........kkkkkk...........', '........kkkkk.............', '.......kkkk...............'], { k: [0x241a50, 0.2], y: [0xffe45b, LETTER] });
    title(p, 52, 29, 'LUNA', 0xffffff, 0x241a50), title(p, 52, 16, 'AIR', 0xffe45b, 0x241a50);
    p.text(52, 5, 'FLY HIGHER', 0xffffff, LETTER);
  },
  // Compile the storm.
  (p, rng) => {
    fade(p, 0x1a4a88, 0x0e1a48, LIT);
    for (let k = 0; k < 60; k++) { const [x, y] = [rng.int(0, 95), rng.int(0, 47)]; p.rect(x, y, 1, rng.int(2, 4), 0x5aa8f0, LIT); }
    for (let x = -17; x <= 17; x++) { const top = Math.sqrt(17.5 * 17.5 - x * x); p.rect(24 + x, 22, 1, Math.round(top), Math.floor((x + 17) / 7) % 2 ? 0x42e8e0 : 0xf04fa8, 0.85); }
    for (let k = -2; k <= 2; k++) p.disc(24 + k * 7, 21, 3.2, 0x122458, LIT);
    p.rect(24, 6, 1, 17, 0xffffff, 0.9), p.rect(25, 5, 4, 1, 0xffffff, 0.9), p.rect(28, 6, 1, 2, 0xffffff, 0.9);
    title(p, 48, 29, 'RAIN', 0xffffff, 0x0e1a48), title(p, 48, 16, 'CODE', 0x42e8e0, 0x0e1a48);
    p.text(46, 5, 'NO UMBRELLA', 0xf8a0d0, LETTER);
  },
  // Follow the light.
  p => {
    fade(p, 0x3a1c14, 0x14101e, LIT);
    p.disc(24, 26, 20, 0x6a3a1c, LIT), p.disc(24, 26, 14, 0xa8602a, LIT), p.disc(24, 26, 8, 0xf8b850, 0.9);
    p.sprite(10, 18, BIG_MOTH, { '#': [0xf4dcb8, 0.75], o: [0x8a3a2a, 0.5] });
    title(p, 50, 29, 'MOTH', 0xffe0a0, 0x14101e), title(p, 50, 16, 'CAFE', 0xff9a50, 0x14101e);
    p.text(29, 4, 'FOLLOW THE LIGHT', 0xf4dcb8, LIT * 1.6);
  },
];

function paintAd(k: number): Picture {
  const p = new Picture(AD.w, AD.h);
  ADS[k]!(p, new Rng(900 + k));
  p.box(0, 0, AD.w, AD.h, 0x1a1626);
  return p;
}

// ── All of them ─────────────────────────────────────────────────

/** How many different signs there are of the kinds that are not a shop's own. */
export const SIGN_COUNT = { tall: TALL.length, tenant: TENANTS.length * 2, ad: ADS.length } as const;

const signOf = (id: ShopId): ShopSign => {
  const { sign } = shopDef(id);
  if (!sign) throw new Error(`signArt: ${id} has no sign`);
  return sign;
};

/** Texels of a sign. */
export function signSize(art: SignArt): { w: number; h: number } {
  switch (art.kind) {
    case 'board': return { w: shopDef(art.shop).w, h: BOARD_H };
    case 'blade': return bladeSize(signOf(art.shop).kana, 1);
    case 'tall': return bladeSize(TALL[art.k]!.kana, 2);
    case 'tenant': return TENANT;
    case 'ad': return AD;
  }
}

export function paintSign(art: SignArt): Picture {
  switch (art.kind) {
    case 'board': return paintBoard(signOf(art.shop), shopDef(art.shop).w);
    case 'blade': return paintBlade(signOf(art.shop), 1);
    case 'tall': return paintBlade(TALL[art.k]!, 2);
    case 'tenant': return paintTenant(art.k);
    case 'ad': return paintAd(art.k);
  }
}
