/**
 * Orchestrator. Owns the frame loop and wires systems together; contains no
 * rendering or level-building logic of its own.
 */
import * as THREE from 'three';
import { AudioEngine } from '../audio/AudioEngine';
import { CAMERA, LANDMARKS, NEON, PLAYER, RENDER, TIME, TITLE_SHOT, type LandmarkId } from '../config';
import { FramePacer } from '../core/FramePacer';
import type { Input } from '../core/Input';
import { cycle, PIXEL_SIZES, type ArtStyle, type Settings, type SettingsStore } from '../core/settings';
import type { InteriorLevel } from '../interiors/InteriorLevel';
import { CUTAWAY } from '../render/cutaway';
import { LOOK } from '../render/glsl';
import { Renderer } from '../render/Renderer';
import { characterAtlas, UMBRELLA_COLORS, umbrellaAtlas } from '../render/sprites';
import { controls } from '../ui/controls';
import type { Hud } from '../ui/Hud';
import { CityLevel } from '../world/CityLevel';
import { PARCELS } from '../world/parcels';
import { STRAYS } from '../world/strays';
import { CameraRig } from './CameraRig';
import { Curtain } from './Curtain';
import { Errands } from './Errands';
import { Found } from './Found';
import type { FrameContext, Interactable, Level } from './Level';
import { PixelGovernor } from './PixelGovernor';
import { Player } from './Player';
import { Rooms } from './Rooms';
import { TitleShot } from './TitleShot';

const NIGHT_HOURS = 9; // 20:00 → 05:00
/** Longest time one frame may move the world by, so that nothing jumps through a wall after a hitch. */
const MAX_STEP = 0.05;

export class Game {
  readonly renderer: Renderer;
  readonly audio = new AudioEngine();
  private readonly player: Player;
  private readonly rig: CameraRig;
  private readonly city: CityLevel;
  private readonly rooms: Rooms;
  private readonly title: TitleShot;
  private readonly curtain = new Curtain();
  private readonly places = new Found('neon-pixel-city:visited', LANDMARKS.map(l => l.id));
  private readonly cats = new Found('neon-pixel-city:cats', STRAYS.map(s => s.name));
  private readonly parcels = new Found('neon-pixel-city:parcels', PARCELS.map(p => p.id));
  private readonly errands: Errands;
  private readonly pacer = new FramePacer(RENDER.maxFps);
  private readonly governor = new PixelGovernor();
  private level: Level;
  /** The title screen is over and the courier listens. */
  private playing = false;
  private time = 0;
  private nightOffset = (TIME.startHour - 20) / NIGHT_HOURS;
  private rainAmount = 1;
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
    this.player.onFootfall = (x, z, force) => {
      const splashed = this.level.footfall?.(x, z, force) ?? false;
      this.audio.sfx(splashed ? 'splash' : 'step', 0.5 + 0.5 * force);
    };

    const toast = (text: string): void => this.hud.toast(text);
    this.city = new CityLevel({ enter: id => this.enter(id), toast, sfx: k => this.audio.sfx(k), pet: i => this.pet(i), cheer: () => this.player.react('cheer') }, sprites);
    this.city.street.onHonk = (x, z) => {
      if (this.level !== this.city || !this.playing) return;
      const p = this.player.position;
      this.audio.sfx('honk', 1 - Math.hypot(x - p.x, z - p.z) / 40);
    };
    this.errands = new Errands(this.city, this.parcels, {
      say: (text, seconds) => this.hud.toast(text, seconds),
      title: (name, line, color, badge) => this.hud.titleCard(name, line, color, badge),
      sfx: kind => this.audio.sfx(kind),
      react: (to, at) => this.player.react(to, at),
      goal: goal => this.hud.setGoal(goal),
      arrived: () => this.showFinds(),
    });
    this.rooms = new Rooms(this.city.mirror, id => ({
      exit: () => this.exitTo(id),
      toast,
      sfx: k => this.audio.sfx(k),
      skipTime: h => (this.nightOffset += h / NIGHT_HOURS),
      news: () => this.errands.news,
    }));
    this.title = new TitleShot(this.renderer.camera, this.city.layout.plaza, window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    this.hud.buildNavigation(this.city.layout, [...this.city.landmarkDoors.values()], this.city.street);
    this.showFinds();
    this.level = this.city;
    this.ctx = { dt: 0, time: 0, night: 0, rain: 1, player: this.player.position, heading: 0, camera: this.renderer.camera, lamp: this.player.lamp, viewHeight: this.renderer.height };
    this.goToSpawn();
    this.applySettings(settings.get(), null);
    settings.subscribe((next, prev) => this.applySettings(next, prev));
    document.addEventListener('visibilitychange', () => this.audio.setHidden(document.hidden));
  }

