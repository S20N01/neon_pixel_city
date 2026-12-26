/**
 * What a delivery looks like in the street: the parcel by the door, the mark
 * and the beam of light over whoever is next, and how the parcel hops into
 * the box on the courier's back and out of it again.
 */
import * as THREE from 'three';
import { NEON } from '../config';
import type { FrameContext } from '../game/Level';
import { paint, TX } from '../render/brushes';
import type { CityUniforms } from '../render/cityLight';
import { createBeamMaterial } from '../render/effectMaterials';
import { Modeller, type Model } from '../render/Modeller';
import { createPaintedMaterial } from '../render/paintedMaterial';
import { darker, lighter, Picture, type Swatch } from '../render/picture';
import { MIRROR_LAYER } from '../render/StreetMirror';
import { createShadowMaterial } from '../render/wetGround';
import { SIDEWALK_HEIGHT } from './cityLayout';
import type { Errand, Spot } from './parcels';
import type { Stage } from './stage';

const CARD = 0xc48f58;
/** Stands for the ribbon until it gets its colour, which glows a little: you should find a parcel in the dark. */
const RIBBON = 0xff00ff;
const RIBBON_GLOW = 0.8;
/** Width, height and depth of a parcel in metres. */
export const PARCEL = [12 / TX, 9 / TX, 10 / TX] as const;

/** A cardboard box with a ribbon around it and a bow on top. */
export function parcelModel(): Model {
  const m = new Modeller();
  const [w, h, d] = PARCEL;
  const side = (wide: number, label: boolean): Picture => paint(wide, h, (p, pw, ph) => {
    p.rect(0, 0, pw, ph, CARD);
    p.rect(0, 0, pw, 1, darker(CARD, 0.3)), p.rect(0, ph - 1, pw, 1, lighter(CARD, 0.3));
    p.rect(pw - 1, 0, 1, ph - 1, darker(CARD, 0.15));
    p.rect(pw / 2 - 1, 0, 2, ph, RIBBON);
    if (label) p.rect(pw - 4, 1, 3, 3, 0xfff6e6, 0.2), p.rect(pw - 4, 2, 2, 1, 0x4a3a4a);
  });
  const lid = paint(w, d, (p, pw, ph) => {
    p.rect(0, 0, pw, ph, lighter(CARD, 0.14));
    p.box(0, 0, pw, ph, lighter(CARD, 0.32));
    p.rect(pw / 2 - 1, 0, 2, ph, RIBBON), p.rect(0, ph / 2 - 1, pw, 2, RIBBON);
  });
  m.box(w, h, d, 0, 0, 0, { front: side(w, true), back: side(w, false), sides: side(d, false), top: lid, bottom: darker(CARD, 0.5) });
  for (const s of [-1, 1]) m.box(0.19, 0.125, 0.125, s * 0.13, h, 0, RIBBON);
  m.box(0.08, 0.08, 0.14, 0, h, 0, RIBBON);
  return m.model();
}

const ARROW = ['...#####...', '...#####...', '...#####...', '...#####...', '###########', '.#########.', '..#######..', '...#####...', '....###....', '.....#.....'];
const BUBBLE = [
  '.wwwwwwwwwwwww.', 'wwwwwwwwwwwwwww', 'wwwbbbbrbbbbwww', 'wwwbbbbrbbbbwww', 'wwwrrrrrrrrrwww', 'wwwbbbbrbbbbwww', 'wwwbbbbrbbbbwww', 'wwwddddrddddwww',
  'wwwwwwwwwwwwwww', '.wwwwwwwwwwwww.', '..........www..', '...........www.', '.............ww',
];

/** A thick pixel picture that stands on y = 0 and faces +z, and another one on its back. */
function sign(front: readonly string[], back: readonly string[], colors: Readonly<Record<string, Swatch>>, edge: Swatch): Model {
  const [w, h] = [front[0]!.length, front.length];
  const m = new Modeller();
  [front, back].forEach((rows, i) => {
    const picture = new Picture(w, h);
    picture.sprite(0, 0, rows, colors);
    m.place(0, 0, i * Math.PI, () => m.relief(picture, -w / 2 / TX, 0, 1 / TX, edge));
  });
  return m.model();
}
/** Here is a parcel. */
export const arrowModel = (): Model => sign(ARROW, ARROW, { '#': [NEON.yellow, 1] }, [0xb8741c, 0.6]);
/** Somebody waits for a parcel. The bubble comes from the lower right, or from the lower left on its back. */
export const bubbleModel = (): Model =>
  sign(BUBBLE, BUBBLE.map(row => [...row].reverse().join('')), { w: [0xfff4e2, 0.85], b: [0xb87f48, 0.7], d: [0x8a5a30, 0.7], r: [0xe03a5c, 0.95] }, [0xb0a090, 0.4]);

