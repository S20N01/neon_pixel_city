/**
 * What the courier is made of: short legs, a big hood with ears, a windbreaker
 * in blocks of colour, and a yellow delivery box with a face. You mostly see
 * the courier from behind, so the box is the friendly side.
 *
 * It faces −z and stands on y = 0. Pictures here have 32 texels per metre,
 * twice as many as the street: about one per pixel on the screen.
 */
import * as THREE from 'three';
import { NEON } from '../config';
import type { Paint, Vec } from '../render/Modeller';
import { darker, lighter, mixHex, Picture } from '../render/picture';
import { Figure, type Built } from './Figure';
import { LEGS } from './Motion';
import { LEDS } from './PackFace';

const FINE = 32;

const HOOD = 0xac78ff;
const JACKET = 0x944fe0;
const YOKE = 0xf1eaff;
const SEAM = 0x5c2c8c;
const LINING = 0xa82a72;
const PINK = 0xff5fae;
const SKIN = 0xffb890;
const HAIR = 0x35235c;
const EYE = 0x1f1240;
const PANTS = 0x2f3468;
const SHOE = 0xf6f2ff;
const BOX = 0xffb31f;
const DARK = 0x1c1732;

/** Neon piping, and the light of the umbrella. */
const PIPING: Paint = [NEON.magenta, 1.9];
const TUBE: Paint = [NEON.cyan, 1.05];

export const BONES = [
  'hips', 'thigh_L', 'knee_L', 'ankle_L', 'thigh_R', 'knee_R', 'ankle_R',
  'spine', 'chest', 'box', 'charm', 'stowed', 'kitten', 'tail', 'head', 'ear_L', 'ear_R',
  'shoulder_L', 'elbow_L', 'hand_L', 'shoulder_R', 'elbow_R', 'hand_R', 'umbrella', 'canopy',
] as const;
export type BoneName = (typeof BONES)[number];

/** Pictures that change while the courier is about. */
export interface Faces {
  open: Picture;
  shut: Picture;
  /** Where the LEDs of the box go. */
  leds: Picture;
  /** Two panels of the umbrella that take turns, as they are and in the colours of a sunset. */
  canopy: readonly [Picture, Picture];
  sunset: readonly [Picture, Picture];
}

export interface Outfit extends Built {
  bone: Record<BoneName, THREE.Bone>;
  faces: Faces;
}

const sew = (w: number, h: number, draw: (p: Picture, w: number, h: number) => void): Picture => {
  const p = new Picture(Math.max(1, Math.round(w * FINE)), Math.max(1, Math.round(h * FINE)));
  draw(p, p.width, p.height);
  return p;
};

/** The head, wrapped around once: 48 × 24 texels, the nose between columns 23 and 24. */
function paintHead(shut: boolean): Picture {
  const p = new Picture(48, 24);
  p.rect(0, 0, 48, 24, SKIN);
  p.rect(0, 0, 48, 5, darker(SKIN, 0.14));
  for (const x of [14, 31]) p.rect(x, 7, 3, 2, 0xff8f86);
  p.rect(23, 5, 2, 1, 0x9c3a58), p.px(22, 6, 0x9c3a58), p.px(25, 6, 0x9c3a58);
  for (const [x, outer] of [[18, 17], [26, 30]] as const) {
    if (shut) {
      // Closed eyes curve upwards: they close when something is nice.
      p.rect(x, 11, 4, 1, EYE), p.px(x - 1, 10, EYE), p.px(x + 4, 10, EYE);
      continue;
    }
    p.rect(x, 8, 4, 6, EYE), p.px(outer, 13, EYE);
    p.rect(x, 8, 4, 2, 0x7d4dff, 0.3), p.rect(x + 1, 8, 2, 1, 0xc9a6ff, 0.45);
    p.rect(x + 1, 11, 2, 2, 0xffffff, 0.5), p.px(x + 3, 10, 0xc9a6ff, 0.3);
  }
  // A fringe, combed to one side, with one strand dyed.
  p.rect(0, 16, 48, 8, HAIR);
  const fringe = [6, 5, 3, 1, 0, 1, 1, 2, 1, 2, 3, 1, 1, 0, 1, 1, 4, 6];
  fringe.forEach((long, i) => p.rect(15 + i, 16 - long, 1, long, HAIR));
  p.rect(24, 13, 2, 8, PINK), p.px(26, 15, PINK), p.rect(24, 13, 1, 8, lighter(PINK, 0.3));
  p.rect(17, 19, 5, 1, lighter(HAIR, 0.22)), p.rect(28, 19, 4, 1, lighter(HAIR, 0.22));
  return p;
}

