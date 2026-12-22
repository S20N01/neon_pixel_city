import { describe, expect, it, vi } from 'vitest';
import { Curtain } from '../src/game/Curtain';
import { Found } from '../src/game/Found';
import { PixelGovernor } from '../src/game/PixelGovernor';

const FRAME = 1 / 60;

describe('Curtain', () => {
  const run = (c: Curtain, seconds: number): void => {
    for (let t = 0; t < seconds; t += FRAME) c.update(FRAME);
  };

  it('opens on its own at the start', () => {
    const c = new Curtain();
    expect(c.busy).toBe(true);
    run(c, 1);
    expect(c.shade).toBe(0);
    expect(c.busy).toBe(false);
  });

  it('swaps in the dark, once, and opens again', () => {
    const c = new Curtain();
    run(c, 1);
    const seen: number[] = [];
    expect(c.change(() => void seen.push(c.shade))).toBe(true);
    expect(c.change(() => void seen.push(-1))).toBe(false);
    run(c, 1);
    expect(seen).toEqual([1]);
    expect(c.shade).toBe(0);
  });

  it('stays dark until a slow swap is done, even if it fails', async () => {
    const c = new Curtain();
    run(c, 1);
    let done!: () => void;
    c.change(() => new Promise<void>(r => (done = r)));
    run(c, 3);
    expect(c.shade).toBe(1);
    expect(c.busy).toBe(true);
    expect(c.change(() => undefined)).toBe(false);
    done();
    await new Promise(r => setTimeout(r));
    run(c, 1);
    expect(c.shade).toBe(0);
  });
});

describe('PixelGovernor', () => {
  /** Feeds `seconds` of frames at `fps` and returns every verdict. */
  const feed = (g: PixelGovernor, fps: number, seconds: number, cap = 60): (-1 | 0 | 1)[] => {
    const out: (-1 | 0 | 1)[] = [];
    for (let i = 0; i < fps * seconds; i++) {
      const v = g.frame(1 / fps, cap);
      if (v !== null) out.push(v);
    }
    return out;
  };

  it('asks for chunkier pixels after two slow measurements in a row', () => {
    const g = new PixelGovernor();
    expect(feed(g, 30, 4.2)).toEqual([0, 1]);
    expect(g.fps).toBeCloseTo(30, 0);
  });

  it('is happy between the floor and the limit', () => {
    expect(feed(new PixelGovernor(), 52, 30)).not.toContain(1);
  });

  it('offers finer pixels only after a long smooth run', () => {
    const verdicts = feed(new PixelGovernor(), 60, 18);
    expect(verdicts.slice(0, 7)).toEqual(Array(7).fill(0));
    expect(verdicts).toContain(-1);
  });

  it('does not call a 30 FPS limit slow, and ignores pauses', () => {
    const g = new PixelGovernor();
    expect(feed(g, 30, 8, 30)).not.toContain(1);
    for (let i = 0; i < 50; i++) expect(g.frame(0.5, 60)).toBeNull();
  });
});

describe('Found', () => {
  const PLACES = ['noodle', 'club', 'shop'] as const;
  const store = (text: string | null) => ({ getItem: () => text, setItem: vi.fn() });

  it('remembers a new find once', () => {
    const s = store(null);
    const f = new Found('places', PLACES, s);
    expect(f.add('noodle')).toBe(true);
    expect(f.add('noodle')).toBe(false);
    expect(s.setItem).toHaveBeenCalledTimes(1);
    expect(s.setItem).toHaveBeenCalledWith('places', '["noodle"]');
  });

  it('counts until everything is found', () => {
    const f = new Found('places', PLACES, null);
    expect(f.tally).toBe('0/3');
    f.add('club');
    f.add('shop');
    expect([f.tally, f.complete]).toEqual(['2/3', false]);
    f.add('noodle');
    expect([f.tally, f.complete]).toEqual(['3/3', true]);
  });

  it.each([['["club","nowhere",7]', ['club']], ['{"a":1}', []], ['not json', []], ['"club"', []]])('survives %s in storage', (text, expected) => {
    expect([...new Found('places', PLACES, store(text)).all]).toEqual(expected);
  });

  it('works without storage', () => {
    expect(new Found('places', PLACES, null).add('shop')).toBe(true);
  });
});