/** A parcel that can be tied with a ribbon of any colour. */
class Parcel {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly skin: Picture;
  private readonly ribbon: readonly number[];

  constructor(uniforms: CityUniforms, { geometry, skin }: Model) {
    this.skin = skin;
    const probe = new Picture(1, 1);
    probe.px(0, 0, RIBBON);
    this.ribbon = [...skin.texels.keys()].filter(i => skin.texels[i] === probe.texels[0]);
    this.mesh = new THREE.Mesh(geometry, createPaintedMaterial(uniforms, skin, { cut: 'prop' }));
    this.mesh.visible = false;
  }

  tie(color: number): void {
    const dye = new Picture(1, 1);
    dye.px(0, 0, color, RIBBON_GLOW);
    for (const i of this.ribbon) this.skin.texels[i] = dye.texels[0]!;
    (this.mesh.material.uniforms.uMap!.value as THREE.DataTexture).needsUpdate = true;
  }
}

/** Seconds: bending down before the parcel jumps, and how long it is in the air. */
const REACH = 0.3;
const HOP = 0.55;
/** How high it jumps, and how small it is in the box: it is bigger on the inside. */
const ARC = 0.85;
const PACKED = 0.45;
/** The lid of the box, seen from the courier's feet: up, and behind. */
const LID = { up: 1.36, back: 0.3 } as const;
/** Where people hold a parcel. */
const HELD = { up: 0.62, ahead: 0.32 } as const;
/** How far above the pavement an arrow hangs over a parcel, and a bubble beside a head. */
const ABOVE = { parcel: 1.15, mouth: 1.5 } as const;
/** How far beside and in front of the head. */
const BESIDE = { side: 1.02, front: 0.12 } as const;
const BEAM = 26;
/** Where the beam begins, so that it doesn't wash out what it points at: over the arrow, and over an umbrella. */
const CLEAR = { arrow: 1.9, umbrella: 2.45 } as const;
/** The beam goes out for a courier who is nearly there, between these distances. */
const FOUND = [5, 13] as const;

const { lerp, smoothstep } = THREE.MathUtils;

/** What the customer does while they hold it (see StreetLife). */
export interface Holder extends Spot {
  readonly yaw: number;
}

export class DeliveryView {
  private readonly shadow: THREE.Mesh;
  private readonly arrow: THREE.Mesh;
  private readonly bubble: THREE.Mesh;
  private readonly beam: THREE.Mesh;
  private readonly light: { uShow: THREE.IUniform<number> };
  /** The one that is next, and the one the last customer still holds. */
  private next: Parcel;
  private last: Parcel;
  /** Seconds since the parcel began to move, into the box or out of it. */
  private hop: { t: number; way: 'in' | 'out' } | null = null;
  private mark: { at: Spot & { readonly yaw?: number }; mesh: THREE.Mesh; shown: number } | null = null;
  /** The side of the customer the bubble is on, as seen by the camera: -1 is left. */
  private side = -1;
  /** Where the parcel stood, where the box on the courier's back is, and where the customer's hands are. */
  private readonly start = new THREE.Vector3();
  private readonly lid = new THREE.Vector3();
  private readonly hands = new THREE.Vector3();