function buildLeg(f: Figure, hips: THREE.Bone, side: -1 | 1): void {
  const letter = side < 0 ? 'L' : 'R';
  const thigh = f.bone(`thigh_${letter}`, hips, side * 0.088, -0.05, 0);
  const knee = f.bone(`knee_${letter}`, thigh, 0, -LEGS.thigh, 0);
  const ankle = f.bone(`ankle_${letter}`, knee, 0, -LEGS.shin, 0);
  const cloth = sew(0.5, 0.32, (p, w, h) => {
    p.rect(0, 0, w, h, PANTS);
    // A stripe down the outside.
    const x = side < 0 ? 11 : 3;
    p.rect(x, 0, 2, h, YOKE), p.rect(x + (side < 0 ? 2 : -1), 0, 1, h, PINK);
    p.rect(7, 0, 1, h, darker(PANTS, 0.22));
  });
  f.on(thigh, () => {
    f.turned([[0, -0.3], [0.06, -0.295], [0.082, -0.22], [0.094, -0.1], [0.092, -0.01], [0.06, 0.05], [0, 0.065]], cloth, { sides: 10 });
    f.at(side * 0.09, -0.17, 0.005, () => f.pad(0.035, 0.1, 0.1, 0.012, { all: lighter(PANTS, 0.1), top: darker(PANTS, 0.3) }));
  });
  f.on(knee, () => {
    f.turned([[0, -0.235], [0.05, -0.23], [0.078, -0.212], [0.09, -0.17], [0.084, -0.07], [0.078, 0], [0.05, 0.05], [0, 0.065]], cloth, { sides: 10 });
    f.turned([[0.055, -0.262], [0.06, -0.225]], darker(PANTS, 0.45), { sides: 8 });
  });
  f.on(ankle, () => {
    // High sneakers on glowing soles. For a pad, "back" is −z: the toes.
    const upper = sew(0.26, 0.11, (p, w, h) => {
      p.rect(0, 0, w, h, SHOE);
      p.rect(0, 0, w, 1, darker(SHOE, 0.25)), p.rect(Math.floor(w / 2) - 1, 1, 2, 2, 0x7c4ce6);
    });
    f.at(0, -0.068, -0.042, () => f.pad(0.152, 0.044, 0.292, 0.02, [NEON.cyan, 1.35]));
    f.at(0, -0.01, -0.03, () => f.pad(0.136, 0.095, 0.246, 0.044, { all: SHOE, left: upper, right: upper }));
    f.at(0, -0.03, -0.135, () => f.ball([0.066, 0.04, 0.055], PINK, 10, 6));
    f.at(0, 0.035, -0.055, () => f.pad(0.06, 0.03, 0.08, 0.012, PINK));
    f.turned([[0.062, -0.01], [0.064, 0.03], [0.058, 0.055], [0.045, 0.055]], darker(SHOE, 0.12), { sides: 8 });
  });
}

