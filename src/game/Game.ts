/**
 * Orchestrator. Owns the frame loop and wires systems together; contains no
 * rendering or level-building logic of its own.
 */
import * as THREE from 'three';
import { CAMERA, LANDMARKS, NEON, PLAYER, RENDER, TIME, type LandmarkId } from '../config';
import { FrameLimiter } from '../core/FrameLimiter';
import type { Input } from '../core/Input';
import { cycle, PIXEL_SIZES, type ArtStyle, type Settings, type SettingsStore } from '../core/settings';
import { AudioEngine } from '../audio/AudioEngine';
import type { InteriorLevel } from '../interiors/InteriorLevel';
import { CUTAWAY, LOOK } from '../render/materials';
import { Renderer } from '../render/Renderer';
import { characterAtlas, UMBRELLA_COLORS, umbrellaAtlas } from '../render/sprites';
import { neonEnvironment } from '../render/textures';
import type { Hud } from '../ui/Hud';
import { CityLevel } from '../world/CityLevel';
import { CameraRig } from './CameraRig';
import type { FrameContext, Interactable, Level } from './Level';
import { Player } from './Player';

const NIGHT_HOURS = 9; // 20:00 → 05:00
const FADE_SECONDS = 0.28;
const VISITED_KEY = 'neon-pixel-city:visited';

type Mode = 'attract' | 'play';
type InteriorModule = typeof import('../interiors/InteriorLevel');

