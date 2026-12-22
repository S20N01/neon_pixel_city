/**
 * The models that `npm run models` writes into models/. To add one, build it
 * with the Modeller (src/render/Modeller.ts) and give it a line in EXHIBITS.
 * They all stand on y = 0, look toward +z and are measured in metres, which is
 * what the .glb format asks for.
 */
import * as THREE from 'three';
import { CITY, LANDMARKS, NEON, PLAYER } from '../src/config';
import { neonAcross, paint } from '../src/render/brushes';
import { CourierModel, type CourierState } from '../src/render/CourierModel';
import { Modeller, type Model } from '../src/render/Modeller';
import { darker, GLYPH_H, lighter, LIVE, mixHex, Picture } from '../src/render/picture';
import { INK } from '../src/render/stamps';
import { LANE_OFFSET } from '../src/sim/roadTraffic';
import { buildCarModel, type CarKind } from '../src/world/carModels';
import { SIDEWALK_HEIGHT, SIGNAL_INSET, WATER_LEVEL } from '../src/world/cityLayout';
import { basinModel, KOI, koiModel } from '../src/world/plaza';
import { LENS, lampPicture, mastModel, SIGNAL_DEEP, SIGNAL_Y } from '../src/world/SignalRenderer';
import { benchModel, binModel, hydrantModel, lampModel, paperLantern, shelterGlass, shelterModel, vendingModel } from '../src/world/streetModels';
import { FRONT, paintFront, paintLantern } from '../src/world/venueFronts';
import { AWNING, venueTrim } from '../src/world/venueTrim';
import { bake, bakeMaterial, type BakeOptions, join, recolour, still, tidy, withPalette } from './bake';
import { phoneBoothModel } from './example';

export interface Built {
  object: THREE.Object3D;
  clips?: THREE.AnimationClip[];
}

