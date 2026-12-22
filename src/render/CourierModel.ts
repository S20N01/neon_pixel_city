/**
 * The courier as a small 3D model for the pixelated-3D look, built entirely
 * in code from rounded low-poly parts (no model files).
 *
 *  - Every part is rigidly bound to one bone of a small skeleton, and the
 *    whole body (umbrella included) is ONE skinned mesh: one draw call, and
 *    posing is just bone rotations.
 *  - One toon material lights the body in three flat bands like pixel art.
 *    Neon parts (visor, trims, soles, logo, umbrella) carry a per-vertex glow
 *    factor and are drawn unlit and bright, so they bloom.
 *  - The body has its own exposure (see setCourierExposure): bright rooms
 *    scale its lighting down so the three bands still model the shape, and
 *    light is capped relative to its own colour, so nothing washes the
 *    outfit out to white.
 *  - Local forward is −z, matching the player's yaw convention.
 *  - The jog/run cycle is driven by distance travelled, so feet don't slide.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { NEON, PLAYER } from '../config';

const COL = {
  jacket: 0x6a46b8,
  sleeve: 0x7a54c8,
  jacketDark: 0x3c2a78,
  lining: 0x9a2f74,
  zip: 0x2a1c4e,
  pants: 0x2c3566,
  pantsDark: 0x1b2044,
  stripe: 0xa3a9dc,
  shoe: 0xe8e6f0,
  toe: 0xf04fa8,
  skin: 0xf0b48a,
  hair: 0x2a1d3a,
  glove: 0x2a2d52,
  pack: 0x23264a,
  packLid: 0x3a4278,
  visorFrame: 0x1a1428,
  pink: NEON.magenta,
  cyan: NEON.cyan,
  canopyA: NEON.cyan,
  canopyB: 0x2a86b8,
} as const;

const HIP_Y = 0.86;
/** Left and right in bone names, the way Blender and other 3D programs expect them. */
const LETTER = { [-1]: 'L', [1]: 'R' } as const;
/** Brightest the lit body may get, as a multiple of its own colour (by luma). */
const MAX_LIGHT = 1.35;
/** Unlit brightness of the neon parts and of the umbrella canopy. */
const GLOW = 2.3;
const CANOPY = 0.85;

/** Three flat light bands (shadow, mid, lit), sampled with nearest filtering. */
function toonRamp(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array([92, 168, 255]), 3, 1, THREE.RedFormat);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

let material: THREE.MeshToonMaterial | null = null;
const exposure: THREE.IUniform<number> = { value: 1 };

/**
 * Scales the light on the courier's body (1 = as lit). The player sets it
 * from the lights around it, like a camera's auto exposure, so the toon
 * bands survive a bright interior instead of all clipping to the cap.
 */
export function setCourierExposure(value: number): void {
  exposure.value = value;
}

function getMaterial(): THREE.MeshToonMaterial {
  if (material) return material;
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp(), side: THREE.DoubleSide });
  m.onBeforeCompile = shader => {
    shader.uniforms.uExposure = exposure;
    shader.vertexShader = 'attribute float aGlow;\nvarying float vGlow;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvGlow = aGlow;');
    shader.fragmentShader = ('uniform float uExposure;\nvarying float vGlow;\n' + shader.fragmentShader)
      // A little self-light so the courier stays readable on dark streets.
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += diffuseColor.rgb * 0.24;')
      .replace(
        'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;',
        /* glsl */ `vec3 lit = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * uExposure;
	const vec3 LUMA = vec3(0.299, 0.587, 0.114);
	float gain = dot(lit, LUMA) / max(dot(diffuseColor.rgb, LUMA), 0.04);
	lit *= min(1.0, ${MAX_LIGHT.toFixed(2)} / max(gain, 1e-4));
	vec3 outgoingLight = vGlow > 0.0 ? diffuseColor.rgb * vGlow : lit + totalEmissiveRadiance;`,
      );
  };
  m.customProgramCacheKey = () => 'courier-toon-skinned';
  return (material = m);
}