function buildJacket(f: Figure, chest: THREE.Bone): void {
  const body = sew(1.25, 0.36, (p, w, h) => {
    p.rect(0, 0, w, h, JACKET);
    const mid = w / 2;
    p.rect(mid - 1, 0, 2, h, SEAM), p.rect(mid - 1, 0, 1, h, lighter(JACKET, 0.3));
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) p.px(mid - 0.5 + s * (4.5 + i), 5 - i, SEAM), p.px(mid - 0.5 + s * (4.5 + i), 4 - i, darker(JACKET, 0.3));
  });
  const yoke = sew(1.25, 0.22, (p, w, h) => {
    p.rect(0, 0, w, h, YOKE);
    p.rect(w / 2 - 1, 0, 2, h, SEAM);
    // A cat for a badge.
    p.rect(w / 2 + 4, 1, 4, 2, PINK, 0.8), p.px(w / 2 + 4, 3, PINK, 0.8), p.px(w / 2 + 7, 3, PINK, 0.8);
  });
  const flat = { flat: 0.74, sides: 14 };
  f.on(chest, () => {
    f.turned([[0, -0.07], [0.17, -0.075], [0.17, -0.075], [0.204, -0.05], [0.212, 0], [0.2, 0.1], [0.202, 0.2], [0.204, 0.25]], body, flat);
    f.turned([[0.204, 0.272], [0.198, 0.32], [0.172, 0.375], [0.12, 0.41], [0.08, 0.425]], yoke, flat);
    f.turned([[0.204, 0.25], [0.209, 0.253], [0.209, 0.269], [0.204, 0.272]], [PINK, 0.45], flat);
    f.at(0, -0.074, 0, () => f.ring(0.178, 0.013, PIPING, { flat: 0.76, sides: 14 }));
    f.turned([[0.1, 0.395], [0.122, 0.42], [0.12, 0.46], [0.108, 0.47], [0.095, 0.45]], SEAM, { flat: 0.88, sides: 12 });
    // What holds the box: straps, and a clip across the chest.
    for (const s of [-1, 1]) {
      const strap: Vec[] = [[0.118, 0.02, -0.146], [0.112, 0.27, -0.15], [0.108, 0.34, -0.13], [0.104, 0.392, -0.087], [0.1, 0.42, -0.035], [0.1, 0.424, 0.02], [0.1, 0.395, 0.085], [0.1, 0.33, 0.15]];
      const worn = strap.map(([x, y, z]): Vec => [s * x, y, z]);
      worn.forEach((p, i) => {
        if (i) f.limb(worn[i - 1]!, p, 0.024, 0.024, DARK, 6);
        f.at(...p, () => f.ball([0.024, 0.024, 0.024], DARK, 6, 4));
      });
    }
    f.at(0, 0.17, -0.158, () => f.pad(0.19, 0.022, 0.018, 0.008, DARK));
    f.at(0, 0.17, -0.166, () => f.pad(0.04, 0.034, 0.018, 0.008, [NEON.cyan, 1.2]));
  });
}

/** The box. Its back, for a pad the "front", has the screen. */
function buildBox(f: Figure, chest: THREE.Bone, leds: Picture): void {
  const box = f.bone('box', chest, 0, 0.215, 0.145);
  const [w, h, d] = [0.54, 0.47, 0.26];
  const shell = sew(w, h, (p, pw, ph) => {
    p.rect(0, 0, pw, ph, BOX);
    p.rect(0, 0, pw, 2, darker(BOX, 0.24)), p.rect(0, ph - 2, pw, 1, lighter(BOX, 0.35));
  });
  const side = (draw: (p: Picture) => void): Picture => sew(d, h, (p, pw, ph) => {
    p.rect(0, 0, pw, ph, BOX), p.rect(0, 0, pw, 2, darker(BOX, 0.24));
    p.rect(0, 3, pw, 1, YOKE, 0.3);
    draw(p);
  });
  // Stickers from places it has been to, and a bolt for everybody who is waiting for a parcel.
  const stickers = side(p => {
    p.sprite(1, 4, ['d...d.', 'dd.dd.', 'dcdcd.', 'ddddd.', '......', '.p.p..', 'ppppp.', '.ppp..', '..p...'], { d: [DARK, 0], c: [NEON.cyan, 0.5], p: [PINK, 0.4] });
  });
  const bolt = side(p => p.sprite(1, 5, ['...dd.', '..dd..', '.dd...', 'ddddd.', '...dd.', '..dd..', '.dd...', '.d....'], { d: [DARK, 0] }));
  f.on(box, () => {
    f.at(0, -0.015, 0.14, () => f.pad(w, h, d, 0.04, { all: BOX, front: shell, left: stickers, right: bolt, bottom: darker(BOX, 0.4) }));
    f.at(0, 0.222, 0.14, () => f.pad(w + 0.024, 0.062, d + 0.024, 0.024, { all: 0xff9a2e, top: mixHex(0xff9a2e, BOX, 0.5) }));
    for (const s of [-1, 1]) f.limb([s * 0.07, 0.25, 0.14], [s * 0.05, 0.288, 0.14], 0.012, 0.012, DARK, 5);
    f.limb([-0.055, 0.286, 0.14], [0.055, 0.286, 0.14], 0.014, 0.014, DARK, 5);
    // The screen, a little proud of the box, and its LEDs.
    f.at(0, -0.022, 0.266, () => f.pad(0.45, 0.366, 0.03, 0.013, DARK));
    const [x, y0, y1, z] = [0.2, -0.182, 0.138, 0.2822];
    f.quad([-x, y0, z], [x, y0, z], [x, y1, z], [-x, y1, z], leds);
  });

  const charm = f.bone('charm', box, 0.235, -0.225, 0.275);
  f.on(charm, () => {
    f.limb([0, 0, 0], [0, -0.05, 0], 0.007, 0.007, YOKE, 4);
    f.at(0, -0.078, 0, () => f.ball([0.034, 0.032, 0.032], [0xffffff, 0.35], 8, 6));
    for (const s of [-1, 1]) f.at(s * 0.02, -0.05, 0, () => f.turned([[0.013, -0.01], [0, 0.022]], [PINK, 0.8], { sides: 4 }), [0, 0, -s * 0.3]);
  });

  buildKitten(f, box);

  // Dry weather: the umbrella rides along on the left side.
  const stowed = f.bone('stowed', box, -0.305, -0.05, 0.14);
  f.on(stowed, () => {
    f.turned([[0, -0.2], [0.01, -0.19], [0.03, -0.1], [0.036, 0.06], [0.02, 0.17], [0.009, 0.19], [0.009, 0.23], [0, 0.23]], [mixHex(NEON.cyan, 0x2a86b8, 0.45), 0.25], { sides: 8 });
    f.limb([0, 0.23, 0], [0, 0.262, 0.022], 0.012, 0.012, PIPING, 5), f.limb([0, 0.262, 0.022], [0, 0.24, 0.05], 0.012, 0.012, PIPING, 5);
  });
}

