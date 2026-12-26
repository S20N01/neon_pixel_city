/**
 * The street level. Turns the pure CityLayout into geometry: every part of the
 * street has its own builder (see stage.ts), and repeated things are
 * InstancedMeshes, so 16,000 things take a few hundred draw calls. The
 * living parts (signals, cars, pedestrians) are owned by StreetLife.
 */
import * as THREE from 'three';
import { CAMERA, CITY, NEON, type LandmarkId } from '../config';
import { CollisionWorld } from '../core/Collision';
import type { FrameContext, Interactable, Level } from '../game/Level';
import { createCityUniforms } from '../render/cityLight';
import { CUTAWAY, dissolve } from '../render/cutaway';
import { InstanceCuller } from '../render/InstanceCuller';
import type { SpriteAtlas } from '../render/sprites';
import { MIRROR_LAYER, StreetMirror } from '../render/StreetMirror';
import { puddleTexture } from '../render/puddles';
import { buildCityLimit } from './cityLimit';
import { buildClutter } from './clutter';
import { generateCity, groundHeight, type CityLayout } from './cityLayout';
import { DeliveryView } from './DeliveryView';
import { buildFacadeDetail } from './FacadeDetail';
import { generateFacadeDetail } from './facadeLayout';
import { buildGates } from './gates';
import { buildGround } from './ground';
import { LightPool } from './LightPool';
import { NightSky } from './NightSky';
import { addPastimes, type StreetSound } from './pastimes';
import { buildPlaza } from './plaza';
import { Rain } from './Rain';
import { buildShopfronts } from './shopfronts';
import { buildSkyTraffic } from './skyTraffic';
import { buildSigns } from './signs';
import type { Stage } from './stage';
import { buildingsOf, Stagehand } from './Stagehand';
import { buildSteam } from './steam';
import { buildStreetCats } from './StreetCats';
import { StreetLife } from './StreetLife';
import { buildStreetProps } from './StreetProps';
import { buildTowers } from './towers';
import { buildVenues } from './venues';
import type { YardSound } from './yards/layout';
import { buildYards } from './yards/yards';

/** Anything taller than this can get between the lens and the courier. */
const HEAD_HEIGHT = 2.2;
/** Anything taller than this stands in the street, rather than being part of the ground. */
const KNEE_HEIGHT = 0.4;

