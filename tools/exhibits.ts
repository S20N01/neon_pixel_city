/**
 * The models that `npm run models` writes into models/. To add one, build it
 * with the Modeller (src/render/Modeller.ts) and give it a line in EXHIBITS.
 * They all stand on y = 0, look toward +z and are measured in metres, which is
 * what the .glb format asks for.
 */
import * as THREE from 'three';
import { CITY, LANDMARKS, NEON, PLAYER } from '../src/config';
import { CourierModel } from '../src/courier/CourierModel';
import { BREATH, standing, stepLength, type CourierState } from '../src/courier/Motion';
import { paint } from '../src/render/brushes';
import { Modeller, type Model } from '../src/render/Modeller';
import { darker, lighter, LIVE, mixHex, Picture } from '../src/render/picture';
import { INK } from '../src/render/stamps';
import { LANE_OFFSET } from '../src/sim/roadTraffic';
import { buildCarModel, type CarKind } from '../src/world/carModels';
import { SIDEWALK_HEIGHT, SIGNAL_INSET, WATER_LEVEL, type VendingKind } from '../src/world/cityLayout';
import type { ClutterKind } from '../src/world/clutterLayout';
import { CLUTTER_MODELS } from '../src/world/clutterModels';
import { gateModel } from '../src/world/gates';
import { hoverCarModel, type HoverKind } from '../src/world/hoverCars';
import { basinModel, KOI, koiModel } from '../src/world/plaza';
import { catModel, JOINTS } from '../src/world/StreetCats';
import { STRAYS } from '../src/world/strays';
import { LENS, lampPicture, mastModel, SIGNAL_DEEP, SIGNAL_Y } from '../src/world/SignalRenderer';
import { benchModel, binModel, hydrantModel, lampModel, paperLantern, shelterGlass, shelterModel } from '../src/world/streetModels';
import { vendingModel } from '../src/world/vendingMachines';
import { FRONT, paintFront, paintLantern } from '../src/world/venueFronts';
import { AWNING, venueTrim } from '../src/world/venueTrim';
import { YARDS, type Thing, type ThingKind } from '../src/world/yards/layout';
import { THINGS } from '../src/world/yards/things';
import { bake, bakeMaterial, type BakeOptions, cutOut, dye, join, recolour, still, tidy } from './bake';
import { phoneBoothModel } from './example';

export interface Built {
  object: THREE.Object3D;
  clips?: THREE.AnimationClip[];
}

export interface Exhibit {
  /** File name without the ending. */
  file: string;
  title: string;
  /** The shelf it stands on in the viewer. Those of one shelf follow each other. */
  group: 'Courier and cars' | 'Street and plaza' | 'Vending machines' | 'Outside the shops' | 'Beside the venues' | 'Shopfronts' | 'Example';
  /** Where the game builds it. */
  source: string;
  build(): Built;
}

const UP = new THREE.Vector3(0, 1, 0);
/** Street things and cars face −z in the game. */
const ABOUT_FACE = new THREE.Matrix4().makeRotationY(Math.PI);

const single = (model: Model, options: BakeOptions, turn = 0): Built => ({
  object: bake({ geometry: turn ? model.geometry.clone().rotateY(turn) : model.geometry, skin: model.skin }, options),
});

/** The same dice for the same texel, every time. */
const random = (x: number, y: number): number => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Faces −z in the game, +z in the file. */
const street = (name: string, model: Model, options: Partial<BakeOptions> = {}): Built => single(model, { name, ...options }, Math.PI);

// ── Cars ────────────────────────────────────────────────────────

function car(kind: CarKind, color: number): Built {
  const { geometry, skin } = buildCarModel(kind);
  // Tail lights on, brakes off.
  return street(kind, { geometry, skin: still(skin, () => 1.5) }, { paint: color });
}

function hoverCar(name: string, kind: HoverKind): Built {
  const { geometry, skin } = hoverCarModel(kind);
  return single({ geometry, skin: still(skin, () => 1.5) }, { name });
}

// ── Street ──────────────────────────────────────────────────────

function busStop(): Built {
  const object = new THREE.Group();
  object.add(street('bus-stop', shelterModel()).object, street('glass', shelterGlass(), { glass: true }).object);
  return { object };
}

