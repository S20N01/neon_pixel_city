/**
 * Orchestrator. Owns the frame loop and wires systems together; contains no
 * rendering or level-building logic of its own.
 */
import * as THREE from 'three';
import { CAMERA, LANDMARKS, PLAYER, RENDER, TIME, type LandmarkId } from '../config';
import type { Input } from '../core/Input';
import { AudioEngine } from '../audio/AudioEngine';
import { InteriorLevel } from '../interiors/InteriorLevel';
import { Renderer } from '../render/Renderer';
import type { Hud } from '../ui/Hud';
import { CityLevel } from '../world/CityLevel';
import { CameraRig } from './CameraRig';
import type { FrameContext, Interactable, Level } from './Level';
import { Player } from './Player';

const NIGHT_HOURS = 9; // 20:00 → 05:00
const FADE_SECONDS = 0.28;

export class Game {
  readonly renderer: Renderer;
  readonly audio = new AudioEngine();
  private readonly player = new Player();
  private readonly rig: CameraRig;
  private readonly city: CityLevel;
  private readonly interiors = new Map<LandmarkId, InteriorLevel>();
  private level: Level;
  private readonly clock = new THREE.Clock(false);
  private time = 0;
  private nightOffset = (TIME.startHour - 20) / NIGHT_HOURS;
  private rainOn = true;
  private rainAmount = 1;
  private fade = 1;
  private fadeDir: -1 | 0 | 1 = -1;
  private onFaded: (() => void) | null = null;
  private manualScale = false;
  private perf = { frames: 0, time: 0, slow: 0 };
  private lastStride = 0;
  private focus: Interactable | null = null;
  private readonly ctx: FrameContext;

  constructor(canvas: HTMLCanvasElement, private readonly input: Input, private readonly hud: Hud) {
    this.renderer = new Renderer(canvas, CAMERA.fov);
    this.rig = new CameraRig(this.renderer.camera);
    this.city = new CityLevel(id => this.enter(id));
    this.hud.buildMap(this.city.layout);
    this.level = this.city;
    this.ctx = { dt: 0, time: 0, night: 0, rain: 1, player: this.player.position, camera: this.renderer.camera };
    this.switchTo(this.city, this.city.spawn.x, this.city.spawn.z, this.city.spawn.yaw);
    // Pre-compile shaders so the first frames don't hitch.
    this.renderer.gl.compile(this.city.scene, this.renderer.camera);
  }

  start(withSound: boolean): void {
    if (withSound && !this.audio.enabled) this.audio.toggle();
    this.input.enabled = true;
    this.clock.start();
    this.hud.toast('WASD MOVE · DRAG LOOK · E INTERACT · H HELP', 5);
    this.renderer.gl.setAnimationLoop(() => this.frame());
  }

  toggleRain(): boolean {
    this.rainOn = !this.rainOn;
    return this.rainOn;
  }

  toggleSound(): boolean {
    return this.audio.toggle();
  }

  cyclePixelScale(): number {
    const scales = RENDER.pixelScales;
    const i = scales.indexOf(this.renderer.scale as (typeof scales)[number]);
    const next = scales[(i + 1) % scales.length]!;
    this.manualScale = true;
    this.renderer.setPixelScale(next);
    return next;
  }

  private frame(): void {
    const raw = this.clock.getDelta();
    const dt = Math.min(raw, 0.05);
    this.time += dt;
    this.input.poll();
    this.handleActions();

    const busy = this.fadeDir !== 0;
    if (!busy) {
      this.player.update(dt, this.input, this.rig.yaw, this.level.world);
    }
    this.rig.update(dt, this.input, this.player.position, this.level.world, this.level.cameraBox);

    const night = (((this.time / TIME.cycleSeconds + this.nightOffset) % 1) + 1) % 1;
    this.rainAmount += ((this.rainOn ? 1 : 0) - this.rainAmount) * (1 - Math.exp(-0.8 * dt));
    const ctx = this.ctx;
    ctx.dt = dt;
    ctx.time = this.time;
    ctx.night = night;
    ctx.rain = this.level === this.city ? this.rainAmount : 0;
    this.level.update(ctx);

    this.updateInteraction(busy);
    this.updateAudio();
    this.updateFade(dt);
    this.updateHud(night);
    this.adaptQuality(raw);

    this.renderer.render(this.level.scene, dt);
    this.input.endFrame();
  }

  private handleActions(): void {
    const i = this.input;
    if (i.consume('rain')) document.getElementById('btn-rain')?.click();
    if (i.consume('sound')) document.getElementById('btn-sound')?.click();
    if (i.consume('pixel')) document.getElementById('btn-pixel')?.click();
    if (i.consume('help')) document.getElementById('btn-help')?.click();
  }

  private updateInteraction(busy: boolean): void {
    let best: Interactable | null = null;
    let bestD = Infinity;
    const p = this.player.position;
    for (const it of this.level.interactables) {
      const d = Math.hypot(it.x - p.x, it.z - p.z);
      if (d < Math.max(it.radius, PLAYER.interactRange * 0.5) && d < bestD) {
        best = it;
        bestD = d;
      }
    }
    this.focus = busy ? null : best;
    this.hud.setPrompt(this.focus?.label ?? null);
    if (this.input.consume('interact') && this.focus) this.focus.use();
  }