export interface Exhibit {
  /** File name without the ending. */
  file: string;
  title: string;
  group: 'Courier' | 'Cars' | 'Street' | 'Plaza' | 'Shopfronts' | 'Example';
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

/** Faces −z in the game, +z in the file. */
const street = (name: string, model: Model, options: Partial<BakeOptions> = {}): Built => single(model, { name, ...options }, Math.PI);

// ── Cars ────────────────────────────────────────────────────────

function car(kind: CarKind, color: number): Built {
  const { geometry, skin } = buildCarModel(kind);
  // Tail lights on, brakes off.
  return street(kind, { geometry, skin: still(skin, () => 1.5) }, { paint: color });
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

const random = (x: number, y: number): number => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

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
function shopfront({ id, name, subtitle, color: key }: (typeof LANDMARKS)[number]): Built {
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

  const board = { w: 18, h: 4.5, y: 6.6 };
  const sign = paint(16.6, 2.9, (p, w, h) => {
    p.rect(0, 0, w, h, 0x15183a);
    neonAcross(p, 16, name, color, 5, 1.2);
    neonAcross(p, 16 - GLYPH_H * 2 - 3, subtitle.replace('·', '-'), mixHex(color, 0xffffff, 0.5), 2, 0.9);
  });
  const m = new Modeller();
  m.box(20, TALL, 3, 0, 0, -1.5, { front: face, sides: side, back: darker(wall, 0.35), top: darker(wall, 0.45) });
  m.quad([-8.3, board.y - 1.45, 0.285], [8.3, board.y - 1.45, 0.285], [8.3, board.y + 1.45, 0.285], [-8.3, board.y + 1.45, 0.285], sign);
  if (id === 'noodle') {
    const paper = paintLantern();
    const y = AWNING.front - AWNING.drop - 0.38;
    for (let i = 0; i < 6; i++) m.lathe([[0.13, y - 0.36], [0.24, y - 0.25], [0.3, y - 0.11], [0.3, y + 0.11], [0.24, y + 0.25], [0.13, y + 0.36]], -5.4 + i * 2.16, AWNING.reach - 0.05, paper, 0x1a1626);
  }
  return single(join([{ model: m.model() }, { model: venueTrim(id, color, board), at: ABOUT_FACE }]), { name: `shopfront-${id}` });
}

// ── The courier ─────────────────────────────────────────────────

/** Bones of the umbrella, which is a file of its own. */
const UMBRELLA = ['umbrella', 'canopy'];

/** Copies the triangles that belong to some of the courier's bones. */
function pick(geometry: THREE.BufferGeometry, keep: (bone: number) => boolean): THREE.BufferGeometry {
  const bone = geometry.getAttribute('skinIndex');
  const corners = Array.from({ length: bone.count }, (_, i) => i).filter(i => keep(bone.getX(i)));
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color', 'aGlow', 'skinIndex', 'skinWeight']) {
    const from = geometry.getAttribute(name);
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

const standing = (over: Partial<CourierState>): CourierState => ({ x: 0, y: 0, z: 0, yaw: 0, speed: 0, grounded: true, umbrella: 0, ...over });

/** Runs the game's own animation code and writes down where the bones are: one loop of it, ready for any engine. */
function record(name: string, state: CourierState, seconds: number, frames: number, skip: readonly string[]): THREE.AnimationClip {
  const model = new CourierModel();
  // Let it ease into the pose before the loop starts.
  for (let i = 0; i < 240; i++) model.update(1 / 60, state);
  const bones = model.mesh.skeleton.bones.filter(b => !UMBRELLA.includes(b.name) && !skip.includes(b.name));
  const times: number[] = [];
  const turns = bones.map((): number[] => []);
  const height: number[] = [];
  const turned = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI);
  for (let f = 0; f <= frames; f++) {
    if (f) model.update(seconds / frames, state);
    times.push((f / frames) * seconds);
    bones.forEach((b, k) => turns[k]!.push(...(b.name === 'hips' ? turned.clone().multiply(b.quaternion) : b.quaternion).toArray()));
    height.push(0, bones[0]!.position.y, 0);
  }
  return new THREE.AnimationClip(name, seconds, [
    new THREE.VectorKeyframeTrack('hips.position', times, height),
    ...bones.map((b, k) => new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, turns[k]!)),
  ]);
}

/** A rigged character: one mesh, one skeleton in a relaxed stand, and the four movements of the game. */
function courier(): Built {
  const { mesh, root } = new CourierModel();
  root.updateMatrixWorld(true);
  const old = mesh.skeleton.bones;
  const body = old.map((b, i) => ({ b, i })).filter(({ b }) => !UMBRELLA.includes(b.name));
  // The same bones again, the first one turned so that everything after it faces +z.
  const bones = new Map(body.map(({ b }) => {
    const copy = new THREE.Bone();
    copy.name = b.name;
    copy.position.copy(b.position);
    return [b, copy] as const;
  }));
  for (const [b, copy] of bones) bones.get(b.parent as THREE.Bone)?.add(copy);
  const hips = bones.get(old[0]!)!;
  hips.quaternion.setFromAxisAngle(UP, Math.PI);
  const object = new THREE.Group();
  object.name = 'courier';
  object.add(hips);
  object.updateMatrixWorld(true);

  const kept = [...bones.values()];
  const slot = new Map(body.map(({ i }, k) => [i, k]));
  const geometry = pick(mesh.geometry, i => slot.has(i));
  const index = geometry.getAttribute('skinIndex');
  for (let i = 0; i < index.count; i++) index.setX(i, slot.get(index.getX(i))!);
  const worn = withPalette(pose(geometry, kept.map(b => b.matrixWorld)));
  const skin = new THREE.SkinnedMesh(tidy(worn.geometry), bakeMaterial(worn.skin, { name: 'courier', bothSides: true }));
  skin.name = 'courier-body';
  skin.bind(new THREE.Skeleton(kept), new THREE.Matrix4());
  object.add(skin);

  // One loop is two steps; how far they reach is set in CourierModel.update.
  const loop = (speed: number, step: number): number => (2 * step) / speed;
  return {
    object,
    clips: [
      record('Idle', standing({}), (Math.PI * 2) / 2.2, 12, ['head']),
      record('Jog', standing({ speed: PLAYER.walkSpeed }), loop(PLAYER.walkSpeed, 1), 16, []),
      record('Sprint', standing({ speed: PLAYER.sprintSpeed }), loop(PLAYER.sprintSpeed, 1.7), 16, []),
      record('Jump', standing({ grounded: false }), 0.5, 1, []),
    ],
  };
}

function umbrella(): Built {
  const { skeleton, geometry } = new CourierModel().mesh;
  const [handle, canopy] = UMBRELLA.map(name => skeleton.bones.findIndex(b => b.name === name)) as [number, number];
  const at = new THREE.Matrix4().makeTranslation(0, 0.07, 0);
  const held = skeleton.bones.map((b, i) => (i === canopy ? at.clone().multiply(new THREE.Matrix4().setPosition(b.position)) : at));
  return single(withPalette(pose(pick(geometry, i => i === handle || i === canopy), held)), { name: 'umbrella', bothSides: true });
}

// ── The list ────────────────────────────────────────────────────

const STREET_MODELS = 'src/world/streetModels.ts';
const CAR_MODELS = 'src/world/carModels.ts';

export const EXHIBITS: readonly Exhibit[] = [
  { file: 'courier', title: 'Courier', group: 'Courier', source: 'src/render/CourierModel.ts', build: courier },
  { file: 'umbrella', title: 'Umbrella', group: 'Courier', source: 'src/render/CourierModel.ts', build: umbrella },
  { file: 'sedan', title: 'Sedan', group: 'Cars', source: CAR_MODELS, build: () => car('sedan', 0xc84a3e) },
  { file: 'taxi', title: 'Taxi', group: 'Cars', source: CAR_MODELS, build: () => car('taxi', 0xf2b92e) },
  { file: 'van', title: 'Delivery van', group: 'Cars', source: CAR_MODELS, build: () => car('van', 0xe4e0f0) },
  { file: 'truck', title: 'Truck', group: 'Cars', source: CAR_MODELS, build: () => car('truck', 0xe4e0f0) },
  { file: 'street-lamp', title: 'Street lamp', group: 'Street', source: STREET_MODELS, build: () => street('street-lamp', lampModel()) },
  { file: 'traffic-light', title: 'Traffic light', group: 'Street', source: 'src/world/SignalRenderer.ts', build: trafficLight },
  { file: 'bus-stop', title: 'Bus stop', group: 'Street', source: STREET_MODELS, build: busStop },
  { file: 'vending-machines', title: 'Vending machines', group: 'Street', source: STREET_MODELS, build: () => street('vending-machines', vendingModel(), { paint: NEON.magenta }) },
  { file: 'bench', title: 'Bench', group: 'Street', source: STREET_MODELS, build: () => street('bench', benchModel()) },
  { file: 'bin', title: 'Bin', group: 'Street', source: STREET_MODELS, build: () => street('bin', binModel()) },
  { file: 'hydrant', title: 'Hydrant', group: 'Street', source: STREET_MODELS, build: () => street('hydrant', hydrantModel()) },
  { file: 'lantern', title: 'Paper lantern', group: 'Street', source: STREET_MODELS, build: lantern },
  { file: 'koi', title: 'Koi', group: 'Plaza', source: 'src/world/plaza.ts', build: koi },
  { file: 'koi-pond', title: 'Koi pond', group: 'Plaza', source: 'src/world/plaza.ts', build: pond },
  ...LANDMARKS.map((def): Exhibit => ({
    file: `shopfront-${def.id}`,
    title: def.name.replace(/[A-Z]+/g, w => w[0] + w.slice(1).toLowerCase()),
    group: 'Shopfronts',
    source: 'src/world/venueFronts.ts',
    build: () => shopfront(def),
  })),
  { file: 'phone-booth', title: 'Phone booth', group: 'Example', source: 'tools/example.ts', build: () => single(phoneBoothModel(), { name: 'phone-booth' }) },
];