export interface CityHooks {
  enter(id: LandmarkId): void;
  toast(text: string): void;
  sfx(kind: StreetSound | YardSound): void;
  /** The courier petted street cat number `index` (see strays.ts). */
  pet(index: number): void;
  /** The courier has reason to jump. */
  cheer(): void;
}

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
  /** The street as the wet ground reflects it. */
  readonly mirror = new StreetMirror();
  readonly street: StreetLife;
  readonly delivery: DeliveryView;
  /** Where each venue's door is, for the compass and the radar. */
  readonly landmarkDoors: ReadonlyMap<LandmarkId, { id: LandmarkId; x: number; z: number; color: number; name: string }>;

  private readonly uniforms = createCityUniforms();
  private readonly sky: NightSky;
  private readonly lights: LightPool;
  private readonly stagehand: Stagehand;
  private readonly rain: Rain;
  private readonly culler: InstanceCuller;
  private readonly sizeSteam: (viewHeight: number) => void;
  get air(): THREE.Scene {
    return this.rain.air;
  }

  private readonly courier = new THREE.Vector3();
  /** The courier's umbrella light on the ground: position and strength, and its colour. */
  private readonly lamp = new THREE.Vector4(0, -100, 0, 0);
  private readonly lampColor = new THREE.Color();
  private readonly animated: ((time: number, rain: number) => void)[] = [];
  private wet = 0;

  constructor(hooks: CityHooks, sprites: { characters: SpriteAtlas; umbrellas: SpriteAtlas }) {
    const { scene, uniforms } = this;
    const layout = (this.layout = generateCity());
    this.spawn = layout.spawn;
    this.world = new CollisionWorld(16, layout.bounds);
    layout.colliders.forEach(c => this.world.add(c));
    this.landmarkDoors = new Map(layout.landmarks.map(({ def, door }) => [def.id, { id: def.id, x: door.x, z: door.z, color: NEON[def.color], name: def.name }]));

    this.stagehand = new Stagehand(buildingsOf(layout), { count: CUTAWAY.uGoneCount, boxes: CUTAWAY.uGoneBoxes, amounts: CUTAWAY.uGoneAmounts });
    this.sky = new NightSky(scene, uniforms);
    this.lights = new LightPool(scene, uniforms);
    const stage: Stage = {
      layout,
      scene,
      uniforms,
      animate: fn => this.animated.push(fn),
      shine: source => this.lights.add(source),
      offer: item => this.interactables.push(item),
    };

    const puddles = puddleTexture();
    const grid = new THREE.Vector4(layout.origin, layout.pitch, CITY.roadWidth / 2, CITY.blockSize);
    buildGround(stage, { mirror: this.mirror, puddles, grid, lamp: this.lamp, lampColor: this.lampColor });
    buildTowers(stage);
    buildShopfronts(stage);
    buildSigns(stage);
    const pond = buildPlaza(stage);
    buildVenues(stage, id => hooks.enter(id));
    buildCityLimit(stage);
    this.sizeSteam = buildSteam(stage);
    const trim = buildFacadeDetail(generateFacadeDetail(layout), uniforms, scene);
    buildStreetProps(stage);
    buildClutter(stage);
    buildYards(stage, hooks);
    buildGates(stage);
    buildStreetCats(stage, () => this.courier, hooks.pet);
    addPastimes(stage, { toast: hooks.toast, sfx: hooks.sfx, wish: () => pond.wish() });

    this.street = new StreetLife(layout, uniforms, sprites.characters, sprites.umbrellas);
    this.delivery = new DeliveryView(stage);
    this.rain = new Rain(layout, puddles, grid, uniforms);
    scene.add(this.street.group);
    // The facades' 3D trim is too fine to make out in a puddle: the painted walls will do.
    prepareStandingThings(scene, new Set(trim));
    buildSkyTraffic(stage);
    scene.add(this.rain.group);
    this.culler = new InstanceCuller(scene);
  }

  groundAt(x: number, z: number): number {
    return groundHeight(this.layout, x, z);
  }

  clearance(x: number, z: number): number {
    return this.stagehand.clearance(x, z);
  }

  footfall(x: number, z: number, force: number): boolean {
    if (this.wet < 0.3) return false;
    this.rain.kick(x, this.groundAt(x, z), z, force);
    return true;
  }

  prepass(gl: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera): void {
    this.culler.update(camera);
    this.mirror.render(gl, this.scene, camera);
  }

  update(ctx: FrameContext): void {
    const { dt, time, night, rain, player, lamp, camera, viewHeight } = ctx;
    this.wet = rain;
    this.courier.copy(player);
    this.uniforms.uTime.value = time;
    this.sky.update(time, night, rain);
    // Rain falls around what the long lens is looking at, not around the lens.
    this.rain.update(time, player, rain);
    this.lampColor.copy(lamp);
    this.lamp.set(player.x, this.groundAt(player.x, player.z) + player.y + 2.1, player.z, 0.35 + 0.35 * rain);
    this.street.update(dt, night, rain, camera.position, player);
    this.delivery.update(ctx, this.groundAt(player.x, player.z), this.street.customer, this.street.hop);
    this.sizeSteam(viewHeight);
    for (const fn of this.animated) fn(time, rain);
    this.lights.update(player, dt);
    this.stagehand.update(dt, camera.position, CUTAWAY.uCutB.value, Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
  }
}

/**
 * Whatever stands in the street shows in the wet ground, unless it is in
 * `unseen`. Tall things (signs, strips, posts, cables) also must not hide the
 * courier; walls and cars have that built in.
 */
function prepareStandingThings(scene: THREE.Scene, unseen: ReadonlySet<THREE.Object3D>): void {
  const box = new THREE.Box3();
  const done = new Set<THREE.Material>();
  scene.updateMatrixWorld();
  scene.traverse(o => {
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