  /** Settles when the city can be shown. */
  prepare(): Promise<void> {
    return this.renderer.prepare(this.city.scene, this.city.air);
  }

  /** Starts rendering the slow orbit that sits behind the title screen. */
  attract(): void {
    this.renderer.gl.setAnimationLoop(now => {
      if (this.pacer.tick(now)) this.frame(this.pacer.delta);
    });
  }

  /** Leaves the title screen. */
  start(): void {
    const begin = (): void => {
      this.playing = true;
      document.body.classList.remove('attract');
      this.input.enabled = true;
      this.goToSpawn();
      this.player.react('hello');
      this.hud.toast(controls().intro, 6);
    };
    if (this.title.still) {
      this.curtain.change(() => {
        begin();
        this.title.land();
      });
    } else {
      begin();
      this.title.leave();
    }
    // Fetch the rooms once the street is up, so doors open instantly.
    window.setTimeout(() => void this.rooms.load().catch(() => undefined), 2500);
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
    return { fps: this.governor.fps, scale: this.renderer.scale };
  }

  /** The Options menu or the big map is open: the courier stands still, the city keeps going behind it. */
  setMenuOpen(open: boolean): void {
    this.input.release();
    this.input.enabled = !open && this.playing;
  }

  // ── Every frame ──────────────────────────────────────────────────────

  /** Moves the game on by `elapsed` seconds and draws it. */
  private frame(elapsed: number): void {
    const dt = Math.min(elapsed, MAX_STEP);
    this.time += dt;
    this.input.poll(dt);

    const busy = this.curtain.busy || !this.playing;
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
    if (this.playing) this.rig.update(dt, this.input, this.player, this.level);
    if (this.title.landed < 1) this.title.update(dt, this.time, this.rig.focus);
    this.updateLens();

    const night = (((this.time / TIME.cycleSeconds + this.nightOffset) % 1) + 1) % 1;
    const ctx = this.ctx;
    ctx.dt = dt;
    ctx.time = this.time;
    ctx.night = night;
    ctx.rain = inCity ? this.rainAmount : 0;
    ctx.viewHeight = this.renderer.height;
    ctx.heading = this.player.yaw;
    if (this.playing) this.errands.update(dt);
    const { goal } = this.errands;
    this.player.goal = inCity && goal?.carrying ? goal : null;
    this.level.update(ctx);

    this.updateInteraction(busy);
    this.updateAudio();
    // Once it is black there is nothing to see. The time goes to whatever is being built behind the curtain.
    const black = this.curtain.shade === 1;
    this.curtain.update(dt);
    this.updateHud(night);
    this.adaptQuality(elapsed);
    this.input.endFrame();
    if (black && this.curtain.shade === 1) return;
    this.renderer.setFade(this.curtain.shade);
    this.level.prepass?.(this.renderer.gl, this.renderer.camera);
    this.renderer.render(this.level.scene, dt, this.level.air);
  }