/** Green for cars, so the figure that stands is lit. */
function trafficLight(): Built {
  const lamps = lampPicture();
  const lamp = (which: 0 | 1 | 2, color: THREE.Color): Picture => {
    const p = new Picture(8, 8);
    p.blit(-which * 8, 0, lamps);
    return recolour(p, (r, g, b) => [r * color.r, g * color.g, b * color.b]);
  };
  const m = new Modeller();
  const lens = (x: number, y: number, z: number, turn: number, size: number, wear: Picture): void =>
    m.place(x, z, turn, () => m.quad([-size / 2, y - size / 2, 0], [size / 2, y - size / 2, 0], [size / 2, y + size / 2, 0], [-size / 2, y + size / 2, 0], wear));
  const reach = CITY.roadWidth / 2 + SIGNAL_INSET - LANE_OFFSET;
  (['red', 'yellow', 'green'] as const).forEach((name, i) => {
    lens(-SIGNAL_DEEP.head - 0.01, SIGNAL_Y.head + 0.36 - i * 0.36, -reach, -Math.PI / 2, 0.3, lamp(0, LENS[name][name === 'green' ? 0 : 1]));
  });
  const out = SIGNAL_DEEP.figures + 0.01;
  for (const [x, z, turn] of [[out, 0, Math.PI / 2], [0, -out, Math.PI]] as const) {
    lens(x, SIGNAL_Y.stop, z, turn, 0.36, lamp(1, LENS.red[0]));
    lens(x, SIGNAL_Y.walk, z, turn, 0.36, lamp(2, LENS.green[1]));
  }
  return single(join([{ model: mastModel(reach) }, { model: m.model() }]), { name: 'traffic-light' }, Math.PI / 2);
}

function lantern(): Built {
  const { geometry, skin } = paperLantern();
  const glow = new THREE.Color(NEON.orange).multiplyScalar(2.4);
  return single({ geometry: geometry.clone().translate(0, 0.25, 0), skin: recolour(skin, (r, g, b) => [r * glow.r, g * glow.g, b * glow.b]) }, { name: 'lantern' });
}

/** What stands outside the shops already faces +z. */
const outside = (name: string, kind: ClutterKind, options: Partial<BakeOptions> = {}): Built => {
  const { geometry, skin } = CLUTTER_MODELS[kind]();
  return single({ geometry, skin: still(skin, () => 1.5) }, { name, ...options });
};

/** Soot, Mikan, Mochi and the others differ in their colours only. */
function streetCat(name: string): Built {
  const { fur, bib, eyes } = STRAYS.find(s => s.name === name)!;
  const cat = catModel();
  const at = (p: THREE.Vector3): THREE.Matrix4 => new THREE.Matrix4().setPosition(p);
  const worn = (model: Model, color: number): Model => ({ geometry: model.geometry, skin: dye(model.skin, color) });
  return single(
    join([
      { model: worn(cat.body, fur) },
      { model: worn(cat.bib, bib) },
      { model: worn(cat.head, fur), at: at(JOINTS.neck) },
      { model: worn(cat.tail, fur), at: at(JOINTS.rump) },
      { model: { geometry: cat.eyes.geometry, skin: recolour(dye(cat.eyes.skin, eyes), (r, g, b) => [r, g, b], 1.3) }, at: at(JOINTS.neck.clone().add(JOINTS.eyes)) },
    ]),
    { name: 'street-cat' },
  );
}

/** Steam is nothing you can pack: it stays in the game. */
function vending(name: string, kind: VendingKind, paint: number): Built {
  const { geometry, skin } = vendingModel(kind);
  return street(name, { geometry, skin: still(skin, () => null) }, { paint });
}

/** One moment of what moves on the things beside the venues: snow on the televisions, a loud beat, a line of code. */
const MOMENT: Partial<Record<ThingKind, (x: number, y: number) => number>> = {
  screens: (x, y) => 0.1 + 0.95 * random(x, y) ** 2,
  racks: (x, y) => (random(x, y) > 0.4 ? 1.5 : 0.07),
  speakers: () => 1.2,
};

function yard(name: string, kind: ThingKind): Built {
  const placed = Object.values(YARDS).flatMap(y => y.things as readonly Thing[]).find(t => t.kind === kind)!;
  const m = new Modeller();
  THINGS[kind](m, placed.color ?? 0xffffff);
  const { geometry, skin } = m.model();
  return single({ geometry, skin: still(skin, (x, y) => MOMENT[kind]?.(x, y) ?? null) }, { name });
}