/** Somebody who moves in when every cat in town knows you. It looks back at whoever follows. */
function buildKitten(f: Figure, box: THREE.Bone): void {
  const kitten = f.bone('kitten', box, -0.02, 0.252, 0.15);
  const [FUR, PATCH] = [0xfff4ec, 0xffa04a];
  f.on(kitten, () => {
    f.at(0, 0.062, 0, () => f.ball([0.072, 0.074, 0.066], FUR, 8, 6));
    for (const s of [-1, 1]) f.at(s * 0.032, 0.012, 0.054, () => f.ball([0.022, 0.018, 0.03], FUR, 6, 4));
    f.at(0, 0.16, 0.018, () => {
      f.ball([0.072, 0.06, 0.06], FUR, 10, 7);
      f.at(0.03, 0.03, -0.01, () => f.ball([0.044, 0.034, 0.05], PATCH, 8, 5));
      for (const s of [-1, 1]) {
        f.at(s * 0.044, 0.045, 0, () => f.turned([[0.03, -0.01], [0.016, 0.03], [0, 0.052]], s > 0 ? PATCH : FUR, { flat: 0.6, sides: 5 }), [0, 0, -s * 0.3]);
        const [x, y, z] = [s * 0.028, 0.004, 0.0595];
        f.quad([x - 0.011, y - 0.014, z], [x + 0.011, y - 0.014, z], [x + 0.011, y + 0.014, z], [x - 0.011, y + 0.014, z], [0x5ff0c8, 1.1]);
      }
      f.quad([-0.008, -0.022, 0.0615], [0.008, -0.022, 0.0615], [0.008, -0.013, 0.0615], [-0.008, -0.013, 0.0615], PINK);
    });
  });
  // Its tail hangs over the edge of the lid.
  f.on(kitten, () => f.limb([0.04, 0.016, 0], [0.085, 0.018, 0.125], 0.014, 0.014, FUR, 6));
  const tail = f.bone('tail', kitten, 0.085, 0.018, 0.125);
  f.on(tail, () => {
    f.limb([0, 0, 0], [0.004, -0.02, 0.026], 0.014, 0.014, FUR, 6), f.limb([0.004, -0.02, 0.026], [0.008, -0.085, 0.03], 0.014, 0.014, FUR, 6);
    f.limb([0.008, -0.085, 0.03], [0.004, -0.14, 0.036], 0.014, 0.009, PATCH, 6);
  });
}