  /** Points the see-through window and the depth-of-field focus at what matters. */
  private updateLens(): void {
    const cam = this.renderer.camera;
    const { view } = this.level;
    const p = this.player.position;
    const courier = CUTAWAY.uCutB.value.set(p.x, p.y + this.player.ground + 1, p.z);
    CUTAWAY.uCutA.value.copy(cam.position);
    // Nothing stands in the way of the title shot.
    const k = this.title.landed;
    CUTAWAY.uCutR.value.fromArray(view.window).multiplyScalar(k);
    CUTAWAY.uCutNear.value.fromArray(view.nearFade);
    const { lerp } = THREE.MathUtils;
    this.renderer.setLens(
      lerp(TITLE_SHOT.radius, cam.position.distanceTo(courier), k),
      lerp(TITLE_SHOT.focusRange, view.focusRange, k),
      lerp(TITLE_SHOT.tilt, view.tilt, k),
    );
  }

  /** Offers whatever is in reach, and uses it on request. */
  private updateInteraction(busy: boolean): void {
    const p = this.player.position;
    let best: Interactable | null = null;
    let bestD = Infinity;
    if (!busy) {
      for (const it of this.level.interactables) {
        const d = Math.hypot(it.x - p.x, it.z - p.z);
        if (d < Math.max(it.radius, PLAYER.interactRange * 0.5) && d < bestD) {
          best = it;
          bestD = d;
        }
      }
    }
    this.focus = this.player.interest = best;
    this.hud.setPrompt(best?.label ?? null);
    if (this.input.consume('interact')) this.focus?.use();
  }

  private updateAudio(): void {
    const inClub = this.level.id === 'club';
    const inCity = this.level === this.city;
    let club = inClub ? 1 : 0;
    if (inCity && this.playing) {
      const door = this.city.landmarkDoors.get('club')!;
      const p = this.player.position;
      club = Math.max(0, 1 - Math.hypot(door.x - p.x, door.z - p.z) / 45);
    }
    this.audio.update(inCity ? this.rainAmount : this.rainAmount * 0.25, club, !inClub);
  }

  private updateHud(night: number): void {
    this.hud.setClock(20 + night * NIGHT_HOURS);
    if (!this.playing) return;
    // Inside one of the places, the map shows its door.
    const door = this.city.landmarkDoors.get(this.level.id as LandmarkId);
    const { x, z } = door ?? this.player.position;
    this.hud.updateNavigation({ x, z, heading: this.player.yaw, view: this.rig.yaw, inside: door !== undefined }, this.time);
  }

  // ── Picture quality ──────────────────────────────────────────────────

  /** Applies settings that changed since `prev` (everything when `prev` is null). */
  private applySettings(s: Readonly<Settings>, prev: Readonly<Settings> | null): void {
    const changed = (...keys: (keyof Settings)[]): boolean => !prev || keys.some(k => s[k] !== prev[k]);
    const pixel3d = s.style === 'pixel3d';
    if (changed('style')) {
      this.player.setStyle(pixel3d ? 'model' : 'sprite');
      LOOK.uBands.value = pixel3d ? 1 : 0;
      this.renderer.setTargetHeight(pixel3d ? RENDER.targetHeight : RENDER.hd2dTargetHeight);
    }
    if (changed('pixel')) {
      this.renderer.setPixels(s.pixel === 'auto' ? null : s.pixel);
      this.hud.setPixelLabel(s.pixel);
    }
    if (changed('style', 'pixel')) this.governor.reset();
    // Ink outlines belong to the 3D look; the HD-2D sprites have their own.
    this.renderer.setOutlines(pixel3d && s.outlines ? 1 : 0);
    if (changed('glow')) this.applyBloom();
    this.city.mirror.enabled = s.reflections;
    this.renderer.setLensBlur(s.lens);
    this.renderer.setFilm(s.film);
    this.audio.setVolumes(s);
    this.input.lookSpeed = s.lookSpeed;
    this.input.invertY = s.invertY;
    this.rig.autoTurn = s.autoTurn;
    this.hud.setPrefs(s);
    this.pacer.setMaxFps(s.fpsCap);
  }