function neonGate(): Built {
  const { geometry, skin } = gateModel('cat');
  return single({ geometry, skin: still(skin, () => 1.5) }, { name: 'neon-gate' });
}

// ── Plaza ───────────────────────────────────────────────────────

/** The game's koi are holograms that bring their own two colours. This one wears the first pair, and shines a little. */
function koi(): Built {
  const { geometry, skin } = koiModel();
  const [first, second] = KOI[0]!.map(c => new THREE.Color(c)) as [THREE.Color, THREE.Color];
  const coat = recolour(skin, (light, share) => {
    const c = first.clone().lerp(second, share).multiplyScalar(light);
    return [c.r, c.g, c.b];
  }, 0.3);
  return street('koi', { geometry: geometry.clone().translate(0, 0.3, 0), skin: coat }, { bothSides: true });
}

function pond(): Built {
  const level = WATER_LEVEL - SIDEWALK_HEIGHT;
  const water = new Picture(104, 104);
  water.rect(0, 0, 104, 104, 0x0f4a5c, 0.3);
  for (const [x, y, r] of [[34, 62, 13], [34, 62, 8], [70, 38, 17], [70, 38, 11], [70, 38, 5], [62, 78, 7]] as const) water.disc(x, y, r, 0x4fd8dc, 0.6, r - 1);
  const m = new Modeller();
  const rim = Array.from({ length: 32 }, (_, k) => (k / 32) * Math.PI * 2);
  m.face(
    rim.map(a => [Math.sin(a) * 3.2, level, Math.cos(a) * 3.2] as const),
    rim.map(a => [0.5 + Math.sin(a) / 2, 0.5 - Math.cos(a) / 2] as const),
    water,
  );
  return single(join([{ model: basinModel(level) }, { model: m.model() }]), { name: 'koi-pond' });
}

// ── Shopfronts ──────────────────────────────────────────────────

/** One frame of what moves in each window (the game does this in createPaintedMaterial). */
const FRAME: Partial<Record<(typeof LANDMARKS)[number]['id'], (x: number, y: number) => number>> = {
  arcade: (x, y) => (random(x, y) > 0.68 ? 1.7 : 0.28),
  club: (x, y) => (y < 12 + 30 * random(Math.floor(x / 5), 7) ? 1.1 : 0.05),
  hacker: (x, y) => {
    const line = Math.floor(y / 2);
    const from = 4 + 2 * Math.floor(random(line, 1) * 4);
    const at = x % 24;
    return y % 2 === 0 && at >= from && at < from + 4 + 12 * random(line, 4) && random(x, line) > 0.2 ? 1.5 : 0.07;
  },
  noodle: (x, y) => (random(Math.floor(x / 3), Math.floor(y / 3)) > 0.5 ? 0.8 : 0.5),
};

/** A whole ground floor with its sign: 20 m wide and 3 m deep, ready to stand in a street. */
function shopfront({ id, color: key }: (typeof LANDMARKS)[number]): Built {
  const color = NEON[key];
  const wall = mixHex(0x1a1c3a, color, 0.1);
  const painted = paintFront(id);
  // The message of the LED ticker is kept in the rows above the front.
  const lit = (x: number, y: number): boolean => painted.data[((FRONT.height + y - FRONT.tickerY) * FRONT.width + x) * 4 + 3]! > 153;
  const front = still(painted, (x, y, kind) => (kind === LIVE ? (FRAME[id]?.(x, y) ?? 0.5) : lit(x, y) ? 1.6 : 0.04));

  const TALL = 9.5;
  const face = paint(20, TALL, (p, w, h) => {
    p.rect(0, 0, w, h, wall);
    for (let y = FRONT.height + 12; y < h; y += 12) p.rect(0, y, w, 1, darker(wall, 0.4));
    for (let x = 31; x < w; x += 32) p.rect(x, FRONT.height, 1, h, darker(wall, 0.4)), p.rect(x + 1, FRONT.height, 1, h, lighter(wall, 0.08));
    for (let y = 0; y < FRONT.height; y++) p.data.set(front.data.subarray(y * w * 4, (y + 1) * w * 4), y * w * 4);
    p.rect(0, h - 3, w, 2, color, 1.8);
  });
  const side = paint(3, TALL, (p, w, h) => {
    p.rect(0, 0, w, h, darker(wall, 0.2));
    for (let y = 11; y < h; y += 12) p.rect(0, y, w, 1, darker(wall, 0.5));
    p.rect(0, 0, w, 3, INK);
    p.rect(0, h - 3, w, 2, color, 1.8);
  });

  const m = new Modeller();
  m.box(20, TALL, 3, 0, 0, -1.5, { front: face, sides: side, back: darker(wall, 0.35), top: darker(wall, 0.45) });
  if (id === 'noodle') {
    const paper = paintLantern();
    const y = AWNING.front - AWNING.drop - 0.38;
    for (let i = 0; i < 6; i++) m.lathe([[0.13, y - 0.36], [0.24, y - 0.25], [0.3, y - 0.11], [0.3, y + 0.11], [0.24, y + 0.25], [0.13, y + 0.36]], -5.4 + i * 2.16, AWNING.reach - 0.05, paper, 0x1a1626);
  }
  const trim = venueTrim(id, color);
  const sign = { geometry: trim.geometry, skin: still(trim.skin, () => 1.5) };
  return single(join([{ model: m.model() }, { model: sign, at: ABOUT_FACE }]), { name: `shopfront-${id}` });
}