function buildHead(f: Figure, spine: THREE.Bone, face: Picture): void {
  const head = f.bone('head', spine, 0, 0.43, 0);
  /** From a hood's own space, where y runs from the face to the back of the head. */
  const inHood = (build: () => void): void => f.at(0, 0.205, 0.012, build, [Math.PI / 2 - 0.13, 0, 0]);
  const cloth = sew(1.25, 0.44, (p, w, h) => {
    p.rect(0, 0, w, h, HOOD);
    // The middle of the picture is the top of the head: that is where the seam runs.
    p.rect(w / 2 - 1, 0, 2, h, darker(HOOD, 0.3)), p.rect(w / 2 + 1, 0, 1, h, lighter(HOOD, 0.22)), p.rect(w / 2 - 2, 0, 1, h, lighter(HOOD, 0.22));
    p.rect(0, 0, w, 1, YOKE);
  });
  f.on(head, () => {
    f.at(0, 0.198, -0.014, () => f.ball([0.158, 0.15, 0.15], face, 16, 10));
    // Strands that got out from under the hood.
    for (const [x, y, lean, ink] of [[-0.075, 0.3, 0.5, HAIR], [-0.02, 0.315, 0.2, PINK], [0.04, 0.312, -0.25, HAIR], [0.092, 0.285, -0.6, HAIR]] as const) {
      f.at(x, y, -0.135, () => f.turned([[0, -0.075], [0.018, -0.03], [0.03, 0.02], [0, 0.05]], ink, { flat: 0.6, sides: 6 }), [0.35, 0, lean]);
    }
    inHood(() => {
      f.turned([[0.152, -0.148], [0.176, -0.118], [0.197, -0.05], [0.204, 0.03], [0.192, 0.1], [0.155, 0.158], [0.088, 0.196], [0, 0.208]], cloth, { sides: 16 });
      f.turned([[0.182, 0.03], [0.176, -0.05], [0.16, -0.115], [0.152, -0.148]], LINING, { sides: 16 });
      f.at(0, -0.148, 0, () => f.ring(0.153, 0.0125, PIPING, { sides: 18 }));
    });
    for (const s of [-1, 1]) f.limb([s * 0.052, 0.045, -0.142], [s * 0.056, -0.05, -0.158], 0.009, 0.009, PIPING, 5);
  });
  for (const s of [-1, 1] as const) {
    const ear = f.bone(`ear_${s < 0 ? 'L' : 'R'}`, head, s * 0.108, 0.36, 0.02);
    f.on(ear, () => f.at(0, 0, 0, () => {
      f.turned([[0.08, -0.035], [0.074, 0.02], [0.05, 0.085], [0.02, 0.135], [0, 0.148]], HOOD, { flat: 0.52, sides: 8 });
      f.face([[0.042, 0.004, -0.043], [-0.042, 0.004, -0.043], [0, 0.112, -0.02]], [[0, 0], [1, 0], [0.5, 1]], [PINK, 0.7]);
    }, [0, 0, -s * 0.34]));
  }
}

function buildArm(f: Figure, spine: THREE.Bone, side: -1 | 1): THREE.Bone {
  const letter = side < 0 ? 'L' : 'R';
  const shoulder = f.bone(`shoulder_${letter}`, spine, side * 0.198, 0.33, 0);
  const elbow = f.bone(`elbow_${letter}`, shoulder, 0, -0.2, 0);
  const hand = f.bone(`hand_${letter}`, elbow, 0, -0.19, 0);
  const sleeve = sew(0.5, 0.36, (p, w, h) => {
    p.rect(0, 0, w, h, JACKET);
    p.rect(0, 6, w, h - 6, YOKE), p.rect(0, 5, w, 1, PINK, 0.45);
  });
  f.on(shoulder, () => f.turned([[0, -0.24], [0.05, -0.232], [0.072, -0.18], [0.082, -0.09], [0.085, -0.01], [0.062, 0.055], [0, 0.08]], sleeve, { sides: 10 }));
  f.on(elbow, () => {
    f.turned([[0.042, -0.18], [0.07, -0.16], [0.084, -0.115], [0.08, -0.04], [0.07, 0.01], [0.04, 0.05], [0, 0.06]], JACKET, { sides: 10 });
    f.at(0, -0.178, 0, () => f.ring(0.047, 0.013, PIPING, { sides: 10 }));
  });
  f.on(hand, () => {
    f.at(0, -0.035, 0, () => f.ball([0.048, 0.055, 0.05], SKIN, 8, 6));
    f.at(-side * 0.036, -0.025, -0.024, () => f.ball([0.018, 0.03, 0.02], SKIN, 6, 4));
  });
  return hand;
}

const RIBS = 8;
/** The canopy from the tip to the rim: how far out, how high. */
const DOME = [[0, 0.2], [0.17, 0.182], [0.35, 0.12], [0.5, 0.025], [0.62, -0.085]] as const;

