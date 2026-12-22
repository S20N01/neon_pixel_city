/**
 * Rain, all on the GPU: the streaks, the splash each drop makes where it
 * lands, and the water kicked up by footsteps. The CPU writes a few uniforms
 * per frame, plus a handful of droplets per step.
 *
 * Streaks and splashes evaluate the same falling-drop formula, so a splash
 * appears exactly where and when a visible drop reaches the ground: rings in
 * the puddles, small crowns on asphalt and paving, nothing indoors and
 * nothing under the courier's umbrella.
 *
 * The streaks belong in `air`, which is drawn after the lens blur: they
 * write no depth, so the lens would smear them like whatever is behind them.
 */
import * as THREE from 'three';
import { CITY } from '../config';
import { Rng } from '../core/rng';
import { POOL_LIGHTS, type CityUniforms } from '../render/cityLight';
import { PUDDLE_GLSL } from '../render/puddles';
import { SCENE_DEPTH, SCENE_DEPTH_GLSL } from '../render/sceneDepth';
import { SIDEWALK_HEIGHT, WATER_LEVEL, type CityLayout } from './cityLayout';

/** Shared by streaks and splashes: where a drop is, and where the umbrella keeps things dry. */
const DROP_GLSL = /* glsl */ `
  uniform float uTime;
  uniform vec3 uCenter;
  uniform vec3 uBox;
  /** Umbrella: x, z, radius, height of the canopy. */
  uniform vec4 uDry;
  const float DRIFT = 2.0;
  float fallSpeed(vec3 drop) { return 26.0 * (0.8 + 0.4 * fract(drop.x * 13.1)); }
  /** The drop pattern repeats; this picks the copy around the player. */
  vec2 nearby(vec2 p) { return mod(p - uCenter.xz + uBox.xz * 0.5, uBox.xz) + uCenter.xz - uBox.xz * 0.5; }`;

/** Water has no colour of its own: it takes on the neon nearby. */
const GLINT_GLSL = /* glsl */ `
  uniform vec3 uLightPos[${POOL_LIGHTS}];
  uniform vec3 uLightColor[${POOL_LIGHTS}];
  uniform float uLightRange[${POOL_LIGHTS}];
  vec3 glint(vec3 at, vec3 own, float gain) {
    for (int i = 0; i < ${POOL_LIGHTS}; i++) {
      float near = clamp(1.0 - distance(uLightPos[i], at) / uLightRange[i], 0.0, 1.0);
      own += uLightColor[i] * near * near * gain;
    }
    return own;
  }`;

const STREAK_VERT = /* glsl */ `
  attribute vec3 aOffset;
  attribute float aEnd;
  varying float vEnd;
  varying vec4 vColor;
  ${DROP_GLSL}
  ${GLINT_GLSL}
  void main() {
    vec3 p;
    p.xz = nearby(vec2(aOffset.x + uTime * DRIFT, aOffset.z));
    p.y = mod(aOffset.y - uTime * fallSpeed(aOffset) - uCenter.y + uBox.y * 0.5, uBox.y) + uCenter.y - uBox.y * 0.5;
    bool dry = p.y < uDry.w && distance(p.xz, uDry.xy) < uDry.z;
    // The streak trails up and back from the drop, along its path.
    p.xy += aEnd * vec2(-0.072, 0.9);
    vEnd = aEnd;
    vec4 view = viewMatrix * vec4(p, 1.0);
    // Faint close to the lens, where one line crosses half the picture, and faint again far away.
    float far = -view.z;
    float seen = mix(0.3, 1.0, smoothstep(3.0, 11.0, far)) * (1.0 - 0.65 * smoothstep(18.0, 44.0, far));
    // A few heavy drops among many light ones.
    seen *= fract(aOffset.z * 7.7) > 0.8 ? 1.0 : 0.5;
    vColor = vec4(glint(p, vec3(0.42, 0.56, 0.9), 0.9), seen);
    gl_Position = dry ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * view;
  }`;

const STREAK_FRAG = /* glsl */ `
  uniform float uOpacity;
  varying float vEnd;
  varying vec4 vColor;
  ${SCENE_DEPTH_GLSL}
  void main() {
    if (hidden()) discard;
    gl_FragColor = vec4(vColor.rgb, vColor.a * uOpacity * (0.25 + 0.75 * vEnd));
  }`;

/**
 * Splashes are point sprites snapped to whole render pixels, so they read as
 * hand-placed pixel art. `place()` finishes a splash's vertex.
 */
