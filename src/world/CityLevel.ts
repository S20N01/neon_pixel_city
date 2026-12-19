/**
 * The street level. Turns the pure CityLayout into GPU-friendly geometry:
 * repeated things (towers, lamps, signs, props) are InstancedMeshes, so the
 * whole city renders in a few dozen draw calls. The living parts (signals,
 * cars, pedestrians) are owned by StreetLife.
 */
import * as THREE from 'three';
import { CAMERA, CITY, LANDMARKS, NEON, type LandmarkId } from '../config';
import { CollisionWorld } from '../core/Collision';
import { Rng } from '../core/rng';
import type { FrameContext, Interactable, Level } from '../game/Level';
import { instanced } from '../render/geometry';
import { createPaintedMaterial, createScreenMaterial, createSkyMaterial, createSteamMaterial, createTowerMaterial, dissolve, LIVE_KIND, POOL_LIGHTS } from '../render/materials';
import { asphaltTexture, pavingTexture } from '../render/pixelTextures';
import type { SpriteAtlas } from '../render/sprites';
import { bannerTextures, billboardTextures, neonColor, neonSignTexture, puddleTexture } from '../render/textures';
import { createGroundMaterial, createLightPoolMaterial, MIRROR_LAYER, StreetMirror } from '../render/wetGround';
import { BANNER_VARIANTS, BILLBOARD_VARIANTS, generateCity, groundHeight, SIDEWALK_HEIGHT, type CityLayout, type LandmarkPlacement } from './cityLayout';
import { DETAILED_BIT, FACADE } from './facade';
import { buildFacadeDetail } from './FacadeDetail';
import { generateFacadeDetail, isDetailed } from './facadeLayout';
import { Rain } from './Rain';
import { StreetLife } from './StreetLife';
import { buildStreetProps } from './StreetProps';
import { Traffic } from './Traffic';
import { FRONT, FRONT_ROWS, paintFront, paintLantern } from './venueFronts';

const SCRATCH = new THREE.Color();
/** Anything taller than this can get between the lens and the courier. */
const HEAD_HEIGHT = 2.2;
/** Anything taller than this stands in the street, rather than being part of the ground. */
const KNEE_HEIGHT = 0.4;
const SIGN_GLOW = 1.5;
/** What moves in each venue's windows. */
const FRONT_LIVE: Record<LandmarkId, number> = {
  shop: LIVE_KIND.still,
  arcade: LIVE_KIND.games,
  noodle: LIVE_KIND.steam,
  club: LIVE_KIND.bars,
  apartment: LIVE_KIND.still,
  hacker: LIVE_KIND.code,
};

/** Night palette keyframes over the cycle (0 = dusk 20:00, 0.5 ≈ 00:30, 1 = 05:00). */
const SKY_KEYS = [
  { t: 0.0, top: 0x0c0a2a, horizon: 0x8a3a6a, fog: 0x2a1438, lit: 0.62 },
  { t: 0.25, top: 0x060719, horizon: 0x4a1d5a, fog: 0x1a1030, lit: 0.55 },
  { t: 0.6, top: 0x04051a, horizon: 0x2a1450, fog: 0x120c28, lit: 0.36 },
  { t: 0.9, top: 0x0a1030, horizon: 0x1d4f6a, fog: 0x10203a, lit: 0.22 },
  { t: 1.0, top: 0x0c0a2a, horizon: 0x8a3a6a, fog: 0x2a1438, lit: 0.62 },
];

export class CityLevel implements Level {
  readonly id = 'city';
  readonly name = 'STREET LEVEL';
  readonly scene = new THREE.Scene();
  readonly world: CollisionWorld;
  readonly interactables: Interactable[] = [];
  readonly spawn: { x: number; z: number; yaw: number };
  readonly bloom = { strength: 0.75, threshold: 1.05 };
  readonly view = CAMERA.street;
  readonly layout: CityLayout;