/** One panel of the umbrella, from the glowing rim up to the tip. */
function panel(rim: number, tip: number): Picture {
  const p = new Picture(8, 14);
  for (let y = 0; y < 14; y++) p.rect(0, y, 8, 1, mixHex(rim, tip, (y / 13) * 0.8), 0.95 - (y / 13) * 0.45);
  p.rect(0, 0, 8, 1, lighter(rim, 0.35), 1.6);
  p.rect(0, 0, 1, 14, lighter(rim, 0.25), 1), p.rect(7, 0, 1, 14, lighter(rim, 0.25), 1);
  return p;
}

/** Eight panels of lit cloth. Between two ribs the rim hangs a little higher, as cloth does. */
function buildCanopy(f: Figure, cloth: Faces['canopy']): void {
  const inside = new Picture(8, 14);
  inside.rect(0, 0, 8, 14, 0x1d5f7e, 0.35), inside.rect(0, 0, 1, 14, 0x9ff6f0, 0.6);
  for (let k = 0; k < RIBS * 2; k++) {
    const corner = (ring: number, step: number): Vec => {
      const [r, y] = DOME[ring]!;
      const between = step % 2 ? 1 : 0;
      const a = (step / (RIBS * 2)) * Math.PI * 2;
      const out = r * (1 - between * 0.055);
      return [Math.sin(a) * out, y + between * 0.034 * (r / 0.62) ** 3, Math.cos(a) * out];
    };
    const rib = Math.floor(k / 2);
    const [u0, u1] = k % 2 ? [0.5, 1] : [0, 0.5];
    for (let i = 1; i < DOME.length; i++) {
      const [v0, v1] = [1 - (i - 1) / (DOME.length - 1), 1 - i / (DOME.length - 1)];
      const c = [corner(i, k), corner(i, k + 1), corner(i - 1, k + 1), corner(i - 1, k)];
      const uv = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]] as const;
      const keep = i === 1 ? [0, 1, 2] : [0, 1, 2, 3];
      f.face(keep.map(j => c[j]!), keep.map(j => uv[j]!), cloth[(rib % 2) as 0 | 1]);
      const back = [...keep].reverse();
      f.face(back.map(j => c[j]!), back.map(j => uv[j]!), inside);
    }
  }
  f.at(0, 0.215, 0, () => f.ball([0.024, 0.035, 0.024], PIPING, 6, 4));
}

function buildUmbrella(f: Figure, hand: THREE.Bone, cloth: Faces['canopy']): void {
  const umbrella = f.bone('umbrella', hand, 0, -0.035, 0);
  f.on(umbrella, () => {
    f.turned([[0.011, -0.1], [0.011, 1.06]], TUBE, { sides: 5 });
    f.turned([[0.017, -0.15], [0.017, -0.06]], DARK, { sides: 6 });
    f.limb([0, -0.15, 0], [0, -0.185, 0.03], 0.016, 0.016, PIPING, 5), f.limb([0, -0.185, 0.03], [0, -0.16, 0.065], 0.016, 0.016, PIPING, 5);
  });
  const canopy = f.bone('canopy', umbrella, 0, 0.9, 0);
  f.on(canopy, () => buildCanopy(f, cloth));
}

export function buildOutfit(root: THREE.Object3D): Outfit {
  const f = new Figure();
  const faces: Faces = {
    open: paintHead(false),
    shut: paintHead(true),
    leds: new Picture(LEDS.wide, LEDS.tall),
    canopy: [panel(NEON.cyan, 0x1c4a78), panel(0x2f9fd0, 0x1c4a78)],
    sunset: [panel(0xff9a3c, 0xd8287c), panel(0xff4f8e, 0x6a2aa8)],
  };
  faces.leds.rect(0, 0, LEDS.wide, LEDS.tall, DARK);

  const hips = f.bone('hips', root, 0, LEGS.hip + 0.05, 0);
  f.on(hips, () => f.at(0, -0.03, 0, () => f.pad(0.31, 0.17, 0.215, 0.075, PANTS)));
  buildLeg(f, hips, -1), buildLeg(f, hips, 1);
  const spine = f.bone('spine', hips, 0, 0.04, 0);
  const chest = f.bone('chest', spine);
  buildJacket(f, chest);
  buildBox(f, chest, faces.leds);
  buildHead(f, spine, faces.open);
  buildArm(f, spine, -1);
  buildUmbrella(f, buildArm(f, spine, 1), faces.canopy);

  const built = f.build();
  const bone = Object.fromEntries(built.bones.map(b => [b.name, b])) as Record<BoneName, THREE.Bone>;
  return { ...built, bone, faces };
}