const SPLASH_VERT = /* glsl */ `
  uniform vec4 uViewport;
  ${GLINT_GLSL}
  flat varying vec2 vCentre;
  flat varying vec3 vColor;
  /** Age 0..1, radius in pixels, kind (0 crown, 1 ripple, 2 droplet), random. */
  flat varying vec4 vLook;
  flat varying float vSquash;
  void hide() {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 1.0;
  }
  void place(vec3 at, float radius, float age, float kind, float seed) {
    vec4 view = viewMatrix * vec4(at, 1.0);
    vec4 clip = projectionMatrix * view;
    float px = projectionMatrix[1][1] * uViewport.w * 0.5 / clip.w;
    float r = kind > 1.5 ? max(1.0, floor(radius * px + 0.5)) : radius * px;
    gl_PointSize = kind > 1.5 ? r : 2.0 * ceil(r) + 3.0;
    vCentre = floor((clip.xy / clip.w * 0.5 + 0.5) * uViewport.zw);
    clip.xy = ((vCentre + 0.5 * mod(gl_PointSize, 2.0)) / uViewport.zw * 2.0 - 1.0) * clip.w;
    // Test depth a little nearer than the ground, or the near half of each ring would sink into it.
    vec4 nearer = projectionMatrix * (view + vec4(0.0, 0.0, 0.4, 0.0));
    clip.z = nearer.z / nearer.w * clip.w;
    gl_Position = clip;
    vLook = vec4(age, r, kind, seed);
    // Rings lie flat: the steeper the camera looks down, the rounder they are.
    vSquash = abs(viewMatrix[1][2]);
    vColor = min(glint(at, vec3(0.36, 0.46, 0.72), 0.6), vec3(1.0)) * (1.0 - smoothstep(26.0, 50.0, -view.z));
  }`;

const SPLASH_FRAG = /* glsl */ `
  uniform float uOpacity;
  flat varying vec2 vCentre;
  flat varying vec3 vColor;
  flat varying vec4 vLook;
  flat varying float vSquash;
  /**
   * One-pixel ellipse of half-width \`a\` around the centre. Seen from too flat
   * an angle to be one, it is only its two ends: a closed shape three pixels
   * high looks like a digit.
   */
  float ring(vec2 p, float a) {
    float b = a * vSquash;
    if (b < 1.5) return p.y == 0.0 ? step(abs(abs(p.x) - a), 0.5 + a * 0.18) : 0.0;
    vec2 r = vec2(a, b);
    float d = length(p / r);
    float slope = length(p / (r * r)) / max(d, 1e-3);
    return step(abs(d - 1.0), 0.55 * slope);
  }
  void main() {
    // Whole pixels from the centre, y up.
    vec2 p = floor(gl_FragCoord.xy) - vCentre;
    float age = vLook.x;
    float r = vLook.y;
    float grow = 1.0 - (1.0 - age) * (1.0 - age);
    float on;
    if (vLook.z > 1.5) {
      on = 1.0 - age * 0.5;
    } else if (vLook.z > 0.5) {
      // Two rings on water, the second one chasing the first once it is wide enough to read as a ring.
      on = ring(p, max(1.0, r * grow)) * (1.0 - age);
      float second = r * 0.65 * (age - 0.2);
      if (second > 1.8) on = max(on, ring(p, second) * (1.0 - age) * 0.8);
    } else {
      // A quick crown: droplets thrown up to both sides from where the drop hit.
      on = age < 0.4 ? step(abs(p.x), 1.0) * step(abs(p.y), 0.0) * 0.6 : 0.0;
      for (float side = -1.0; side < 2.0; side += 2.0) {
        float reach = 0.7 + 0.6 * fract(vLook.w * (9.1 + side * 3.7));
        vec2 drop = vec2(side * r * reach * age, r * 4.2 * reach * age * (1.0 - age));
        if (p == floor(drop + 0.5)) on = 1.0 - age * 0.6;
      }
    }
    if (on < 0.04) discard;
    gl_FragColor = vec4(vColor, on * uOpacity);
  }`;

