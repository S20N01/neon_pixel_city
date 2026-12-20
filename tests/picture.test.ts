import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { packPictures } from '../src/render/atlas';
import { GLOW_MAX, LIVE, lookByte, PAINT, Picture, textWidth, TICKER } from '../src/render/picture';

const texel = (p: Picture, x: number, y: number): number => {
  const i = (y * p.width + x) * 4;
  return (p.data[i]! << 16) | (p.data[i + 1]! << 8) | p.data[i + 2]!;
};

describe('Picture', () => {
  it('stores every look apart from the others', () => {
    const bytes = [PAINT, 0, 0.1, 1, GLOW_MAX, TICKER, LIVE].map(lookByte);
    expect(bytes).toEqual([...new Set(bytes)].sort((a, b) => a - b));
    // Too bright is still a glow, not a ticker.
    expect(lookByte(99)).toBe(lookByte(GLOW_MAX));
  });

  it('clips whatever reaches over the edge', () => {
    const p = new Picture(4, 3);
    p.rect(3, 2, 9, 9, 0xff0000);
    p.px(-1, 1, 0x00ff00);
    p.px(4, 0, 0x00ff00);
    const painted = Array.from({ length: 12 }, (_, i) => texel(p, i % 4, Math.floor(i / 4)));
    expect(painted.filter(c => c === 0xff0000)).toHaveLength(1);
    expect(painted).not.toContain(0x00ff00);
  });

  it('draws sprites the right way up and leaves their dots alone', () => {
    const p = new Picture(3, 2);
    p.rect(0, 0, 3, 2, 0x111111);
    p.sprite(0, 0, ['#..', '.##'], { '#': [0xffffff, 0] });
    expect([0, 1, 2].map(x => texel(p, x, 1))).toEqual([0xffffff, 0x111111, 0x111111]);
    expect([0, 1, 2].map(x => texel(p, x, 0))).toEqual([0x111111, 0xffffff, 0xffffff]);
  });

  it('writes text as wide as it says', () => {
    const text = 'RAMEN 24/7';
    const p = new Picture(120, 12);
    p.text(0, 0, text, 0xffffff, 0, 2);
    let right = 0;
    for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) if (texel(p, x, y)) right = Math.max(right, x);
    expect(right + 1).toBe(textWidth(text, 2));
  });
});

describe('packPictures', () => {
  const rng = new Rng(5);
  const pictures = Array.from({ length: 60 }, (_, i) => {
    const p = new Picture(rng.int(1, 60), rng.int(1, 40));
    p.rect(0, 0, p.width, p.height, i + 1);
    return p;
  });

  it('gives every picture a place of its own, framed by its own edge', () => {
    const { picture, at } = packPictures(pictures);
    let wrong = 0;
    pictures.forEach((p, i) => {
      const [x, y] = at.get(p)!;
      for (let j = -2; j < p.height + 2; j++) for (let k = -2; k < p.width + 2; k++) if (texel(picture, x + k, y + j) !== i + 1) wrong++;
    });
    expect(wrong).toBe(0);
  });

  it('packs a picture once, however many faces wear it', () => {
    const [a, b] = pictures as [Picture, Picture];
    expect(packPictures([a, b, a, a, b]).at.size).toBe(2);
  });
});