  private updateAudio(): void {
    const p = this.player.position;
    let club = 0;
    let muffled = true;
    if (this.level.id === 'club') {
      club = 1;
      muffled = false;
    } else if (this.level === this.city) {
      const door = this.city.landmarkDoors.get('club')!;
      club = Math.max(0, 1 - Math.hypot(door.x - p.x, door.z - p.z) / 45);
    }
    this.audio.update(this.level === this.city ? this.rainAmount : this.rainAmount * 0.25, club, muffled);
    // Footsteps every ~1.3 m of stride.
    if (this.player.stride - this.lastStride > 1.3) {
      this.lastStride = this.player.stride;
      if (this.player.grounded) this.audio.sfx('step');
    }
  }

  private updateHud(night: number): void {
    this.hud.setClock(20 + night * NIGHT_HOURS);
    if (this.level === this.city) {
      this.hud.drawMap(this.player.position.x, this.player.position.z, this.player.yaw, this.rig.yaw, this.city.landmarkDoors.values(), this.time);
    }
  }

  /**
   * Coarsens pixels when frames run long. A hitch (tab hidden, GC pause) voids
   * the sample window, and it takes two slow windows in a row to step down.
   */
  private adaptQuality(rawDt: number): void {
    if (rawDt > 0.25) {
      this.perf.frames = this.perf.time = 0;
      return;
    }
    this.perf.frames++;
    this.perf.time += rawDt;
    if (this.perf.time < 2) return;
    const ms = (this.perf.time / this.perf.frames) * 1000;
    this.perf.frames = this.perf.time = 0;
    this.hud.setFps(1000 / ms, this.renderer.scale);
    if (this.manualScale) return;
    const max = RENDER.pixelScales[RENDER.pixelScales.length - 1];
    this.perf.slow = ms > RENDER.frameBudgetMs ? this.perf.slow + 1 : 0;
    if (this.perf.slow >= 2 && this.renderer.scale < max) {
      this.perf.slow = 0;
      this.renderer.setPixelScale(this.renderer.scale + 1);
      this.hud.setPixelLabel(this.renderer.scale);
      this.hud.toast(`PERFORMANCE MODE · PIXELS ${this.renderer.scale}×`);
    }
  }

  // ── Level transitions ────────────────────────────────────────────────

  private enter(id: LandmarkId): void {
    this.transition(() => {
      let interior = this.interiors.get(id);
      if (!interior) {
        interior = new InteriorLevel(id, {
          exit: () => this.exitTo(id),
          toast: t => this.hud.toast(t),
          sfx: k => this.audio.sfx(k),
          skipTime: h => (this.nightOffset += h / NIGHT_HOURS),
        });
        this.interiors.set(id, interior);
      }
      this.switchTo(interior, interior.spawn.x, interior.spawn.z, interior.spawn.yaw);
      const def = LANDMARKS.find(l => l.id === id)!;
      this.hud.toast(`${def.name} — ${def.subtitle}`);
    });
  }

  private exitTo(id: LandmarkId): void {
    this.transition(() => {
      const lm = this.city.layout.landmarks.find(l => l.def.id === id)!;
      // Camera out on the street looking back at the venue, so it never starts inside the walls.
      this.switchTo(this.city, lm.door.x + lm.front.x * 1.4, lm.door.z + lm.front.z * 1.4, lm.rotY, lm.rotY + Math.PI);
    });
  }

  private transition(swap: () => void): void {
    if (this.fadeDir !== 0) return;
    this.audio.sfx('door');
    this.fadeDir = 1;
    this.onFaded = swap;
  }

  private switchTo(level: Level, x: number, z: number, yaw: number, cameraYaw = yaw): void {
    this.level = level;
    level.scene.add(this.player.root);
    this.player.place(x, z, yaw);
    this.rig.distance = level === this.city ? CAMERA.distance : 3.6;
    this.rig.pitch = level === this.city ? CAMERA.pitch : 0.5;
    this.rig.snap(this.player.position, cameraYaw);
    const b = this.renderer.bloom;
    b.strength = level.bloom.strength;
    b.radius = level.bloom.radius;
    b.threshold = level.bloom.threshold;
    this.hud.setLocation(level === this.city ? 'STREET LEVEL' : level.name);
    this.hud.showMap(level === this.city);
  }

  private updateFade(dt: number): void {
    if (this.fadeDir === 0) return;
    this.fade = THREE.MathUtils.clamp(this.fade + (this.fadeDir * dt) / FADE_SECONDS, 0, 1);
    if (this.fadeDir === 1 && this.fade >= 1) {
      this.onFaded?.();
      this.onFaded = null;
      this.fadeDir = -1;
    } else if (this.fadeDir === -1 && this.fade <= 0) {
      this.fadeDir = 0;
    }
    this.renderer.setFade(this.fade);
  }
}