/** The splash of every falling drop. Most are between impacts at any moment and collapse to nothing. */
const IMPACT_VERT = /* glsl */ `
  attribute vec3 aOffset;
  uniform float uAmount;
  /** Street grid: origin, pitch, half road width, block size. */
  uniform vec4 uGrid;
  ${PUDDLE_GLSL}
  /** Plaza: x, z, radius of the pond. */
  uniform vec3 uPlaza;
  ${DROP_GLSL}
  ${SPLASH_VERT}
  void main() {
    float speed = fallSpeed(aOffset);
    // Time since this drop last passed ground level.
    float since = mod(uTime * speed - aOffset.y, uBox.y) / speed;
    vec2 q = nearby(vec2(aOffset.x + (uTime - since) * DRIFT, aOffset.z));
    float seed = fract(aOffset.z * 5.37);

    vec2 local = mod(q - uGrid.x, uGrid.y) - uGrid.z;
    vec2 edge = min(local, uGrid.w - local);
    float inset = min(edge.x, edge.y);
    vec2 fromPlaza = abs(q - uPlaza.xy);
    bool plaza = max(fromPlaza.x, fromPlaza.y) < uGrid.w * 0.5;
    float pool = length(fromPlaza);

    float y = inset > 0.0 ? ${SIDEWALK_HEIGHT.toFixed(2)} : 0.0;
    bool ripple = pool < uPlaza.z || (inset <= 0.0 && dryness(q) < WATER_LINE);
    if (pool < uPlaza.z) y = ${WATER_LEVEL.toFixed(2)};

    float life = ripple ? 0.75 : 0.3;
    bool indoors = inset > ${CITY.sidewalk.toFixed(1)} && !plaza;
    bool rim = pool > uPlaza.z - 0.2 && pool < uPlaza.z + 0.6;
    // Not every drop makes a splash worth drawing.
    bool lost = fract(aOffset.x * 9.73) > (ripple ? 0.6 : 0.42);
    if (since > life || indoors || rim || lost || seed > uAmount || distance(q, uDry.xy) < uDry.z) {
      hide();
      return;
    }
    place(vec3(q.x, y + 0.02, q.y), ripple ? 0.2 + 0.16 * seed : 0.11 + 0.05 * seed, since / life, ripple ? 1.0 : 0.0, seed);
  }`;

/** Water thrown up by a step: ballistic droplets and one ring. */
const KICK_VERT = /* glsl */ `
  /** Origin and birth time. */
  attribute vec4 aFrom;
  /** Velocity and kind (2 droplet, 1 ring). */
  attribute vec4 aGo;
  uniform float uTime;
  ${SPLASH_VERT}
  void main() {
    float age = uTime - aFrom.w;
    float life = aGo.w > 1.5 ? 0.6 : 0.45;
    vec3 at = aFrom.xyz + aGo.xyz * age;
    at.y -= 7.0 * age * age;
    if (age < 0.0 || age > life || at.y < aFrom.y - 0.01) {
      hide();
      return;
    }
    place(at, aGo.w > 1.5 ? 0.045 : 0.3, age / life, aGo.w, 0.0);
  }`;

const KICK_COUNT = 96;
const DROPLETS_PER_STEP = 7;

export class Rain {
  /** Splashes: part of the street. */
  readonly group = new THREE.Group();
  /** Falling drops: in front of the finished picture. */
  readonly air = new THREE.Scene();
  private readonly drop = {
    uTime: { value: 0 },
    uCenter: { value: new THREE.Vector3() },
    uBox: { value: new THREE.Vector3(70, 36, 70) },
    uDry: { value: new THREE.Vector4() },
  };
  private readonly streakOpacity = { value: 0 };
  private readonly splashOpacity = { value: 0 };
  private readonly amount = { value: 0 };
  private readonly viewport = { value: new THREE.Vector4() };
  private readonly rng = new Rng(17);
  private readonly from = new THREE.BufferAttribute(new Float32Array(KICK_COUNT * 4).fill(-1e3), 4);
  private readonly go = new THREE.BufferAttribute(new Float32Array(KICK_COUNT * 4), 4);
  private readonly kicks: THREE.Points;
  private next = 0;
  private lastKick = -1e3;

  /**
   * @param puddles where the road is under water (see puddles.ts)
   * @param grid street grid: origin, pitch, half road width, block size
   */
  constructor(layout: CityLayout, puddles: THREE.Texture, grid: THREE.Vector4, tower: CityUniforms, count = 5200) {
    const rng = new Rng(3);
    const box = this.drop.uBox.value;
    const drops = new Float32Array(count * 3);
    const streaks = new Float32Array(count * 6);
    const ends = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const o = [rng.next() * box.x, rng.next() * box.y, rng.next() * box.z];
      drops.set(o, i * 3);
      streaks.set(o, i * 6);
      streaks.set(o, i * 6 + 3);
      ends[i * 2 + 1] = 1;
    }