  /** Each level has its own bloom; the player's glow setting scales it. */
  private applyBloom(): void {
    const { strength, threshold } = this.level.bloom;
    this.renderer.bloom.strength = strength * this.settings.get().glow;
    this.renderer.bloom.threshold = threshold;
  }

  private adaptQuality(elapsed: number): void {
    const verdict = this.governor.frame(elapsed, this.pacer.targetFps);
    if (verdict === null) return;
    this.hud.setFps(this.governor.fps, this.renderer.scale);
    if (verdict === 0 || !this.renderer.adapt(verdict)) return;
    this.governor.reset();
    if (verdict === 1) this.hud.toast(`PERFORMANCE MODE · PIXELS ${this.renderer.scale}×`);
  }

  // ── From one place to another ────────────────────────────────────────

  private enter(id: LandmarkId): void {
    // Normally here already; if not, it can load while the curtain closes.
    void this.rooms.load().catch(() => undefined);
    this.goThroughDoor(async () => {
      try {
        const room = await this.rooms.get(id);
        this.showRoom(id, room);
        // The courier is in there now, and brings a light: that is part of how surfaces are drawn.
        await this.renderer.prepare(room.scene);
      } catch (err) {
        console.error(err);
        this.hud.toast('THE DOOR IS STUCK · CHECK YOUR CONNECTION');
      }
    });
  }

  private showRoom(id: LandmarkId, room: InteriorLevel): void {
    this.switchTo(room, room.spawn.x, room.spawn.z, room.spawn.yaw);
    let badge: string | undefined;
    if (this.places.add(id)) {
      this.showFinds();
      this.player.react('cheer');
      badge = this.places.complete ? 'ALL SIX PLACES FOUND · YOU GET A NEW UMBRELLA' : `NEW PLACE · ${this.places.tally}`;
    }
    this.hud.titleCard(room.def.name, room.def.subtitle, NEON[room.def.color], badge);
  }

  private pet(index: number): void {
    const { name, fur, says } = STRAYS[index]!;
    this.audio.sfx('purr');
    this.player.react('pet', this.city.layout.strays[index]);
    if (!this.cats.add(name)) return this.hud.toast(`${name} · ${says}`);
    this.showFinds();
    this.hud.titleCard(name, says, fur, this.cats.complete ? 'EVERY CAT KNOWS YOU · SOMEBODY IS COMING ALONG' : `NEW FRIEND · ${this.cats.tally}`);
  }

  /** Counts what was found and delivered, and hands out what that is worth: all cats a kitten, all places an umbrella, all parcels new shoes. */
  private showFinds(): void {
    this.hud.setFinds(this.places, this.cats, this.parcels);
    this.player.setRewards({ kitten: this.cats.complete, sunset: this.places.complete, shoes: this.parcels.complete });
  }

  private exitTo(id: LandmarkId): void {
    this.goThroughDoor(() => {
      const place = this.city.layout.landmarks.find(l => l.def.id === id)!;
      // Camera out on the street looking back at the venue, so it never starts inside the walls.
      this.switchTo(this.city, place.door.x + place.front.x * 1.4, place.door.z + place.front.z * 1.4, place.rotY, place.rotY + Math.PI);
    });
  }

  private goThroughDoor(swap: () => void | Promise<void>): void {
    if (this.curtain.change(swap)) this.audio.sfx('door');
  }

  private goToSpawn(): void {
    const { x, z, yaw } = this.city.spawn;
    this.switchTo(this.city, x, z, yaw);
  }

  private switchTo(level: Level, x: number, z: number, yaw: number, cameraYaw = yaw): void {
    this.level = level;
    if (level !== this.city) this.title.land();
    level.scene.add(this.player.root);
    this.player.ground = level.groundAt(x, z);
    this.player.place(x, z, yaw);
    this.player.useLights(level.scene);
    this.rig.setView(level.view);
    this.rig.snap(this.player, cameraYaw, level);
    this.applyBloom();
    this.hud.setLocation(level.name);
    this.hud.showMap(level === this.city);
  }
}
