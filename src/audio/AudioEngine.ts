/**
 * Fully synthesized soundscape (no audio files):
 *  - a slow synthwave pad cycling a minor progression
 *  - filtered-noise rain whose level follows the rain amount
 *  - the club's kick + hats, muffled through walls by distance
 *  - tiny UI / interaction sound effects
 * Nothing is created until the player opts in (browser autoplay policy).
 */
import { CLUB_BPM } from '../config';

export type Sfx = 'blip' | 'coin' | 'purr' | 'buy' | 'hack' | 'drop' | 'door' | 'step' | 'splash' | 'honk' | 'call' | 'parcel' | 'thanks';

const CHORDS = [
  [57, 60, 64, 67], // Am7
  [53, 57, 60, 64], // Fmaj7
  [55, 59, 62, 65], // G7-ish
  [52, 55, 59, 62], // Em7
];
const midi = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);

/** Mixer levels, 0..1 each (Options → sound). */
export interface Volumes {
  music: number;
  effects: number;
  ambience: number;
}

/** Perceptual fader: half way is about −12 dB, not −6. */
const fader = (v: number): number => v * v;
/** Volume of everything together. */
const LOUD = 0.8;
/** How fast it fades in and out, and how long after that the audio engine goes to rest, in seconds. */
const FADE = 0.15;
const REST = 1;

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  /** Buses under the master: the pad and the club, one-shot effects, the rain bed. */
  private music!: GainNode;
  private effects!: GainNode;
  private ambience!: GainNode;
  private volumes: Volumes = { music: 1, effects: 1, ambience: 1 };
  private padFilter!: BiquadFilterNode;
  private padVoices: OscillatorNode[] = [];
  private rainGain!: GainNode;
  private clubGain!: GainNode;
  private clubFilter!: BiquadFilterNode;
  private noise!: AudioBuffer;
  private chord = 0;
  private nextChordAt = 0;
  private nextBeatAt = 0;
  private beat = 0;
  private on = false;
  private hidden = false;
  private restTimer = 0;

  get enabled(): boolean {
    return this.on;
  }

  toggle(): boolean {
    this.on = !this.on;
    if (this.on && !this.ctx) this.build();
    this.settle();
    return this.on;
  }

  /**
   * The tab was hidden, or somebody looks at it again. Hidden tabs get no
   * frames, so `update` would not be called: one chord would go on forever.
   */
  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.settle();
  }

  /** Fades in or out, whichever it should be now. A silent audio engine rests, which also stops its clock. */
  private settle(): void {
    const { ctx } = this;
    if (!ctx) return;
    const audible = this.on && !this.hidden;
    this.master.gain.setTargetAtTime(audible ? LOUD : 0, ctx.currentTime, FADE);
    window.clearTimeout(this.restTimer);
    if (audible) void ctx.resume();
    else this.restTimer = window.setTimeout(() => void ctx.suspend(), REST * 1000);
  }

  private build(): void {
    const ctx = (this.ctx = new AudioContext());
    const comp = ctx.createDynamicsCompressor();
    comp.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(comp);
    this.music = ctx.createGain();
    this.effects = ctx.createGain();
    this.ambience = ctx.createGain();
    for (const bus of [this.music, this.effects, this.ambience]) bus.connect(this.master);
    this.applyVolumes();

    // Shared white-noise buffer.
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    // Pad: detuned saws through a breathing low-pass.
    this.padFilter = ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.value = 700;
    this.padFilter.Q.value = 2;
    const padGain = ctx.createGain();
    padGain.gain.value = 0.05;
    this.padFilter.connect(padGain).connect(this.music);
    const lfo = ctx.createOscillator();
    const lfoAmt = ctx.createGain();
    lfo.frequency.value = 0.07;
    lfoAmt.gain.value = 380;
    lfo.connect(lfoAmt).connect(this.padFilter.frequency);
    lfo.start();
    for (let i = 0; i < 8; i++) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.detune.value = (i % 2 ? 1 : -1) * 9;
      o.connect(this.padFilter);
      o.start();
      this.padVoices.push(o);
    }
    this.setChord(0, ctx.currentTime);
    this.nextChordAt = ctx.currentTime + 8;

    // Rain bed.
    const rain = ctx.createBufferSource();
    rain.buffer = this.noise;
    rain.loop = true;
    const rf = ctx.createBiquadFilter();
    rf.type = 'bandpass';
    rf.frequency.value = 2400;
    rf.Q.value = 0.4;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    rain.connect(rf).connect(this.rainGain).connect(this.ambience);
    rain.start();

    // Club bus.
    this.clubFilter = ctx.createBiquadFilter();
    this.clubFilter.type = 'lowpass';
    this.clubFilter.frequency.value = 200;
    this.clubGain = ctx.createGain();
    this.clubGain.gain.value = 0;
    this.clubFilter.connect(this.clubGain).connect(this.music);
    this.nextBeatAt = ctx.currentTime + 0.1;
  }

  /**
   * @param rain 0..1
   * @param club 0..1 loudness of the club (1 = inside)
   * @param muffled true when heard through walls
   */
  update(rain: number, club: number, muffled: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.on) return;
    const now = ctx.currentTime;
    this.rainGain.gain.setTargetAtTime(rain * 0.07, now, 0.5);
    this.clubGain.gain.setTargetAtTime(club * 0.9, now, 0.2);
    this.clubFilter.frequency.setTargetAtTime(muffled ? 220 : 9000, now, 0.2);
    if (now >= this.nextChordAt) {
      this.chord = (this.chord + 1) % CHORDS.length;
      this.setChord(this.chord, now);
      this.nextChordAt = now + 8;
    }
    // Look-ahead scheduler for the club beat. After a gap it doesn't catch up, but comes back in on the beat.
    const spb = 60 / CLUB_BPM / 2;
    const missed = Math.max(0, Math.ceil((now - this.nextBeatAt) / spb));
    this.nextBeatAt += missed * spb;
    this.beat += missed;
    while (this.nextBeatAt < now + 0.15) {
      if (club > 0.01) this.scheduleBeat(this.nextBeatAt, this.beat);
      this.nextBeatAt += spb;
      this.beat++;
    }
  }

  /** Sets the mixer levels (kept until the audio starts, then applied). */
  setVolumes(v: Volumes): void {
    this.volumes = { music: v.music, effects: v.effects, ambience: v.ambience };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.music.gain.setTargetAtTime(fader(this.volumes.music), ctx.currentTime, 0.05);
    this.effects.gain.setTargetAtTime(fader(this.volumes.effects), ctx.currentTime, 0.05);
    this.ambience.gain.setTargetAtTime(fader(this.volumes.ambience), ctx.currentTime, 0.05);
  }

  /** @param gain 0..1 extra attenuation, e.g. by distance */
  sfx(kind: Sfx, gain = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.on || gain <= 0.01) return;
    const t = ctx.currentTime;
    const tone = (freq: number, at: number, dur: number, type: OscillatorType = 'square', vol = 0.06): void => {
      vol *= gain;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.setValueAtTime(vol, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g).connect(this.effects);
      o.start(at);
      o.stop(at + dur + 0.02);
    };
    switch (kind) {
      case 'blip':
        tone(880, t, 0.08);
        tone(1320, t + 0.07, 0.1);
        break;
      case 'coin':
        [988, 1319, 1568, 2093].forEach((f, i) => tone(f, t + i * 0.06, 0.12));
        break;
      case 'buy':
        tone(1568, t, 0.1, 'triangle', 0.1);
        tone(2093, t + 0.1, 0.2, 'triangle', 0.1);
        break;
      case 'hack':
        for (let i = 0; i < 8; i++) tone(200 + Math.random() * 1600, t + i * 0.03, 0.03, 'square', 0.03);
        break;
      case 'purr':
        for (let i = 0; i < 10; i++) tone(45, t + i * 0.09, 0.07, 'sawtooth', 0.08);
        break;
      case 'drop': {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.setValueAtTime(400, t);
        o.frequency.exponentialRampToValueAtTime(40, t + 0.6);
        g.gain.setValueAtTime(0.25, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
        o.connect(g).connect(this.effects);
        o.start(t);
        o.stop(t + 0.85);
        break;
      }
      case 'door':
        this.noiseHit(t, 0.35, 900, 0.12, this.effects);
        break;
      case 'step':
        this.noiseHit(t, 0.05, 500 + Math.random() * 200, 0.03 * gain, this.effects);
        break;
      case 'splash':
        // The same step, with water on top of it.
        this.noiseHit(t, 0.05, 450 + Math.random() * 150, 0.026 * gain, this.effects);
        this.noiseHit(t + 0.012, 0.12, 1700 + Math.random() * 900, 0.022 * gain, this.effects);
        break;
      case 'call':
        // Dispatch rings twice, politely.
        for (const at of [t, t + 0.32]) [784, 988, 1175].forEach((f, i) => tone(f, at + i * 0.055, 0.1, 'triangle', 0.09));
        break;
      case 'parcel':
        // Cardboard, and then two notes going up: it's in the box.
        this.noiseHit(t + 0.28, 0.09, 320, 0.2, this.effects);
        this.noiseHit(t + 0.84, 0.07, 240, 0.24, this.effects);
        tone(523, t + 0.86, 0.1, 'triangle', 0.12);
        tone(784, t + 0.95, 0.18, 'triangle', 0.12);
        break;
      case 'thanks':
        [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, t + 0.45 + i * 0.09, i === 4 ? 0.5 : 0.14, 'triangle', 0.13));
        [262, 392].forEach(f => tone(f, t + 0.81, 0.5, 'square', 0.03));
        break;
      case 'honk':
        // Two detuned horns, a short double beep.
        for (const at of [t, t + 0.22]) {
          tone(392, at, 0.16, 'square', 0.035);
          tone(466, at, 0.16, 'sawtooth', 0.025);
        }
        break;
    }
  }

  private setChord(index: number, at: number): void {
    const notes = CHORDS[index]!;
    this.padVoices.forEach((o, i) => o.frequency.setTargetAtTime(midi(notes[i % notes.length]! - (i >= 4 ? 12 : 0)), at, 0.8));
  }

  private scheduleBeat(at: number, step: number): void {
    const ctx = this.ctx!;
    if (step % 2 === 0) {
      // Kick: pitch-swept sine.
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.setValueAtTime(140, at);
      o.frequency.exponentialRampToValueAtTime(45, at + 0.12);
      g.gain.setValueAtTime(0.9, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
      o.connect(g).connect(this.clubFilter);
      o.start(at);
      o.stop(at + 0.32);
    } else {
      this.noiseHit(at, 0.04, 8000, 0.12, this.clubFilter);
    }
    if (step % 8 === 4) this.noiseHit(at, 0.15, 1800, 0.22, this.clubFilter);
  }

  private noiseHit(at: number, dur: number, freq: number, vol: number, dest: AudioNode): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = freq > 3000 ? 'highpass' : 'bandpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(at, Math.random());
    src.stop(at + dur + 0.02);
  }
}