export class Game {
  readonly renderer: Renderer;
  readonly audio = new AudioEngine();
  private readonly player: Player;
  private readonly rig: CameraRig;
  private readonly city: CityLevel;
  private readonly interiors = new Map<LandmarkId, InteriorLevel>();
  /** Interiors are a separate chunk, fetched after the game starts. */
  private interiorModule: Promise<InteriorModule> | null = null;
  /** Keeps the screen black while a level is still loading. */
  private holdFade = false;
  private readonly attractTarget = new THREE.Vector3();
  private readonly limiter = new FrameLimiter(RENDER.maxFps);
  private readonly visited: Set<LandmarkId>;
  private level: Level;
  private mode: Mode = 'attract';
  private readonly clock = new THREE.Clock(false);
  private time = 0;
  private nightOffset = (TIME.startHour - 20) / NIGHT_HOURS;
  private rainAmount = 1;
  private fade = 1;
  private fadeDir: -1 | 0 | 1 = -1;
  private onFaded: (() => void) | null = null;
  /** The player fixed the pixel size (Options); otherwise the game adapts it to the frame rate. */
  private manualScale = false;
  /** Each level's own bloom, before the player's glow setting scales it. */
  private levelBloom = 0.85;
  /** Called on Esc / O (the Options menu lives in the UI layer). */
  onMenu: (() => void) | null = null;
  private readonly perf = { frames: 0, time: 0, slow: 0, fast: 0, fps: 0 };
  private focus: Interactable | null = null;
  private readonly ctx: FrameContext;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly input: Input,
    private readonly hud: Hud,
    private readonly settings: SettingsStore,
  ) {
    this.renderer = new Renderer(canvas, CAMERA.street.fov);
    this.rig = new CameraRig(this.renderer.camera);
    // One atlas pair shared by the courier and every pedestrian.
    const sprites = { characters: characterAtlas(), umbrellas: umbrellaAtlas(UMBRELLA_COLORS) };
    this.player = new Player(sprites.characters, sprites.umbrellas);
    this.city = new CityLevel(id => this.enter(id), neonEnvironment(this.renderer.gl), sprites);
    this.city.street.onHonk = (x, z) => {
      if (this.level !== this.city || this.mode !== 'play') return;
      const p = this.player.position;
      this.audio.sfx('honk', 1 - Math.hypot(x - p.x, z - p.z) / 40);
    };
    this.player.onFootfall = (x, z, force) => {
      const splashed = this.level.footfall?.(x, z, force) ?? false;
      this.audio.sfx(splashed ? 'splash' : 'step', 0.5 + 0.5 * force);
    };
    this.hud.buildNavigation(this.city.layout, [...this.city.landmarkDoors.values()]);
    this.visited = loadVisited();
    this.hud.setVisited(this.visited, LANDMARKS.length);
    this.level = this.city;
    this.ctx = { dt: 0, time: 0, night: 0, rain: 1, player: this.player.position, camera: this.renderer.camera, viewHeight: this.renderer.height };
    this.switchTo(this.city, this.city.spawn.x, this.city.spawn.z, this.city.spawn.yaw);
    this.applySettings(settings.get(), null);
    settings.subscribe((next, prev) => this.applySettings(next, prev));
    // Pre-compile shaders so the first frames don't hitch.
    this.renderer.gl.compile(this.city.scene, this.renderer.camera);
  }

  /** Starts rendering the slow fly-over that sits behind the title screen. */
  attract(): void {
    document.body.classList.add('attract');
    this.clock.start();
    this.renderer.gl.setAnimationLoop(now => this.frame(now));
  }

  start(): void {
    this.transition(() => {
      this.mode = 'play';
      document.body.classList.remove('attract');
      this.input.enabled = true;
      this.switchTo(this.city, this.city.spawn.x, this.city.spawn.z, this.city.spawn.yaw);
      this.hud.toast('WASD MOVE · DRAG LOOK · E INTERACT · ESC OPTIONS', 6);
    }, false);
    // Warm the interiors chunk once the street is up, so doors open instantly.
    window.setTimeout(() => void this.loadInteriors().catch(() => undefined), 2500);
  }

  /** V: switches between the pixelated-3D and HD-2D art styles. */
  toggleLook(): void {
    const style: ArtStyle = this.settings.get().style === 'pixel3d' ? 'hd2d' : 'pixel3d';
    this.settings.set({ style });
    this.hud.toast(style === 'pixel3d' ? 'ART STYLE · PIXELATED 3D' : 'ART STYLE · HD-2D SPRITES');
  }

  toggleRain(): void {
    this.settings.set({ rain: !this.settings.get().rain });
  }

  toggleSound(): boolean {
    return this.audio.toggle();
  }

  get soundOn(): boolean {
    return this.audio.enabled;
  }

  /** P: auto → 1× → 2× → 3× → 4× → auto. */
  cyclePixelScale(): void {
    this.settings.set({ pixel: cycle(PIXEL_SIZES, this.settings.get().pixel) });
  }

  /** Last measured frame rate, and the pixel scale it was measured at. */
  get stats(): { fps: number; scale: number } {
    return { fps: this.perf.fps, scale: this.renderer.scale };
  }

  /** The Options menu is open: the courier stands still, the city keeps going behind it. */
  setMenuOpen(open: boolean): void {
    this.input.release();
    this.input.enabled = !open && this.mode === 'play';
  }

  /** Applies settings that changed since `prev` (everything when `prev` is null). */
  private applySettings(s: Readonly<Settings>, prev: Readonly<Settings> | null): void {
    const changed = (...keys: (keyof Settings)[]): boolean => !prev || keys.some(k => s[k] !== prev[k]);
    const pixel3d = s.style === 'pixel3d';
    if (changed('style')) {
      this.player.setStyle(pixel3d ? 'model' : 'sprite');
      LOOK.uBands.value = pixel3d ? 1 : 0;
      this.renderer.setTargetHeight(pixel3d ? RENDER.targetHeight : RENDER.hd2dTargetHeight);
    }
    if (changed('style', 'pixel')) {
      this.manualScale = s.pixel !== 'auto';
      this.setScale(s.pixel === 'auto' ? this.renderer.baseScale : s.pixel);
    }
    // Ink outlines belong to the 3D look; the HD-2D sprites have their own.
    this.renderer.setOutlines(pixel3d && s.outlines ? 1 : 0);
    if (changed('glow')) this.applyBloom();
    this.city.mirror.enabled = s.reflections;
    this.renderer.setLensBlur(s.lens);
    this.renderer.setFilm(s.film);
    this.audio.setVolumes(s);
    this.input.lookSpeed = s.lookSpeed;
    this.input.invertY = s.invertY;
    this.hud.setPrefs(s);
    this.limiter.setMaxFps(s.fpsCap);
  }

  private applyBloom(): void {
    this.renderer.bloom.strength = this.levelBloom * this.settings.get().glow;
  }

  private frame(now: number): void {
    if (!this.limiter.shouldRender(now)) return;
    const raw = this.clock.getDelta();
    const dt = Math.min(raw, 0.05);
    this.time += dt;
    this.input.poll();
    this.handleActions();

    const busy = this.fadeDir !== 0 || this.holdFade || this.mode === 'attract';
    const inCity = this.level === this.city;
    const p = this.player.position;
    this.rainAmount += ((this.settings.get().rain ? 1 : 0) - this.rainAmount) * (1 - Math.exp(-0.8 * dt));
    if (!busy) {
      this.player.update(dt, this.input, this.rig.yaw, this.level.world);
      if (inCity) this.city.street.resolve(p, PLAYER.radius);
    }
    this.player.ground = this.level.groundAt(p.x, p.z);
    this.player.setRain(inCity ? this.rainAmount : 0, dt);
    this.player.sync(dt);
    if (this.mode === 'attract') this.flyOver();
    else this.rig.update(dt, this.input, p, this.level.world, this.level.cameraBox);
    this.updateLens();

    const night = (((this.time / TIME.cycleSeconds + this.nightOffset) % 1) + 1) % 1;
    const ctx = this.ctx;
    ctx.dt = dt;
    ctx.time = this.time;
    ctx.night = night;
    ctx.rain = inCity ? this.rainAmount : 0;
    ctx.viewHeight = this.renderer.height;
    this.level.update(ctx);

    this.updateInteraction(busy);
    this.updateAudio();
    this.updateFade(dt);
    this.updateHud(night);
    this.adaptQuality(raw);

    this.level.prepass?.(this.renderer.gl, this.renderer.camera);
    this.renderer.render(this.level.scene, dt);
    this.input.endFrame();
  }

  /**
   * Title-screen shot: a slow telephoto crane along the avenue south of the
   * plaza, focused on the street like a tilt-shift miniature. Hard cut on loop.
   */
  private flyOver(): void {
    const cam = this.renderer.camera;
    const L = this.city.layout;
    const z = L.roadLines[Math.floor(L.roadLines.length / 2)]!;
    const span = L.extent * 0.7;
    // Glide west down the avenue; the crane trails above the roadway itself,
    // so no building ever comes between it and the street.
    const x = span / 2 - ((this.time * 2.4) % span);
    const yaw = Math.PI / 2 + Math.sin(this.time * 0.09) * 0.14;
    const pitch = 0.62;
    const d = 30;
    this.attractTarget.set(x, 1, z + 3);
    cam.position.set(
      x + Math.sin(yaw) * Math.cos(pitch) * d,
      1 + Math.sin(pitch) * d,
      z + 3 + Math.cos(yaw) * Math.cos(pitch) * d,
    );
    cam.lookAt(this.attractTarget);
  }

  /** Points the cutaway capsule and the depth-of-field focus at what matters. */
  private updateLens(): void {
    const cam = this.renderer.camera;
    const view = this.level.view;
    const b = CUTAWAY.uCutB.value;
    if (this.mode === 'attract') {
      b.copy(this.attractTarget);
      CUTAWAY.uCutR.value = view.cutaway * 1.6;
    } else {
      const p = this.player.position;
      b.set(p.x, p.y + this.player.ground + 1, p.z);
      CUTAWAY.uCutR.value = view.collide ? 0 : view.cutaway;
    }
    CUTAWAY.uCutA.value.copy(cam.position);
    this.renderer.setLens(cam.position.distanceTo(b), this.mode === 'attract' ? 7 : view.focusRange, view.tilt);
  }

  private handleActions(): void {
    const i = this.input;
    if (i.consume('rain')) document.getElementById('btn-rain')?.click();
    if (i.consume('sound')) document.getElementById('btn-sound')?.click();
    if (i.consume('pixel')) document.getElementById('btn-pixel')?.click();
    if (i.consume('help')) document.getElementById('btn-help')?.click();
    if (i.consume('look')) this.toggleLook();
    if (i.consume('menu')) this.onMenu?.();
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
    } else if (this.level === this.city && this.mode === 'play') {
      const door = this.city.landmarkDoors.get('club')!;
      club = Math.max(0, 1 - Math.hypot(door.x - p.x, door.z - p.z) / 45);
    }
    this.audio.update(this.level === this.city ? this.rainAmount : this.rainAmount * 0.25, club, muffled);
  }

  private updateHud(night: number): void {
    this.hud.setClock(20 + night * NIGHT_HOURS);
    if (this.level === this.city && this.mode === 'play') {
      const p = this.player.position;
      this.hud.updateNavigation(p.x, p.z, this.player.yaw, this.rig.yaw, this.time);
    }
  }

  /**
   * Keeps the game between RENDER.minFps (scaled to the FPS limit in use) and
   * the cap: two slow sample windows in a row make pixels chunkier; a long run
   * of windows right at the cap lets detail come back (never finer than the default).
   * A hitch (tab hidden, GC pause) voids the window.
   */
  private adaptQuality(rawDt: number): void {
    if (rawDt > 0.25) {
      this.perf.frames = this.perf.time = 0;
      return;
    }
    this.perf.frames++;
    this.perf.time += rawDt;
    if (this.perf.time < 2) return;
    const fps = (this.perf.fps = this.perf.frames / this.perf.time);
    this.perf.frames = this.perf.time = 0;
    this.hud.setFps(fps, this.renderer.scale);
    if (this.manualScale) return;

    const scales = RENDER.pixelScales;
    const scale = this.renderer.scale;
    const cap = this.limiter.maxFps;
    // The floor follows the player's FPS limit, or a 30 FPS cap would always count as slow.
    this.perf.slow = fps < RENDER.minFps * (cap / RENDER.maxFps) ? this.perf.slow + 1 : 0;
    this.perf.fast = fps > cap * 0.97 ? this.perf.fast + 1 : 0;
    if (this.perf.slow >= 2 && scale < scales[scales.length - 1]!) {
      this.setScale(scale + 1);
      this.hud.toast(`PERFORMANCE MODE · PIXELS ${scale + 1}×`);
    } else if (this.perf.fast >= 8 && scale > this.renderer.baseScale) {
      this.setScale(scale - 1);
    }
  }

  private setScale(scale: number): void {
    this.perf.slow = this.perf.fast = 0;
    this.renderer.setPixelScale(scale);
    this.hud.setPixelLabel(scale, !this.manualScale);
  }

  // ── Level transitions ────────────────────────────────────────────────

  private loadInteriors(): Promise<InteriorModule> {
    this.interiorModule ??= import('../interiors/InteriorLevel').catch((err: unknown) => {
      this.interiorModule = null; // allow a retry
      throw err;
    });
    return this.interiorModule;
  }

  private enter(id: LandmarkId): void {
    const module = this.loadInteriors();
    this.transition(() => {
      // Hold on black until the interiors chunk is here (normally it already is).
      this.holdFade = true;
      module
        .then(({ InteriorLevel }) => {
          let interior = this.interiors.get(id);
          if (!interior) {
            interior = new InteriorLevel(id, {
              exit: () => this.exitTo(id),
              toast: t => this.hud.toast(t),
              sfx: k => this.audio.sfx(k),
              skipTime: h => (this.nightOffset += h / NIGHT_HOURS),
            }, this.city.mirror);
            this.renderer.gl.compile(interior.scene, this.renderer.camera);
            this.interiors.set(id, interior);
          }
          this.showInterior(id, interior);
        })
        .catch(() => this.hud.toast('THE DOOR IS STUCK · CHECK YOUR CONNECTION'))
        .finally(() => {
          this.holdFade = false;
          this.fadeDir = -1;
        });
    });
  }

  private showInterior(id: LandmarkId, interior: InteriorLevel): void {
    this.switchTo(interior, interior.spawn.x, interior.spawn.z, interior.spawn.yaw);
    const def = LANDMARKS.find(l => l.id === id)!;
    const first = !this.visited.has(id);
    if (first) {
      this.visited.add(id);
      saveVisited(this.visited);
      this.hud.setVisited(this.visited, LANDMARKS.length);
    }
    const badge = first
      ? this.visited.size === LANDMARKS.length
        ? 'ALL SIX PLACES FOUND · THE CITY IS YOURS'
        : `NEW PLACE · ${this.visited.size}/${LANDMARKS.length}`
      : undefined;
    this.hud.titleCard(def.name, def.subtitle, NEON[def.color], badge);
  }

  private exitTo(id: LandmarkId): void {
    this.transition(() => {
      const lm = this.city.layout.landmarks.find(l => l.def.id === id)!;
      // Camera out on the street looking back at the venue, so it never starts inside the walls.
      this.switchTo(this.city, lm.door.x + lm.front.x * 1.4, lm.door.z + lm.front.z * 1.4, lm.rotY, lm.rotY + Math.PI);
    });
  }

  private transition(swap: () => void, sound = true): void {
    if (this.fadeDir === 1) return;
    if (sound) this.audio.sfx('door');
    this.fadeDir = 1;
    this.onFaded = swap;
  }

  private switchTo(level: Level, x: number, z: number, yaw: number, cameraYaw = yaw): void {
    this.level = level;
    level.scene.add(this.player.root);
    this.player.ground = level.groundAt(x, z);
    this.player.place(x, z, yaw);
    this.player.useLights(level.scene);
    this.rig.setView(level.view);
    this.rig.snap(this.player.position, cameraYaw);
    const b = this.renderer.bloom;
    this.levelBloom = level.bloom.strength;
    this.applyBloom();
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
      // A loading swap keeps the screen black and starts the fade-in itself.
      this.fadeDir = this.holdFade ? 0 : -1;
    } else if (this.fadeDir === -1 && this.fade <= 0) {
      this.fadeDir = 0;
    }
    this.renderer.setFade(this.fade);
  }
}

function loadVisited(): Set<LandmarkId> {
  try {
    const ids = JSON.parse(localStorage.getItem(VISITED_KEY) ?? '[]') as string[];
    return new Set(LANDMARKS.map(l => l.id).filter(id => ids.includes(id)));
  } catch {
    return new Set();
  }
}

function saveVisited(v: Set<LandmarkId>): void {
  try {
    localStorage.setItem(VISITED_KEY, JSON.stringify([...v]));
  } catch {
    /* Private mode or storage blocked: progress just isn't remembered. */
  }
}