  constructor({ scene, uniforms }: Stage) {
    const thing = ({ geometry, skin }: Model): THREE.Mesh => new THREE.Mesh(geometry, createPaintedMaterial(uniforms, skin, { cut: 'prop' }));
    this.next = new Parcel(uniforms, parcelModel());
    this.last = new Parcel(uniforms, parcelModel());
    this.arrow = thing(arrowModel());
    this.bubble = thing(bubbleModel());
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.95).rotateX(-Math.PI / 2), createShadowMaterial());
    this.shadow.renderOrder = 1;
    const material = createBeamMaterial(uniforms.uTime, new THREE.Color(NEON.yellow), { height: BEAM, columns: 28, strength: 2.4, foot: 0.12 });
    this.light = material.uniforms;
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.5, BEAM, 14, 1, true).translate(0, BEAM / 2, 0), material);
    this.beam.renderOrder = 3;
    const seen = [this.next.mesh, this.last.mesh, this.arrow, this.bubble];
    for (const mesh of seen) mesh.layers.enable(MIRROR_LAYER);
    for (const mesh of [this.arrow, this.bubble, this.shadow, this.beam]) mesh.visible = false;
    scene.add(...seen, this.shadow, this.beam);
  }

  /** A parcel waits beside a door. */
  lay({ parcel, parcelAt: at }: Errand): void {
    const { next } = this;
    next.tie(parcel.ribbon);
    next.mesh.visible = this.shadow.visible = true;
    next.mesh.position.set(at.x, SIDEWALK_HEIGHT, at.z);
    next.mesh.rotation.set(0, at.rotY, 0);
    next.mesh.scale.setScalar(1);
    this.shadow.position.set(at.x, SIDEWALK_HEIGHT + 0.02, at.z);
    this.shadow.rotation.y = at.rotY;
    this.point(at, this.arrow);
  }

  /** The courier picks it up: into the box with it, and off to whoever waits for it. */
  take({ customer }: Errand): void {
    this.start.copy(this.next.mesh.position);
    this.hop = { t: 0, way: 'in' };
    this.last.mesh.visible = false;
    this.point(customer, this.bubble);
  }

  /** The customer gets it, and keeps it. */
  give(): void {
    [this.last, this.next] = [this.next, this.last];
    this.last.mesh.visible = true;
    this.hop = { t: REACH, way: 'out' };
    this.point(null);
  }

  /** @param holder the customer, and how high they hop */
  update({ dt, time, player, heading, camera }: FrameContext, floor: number, holder: Holder | null, hop: number): void {
    const { mark } = this;
    if (mark) {
      const { at, mesh } = mark;
      mark.shown = Math.min(1, mark.shown + dt / 0.35);
      const bob = 0.09 * Math.sin(time * 3.2);
      if (at.yaw === undefined) {
        mesh.position.set(at.x, SIDEWALK_HEIGHT + ABOVE.parcel + bob, at.z);
        mesh.rotation.y = time * 1.7;
      } else this.speak(at.x, at.z, at.yaw, bob * 0.6, camera);
      // Pops up, a little too big at first.
      mesh.scale.setScalar(Math.max(0.01, mark.shown * (1 + 0.9 * Math.sin(mark.shown * Math.PI) * (1 - mark.shown))));
      this.beam.position.set(at.x, SIDEWALK_HEIGHT + (at.yaw === undefined ? CLEAR.arrow : CLEAR.umbrella), at.z);
      this.light.uShow.value = mark.shown * smoothstep(Math.hypot(player.x - at.x, player.z - at.z), FOUND[0], FOUND[1]);
    }

    const { lid, hands, last, hop: flight } = this;
    lid.set(player.x + Math.sin(heading) * LID.back, floor + player.y + LID.up, player.z + Math.cos(heading) * LID.back);
    if (holder) hands.set(holder.x - Math.sin(holder.yaw) * HELD.ahead, SIDEWALK_HEIGHT + HELD.up + hop, holder.z - Math.cos(holder.yaw) * HELD.ahead);
    if (flight) this.fly(flight, dt);
    else if (holder && last.mesh.visible) {
      last.mesh.position.copy(hands);
      last.mesh.rotation.y = holder.yaw + Math.PI;
    }
  }

  /** Holds the bubble beside the customer's head, toward the camera. Not above it: the sign of the shop is there, and it is the address. */
  private speak(x: number, z: number, yaw: number, bob: number, camera: THREE.Camera): void {
    const turn = Math.atan2(camera.position.x - x, camera.position.z - z);
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    // To the right of the camera is (cos, -sin). Along the wall, the bubble goes to the side where the street is.
    const street = -Math.sin(yaw) * cos + Math.cos(yaw) * sin;
    if (Math.abs(street) > 0.25) this.side = Math.sign(street);
    const { side } = this;
    this.bubble.position.set(x + cos * BESIDE.side * side + sin * BESIDE.front, SIDEWALK_HEIGHT + ABOVE.mouth + bob, z - sin * BESIDE.side * side + cos * BESIDE.front);
    this.bubble.rotation.y = turn + (side > 0 ? Math.PI : 0);
  }

  /** Moves the parcel along its arc: from the ground into the box, or from the box into somebody's hands. */
  private fly(flight: { t: number; way: 'in' | 'out' }, dt: number): void {
    flight.t += dt;
    const packing = flight.way === 'in';
    const { mesh } = packing ? this.next : this.last;
    const k = Math.min(1, Math.max(0, (flight.t - REACH) / HOP));
    if (k > 0) this.shadow.visible = false;
    if (packing) mesh.position.lerpVectors(this.start, this.lid, k);
    else mesh.position.lerpVectors(this.lid, this.hands, k);
    mesh.position.y += ARC * 4 * k * (1 - k);
    if (k > 0) mesh.rotation.y += dt * 9;
    mesh.scale.setScalar(packing ? lerp(1, PACKED, k * k) : lerp(PACKED, 1, Math.sqrt(k)));
    if (k < 1) return;
    this.hop = null;
    if (packing) mesh.visible = false;
  }

  /** Hangs a mark over a spot, or takes it away. */
  private point(at: (Spot & { readonly yaw?: number }) | null, mesh: THREE.Mesh = this.arrow): void {
    this.arrow.visible = this.bubble.visible = this.beam.visible = false;
    this.mark = at && { at, mesh, shown: 0 };
    if (!at) return;
    mesh.visible = this.beam.visible = true;
  }
}