  private readonly towerMat = createTowerMaterial();
  private readonly skyMat = createSkyMaterial();
  private readonly fog = new THREE.FogExp2(0x1a1030, 0.0085);
  private readonly rain: Rain;
  private wet = 0;
  private readonly traffic: Traffic;
  readonly street: StreetLife;
  private readonly props: { update(time: number, rain: number): void };
  private readonly steamMat = createSteamMaterial();
  private readonly hemi = new THREE.HemisphereLight(0x6a4a9a, 0x0a0a18, 0.9);
  /** The street as the wet ground reflects it. */
  readonly mirror = new StreetMirror();
  /** The courier's umbrella light on the ground: position and strength. */
  private readonly lamp = new THREE.Vector4(0, -100, 0, 0);
  private readonly animated: ((t: number) => void)[] = [];
  private readonly blinkMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.2, 0.3) });
  private readonly billboardMats: THREE.MeshBasicMaterial[] = [];
  /**
   * Many potential light sources, few real lights: a fixed pool of PointLights
   * is reassigned to the sources nearest the player. Constant light count means
   * no shader recompiles and a fixed per-pixel lighting cost on weak GPUs.
   */
  private readonly lightSources: { pos: THREE.Vector3; color: number; intensity: number; distance: number }[] = [];
  private readonly lightPool: THREE.PointLight[] = [];
  private lightTimer = 0;
  /** Landmark position by id, for the HUD compass/minimap. */
  readonly landmarkDoors = new Map<LandmarkId, { id: LandmarkId; x: number; z: number; color: number; name: string }>();

  constructor(onEnter: (id: LandmarkId) => void, environment: THREE.Texture, sprites: { characters: SpriteAtlas; umbrellas: SpriteAtlas }) {
    this.layout = generateCity();
    const L = this.layout;
    this.spawn = L.spawn;
    this.world = new CollisionWorld(16, L.bounds);
    L.colliders.forEach(c => this.world.add(c));

    this.scene.fog = this.fog;
    this.scene.environment = environment;
    this.scene.environmentIntensity = 0.55;
    this.scene.background = new THREE.Color(0x05061a);
    const sky = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), this.skyMat);
    sky.renderOrder = -1;
    sky.frustumCulled = false;
    this.scene.add(sky);

    const moon = new THREE.DirectionalLight(0x9db4ff, 0.7);
    moon.position.set(120, 200, 80);
    this.scene.add(moon, this.hemi);

    const puddles = puddleTexture();
    const grid = new THREE.Vector4(L.origin, L.pitch, CITY.roadWidth / 2, CITY.blockSize);
    this.buildGround(puddles, grid);
    this.buildTowers();
    this.buildBillboards();
    this.buildStreetFurniture();
    this.buildPlaza();
    for (const lm of L.landmarks) this.buildLandmark(lm, onEnter);
    this.buildCityLimit();
    this.buildStreetDetail();
    this.buildBanners();
    const trim = buildFacadeDetail(generateFacadeDetail(L), this.towerMat.uniforms, this.scene);

    this.props = buildStreetProps(L, this.scene);

    for (let i = 0; i < POOL_LIGHTS; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 20, 1.7);
      this.lightPool.push(l);
      this.scene.add(l);
    }

    this.traffic = new Traffic(L.roadLines, L.extent);
    this.street = new StreetLife(L, this.towerMat.uniforms, sprites.characters, sprites.umbrellas);
    this.rain = new Rain(L, puddles, grid, this.towerMat.uniforms);
    this.scene.add(this.street.group);
    // The facades' 3D trim is too fine to make out in a puddle: the painted walls will do.
    this.prepareStandingThings(new Set(trim));
    this.scene.add(this.traffic.group, this.rain.group);
  }

  groundAt(x: number, z: number): number {
    return groundHeight(this.layout, x, z);
  }

  footfall(x: number, z: number, force: number): boolean {
    if (this.wet < 0.3) return false;
    this.rain.kick(x, this.groundAt(x, z), z, force);
    return true;
  }

  prepass(gl: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera): void {
    this.mirror.render(gl, this.scene, camera);
  }

  update(ctx: FrameContext): void {
    const { time, night, rain } = ctx;
    this.towerMat.uniforms.uTime.value = time;
    this.skyMat.uniforms.uTime!.value = time;
    this.applyNight(night, rain);
    this.traffic.update(time);
    // Rain falls around what the long lens is looking at, not around the lens.
    this.rain.update(time, ctx.player, rain);
    this.wet = rain;
    this.lamp.set(ctx.player.x, this.groundAt(ctx.player.x, ctx.player.z) + ctx.player.y + 2.1, ctx.player.z, 0.35 + 0.35 * rain);
    this.street.update(ctx.dt, night, rain, ctx.camera.position, ctx.player);
    this.props.update(time, rain);
    this.steamMat.uniforms.uTime!.value = time;
    this.steamMat.uniforms.uScale!.value = ctx.viewHeight * 1.1;
    this.blinkMat.color.setRGB(Math.sin(time * 3) > 0.2 ? 4 : 0.2, 0.15, 0.2);
    for (let i = 0; i < this.billboardMats.length; i++) {
      // Rare, per-variant flicker.
      const f = Math.sin(time * 37 + i * 11) > 0.985 ? 0.25 : 1;
      this.billboardMats[i]!.color.setScalar(1.6 * f);
    }
    for (const fn of this.animated) fn(time);
    this.assignLights(ctx.player, ctx.dt);
  }

  private assignLights(p: THREE.Vector3, dt: number): void {
    this.lightTimer -= dt;
    if (this.lightTimer > 0) return;
    this.lightTimer = 0.25;
    const nearest = [...this.lightSources].sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p));
    // The same lights tint the facades (the tower shader evaluates them itself).
    const u = this.towerMat.uniforms;
    this.lightPool.forEach((l, i) => {
      const s = nearest[i];
      if (!s) {
        l.intensity = 0;
        u.uLightColor.value[i]!.setScalar(0);
        return;
      }
      l.position.copy(s.pos);
      l.color.set(s.color);
      l.intensity = s.intensity;
      l.distance = s.distance;
      u.uLightPos.value[i]!.copy(s.pos);
      u.uLightColor.value[i]!.set(s.color).multiplyScalar(s.intensity / 12);
      u.uLightRange.value[i] = s.distance * 1.3;
    });
  }

  private applyNight(night: number, rain: number): void {
    let a = SKY_KEYS[0]!;
    let b = SKY_KEYS[1]!;
    for (let i = 0; i < SKY_KEYS.length - 1; i++) {
      if (night >= SKY_KEYS[i]!.t && night <= SKY_KEYS[i + 1]!.t) {
        a = SKY_KEYS[i]!;
        b = SKY_KEYS[i + 1]!;
        break;
      }
    }
    const k = (night - a.t) / Math.max(1e-6, b.t - a.t);
    const mix = (x: number, y: number, out: THREE.Color): THREE.Color => out.set(x).lerp(SCRATCH.set(y), k);
    const u = this.skyMat.uniforms;
    mix(a.top, b.top, u.uTop!.value as THREE.Color);
    mix(a.horizon, b.horizon, u.uHorizon!.value as THREE.Color);
    mix(a.fog, b.fog, this.fog.color);
    // Rain greys the sky, thickens the fog and wets the streets.
    (u.uHorizon!.value as THREE.Color).lerp(this.fog.color, rain * 0.5);
    u.uStars!.value = 1 - rain;
    u.uCloud!.value = 0.3 + rain * 0.6;
    this.fog.density = 0.0085 + rain * 0.006;
    this.towerMat.uniforms.uLit.value = a.lit + (b.lit - a.lit) * k;
    this.towerMat.uniforms.uSky.value.copy(u.uHorizon!.value as THREE.Color);
    this.towerMat.uniforms.uWet.value = rain;
    this.scene.environmentIntensity = 0.3 + rain * 0.25;
    (this.scene.background as THREE.Color).copy(this.fog.color);
  }

  private buildGround(puddles: THREE.Texture, grid: THREE.Vector4): void {
    const L = this.layout;
    const tower = this.towerMat.uniforms;
    const road = createGroundMaterial(tower, this.mirror, { map: asphaltTexture(), span: 4, tint: new THREE.Color(0.95, 0.92, 1.1), puddles, grid, lamp: this.lamp });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), road);
    ground.matrixAutoUpdate = false;
    this.scene.add(ground);

    // Sidewalks: one instance per block, including the decorative backdrop.
    const allBlocks: { x: number; z: number }[] = [];
    const r = CITY.backdropRings;
    for (let j = -r; j < CITY.blocks + r; j++)
      for (let i = -r; i < CITY.blocks + r; i++)
        allBlocks.push({ x: L.origin + i * L.pitch + L.pitch / 2, z: L.origin + j * L.pitch + L.pitch / 2 });
    const walkMat = createGroundMaterial(tower, this.mirror, { map: pavingTexture(), span: 2, tint: new THREE.Color(0.62, 0.58, 0.78), puddles, grid, paving: true, lamp: this.lamp });
    this.scene.add(
      instanced(new THREE.BoxGeometry(CITY.blockSize, SIDEWALK_HEIGHT, CITY.blockSize).translate(0, SIDEWALK_HEIGHT / 2, 0), walkMat, allBlocks, (b, o) => {
        o.position.set(b.x, 0, b.z);
      }),
    );
    // Kerb glow lines.
    const kerbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(NEON.cyan).multiplyScalar(0.35) });
    const kerbs: { x: number; z: number; rot: number }[] = [];
    for (const b of L.blocks) {
      const cx = (b.minX + b.maxX) / 2;
      const cz = (b.minZ + b.maxZ) / 2;
      kerbs.push({ x: cx, z: b.minZ, rot: 0 }, { x: cx, z: b.maxZ, rot: 0 }, { x: b.minX, z: cz, rot: Math.PI / 2 }, { x: b.maxX, z: cz, rot: Math.PI / 2 });
    }
    this.scene.add(
      instanced(new THREE.BoxGeometry(CITY.blockSize, 0.04, 0.08), kerbMat, kerbs, (k, o) => {
        o.position.set(k.x, 0.17, k.z);
        o.rotation.y = k.rot;
      }),
    );
  }

  private buildTowers(): void {
    const towers = this.layout.towers;
    const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const seeds = new Float32Array(towers.length);
    const roads = new Float32Array(towers.length);
    towers.forEach((t, i) => {
      seeds[i] = t.seed;
      roads[i] = t.roadFaces | (isDetailed(this.layout, t) ? DETAILED_BIT : 0);
    });
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    geo.setAttribute('aRoad', new THREE.InstancedBufferAttribute(roads, 1));
    this.scene.add(
      instanced(geo, this.towerMat, towers, (t, o) => {
        o.position.set(t.x, t.y0, t.z);
        o.scale.set(t.w, t.h, t.d);
        return neonColor(t.tint, 1.1);
      }),
    );

    // Neon corner strips.
    const strips: { x: number; z: number; y0: number; h: number; c: THREE.Color }[] = [];
    for (const t of towers) {
      if (!t.neonEdges) continue;
      const c = neonColor(t.tint, 2.6);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) strips.push({ x: t.x + (sx * t.w) / 2, z: t.z + (sz * t.d) / 2, y0: t.y0, h: t.h, c });
    }
    this.scene.add(
      instanced(new THREE.BoxGeometry(0.22, 1, 0.22).translate(0, 0.5, 0), new THREE.MeshBasicMaterial(), strips, (s, o) => {
        o.position.set(s.x, s.y0, s.z);
        o.scale.set(1, s.h, 1);
        return s.c;
      }),
    );

    // Blinking aircraft-warning lights on the tallest tops.
    const tops = towers.filter(t => t.y0 + t.h > 55);
    this.scene.add(
      instanced(new THREE.BoxGeometry(0.5, 0.5, 0.5), this.blinkMat, tops, (t, o) => {
        o.position.set(t.x, t.y0 + t.h + 2.4, t.z);
      }),
      instanced(new THREE.BoxGeometry(0.12, 2.4, 0.12).translate(0, 1.2, 0), new THREE.MeshStandardMaterial({ color: 0x33365a }), tops, (t, o) => {
        o.position.set(t.x, t.y0 + t.h, t.z);
      }),
    );
  }

  /**
   * Whatever stands in the street shows in the wet ground, unless it is in
   * `unseen`. Tall things (signs, strips, posts, cables) also must not hide
   * the courier; walls and cars have that built in.
   */
  private prepareStandingThings(unseen: ReadonlySet<THREE.Object3D>): void {
    const box = new THREE.Box3();
    const done = new Set<THREE.Material>();
    this.scene.updateMatrixWorld();
    this.scene.traverse(o => {
      if (o instanceof THREE.Light) o.layers.enable(MIRROR_LAYER);
      if (!(o instanceof THREE.Mesh || o instanceof THREE.LineSegments)) return;
      const material = o.material as THREE.Material;
      const top = box.setFromObject(o).max.y;
      if (top > KNEE_HEIGHT && material.blending !== THREE.AdditiveBlending && !unseen.has(o)) o.layers.enable(MIRROR_LAYER);
      if (top < HEAD_HEIGHT || material instanceof THREE.ShaderMaterial || done.has(material)) return;
      dissolve(material);
      done.add(material);
    });
  }

  private buildBillboards(): void {
    const textures = billboardTextures();
    const geo = new THREE.PlaneGeometry(1, 1);
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1a1d3a, roughness: 0.6 });
    for (let v = 0; v < BILLBOARD_VARIANTS; v++) {
      const items = this.layout.billboards.filter(b => b.variant === v);
      if (!items.length) continue;
      const mat = new THREE.MeshBasicMaterial({ map: textures[v]!, color: new THREE.Color().setScalar(1.6) });
      this.billboardMats.push(mat);
      this.scene.add(
        instanced(geo, mat, items, (b, o) => {
          o.position.set(b.x, b.y, b.z);
          o.rotation.y = b.rotY;
          o.scale.set(b.w, b.h, 1);
        }),
      );
    }
    this.scene.add(
      instanced(new THREE.BoxGeometry(1, 1, 0.2), frameMat, this.layout.billboards, (b, o) => {
        o.position.set(b.x, b.y, b.z);
        o.rotation.y = b.rotY;
        o.translateZ(-0.12);
        o.scale.set(b.w + 0.4, b.h + 0.4, 1);
      }),
    );
  }

  private buildStreetFurniture(): void {
    const L = this.layout;
    const pole = new THREE.MeshStandardMaterial({ color: 0x2b2e52, roughness: 0.5, metalness: 0.6 });
    // A dark housing with a glowing lens on its underside only: from the high
    // diorama camera you see the fixture, from the street you see the light.
    const lens = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc86b).multiplyScalar(2.4) });
    this.scene.add(
      instanced(new THREE.BoxGeometry(0.16, 5.6, 0.16).translate(0, 2.8, 0), pole, L.lamps, (l, o) => {
        o.position.set(l.x, 0, l.z);
      }),
      instanced(new THREE.BoxGeometry(0.34, 0.16, 1.6).translate(0, 5.52, -0.7), pole, L.lamps, (l, o) => {
        o.position.set(l.x, 0, l.z);
        o.rotation.y = l.rotY;
      }),
      instanced(new THREE.PlaneGeometry(0.24, 1.3).rotateX(Math.PI / 2).translate(0, 5.43, -0.8), lens, L.lamps, (l, o) => {
        o.position.set(l.x, 0, l.z);
        o.rotation.y = l.rotY;
      }),
    );
    // Light pools on the ground under each lamp (additive, no real lights).
    const pool = createLightPoolMaterial(new THREE.Color(0xffb060).multiplyScalar(0.3));
    this.scene.add(
      instanced(new THREE.PlaneGeometry(7, 7).rotateX(-Math.PI / 2), pool, L.lamps, (l, o) => {
        o.position.set(l.x, 0.19, l.z);
        o.rotation.y = l.rotY;
        o.translateZ(-1.4);
      }),
    );

    // Vending machines: dark body + glowing front panel.
    const body = new THREE.MeshStandardMaterial({ color: 0x23264a, roughness: 0.5 });
    const front = new THREE.MeshBasicMaterial();
    this.scene.add(
      instanced(new THREE.BoxGeometry(1.1, 2, 0.8).translate(0, 1, 0), body, L.vending, (v, o) => {
        o.position.set(v.x, 0.16, v.z);
        o.rotation.y = v.rotY;
      }),
      instanced(new THREE.PlaneGeometry(0.9, 1.5).translate(0, 1.1, 0.41).rotateY(Math.PI), front, L.vending, (v, o) => {
        o.position.set(v.x, 0.16, v.z);
        o.rotation.y = v.rotY;
        return neonColor(v.tint, 2.2);
      }),
    );
  }

  private buildPlaza(): void {
    const { x, z } = this.layout.plaza;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 1, 8), new THREE.MeshStandardMaterial({ color: 0x23264a, roughness: 0.4, metalness: 0.5 }));
    base.position.y = 0.5;
    const ringMat = new THREE.MeshBasicMaterial({ color: neonColor('cyan', 3) });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.25, 0.06, 4, 32).rotateX(Math.PI / 2), ringMat);
    ring.position.y = 1.02;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 2.6, 14, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: neonColor('cyan', 0.1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    beam.position.y = 8;
    const holo = new THREE.Mesh(new THREE.IcosahedronGeometry(2.2, 1), new THREE.MeshBasicMaterial({ color: neonColor('magenta', 2.5), wireframe: true }));
    holo.position.y = 6;
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 0), createScreenMaterial(neonColor('cyan', 1), 2));
    core.position.y = 6;
    const orbit = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.05, 4, 48), new THREE.MeshBasicMaterial({ color: neonColor('yellow', 3) }));
    orbit.position.y = 6;
    this.lightSources.push({ pos: new THREE.Vector3(x, 4, z), color: NEON.cyan, intensity: 26, distance: 24 });
    g.add(base, ring, beam, holo, core, orbit);
    this.scene.add(g);
    const coreMat = core.material as THREE.ShaderMaterial;
    this.animated.push(t => {
      holo.rotation.set(t * 0.3, t * 0.5, 0);
      core.rotation.set(-t * 0.8, t * 0.6, 0);
      orbit.rotation.set(Math.PI / 2 + Math.sin(t * 0.7) * 0.5, t * 0.9, 0);
      holo.position.y = core.position.y = 6 + Math.sin(t * 1.2) * 0.3;
      coreMat.uniforms.uTime!.value = t;
    });
  }

  private buildLandmark(lm: LandmarkPlacement, onEnter: (id: LandmarkId) => void): void {
    const def = LANDMARKS.find(d => d.id === lm.def.id)!;
    const color = NEON[def.color];
    const g = new THREE.Group();
    g.position.set(lm.x, 0, lm.z);
    g.rotation.y = lm.rotY;
    // In local space the entrance face is at -z, width along x.
    const along = Math.abs(lm.front.z) > 0 ? lm.w : lm.d;
    const depth = Math.abs(lm.front.z) > 0 ? lm.d : lm.w;
    const faceZ = -depth / 2;

    // Neon outline around the building volume.
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(along + 0.1, lm.h + 0.1, depth + 0.1).translate(0, lm.h / 2, 0)),
      new THREE.LineBasicMaterial({ color: neonColor(def.color, 2.4) }),
    );
    // Main sign above the entrance.
    const signTex = neonSignTexture(def.name, color, def.subtitle);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(along * 0.86, along * 0.86 * 0.25),
      new THREE.MeshBasicMaterial({ map: signTex, transparent: true, color: new THREE.Color().setScalar(SIGN_GLOW), depthWrite: false }),
    );
    sign.position.set(0, Math.min(lm.h - 1.5, 6.6), faceZ - 0.35);
    sign.rotation.y = Math.PI;
    const signBack = new THREE.Mesh(new THREE.BoxGeometry(along * 0.9, along * 0.9 * 0.25, 0.25), new THREE.MeshStandardMaterial({ color: 0x0b0d22, roughness: 0.5 }));
    signBack.position.set(0, sign.position.y, faceZ - 0.15);

    // Awning and glowing door frame.
    const awning = new THREE.Mesh(new THREE.BoxGeometry(along * 0.6, 0.18, 2.2), new THREE.MeshStandardMaterial({ color, roughness: 0.6, emissive: color, emissiveIntensity: 0.08 }));
    awning.position.set(0, 3.5, faceZ - 1.1);
    const awningEdge = new THREE.Mesh(new THREE.BoxGeometry(along * 0.6, 0.06, 0.06), new THREE.MeshBasicMaterial({ color: neonColor(def.color, 3) }));
    awningEdge.position.set(0, 3.42, faceZ - 2.2);
    const frameMat = new THREE.MeshBasicMaterial({ color: neonColor(def.color, 3) });
    const front = this.buildFront(def.id, neonColor(def.color));
    front.position.z = faceZ - 0.04;
    const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 3.2, 0.15), frameMat);
    jambL.position.set(-1.3, 1.6, faceZ - 0.08);
    const jambR = jambL.clone();
    jambR.position.x = 1.3;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.15, 0.15), frameMat);
    lintel.position.set(0, 3.2, faceZ - 0.08);

    // Light source in world space (served by the light pool).
    // Low and out over the sidewalk: it lights people and the wet street, not the awning roof.
    const lightPos = new THREE.Vector3(0, 2.4, faceZ - 4.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), lm.rotY).add(g.position);
    this.lightSources.push({ pos: lightPos, color, intensity: 16, distance: 16 });

    // Floating waypoint diamond, visible from across the city.
    const marker = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), new THREE.MeshBasicMaterial({ color: neonColor(def.color, 3), wireframe: true }));
    marker.position.set(0, lm.h + 5, 0);

    g.add(edges, signBack, sign, awning, awningEdge, front, jambL, jambR, lintel, marker);
    this.addLandmarkFlair(def.id, g, along, depth, lm.h, faceZ);
    this.scene.add(g);

    const phase = lm.x * 0.1;
    this.animated.push(t => {
      marker.rotation.y = t * 1.2;
      marker.position.y = lm.h + 5 + Math.sin(t * 1.6 + phase) * 0.5;
      const buzz = Math.sin(t * 23 + phase) > 0.97 ? 0.4 : 1;
      (sign.material as THREE.MeshBasicMaterial).color.setScalar(SIGN_GLOW * buzz);
    });

    this.landmarkDoors.set(def.id, { id: def.id, x: lm.door.x, z: lm.door.z, color, name: def.name });
    this.interactables.push({ x: lm.door.x, z: lm.door.z, radius: 3.2, label: `ENTER ${def.name}`, use: () => onEnter(def.id) });
  }

  /** The painted ground floor: shop windows and the door. Faces −z, its bottom edge on the pavement. */
  private buildFront(id: LandmarkId, tint: THREE.Color): THREE.Mesh {
    const w = FRONT.width / FACADE.texels;
    const h = FRONT.height / FACADE.texels;
    const geo = new THREE.PlaneGeometry(w, h).rotateY(Math.PI).translate(0, SIDEWALK_HEIGHT + h / 2, 0);
    // The rows above the front hold the ticker's message.
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) * FRONT.height) / FRONT_ROWS);
    const ticker = { row: FRONT.height, y: FRONT.tickerY };
    return new THREE.Mesh(geo, createPaintedMaterial(this.towerMat.uniforms, paintFront(id), { live: FRONT_LIVE[id], tint, ticker }));
  }

  /** Small per-venue details so each landmark reads differently from afar. */
  private addLandmarkFlair(id: LandmarkId, g: THREE.Group, along: number, depth: number, h: number, faceZ: number): void {
    const rng = new Rng(id.length * 31);
    if (id === 'noodle') {
      const paper = createPaintedMaterial(this.towerMat.uniforms, paintLantern());
      const belly = [[0.13, -0.36], [0.24, -0.25], [0.3, -0.11], [0.3, 0.11], [0.24, 0.25], [0.13, 0.36]].map(([r, y]) => new THREE.Vector2(r, y));
      const shape = new THREE.LatheGeometry(belly, 10);
      for (let i = 0; i < 6; i++) {
        const m = new THREE.Mesh(shape, paper);
        m.position.set(-along * 0.27 + (i * along * 0.54) / 5, 3.0, faceZ - 2.1);
        g.add(m);
        const phase = i;
        this.animated.push(t => (m.rotation.z = Math.sin(t * 1.5 + phase) * 0.12));
      }
    } else if (id === 'arcade') {
      const crown = new THREE.Mesh(new THREE.BoxGeometry(along * 0.7, 2.4, depth * 0.6).translate(0, h + 1.2, 0), createScreenMaterial(neonColor('magenta', 1), 1.4));
      g.add(crown);
      this.animated.push(t => ((crown.material as THREE.ShaderMaterial).uniforms.uTime!.value = t));
    } else if (id === 'hacker') {
      const dish = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2.5), new THREE.MeshStandardMaterial({ color: 0x3a3d62, metalness: 0.7, roughness: 0.3, side: THREE.DoubleSide }));
      dish.position.set(along * 0.2, h + 0.8, 0);
      dish.rotation.x = Math.PI * 0.75;
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshBasicMaterial({ color: neonColor('green', 4) }));
      tip.position.set(along * 0.2, h + 2.4, -1.2);
      g.add(dish, tip);
      this.animated.push(t => (dish.rotation.z = Math.sin(t * 0.4) * 0.6));
    } else if (id === 'shop') {
      const band = new THREE.Mesh(new THREE.BoxGeometry(along + 0.3, 0.8, 0.3), new THREE.MeshBasicMaterial({ color: neonColor('yellow', 1.8) }));
      band.position.set(0, h - 0.6, faceZ - 0.1);
      g.add(band);
    } else if (id === 'apartment') {
      const balconyMat = new THREE.MeshBasicMaterial({ color: neonColor('purple', 2) });
      for (let y = 8; y < h - 2; y += 3.2) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(rng.range(3, 6), 0.08, 0.08), balconyMat);
        rail.position.set(rng.range(-along * 0.3, along * 0.3), y, faceZ - 0.6);
        g.add(rail);
      }
    } else if (id === 'club') {
      const beams: THREE.Mesh[] = [];
      for (let i = 0; i < 3; i++) {
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.15, 1.2, 60, 8, 1, true).translate(0, 30, 0),
          new THREE.MeshBasicMaterial({ color: neonColor(i === 1 ? 'magenta' : 'cyan', 0.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
        );
        beam.position.set(-along * 0.3 + i * along * 0.3, h, 0);
        beams.push(beam);
        g.add(beam);
      }
      this.animated.push(t => beams.forEach((b, i) => b.rotation.set(Math.sin(t * 0.6 + i * 2) * 0.5, 0, Math.cos(t * 0.5 + i) * 0.5)));
    }
  }

  /** Manhole covers and their steam plumes. */
  private buildStreetDetail(): void {
    const L = this.layout;
    const cover = new THREE.MeshStandardMaterial({ color: 0x2a2c40, roughness: 0.35, metalness: 0.8 });
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.6, 0.25) });
    this.scene.add(
      instanced(new THREE.CylinderGeometry(0.75, 0.75, 0.04, 12), cover, L.vents, (v, o) => void o.position.set(v.x, 0.02, v.z)),
      instanced(new THREE.TorusGeometry(0.78, 0.04, 3, 16).rotateX(Math.PI / 2), glow, L.vents, (v, o) => void o.position.set(v.x, 0.03, v.z)),
    );
    const perVent = 26;
    const pos = new Float32Array(L.vents.length * perVent * 3);
    const phase = new Float32Array(L.vents.length * perVent);
    const rng = new Rng(17);
    L.vents.forEach((v, i) => {
      for (let k = 0; k < perVent; k++) {
        const j = i * perVent + k;
        pos.set([v.x + rng.range(-0.4, 0.4), 0.1, v.z + rng.range(-0.4, 0.4)], j * 3);
        phase[j] = rng.next();
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    const steam = new THREE.Points(g, this.steamMat);
    steam.frustumCulled = false;
    steam.renderOrder = 5;
    this.scene.add(steam);
  }

  private buildBanners(): void {
    const textures = bannerTextures();
    const geo = new THREE.PlaneGeometry(1.3, 1);
    const arm = new THREE.MeshStandardMaterial({ color: 0x23264a, metalness: 0.6, roughness: 0.4 });
    for (let v = 0; v < BANNER_VARIANTS; v++) {
      const items = this.layout.banners.filter(b => b.variant === v);
      if (!items.length) continue;
      const mat = new THREE.MeshBasicMaterial({ map: textures[v]!, side: THREE.DoubleSide, color: new THREE.Color().setScalar(1.7) });
      this.scene.add(
        instanced(geo, mat, items, (b, o) => {
          o.position.set(b.x, b.y, b.z);
          o.rotation.y = b.rotY;
          o.scale.set(1, b.h, 1);
        }),
      );
    }
    // Mounting brackets top and bottom.
    const brackets = this.layout.banners.flatMap(b => [{ ...b, y: b.y + b.h / 2 + 0.1 }, { ...b, y: b.y - b.h / 2 - 0.1 }]);
    this.scene.add(
      instanced(new THREE.BoxGeometry(1.5, 0.12, 0.12), arm, brackets, (b, o) => {
        o.position.set(b.x, b.y, b.z);
        o.rotation.y = b.rotY;
      }),
    );
  }

  private buildCityLimit(): void {
    const b = this.layout.bounds;
    const w = b.maxX - b.minX;
    const mat = new THREE.MeshBasicMaterial({
      color: neonColor('magenta', 0.7),
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const sides = [
      { x: 0, z: b.minZ, r: 0 },
      { x: 0, z: b.maxZ, r: 0 },
      { x: b.minX, z: 0, r: Math.PI / 2 },
      { x: b.maxX, z: 0, r: Math.PI / 2 },
    ];
    for (const s of sides) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.2).translate(0, 1.1, 0), mat);
      m.position.set(s.x, 0, s.z);
      m.rotation.y = s.r;
      this.scene.add(m);
    }
  }
}
