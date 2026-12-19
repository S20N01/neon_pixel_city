/**
 * Hand-placed pixel pictures (shopfronts, cars), painted into a byte array at
 * boot. Besides its colour, each texel has a look: it takes the object's
 * paint colour, is plain, glows, or is "live" (moved by the shader, see
 * createPaintedMaterial). The look lives in alpha, so one texture holds it all:
 *
 *   0 · takes paint · 128 · plain · glows brighter and brighter · 253 | 254, 255 · live
 *
 * Coordinates are texels from the bottom-left corner, y up. Pure module.
 */

/** Looks. Any number from 0 (plain) to GLOW_MAX (brightest neon) is a glow. */
export const PAINT = -1;
export const LIVE = -2;
export const TICKER = -3;
export const GLOW_MAX = 3;

export function lookByte(look: number): number {
  if (look === PAINT) return 0;
  if (look === TICKER) return 254;
  if (look === LIVE) return 255;
  return 128 + Math.round((Math.min(look, GLOW_MAX) / GLOW_MAX) * 125);
}

export const mixHex = (a: number, b: number, k: number): number => {
  const ch = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
export const darker = (c: number, k: number): number => mixHex(c, 0x05040c, k);
export const lighter = (c: number, k: number): number => mixHex(c, 0xffffff, k);

/** 3×5 letters: one octal digit per row, top to bottom. */
const GLYPHS: Record<string, string> = {
  A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227',
  J: '11152', K: '55655', L: '44447', M: '57755', N: '57775', O: '25552', P: '65644', Q: '25573', R: '65655',
  S: '34216', T: '72222', U: '55557', V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247',
  0: '75557', 1: '26227', 2: '61247', 3: '61216', 4: '55711', 5: '74616', 6: '34757', 7: '71244', 8: '75757', 9: '75716',
  '/': '11244', '-': '00700', '.': '00002', '!': '22202', ':': '02020', '+': '02720', '*': '57720', ' ': '00000',
};
export const GLYPH_H = 5;
/** Width of a text in texels (letters are 3 wide with a 1 texel gap). */
export const textWidth = (text: string, scale = 1): number => (text.length * 4 - 1) * scale;

export type Swatch = readonly [color: number, look: number];

export class Picture {
  readonly data: Uint8Array<ArrayBuffer>;

  constructor(readonly width: number, readonly height: number) {
    this.data = new Uint8Array(width * height * 4);
  }

  px(x: number, y: number, color: number, look = 0): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = (Math.floor(y) * this.width + Math.floor(x)) * 4;
    this.data[i] = (color >> 16) & 255;
    this.data[i + 1] = (color >> 8) & 255;
    this.data[i + 2] = color & 255;
    this.data[i + 3] = lookByte(look);
  }

  rect(x: number, y: number, w: number, h: number, color: number, look = 0): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, color, look);
  }

  /** A one-texel outline just inside the rectangle. */
  box(x: number, y: number, w: number, h: number, color: number, look = 0): void {
    this.rect(x, y, w, 1, color, look);
    this.rect(x, y + h - 1, w, 1, color, look);
    this.rect(x, y, 1, h, color, look);
    this.rect(x + w - 1, y, 1, h, color, look);
  }

  line(x0: number, y0: number, x1: number, y1: number, color: number, look = 0): void {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.px(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), color, look);
  }

  /** Filled disc, or a ring when `inner` is given. Centres may sit on half texels. */
  disc(cx: number, cy: number, r: number, color: number, look = 0, inner = -1): void {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) {
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d <= r && d > inner) this.px(x, y, color, look);
      }
    }
  }

  /** ASCII pixel art, rows from the top. `.` leaves the picture as it is. */
  sprite(x: number, y: number, rows: readonly string[], colors: Readonly<Record<string, Swatch>>): void {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const s = colors[row[i]!];
        if (s) this.px(x + i, y + rows.length - 1 - j, s[0], s[1]);
      }
    });
  }

  text(x: number, y: number, text: string, color: number, look = 0, scale = 1): void {
    [...text].forEach((ch, k) => {
      const glyph = GLYPHS[ch] ?? GLYPHS[' ']!;
      for (let row = 0; row < GLYPH_H; row++) {
        const bits = Number(glyph[row]);
        for (let col = 0; col < 3; col++) {
          if (bits & (4 >> col)) this.rect(x + (k * 4 + col) * scale, y + (GLYPH_H - 1 - row) * scale, scale, scale, color, look);
        }
      }
    });
  }

  /** Copies another picture in, looks and all. Unpainted texels are skipped. */
  blit(x: number, y: number, from: Picture): void {
    for (let j = 0; j < from.height; j++) {
      for (let i = 0; i < from.width; i++) {
        const s = (j * from.width + i) * 4;
        if (!(from.data[s]! | from.data[s + 1]! | from.data[s + 2]! | from.data[s + 3]!)) continue;
        if (x + i < 0 || y + j < 0 || x + i >= this.width || y + j >= this.height) continue;
        this.data.set(from.data.subarray(s, s + 4), ((y + j) * this.width + x + i) * 4);
      }
    }
  }

  /** Recolours texels in place, keeping their look: shadows, glare, dirt. */
  tone(x: number, y: number, w: number, h: number, to: number, k: number): void {
    for (let j = Math.max(0, y); j < Math.min(this.height, y + h); j++) {
      for (let i = Math.max(0, x); i < Math.min(this.width, x + w); i++) {
        const o = (j * this.width + i) * 4;
        for (let c = 0; c < 3; c++) {
          const target = (to >> (16 - c * 8)) & 255;
          this.data[o + c] = Math.round(this.data[o + c]! * (1 - k) + target * k);
        }
      }
    }
  }
}
