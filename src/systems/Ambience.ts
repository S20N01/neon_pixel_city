import Phaser from 'phaser';
import { GAME } from '../config/game';

const NIGHT_BANDS = [0x11152e, 0x20264a, 0x34365c, 0x27294d, 0x171b38, 0x090b20];
export class Ambience {
  private overlay: Phaser.GameObjects.Rectangle;
  private rain: Phaser.GameObjects.Group;
  private enabled = false;
  private elapsed = 0;
  private audio: AudioContext | null = null;
  private oscillator: OscillatorNode | null = null;
  private gain: GainNode | null = null;
  private audioEnabled = false;
  constructor(scene: Phaser.Scene) {
    this.overlay = scene.add.rectangle(160, 90, 320, 180, 0x090b20, 0).setScrollFactor(0).setDepth(80);
    this.rain = scene.add.group({ defaultKey: 'rain-drop', maxSize: GAME.maxRainParticles });
    const g = scene.make.graphics({ x: 0, y: 0 }); g.fillStyle(GAME.palette.cyan); g.fillRect(0, 0, 1, 3); g.generateTexture('rain-drop', 1, 3); g.destroy();
  }
  setRain(value: boolean): void { this.enabled = value; }
  toggleRain(): boolean { this.enabled = !this.enabled; return this.enabled; }
  get rainOn(): boolean { return this.enabled; }
  toggleAudio(): boolean {
    this.audioEnabled = !this.audioEnabled;
    if (this.audioEnabled) this.startAudio(); else this.stopAudio();
    return this.audioEnabled;
  }
  get audioOn(): boolean { return this.audioEnabled; }
  private startAudio(): void {
    if (this.audio) { void this.audio.resume(); return; }
    const AudioContextClass = window.AudioContext;
    this.audio = new AudioContextClass(); this.oscillator = this.audio.createOscillator(); this.gain = this.audio.createGain();
    this.oscillator.type = 'square'; this.oscillator.frequency.value = 55; this.gain.gain.value = 0.012;
    this.oscillator.connect(this.gain); this.gain.connect(this.audio.destination); this.oscillator.start();
  }
  private stopAudio(): void { if (this.gain) this.gain.gain.value = 0; }
  update(delta: number): void {
    this.elapsed = (this.elapsed + delta) % GAME.dayCycleMs;
    const phase = this.elapsed / GAME.dayCycleMs;
    const band = Math.min(NIGHT_BANDS.length - 1, Math.floor(phase * NIGHT_BANDS.length));
    this.overlay.setFillStyle(NIGHT_BANDS[band], phase > 0.2 && phase < 0.82 ? 0.12 : 0.28);
    if (this.oscillator && this.audioEnabled) this.oscillator.frequency.setTargetAtTime(48 + Math.sin(this.elapsed / 9000) * 8, this.audio?.currentTime ?? 0, 0.2);
    if (this.enabled) {
      for (let i = 0; i < 3; i++) {
        const drop = this.rain.get(Phaser.Math.Between(0, 320), -4, 'rain-drop') as Phaser.GameObjects.Image | null;
        if (drop) { drop.setActive(true).setVisible(true).setAlpha(0.45 + Math.random() * 0.3).setDepth(70); drop.setData('speed', 100 + Math.random() * 90); }
      }
    }
    this.rain.children.iterate(child => {
      const drop = child as Phaser.GameObjects.Image;
      if (!drop.active) return null;
      drop.y += (drop.getData('speed') as number) * delta / 1000;
      if (drop.y > 184) { drop.setActive(false).setVisible(false); }
      return null;
    });
  }
  get clockLabel(): string { const minutes = Math.floor((this.elapsed / GAME.dayCycleMs) * 24 * 60); return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`; }
  destroy(): void { this.stopAudio(); void this.audio?.close(); }
}
