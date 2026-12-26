import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine, type Sfx } from '../src/audio/AudioEngine';
import { CLUB_BPM } from '../src/config';

/** Just enough of Web Audio. Its clock moves only when a test moves it, and it writes down what is started, and when. */
class Param {
  value = 0;
  /** Where it is on its way to. */
  goal: number | null = null;
  setTargetAtTime(goal: number): void {
    this.goal = goal;
  }
  setValueAtTime(): void {}
  exponentialRampToValueAtTime(): void {}
}
class Node {
  readonly gain = new Param();
  readonly frequency = new Param();
  readonly detune = new Param();
  readonly Q = new Param();
  to: unknown = null;
  constructor(private readonly started: { kind: string; at: number }[], private readonly kind: string) {}
  connect<T>(to: T): T {
    this.to = to;
    return to;
  }
  start(at = 0): void {
    this.started.push({ kind: this.kind, at });
  }
  stop(): void {}
}
class Context {
  static made: Context[] = [];
  state = 'running';
  currentTime = 0;
  readonly sampleRate = 100;
  readonly destination = {};
  readonly started: { kind: string; at: number }[] = [];
  readonly nodes: Node[] = [];
  constructor() {
    Context.made.push(this);
  }
  private make(kind: string): Node {
    const node = new Node(this.started, kind);
    this.nodes.push(node);
    return node;
  }
  createGain = (): Node => this.make('gain');
  createDynamicsCompressor = (): Node => this.make('compressor');
  createBiquadFilter = (): Node => this.make('filter');
  createOscillator = (): Node => this.make('tone');
  createBufferSource = (): Node => this.make('noise');
  createBuffer = (_: number, length: number): object => ({ getChannelData: () => new Float32Array(length) });
  resume = async (): Promise<void> => void (this.state = 'running');
  suspend = async (): Promise<void> => void (this.state = 'suspended');
  /** The volume that everything goes through. */
  get volume(): number | null {
    return this.nodes.find(n => n.to === this.nodes.find(c => c.to === this.destination))!.gain.goal;
  }
}

beforeEach(() => {
  Context.made = [];
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('AudioContext', Context);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** An engine that plays, and what it plays on. */
const playing = (): { audio: AudioEngine; ctx: Context } => {
  const audio = new AudioEngine();
  audio.toggle();
  return { audio, ctx: Context.made[0]! };
};
const wait = (seconds: number): unknown => vi.advanceTimersByTime(seconds * 1000);

describe('AudioEngine', () => {
  it('makes nothing before the player wants to hear something', () => {
    const audio = new AudioEngine();
    audio.setHidden(true);
    audio.setHidden(false);
    audio.update(1, 1, false);
    wait(5);
    expect(Context.made).toHaveLength(0);
    expect(audio.toggle()).toBe(true);
    expect(Context.made).toHaveLength(1);
  });

  it('is quiet and rests while the tab is hidden, and goes on when somebody is back', () => {
    const { audio, ctx } = playing();
    expect(ctx.volume).toBeGreaterThan(0);
    audio.setHidden(true);
    expect(ctx.volume).toBe(0);
    wait(5);
    expect(ctx.state).toBe('suspended');
    audio.setHidden(false);
    expect(ctx.state).toBe('running');
    expect(ctx.volume).toBeGreaterThan(0);
    wait(5);
    expect(ctx.state).toBe('running');
  });

  it('stays quiet when somebody comes back to a game without sound', () => {
    const { audio, ctx } = playing();
    expect(audio.toggle()).toBe(false);
    audio.setHidden(true);
    audio.setHidden(false);
    wait(5);
    expect(ctx.volume).toBe(0);
    expect(ctx.state).toBe('suspended');
  });

  it('rests after the sound was switched off, unless it is back on before that', () => {
    const { audio, ctx } = playing();
    audio.toggle();
    wait(5);
    expect(ctx.state).toBe('suspended');
    audio.toggle();
    expect(ctx.state).toBe('running');
    audio.toggle();
    wait(0.1);
    audio.toggle();
    wait(5);
    expect(ctx.state).toBe('running');
  });

  it('has a sound for everything that happens', () => {
    const { audio, ctx } = playing();
    const all: Sfx[] = ['blip', 'coin', 'purr', 'buy', 'hack', 'drop', 'door', 'step', 'splash', 'honk', 'call', 'parcel', 'thanks'];
    for (const kind of all) {
      ctx.started.length = 0;
      audio.sfx(kind);
      expect(ctx.started.length, kind).toBeGreaterThan(0);
    }
  });

  it('forgets the beats it missed, and comes back in on the beat', () => {
    const { audio, ctx } = playing();
    audio.update(0, 1, false);
    const first = ctx.started.at(-1)!;
    expect(first.kind).toBe('tone');
    // An hour without a frame, and then ten seconds with them.
    ctx.started.length = 0;
    ctx.currentTime = 3600;
    audio.update(0, 1, false);
    expect(ctx.started.length).toBeLessThan(4);
    for (let t = 0; t < 10; t += 1 / 60) {
      ctx.currentTime = 3600 + t;
      audio.update(0, 1, false);
    }
    const eighth = 60 / CLUB_BPM / 2;
    const count = (at: number): number => (at - first.at) / eighth;
    for (const { at, kind } of ctx.started) {
      expect(at).toBeGreaterThanOrEqual(3600);
      expect(count(at)).toBeCloseTo(Math.round(count(at)), 5);
      // The drum is on every other one, where it was before.
      if (kind === 'tone') expect(Math.round(count(at)) % 2).toBe(0);
    }
    expect(ctx.started.filter(s => s.kind === 'tone')).toHaveLength(Math.round(10.15 / eighth / 2));
  });
});