    /** three wants a `position`, which these shaders ignore; sharing the attribute keeps it to one buffer. */
    const geometry = (offsets: Float32Array): THREE.BufferGeometry => {
      const attr = new THREE.BufferAttribute(offsets, 3);
      return new THREE.BufferGeometry().setAttribute('aOffset', attr).setAttribute('position', attr);
    };
    const streakGeo = geometry(streaks).setAttribute('aEnd', new THREE.BufferAttribute(ends, 1));
    const streakMesh = new THREE.LineSegments(
      streakGeo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        uniforms: { ...this.drop, ...SCENE_DEPTH, uOpacity: this.streakOpacity, uLightPos: tower.uLightPos, uLightColor: tower.uLightColor, uLightRange: tower.uLightRange },
        vertexShader: STREAK_VERT,
        fragmentShader: STREAK_FRAG,
      }),
    );
    this.air.add(streakMesh);

    const splashUniforms = {
      uOpacity: this.splashOpacity,
      uViewport: this.viewport,
      uLightPos: tower.uLightPos,
      uLightColor: tower.uLightColor,
      uLightRange: tower.uLightRange,
    };
    const { plaza } = layout;
    const impacts = new THREE.Points(
      geometry(drops),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          ...this.drop,
          ...splashUniforms,
          uAmount: this.amount,
          uPuddles: { value: puddles },
          uGrid: { value: grid },
          uPlaza: { value: new THREE.Vector3(plaza.x, plaza.z, plaza.radius) },
        },
        vertexShader: IMPACT_VERT,
        fragmentShader: SPLASH_FRAG,
      }),
    );

    this.from.setUsage(THREE.DynamicDrawUsage);
    this.go.setUsage(THREE.DynamicDrawUsage);
    const kickGeo = new THREE.BufferGeometry();
    kickGeo.setAttribute('aFrom', this.from);
    kickGeo.setAttribute('aGo', this.go);
    kickGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(KICK_COUNT * 3), 3));
    this.kicks = new THREE.Points(
      kickGeo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: this.drop.uTime, ...splashUniforms, uOpacity: { value: 0.75 } },
        vertexShader: KICK_VERT,
        fragmentShader: SPLASH_FRAG,
      }),
    );

    for (const points of [impacts, this.kicks]) {
      points.renderOrder = 9;
      // Splashes are drawn on the render grid, whatever size it is right now.
      points.onBeforeRender = gl => void gl.getCurrentViewport(this.viewport.value);
    }
    this.group.add(impacts, this.kicks);
    for (const part of [streakMesh, impacts, this.kicks]) {
      part.frustumCulled = false;
      part.matrixAutoUpdate = false;
    }
  }

  /**
   * @param amount 0..1 fades the rain in and out
   * @param player keeps the rain around the courier, and dry under the umbrella
   */
  update(time: number, player: THREE.Vector3, amount: number): void {
    this.group.visible = amount > 0.01 || time - this.lastKick < 1;
    this.drop.uTime.value = time;
    this.drop.uCenter.value.copy(player).setY(player.y + 10);
    // The umbrella opens at the same rain level (see Player.setRain).
    this.drop.uDry.value.set(player.x, player.z, amount > 0.3 ? 0.8 : 0, player.y + 1.9);
    this.air.visible = amount > 0.01;
    this.streakOpacity.value = 0.5 * amount;
    this.splashOpacity.value = 0.6 * amount;
    this.amount.value = amount;
    this.kicks.visible = time - this.lastKick < 1;
  }

  /** A foot comes down in the wet at (x, y, z). `force` 0..1 sets how much water flies. */
  kick(x: number, y: number, z: number, force: number): void {
    const time = this.drop.uTime.value;
    const put = (vx: number, vy: number, vz: number, kind: number): void => {
      this.from.setXYZW(this.next, x, y + 0.02, z, time);
      this.go.setXYZW(this.next, vx, vy, vz, kind);
      this.next = (this.next + 1) % KICK_COUNT;
    };
    put(0, 0, 0, 1);
    const turn = this.rng.next() * Math.PI * 2;
    for (let i = 0; i < DROPLETS_PER_STEP; i++) {
      const a = turn + ((i + this.rng.next() * 0.7) / DROPLETS_PER_STEP) * Math.PI * 2;
      const out = (0.5 + this.rng.next() * 0.8) * (0.5 + force * 0.7);
      put(Math.cos(a) * out, (1.1 + this.rng.next() * 1.1) * (0.6 + force * 0.6), Math.sin(a) * out, 2);
    }
    this.from.needsUpdate = this.go.needsUpdate = true;
    this.lastKick = time;
  }
}