/** Non-indexed copy with a flat vertex colour and no UVs, ready to merge. */
function tint(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  g.deleteAttribute('uv');
  const c = new THREE.Color(hex);
  const n = g.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(col, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** Removes the triangles of a sphere-like shell that face within `angle` of `dir` (the hood's face opening). */
function cutHole(geo: THREE.BufferGeometry, dir: THREE.Vector3, angle: number): THREE.BufferGeometry {
  const src = geo.index ? geo.toNonIndexed() : geo;
  const pos = src.getAttribute('position');
  const nrm = src.getAttribute('normal');
  const p: number[] = [];
  const n: number[] = [];
  const m = new THREE.Vector3();
  const v = new THREE.Vector3();
  const cos = Math.cos(angle);
  for (let t = 0; t < pos.count; t += 3) {
    m.set(0, 0, 0);
    for (let k = 0; k < 3; k++) m.add(v.fromBufferAttribute(pos, t + k));
    if (m.normalize().dot(dir) > cos) continue;
    for (let k = 0; k < 3; k++) {
      p.push(pos.getX(t + k), pos.getY(t + k), pos.getZ(t + k));
      n.push(nrm.getX(t + k), nrm.getY(t + k), nrm.getZ(t + k));
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  return out;
}

/**
 * Collects bones and the parts rigidly bound to them, then merges everything
 * into one skinned mesh. Parts are authored in their bone's local space, so
 * every inverse bind matrix is the identity.
 */
class Rig {
  readonly bones: THREE.Bone[] = [];
  private readonly parts: THREE.BufferGeometry[] = [];

  bone(parent: THREE.Object3D, name: string, x = 0, y = 0, z = 0): THREE.Bone {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    parent.add(b);
    this.bones.push(b);
    return b;
  }

  /** A lit body part. */
  add(bone: THREE.Bone, geo: THREE.BufferGeometry, hex: number): void {
    this.bind(bone, tint(geo, hex), 0);
  }

  /** An unlit neon part. */
  neon(bone: THREE.Bone, geo: THREE.BufferGeometry, hex: number): void {
    this.bind(bone, tint(geo, hex), GLOW);
  }

  /** A part that already carries vertex colours, drawn unlit at `glow`. */
  painted(bone: THREE.Bone, geo: THREE.BufferGeometry, glow: number): void {
    this.bind(bone, geo, glow);
  }

  private bind(bone: THREE.Bone, g: THREE.BufferGeometry, glow: number): void {
    const i = this.bones.indexOf(bone);
    const n = g.getAttribute('position').count;
    const index = new Uint16Array(n * 4);
    const weight = new Float32Array(n * 4);
    for (let k = 0; k < n; k++) {
      index[k * 4] = i;
      weight[k * 4] = 1;
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
    g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(n).fill(glow), 1));
    this.parts.push(g);
  }

  build(): THREE.SkinnedMesh {
    const geo = mergeGeometries(this.parts);
    this.parts.forEach(p => p.dispose());
    if (!geo) throw new Error('CourierModel: incompatible parts');
    const mesh = new THREE.SkinnedMesh(geo, getMaterial());
    mesh.name = 'courier-body';
    mesh.bind(new THREE.Skeleton(this.bones, this.bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
    mesh.frustumCulled = false;
    return mesh;
  }
}

const box = (w: number, h: number, d: number, r = 0, seg = 2): THREE.BufferGeometry =>
  r > 0 ? new RoundedBoxGeometry(w, h, d, seg, r) : new THREE.BoxGeometry(w, h, d);

interface Arm {
  shoulder: THREE.Bone;
  elbow: THREE.Bone;
  hand: THREE.Bone;
}
interface Leg {
  thigh: THREE.Bone;
  knee: THREE.Bone;
  ankle: THREE.Bone;
}

export interface CourierState {
  x: number;
  /** Feet height in world space. */
  y: number;
  z: number;
  /** Facing the body turns toward (it turns smoothly, not instantly). */
  yaw: number;
  /** Horizontal ground speed, m/s. */
  speed: number;
  grounded: boolean;
  /** 0..1 umbrella openness. */
  umbrella: number;
}

const lerp = THREE.MathUtils.lerp;
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class CourierModel {
  readonly root = new THREE.Group();
  /** The whole courier: one skinned mesh, one draw call. */
  readonly mesh: THREE.SkinnedMesh;
  private readonly hips: THREE.Bone;
  private readonly spine: THREE.Bone;
  private readonly chest: THREE.Bone;
  private readonly head: THREE.Bone;
  private readonly arms: [Arm, Arm];
  private readonly legs: [Leg, Leg];
  private readonly umbrella: THREE.Bone;
  private readonly canopy: THREE.Bone;

  /** Footfalls so far, and where the latest foot came down. */
  steps = 0;
  readonly foot = new THREE.Vector3();

  private yaw = 0;
  private yawVel = 0;
  private phase = 0;
  private move = 0;
  private run = 0;
  private air = 0;
  private time = 0;
  private idle = 0;
  private readonly q = new THREE.Quaternion();
  private readonly tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, 0, 0.06));

  constructor() {
    this.root.name = 'courier';
    const rig = new Rig();
    this.hips = rig.bone(this.root, 'hips', 0, HIP_Y, 0);
    this.buildHips(rig);
    this.legs = [this.buildLeg(rig, -1), this.buildLeg(rig, 1)];
    this.spine = rig.bone(this.hips, 'spine', 0, 0.05, 0);
    this.chest = rig.bone(this.spine, 'chest');
    this.buildChest(rig);
    this.head = rig.bone(this.spine, 'head', 0, 0.455, 0);
    this.buildHead(rig);
    this.arms = [this.buildArm(rig, -1), this.buildArm(rig, 1)];
    // LED umbrella in the right hand, kept upright whatever the arm does.
    this.umbrella = rig.bone(this.arms[1].hand, 'umbrella');
    this.canopy = rig.bone(this.umbrella, 'canopy', 0, 0.6, 0);
    this.buildUmbrella(rig);
    this.umbrella.scale.setScalar(0);
    this.mesh = rig.build();
    this.root.add(this.mesh);
  }

  // ── Construction ──────────────────────────────────────────────────────

  private buildHips(rig: Rig): void {
    rig.add(this.hips, box(0.27, 0.17, 0.19, 0.05).translate(0, -0.01, 0), COL.pants);
  }

  private buildLeg(rig: Rig, side: -1 | 1): Leg {
    const thigh = rig.bone(this.hips, `thigh_${LETTER[side]}`, side * 0.078, -0.04, 0);
    const knee = rig.bone(thigh, `knee_${LETTER[side]}`, 0, -0.37, 0);
    const ankle = rig.bone(knee, `ankle_${LETTER[side]}`, 0, -0.36, 0);

    rig.add(thigh, new THREE.CapsuleGeometry(0.07, 0.24, 3, 8).translate(0, -0.18, 0), COL.pants);
    rig.add(thigh, box(0.012, 0.3, 0.03).translate(side * 0.068, -0.19, 0), COL.stripe);

    rig.add(knee, new THREE.CapsuleGeometry(0.057, 0.24, 3, 8).translate(0, -0.165, 0), COL.pants);
    rig.add(knee, new THREE.CylinderGeometry(0.066, 0.068, 0.05, 8).translate(0, -0.3, 0), COL.pantsDark);
    rig.add(knee, box(0.012, 0.24, 0.028).translate(side * 0.056, -0.15, 0), COL.stripe);

    // Sneaker: white upper, pink toe cap, glowing cyan sole.
    rig.add(ankle, box(0.125, 0.1, 0.25, 0.04).translate(0, -0.02, -0.04), COL.shoe);
    rig.add(ankle, box(0.13, 0.065, 0.075, 0.025, 1).translate(0, -0.035, -0.14), COL.toe);
    rig.neon(ankle, new THREE.BoxGeometry(0.132, 0.022, 0.26).translate(0, -0.07, -0.04), COL.cyan);
    return { thigh, knee, ankle };
  }

  private buildChest(rig: Rig): void {
    const c = this.chest;
    // Jacket: a lathed, slightly flattened body that flares at the chest.
    const profile = [
      [0.0, -0.12], [0.17, -0.12], [0.178, -0.06], [0.168, 0.04], [0.18, 0.16],
      [0.198, 0.28], [0.2, 0.35], [0.18, 0.41], [0.11, 0.455], [0.0, 0.465],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    rig.add(c, new THREE.LatheGeometry(profile, 10).scale(1, 1, 0.64), COL.jacket);
    rig.neon(c, new THREE.CylinderGeometry(0.182, 0.178, 0.03, 10, 1, true).scale(1, 1, 0.67).translate(0, -0.1, 0), COL.pink);
    // Zip, pockets and the backpack straps on the front.
    rig.add(c, box(0.024, 0.22, 0.02).translate(0, 0.01, -0.112), COL.zip);
    rig.add(c, box(0.024, 0.27, 0.02).translate(0, 0.25, -0.128), COL.zip);
    for (const s of [-1, 1]) {
      rig.add(c, box(0.075, 0.045, 0.012).translate(s * 0.085, -0.03, -0.113), COL.jacketDark);
      rig.add(c, box(0.034, 0.26, 0.016).translate(s * 0.095, 0.27, -0.13), COL.pack);
      rig.add(c, box(0.034, 0.018, 0.26).translate(s * 0.095, 0.415, 0.02), COL.pack);
    }
    // Delivery backpack with a glowing logo.
    rig.add(c, box(0.3, 0.33, 0.16, 0.035).translate(0, 0.2, 0.2), COL.pack);
    rig.add(c, box(0.31, 0.07, 0.17, 0.025, 1).translate(0, 0.35, 0.2), COL.packLid);
    rig.neon(c, box(0.17, 0.035, 0.012).translate(0, 0.24, 0.282), COL.cyan);
    rig.neon(c, box(0.06, 0.06, 0.012).translate(0, 0.15, 0.282), COL.pink);
    // Collar where the hood meets the jacket.
    rig.add(c, new THREE.CylinderGeometry(0.105, 0.125, 0.07, 10).scale(1, 1, 0.85).translate(0, 0.45, 0.005), COL.jacketDark);
  }

  private buildHead(rig: Rig): void {
    // A slightly big head (chibi proportions, like the townsfolk sprites).
    const h = this.head;
    h.scale.setScalar(1.12);
    rig.add(h, new THREE.SphereGeometry(0.148, 12, 10).scale(1, 1.05, 0.98).translate(0, 0.16, -0.012), COL.skin);
    // Fringe across the forehead, under the hood.
    rig.add(h, new THREE.SphereGeometry(0.152, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.4).translate(0, 0.168, -0.01), COL.hair);
    // Visor: a slim glowing band over the eyes, so cheeks and chin still read as a face.
    rig.add(h, new THREE.CylinderGeometry(0.151, 0.151, 0.05, 16, 1, true, Math.PI - 1.0, 2.0).translate(0, 0.17, -0.012), COL.visorFrame);
    rig.neon(h, new THREE.CylinderGeometry(0.156, 0.156, 0.026, 16, 1, true, Math.PI - 0.92, 1.84).translate(0, 0.172, -0.012), COL.cyan);
    // Hood: an outer shell and a magenta lining, both open at the face. The
    // head sits forward in it, and a soft peak at the back gives the hoodie shape.
    const face = new THREE.Vector3(0, -0.2, -1).normalize();
    const hole = 0.98;
    const hood = (r: number): THREE.BufferGeometry => cutHole(new THREE.SphereGeometry(r, 14, 10), face, hole).scale(1, 1.03, 1.1).translate(0, 0.176, 0.03);
    rig.add(h, hood(0.178), COL.jacket);
    rig.add(h, hood(0.166), COL.lining);
    rig.add(h, new THREE.ConeGeometry(0.075, 0.13, 7).rotateX(Math.PI * 0.37).translate(0, 0.27, 0.17), COL.jacket);
    const rimR = 0.178 * Math.sin(hole);
    const rimC = face.clone().multiplyScalar(0.178 * Math.cos(hole));
    rig.neon(
      h,
      new THREE.TorusGeometry(rimR, 0.013, 5, 20)
        .scale(1, 1.03, 1)
        .rotateX(-Math.atan2(-face.y, -face.z))
        .translate(rimC.x, 0.176 + rimC.y * 1.03, 0.03 + rimC.z * 1.1),
      COL.pink,
    );
    for (const s of [-1, 1]) rig.neon(h, box(0.013, 0.08, 0.013).translate(s * 0.055, -0.035, -0.125), COL.pink);
  }

  private buildArm(rig: Rig, side: -1 | 1): Arm {
    const shoulder = rig.bone(this.spine, `shoulder_${LETTER[side]}`, side * 0.205, 0.385, 0);
    const elbow = rig.bone(shoulder, `elbow_${LETTER[side]}`, 0, -0.25, 0);
    const hand = rig.bone(elbow, `hand_${LETTER[side]}`, 0, -0.225, 0);

    rig.add(shoulder, new THREE.SphereGeometry(0.068, 8, 6).translate(0, -0.015, 0), COL.sleeve);
    rig.add(shoulder, new THREE.CapsuleGeometry(0.052, 0.17, 3, 8).translate(0, -0.12, 0), COL.sleeve);

    rig.add(elbow, new THREE.CapsuleGeometry(0.047, 0.15, 3, 8).translate(0, -0.105, 0), COL.sleeve);
    rig.neon(elbow, new THREE.CylinderGeometry(0.051, 0.051, 0.022, 8, 1, true).translate(0, -0.19, 0), COL.pink);

    rig.add(hand, new THREE.SphereGeometry(0.05, 8, 6).scale(0.85, 1.1, 1).translate(0, -0.035, 0), COL.glove);
    return { shoulder, elbow, hand };
  }

  private buildUmbrella(rig: Rig): void {
    rig.neon(this.umbrella, new THREE.CylinderGeometry(0.011, 0.011, 0.8, 6).translate(0, 0.38, 0), COL.cyan);
    rig.add(this.umbrella, new THREE.CylinderGeometry(0.02, 0.02, 0.1, 6).translate(0, -0.02, 0), COL.visorFrame);

    // Octagonal dome with alternating panels, a glowing rim and a tip bead.
    const dome = [[0.0, 0.2], [0.18, 0.18], [0.34, 0.12], [0.47, 0.04], [0.53, -0.02]].map(([x, y]) => new THREE.Vector2(x, y));
    const shell = new THREE.LatheGeometry(dome, 8).toNonIndexed();
    shell.deleteAttribute('uv');
    const pos = shell.getAttribute('position');
    const col = new Float32Array(pos.count * 3);
    const a = new THREE.Color(COL.canopyA);
    const b = new THREE.Color(COL.canopyB);
    for (let t = 0; t < pos.count; t += 3) {
      const cx = (pos.getX(t) + pos.getX(t + 1) + pos.getX(t + 2)) / 3;
      const cz = (pos.getZ(t) + pos.getZ(t + 1) + pos.getZ(t + 2)) / 3;
      const panel = Math.floor(((Math.atan2(cx, cz) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4));
      for (let k = 0; k < 3; k++) (panel % 2 ? b : a).toArray(col, (t + k) * 3);
    }
    shell.setAttribute('color', new THREE.BufferAttribute(col, 3));
    rig.painted(this.canopy, shell, CANOPY);
    rig.neon(this.canopy, new THREE.TorusGeometry(0.53, 0.013, 4, 8).rotateX(Math.PI / 2).translate(0, -0.02, 0), COL.cyan);
    rig.neon(this.canopy, new THREE.SphereGeometry(0.026, 6, 4).translate(0, 0.21, 0), COL.pink);
  }

  // ── Animation ─────────────────────────────────────────────────────────

  /** Turns instantly (after a teleport or level change). */
  snap(yaw: number): void {
    this.yaw = yaw;
    this.yawVel = 0;
  }

  update(dt: number, s: CourierState): void {
    this.time += dt;
    this.root.position.set(s.x, s.y, s.z);

    // Smooth turn toward the facing, with a little bank into the turn.
    const prev = this.yaw;
    this.yaw += wrap(s.yaw - this.yaw) * (dt > 0 ? 1 - Math.exp(-14 * dt) : 1);
    this.yawVel = dt > 0 ? wrap(this.yaw - prev) / dt : 0;
    this.root.rotation.y = this.yaw;

    const ease = (rate: number): number => (dt > 0 ? 1 - Math.exp(-rate * dt) : 1);
    const ground = s.grounded ? 1 : 0;
    this.move += (clamp01(s.speed / 1.5) * ground - this.move) * ease(10);
    this.run += (clamp01((s.speed - PLAYER.walkSpeed) / (PLAYER.sprintSpeed - PLAYER.walkSpeed)) - this.run) * ease(6);
    this.air += ((s.grounded ? 0 : 1) - this.air) * ease(12);
    this.idle = this.move < 0.05 ? this.idle + dt : 0;

    const run = this.run;
    const move = this.move;
    const stepLen = lerp(1.0, 1.7, run);
    const before = Math.floor(this.phase / Math.PI + 0.5);
    if (s.grounded) this.phase += ((s.speed * dt) / stepLen) * Math.PI;
    const footfall = Math.floor(this.phase / Math.PI + 0.5);
    const sn = Math.sin(this.phase);
    const cs = Math.cos(this.phase);

    // Gait amplitudes blend from a jog to a full run.
    const legA = lerp(0.55, 0.85, run) * move;
    const kneeA = lerp(1.0, 1.6, run);
    const armA = lerp(0.6, 0.95, run) * move;
    const elbowBase = lerp(0.18, lerp(0.95, 1.5, run), move);
    const lean = lerp(0.08, 0.3, run) * move;
    const bob = lerp(0.035, 0.06, run) * move;
    const breath = Math.sin(this.time * 2.2);
    const air = this.air;

    // Hips and spine: the body rises between footfalls (the support leg is
    // straight at mid-stance, so feet never sink), counter-twists, leans and
    // banks into turns.
    this.hips.position.y = HIP_Y + bob * Math.abs(sn) + 0.004 * breath * (1 - move);
    this.hips.rotation.set(0, -0.1 * sn * move, THREE.MathUtils.clamp(this.yawVel * s.speed * 0.012, -0.18, 0.18));
    this.spine.rotation.set(lerp(-lean, -0.12, air), 0.18 * sn * move, 0);
    this.chest.scale.set(1 + 0.012 * breath, 1 + 0.008 * breath, 1 + 0.02 * breath);

    // Head stays level and looks ahead; idles look around a little.
    const look = clamp01((this.idle - 1.5) / 1.5) * 0.35 * Math.sin(this.time * 0.5) * Math.sin(this.time * 0.21 + 1);
    this.head.rotation.set(lean * 0.5, -(0.18 - 0.1) * sn * move + look, 0);

    // Legs (left = 0). Positive x-rotation swings a limb forward.
    this.legs.forEach((leg, i) => {
      const dir = i === 0 ? 1 : -1;
      const swing = dir * sn;
      const forward = Math.max(0, dir * cs);
      let thigh = legA * swing;
      let knee = -(0.12 + kneeA * forward) * move;
      if (air > 0) {
        thigh = lerp(thigh, i === 0 ? 0.75 : -0.25, air);
        knee = lerp(knee, i === 0 ? -1.15 : -0.5, air);
      }
      leg.thigh.rotation.x = thigh;
      leg.knee.rotation.x = knee;
      leg.ankle.rotation.x = -(thigh + knee) * 0.8 - 0.45 * Math.max(0, -swing) * move;
    });
    if (footfall !== before) {
      // A foot lands when its leg is furthest forward: left on odd counts, right on even ones.
      this.steps++;
      this.legs[footfall % 2 === 1 ? 0 : 1].ankle.getWorldPosition(this.foot);
    }

    // Arms swing against the legs; the right one holds the umbrella when it's up.
    this.arms.forEach((arm, i) => {
      const dir = i === 0 ? -1 : 1;
      let sx = dir * armA * sn;
      let sz = dir * 0.09;
      let el = elbowBase + 0.25 * Math.max(0, dir * sn) * move;
      if (air > 0) {
        sx = lerp(sx, -0.35, air);
        sz = lerp(sz, dir * 0.65, air);
        el = lerp(el, 0.55, air);
      }
      if (i === 1 && s.umbrella > 0.02) {
        const u = THREE.MathUtils.smoothstep(s.umbrella, 0, 1);
        sx = lerp(sx, 0.55, u);
        sz = lerp(sz, 0.1, u);
        el = lerp(el, 1.5, u);
      }
      arm.shoulder.rotation.set(sx, 0, sz);
      arm.elbow.rotation.x = el;
    });

    // Umbrella: opens with the rain and stays upright in the hand. A closed
    // umbrella collapses to a point (skinned parts can't be hidden one by one).
    const u = s.umbrella;
    const open = u > 0.04;
    this.umbrella.scale.setScalar(open ? 1 : 0);
    if (open) {
      this.canopy.scale.set(0.3 + 0.7 * u, 0.6 + 0.4 * u, 0.3 + 0.7 * u);
      this.root.updateMatrixWorld(true);
      this.arms[1].hand.getWorldQuaternion(this.q).invert();
      this.umbrella.quaternion.copy(this.q).multiply(this.root.quaternion).multiply(this.tilt);
    }
  }
}