// ── The courier ─────────────────────────────────────────────────

const UMBRELLA: readonly string[] = ['umbrella', 'canopy'];
/** Not part of the courier's file: the umbrella has its own, and the kitten is somebody to meet in the game. */
const APART: readonly string[] = [...UMBRELLA, 'kitten', 'tail'];

/** Copies the triangles that belong to some of the courier's bones. */
function pick(geometry: THREE.BufferGeometry, keep: (bone: number) => boolean): THREE.BufferGeometry {
  const bone = geometry.getAttribute('skinIndex');
  const corners = Array.from({ length: bone.count }, (_, i) => i).filter(i => keep(bone.getX(i)));
  const out = new THREE.BufferGeometry();
  for (const [name, from] of Object.entries(geometry.attributes)) {
    const to = new THREE.BufferAttribute(new (from.array.constructor as Float32ArrayConstructor)(corners.length * from.itemSize), from.itemSize);
    corners.forEach((i, k) => {
      for (let c = 0; c < from.itemSize; c++) to.setComponent(k, c, from.getComponent(i, c));
    });
    out.setAttribute(name, to);
  }
  return out;
}

/** Moves every corner to where its bone holds it. */
function pose(geometry: THREE.BufferGeometry, bones: readonly THREE.Matrix4[]): THREE.BufferGeometry {
  const [position, normal, bone] = ['position', 'normal', 'skinIndex'].map(n => geometry.getAttribute(n)) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute];
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const m = bones[bone.getX(i)]!;
    v.fromBufferAttribute(position, i).applyMatrix4(m).toArray(position.array, i * 3);
    v.fromBufferAttribute(normal, i).transformDirection(m).toArray(normal.array, i * 3);
  }
  return geometry;
}

/**
 * Runs the game's own animation and writes down where the bones are, ready for
 * any engine. `moment` says what the courier is doing at a time; after
 * `seconds` it starts over.
 */
function record(name: string, seconds: number, frames: number, moment: (t: number) => Partial<CourierState>): THREE.AnimationClip {
  const model = new CourierModel(false);
  const play = (frame: number): void => model.update(seconds / frames, { ...standing, ...moment((frame / frames) * seconds) });
  // First some rounds for the springs to fall into step.
  for (let round = Math.ceil(12 / seconds); round; round--) for (let f = 1; f <= frames; f++) play(f);

  const { hips, box } = model.outfit.bone;
  const about = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI);
  const times: number[] = [];
  const turns = new Map(model.outfit.bones.filter(b => !APART.includes(b.name)).map(b => [b, [] as number[]]));
  const [hipsAt, boxAt]: [number[], number[]] = [[], []];
  for (let f = 0; f <= frames; f++) {
    if (f) play(f);
    times.push((f / frames) * seconds);
    for (const [b, list] of turns) list.push(...(b === hips ? about.clone().multiply(b.quaternion) : b.quaternion).toArray());
    hipsAt.push(-hips.position.x, model.root.position.y + hips.position.y, -hips.position.z);
    boxAt.push(...box.position.toArray());
  }
  return new THREE.AnimationClip(name, seconds, [
    new THREE.VectorKeyframeTrack('hips.position', times, hipsAt),
    new THREE.VectorKeyframeTrack('box.position', times, boxAt),
    ...[...turns].map(([b, list]) => new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, list)),
  ]);
}

/** A rigged character: one mesh, one skeleton in a relaxed stand, and the four movements of the game. */
function courier(): Built {
  const { outfit } = new CourierModel(false);
  const body = outfit.bones.map((b, i) => ({ b, i })).filter(({ b }) => !APART.includes(b.name));
  // The same bones again, the first one turned so that everything after it faces +z.
  const bones = new Map(body.map(({ b }) => {
    const copy = new THREE.Bone();
    copy.name = b.name;
    copy.position.copy(b.position);
    return [b, copy] as const;
  }));
  for (const [b, copy] of bones) bones.get(b.parent as THREE.Bone)?.add(copy);
  const hips = bones.get(outfit.bone.hips)!;
  hips.quaternion.setFromAxisAngle(UP, Math.PI);
  const object = new THREE.Group();
  object.name = 'courier';
  object.add(hips);
  object.updateMatrixWorld(true);

  const kept = [...bones.values()];
  const slot = new Map(body.map(({ i }, k) => [i, k]));
  const geometry = pick(outfit.geometry, i => slot.has(i));
  const index = geometry.getAttribute('skinIndex');
  for (let i = 0; i < index.count; i++) index.setX(i, slot.get(index.getX(i))!);
  const worn = cutOut(pose(geometry, kept.map(b => b.matrixWorld)), outfit.sheet, outfit.places);
  const skin = new THREE.SkinnedMesh(tidy(worn.geometry), bakeMaterial(worn.skin, { name: 'courier' }));
  skin.name = 'courier-body';
  skin.bind(new THREE.Skeleton(kept), new THREE.Matrix4());
  object.add(skin);

  /** Left foot, right foot. */
  const twoSteps = (speed: number, run: number): number => (2 * stepLength(run)) / speed;
  const jump = (t: number): Partial<CourierState> => {
    const height = PLAYER.jumpSpeed * t - (PLAYER.gravity * t * t) / 2;
    return height > 0 ? { jump: height, grounded: false } : {};
  };
  return {
    object,
    clips: [
      record('Idle', BREATH, 12, () => ({})),
      record('Jog', twoSteps(PLAYER.walkSpeed, 0), 16, () => ({ speed: PLAYER.walkSpeed })),
      record('Sprint', twoSteps(PLAYER.sprintSpeed, 1), 16, () => ({ speed: PLAYER.sprintSpeed })),
      record('Jump', 1.2, 30, jump),
    ],
  };
}

function umbrella(): Built {
  const { bones, geometry, sheet, places, bone } = new CourierModel(false).outfit;
  const parts = UMBRELLA.map(name => bones.findIndex(b => b.name === name));
  // The handle stands on the ground, the canopy sits on top of it.
  const at = new THREE.Matrix4().makeTranslation(0, 0.2, 0);
  const held = bones.map(b => (b === bone.canopy ? at.clone().multiply(new THREE.Matrix4().setPosition(b.position)) : at));
  return single(cutOut(pose(pick(geometry, i => parts.includes(i)), held), sheet, places), { name: 'umbrella' });
}

// ── The list ────────────────────────────────────────────────────

const OUTFIT = 'src/courier/outfit.ts';
const STREET_MODELS = 'src/world/streetModels.ts';
const CAR_MODELS = 'src/world/carModels.ts';
const HOVER_CARS = 'src/world/hoverCars.ts';
const VENDING = 'src/world/vendingMachines.ts';
const CLUTTER = 'src/world/clutterModels.ts';
const YARD = 'src/world/yards/';

export const EXHIBITS: readonly Exhibit[] = [
  { file: 'courier', title: 'Courier', group: 'Courier and cars', source: OUTFIT, build: courier },
  { file: 'umbrella', title: 'Umbrella', group: 'Courier and cars', source: OUTFIT, build: umbrella },
  { file: 'sedan', title: 'Sedan', group: 'Courier and cars', source: CAR_MODELS, build: () => car('sedan', 0xc84a3e) },
  { file: 'taxi', title: 'Taxi', group: 'Courier and cars', source: CAR_MODELS, build: () => car('taxi', 0xf2b92e) },
  { file: 'van', title: 'Delivery van', group: 'Courier and cars', source: CAR_MODELS, build: () => car('van', 0xe4e0f0) },
  { file: 'truck', title: 'Truck', group: 'Courier and cars', source: CAR_MODELS, build: () => car('truck', 0xe4e0f0) },
  { file: 'flying-taxi', title: 'Flying taxi', group: 'Courier and cars', source: HOVER_CARS, build: () => hoverCar('flying-taxi', 'cab') },
  { file: 'flying-post-van', title: 'Flying post van', group: 'Courier and cars', source: HOVER_CARS, build: () => hoverCar('flying-post-van', 'van') },
  { file: 'street-lamp', title: 'Street lamp', group: 'Street and plaza', source: STREET_MODELS, build: () => street('street-lamp', lampModel()) },
  { file: 'traffic-light', title: 'Traffic light', group: 'Street and plaza', source: 'src/world/SignalRenderer.ts', build: trafficLight },
  { file: 'bus-stop', title: 'Bus stop', group: 'Street and plaza', source: STREET_MODELS, build: busStop },
  { file: 'bench', title: 'Bench', group: 'Street and plaza', source: STREET_MODELS, build: () => street('bench', benchModel()) },
  { file: 'bin', title: 'Bin', group: 'Street and plaza', source: STREET_MODELS, build: () => street('bin', binModel()) },
  { file: 'hydrant', title: 'Hydrant', group: 'Street and plaza', source: STREET_MODELS, build: () => street('hydrant', hydrantModel()) },
  { file: 'lantern', title: 'Paper lantern', group: 'Street and plaza', source: STREET_MODELS, build: lantern },
  { file: 'neon-gate', title: 'Neon gate', group: 'Street and plaza', source: 'src/world/gates.ts', build: neonGate },
  { file: 'koi', title: 'Koi', group: 'Street and plaza', source: 'src/world/plaza.ts', build: koi },
  { file: 'koi-pond', title: 'Koi pond', group: 'Street and plaza', source: 'src/world/plaza.ts', build: pond },
  { file: 'vending-machines', title: 'Drinks and snacks', group: 'Vending machines', source: VENDING, build: () => vending('vending-machines', 'cold', NEON.magenta) },
  { file: 'vending-ramen', title: 'Hot cans and ramen', group: 'Vending machines', source: VENDING, build: () => vending('vending-ramen', 'hot', NEON.orange) },
  { file: 'vending-umbrellas', title: 'Umbrellas and dry socks', group: 'Vending machines', source: VENDING, build: () => vending('vending-umbrellas', 'rain', NEON.cyan) },
  { file: 'vending-cat-food', title: 'Cat food', group: 'Vending machines', source: VENDING, build: () => vending('vending-cat-food', 'cats', NEON.yellow) },
  { file: 'vending-ice-cream', title: 'Ice cream', group: 'Vending machines', source: VENDING, build: () => vending('vending-ice-cream', 'ice', 0xf28ac8) },
  { file: 'vending-robot-parts', title: 'Robot parts', group: 'Vending machines', source: VENDING, build: () => vending('vending-robot-parts', 'parts', NEON.purple) },
  { file: 'street-cat', title: 'Street cat', group: 'Outside the shops', source: 'src/world/StreetCats.ts', build: () => streetCat('MIKAN') },
  { file: 'bicycle', title: 'Bicycle', group: 'Outside the shops', source: CLUTTER, build: () => outside('bicycle', 'bicycle', { paint: 0x42d0c4, bothSides: true }) },
  { file: 'menu-board', title: 'Menu board', group: 'Outside the shops', source: CLUTTER, build: () => outside('menu-board', 'menu', { paint: 0xc8824a }) },
  { file: 'shop-flag', title: 'Shop flag', group: 'Outside the shops', source: CLUTTER, build: () => outside('shop-flag', 'beerFlag', { paint: 0x2a5ad0 }) },
  { file: 'plant', title: 'Plant with lights', group: 'Outside the shops', source: CLUTTER, build: () => outside('plant', 'plant', { paint: 0xc86a48 }) },
  { file: 'flower-box', title: 'Flower box', group: 'Outside the shops', source: CLUTTER, build: () => outside('flower-box', 'flowers', { paint: 0x5a9a92 }) },
  { file: 'beer-crates', title: 'Beer crates', group: 'Outside the shops', source: CLUTTER, build: () => outside('beer-crates', 'crates', { paint: 0xe8b020 }) },
  { file: 'stools', title: 'Stools and a crate', group: 'Outside the shops', source: CLUTTER, build: () => outside('stools', 'stools', { paint: 0xe03a34 }) },
  { file: 'claw-machine', title: 'Claw machine', group: 'Beside the venues', source: `${YARD}arcade.ts`, build: () => yard('claw-machine', 'claw') },
  { file: 'capsule-machines', title: 'Capsule machines', group: 'Beside the venues', source: `${YARD}arcade.ts`, build: () => yard('capsule-machines', 'capsules') },
  { file: 'dance-machine', title: 'Dance machine', group: 'Beside the venues', source: `${YARD}arcade.ts`, build: () => yard('dance-machine', 'dance') },
  { file: 'photo-booth', title: 'Photo booth', group: 'Beside the venues', source: `${YARD}arcade.ts`, build: () => yard('photo-booth', 'booth') },
  { file: 'oden-cart', title: 'Oden cart', group: 'Beside the venues', source: `${YARD}noodle.ts`, build: () => yard('oden-cart', 'cart') },
  { file: 'noodle-table', title: 'Table with stools', group: 'Beside the venues', source: `${YARD}noodle.ts`, build: () => yard('noodle-table', 'table') },
  { file: 'loudspeakers', title: 'Loudspeakers', group: 'Beside the venues', source: `${YARD}club.ts`, build: () => yard('loudspeakers', 'speakers') },
  { file: 'scooter', title: 'Scooter', group: 'Beside the venues', source: `${YARD}club.ts`, build: () => yard('scooter', 'scooter') },
  { file: 'parcel-lockers', title: 'Parcel lockers', group: 'Beside the venues', source: `${YARD}shop.ts`, build: () => yard('parcel-lockers', 'lockers') },
  { file: 'bike-shed', title: 'Bike shed', group: 'Beside the venues', source: `${YARD}shop.ts`, build: () => yard('bike-shed', 'bikeShed') },
  { file: 'octopus-slide', title: 'Octopus slide', group: 'Beside the venues', source: `${YARD}apartment.ts`, build: () => yard('octopus-slide', 'octopus') },
  { file: 'spring-koi', title: 'Spring koi', group: 'Beside the venues', source: `${YARD}apartment.ts`, build: () => yard('spring-koi', 'springKoi') },
  { file: 'cherry-tree', title: 'Cherry tree', group: 'Beside the venues', source: `${YARD}apartment.ts`, build: () => yard('cherry-tree', 'tree') },
  { file: 'washing-line', title: 'Washing line', group: 'Beside the venues', source: `${YARD}apartment.ts`, build: () => yard('washing-line', 'laundry') },
  { file: 'sunflowers', title: 'Sunflowers', group: 'Beside the venues', source: `${YARD}apartment.ts`, build: () => yard('sunflowers', 'sunflowers') },
  { file: 'televisions', title: 'Heap of televisions', group: 'Beside the venues', source: `${YARD}hacker.ts`, build: () => yard('televisions', 'screens') },
  { file: 'sofa', title: 'Sofa', group: 'Beside the venues', source: `${YARD}hacker.ts`, build: () => yard('sofa', 'sofa') },
  { file: 'server-racks', title: 'Server racks', group: 'Beside the venues', source: `${YARD}hacker.ts`, build: () => yard('server-racks', 'racks') },
  { file: 'radio-mast', title: 'Radio mast', group: 'Beside the venues', source: `${YARD}hacker.ts`, build: () => yard('radio-mast', 'mast') },
  ...LANDMARKS.map((def): Exhibit => ({
    file: `shopfront-${def.id}`,
    title: def.name.replace(/[A-Z]+/g, w => w[0] + w.slice(1).toLowerCase()),
    group: 'Shopfronts',
    source: 'src/world/venueFronts.ts',
    build: () => shopfront(def),
  })),
  { file: 'phone-booth', title: 'Phone booth', group: 'Example', source: 'tools/example.ts', build: () => single(phoneBoothModel(), { name: 'phone-booth' }) },
];
