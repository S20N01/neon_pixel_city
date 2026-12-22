/**
 * The heart of the city: a koi pond, and above it holographic koi that climb
 * a beam of light the way the one in the legend climbs its waterfall. The
 * basin is a painted model, the water a pixel shader, and the koi one
 * instanced mesh whose vertex shader bends every fish along its path.
 */
import * as THREE from 'three';
import { NEON } from '../config';
import { Rng } from '../core/rng';
import { bevel, paint } from '../render/brushes';
import { cutaway, CUTAWAY, CUTAWAY_UNIFORMS } from '../render/cutaway';
import { BAYER, HASH, LOOK } from '../render/glsl';
import { createPaintedMaterial } from '../render/paintedMaterial';
import { pictureTexture } from '../render/pictureTexture';
import { Modeller, type Model, type Vec } from '../render/Modeller';
import { darker, lighter, Picture } from '../render/picture';
import { MIRROR_LAYER } from '../render/StreetMirror';
import { createShadowMaterial } from '../render/wetGround';
import { SIDEWALK_HEIGHT, WATER_LEVEL } from './cityLayout';
import type { Stage } from './stage';

const SIDES = 16;

/** The basin: a step to sit on, carved panels, and a rim with a light set into it. Its origin is the pavement. */
export function basinModel(water: number): Model {
  const m = new Modeller();
  const STONE = 0x4a5288;
  /** A band around the pond, from one [radius, height] to the next. Each of its sides wears the whole picture. */
  const band = ([r0, y0]: readonly [number, number], [r1, y1]: readonly [number, number], wear: Picture): void => {
    const at = (r: number, y: number, k: number): Vec => [Math.sin((k / SIDES) * Math.PI * 2) * r, y, Math.cos((k / SIDES) * Math.PI * 2) * r];
    for (let k = 0; k < SIDES; k++) m.quad(at(r0, y0, k), at(r0, y0, k + 1), at(r1, y1, k + 1), at(r1, y1, k), wear);
  };
  const side = 2 * 3.5 * Math.sin(Math.PI / SIDES);
  const slab = (deep: number, color: number): Picture =>
    paint(side, deep, (p, w, h) => {
      p.rect(0, 0, w, h, color);
      p.rect(0, h - 1, w, 1, lighter(color, 0.2));
      p.rect(0, 0, 1, h, darker(color, 0.45));
      for (const [x, y] of [[4, 1], [11, 2], [17, 0]] as const) p.rect(x, Math.min(y, h - 1), 2, 1, darker(color, 0.2));
    });
  band([3.78, 0], [3.78, 0.18], slab(0.18, darker(STONE, 0.25)));
  band([3.78, 0.18], [3.46, 0.18], slab(0.32, STONE));
  band(
    [3.46, 0.18],
    [3.46, 0.78],
    paint(side, 0.6, (p, w, h) => {
      bevel(p, 0, 0, w, h, darker(STONE, 0.18));
      // A wave in every panel.
      for (let x = 3; x < w - 3; x++) p.px(x, 3 + Math.round(1.3 + Math.sin((x - 3) * 0.75) * 1.3), lighter(STONE, 0.35));
      for (let x = 4; x < w - 4; x += 4) p.px(x, 2, 0x42e8e0, 0.8);
      p.rect(0, h - 1, w, 1, 0x42e8e0, 1.9);
    }),
  );
  band([3.46, 0.78], [3.6, 0.82], slab(0.06, darker(STONE, 0.5)));
  band([3.6, 0.82], [3.6, 0.98], slab(0.16, lighter(STONE, 0.1)));
  band(
    [3.6, 0.98],
    [3.18, 0.98],
    paint(side, 0.42, (p, w, h) => {
      bevel(p, 0, 0, w, h, lighter(STONE, 0.16));
      p.rect(0, 3, w, 1, 0x8ff8f0, 2.2);
      p.rect(0, 2, w, 1, darker(STONE, 0.4));
    }),
  );
  band([3.18, 0.98], [3.18, water - 0.02], slab(0.2, 0x2f6f8c));
  return m.model();
}

/**
 * One koi, 2.6 m from nose to tail, swimming toward −z. Its picture is not in
 * colour: red is brightness and green the share of the second colour, so every
 * fish can bring its own two.
 */
export function koiModel(): Model {
  const m = new Modeller();
  const rng = new Rng(88);
  const tone = (light: number, second: number): number => (Math.round(light * 255) << 16) | (Math.round(second * 255) << 8);

  // Around the body from the belly over the back (the middle), and from the tail (bottom) to the nose.
  const coat = new Picture(24, 44);
  coat.rect(0, 0, 24, 44, tone(0.92, 0));
  for (const [x, y, rx, ry] of [[12, 38, 3.4, 3], [13, 29, 5.4, 4.6], [9, 19, 4.6, 4.4], [14, 10, 4, 3.6], [12, 2, 5, 2]] as const) {
    for (let j = Math.floor(y - ry); j <= y + ry; j++) for (let i = Math.floor(x - rx); i <= x + rx; i++) if (((i - x) / rx) ** 2 + ((j - y) / ry) ** 2 < 1 - rng.range(0, 0.22)) coat.px(i, j, tone(1, 1));
  }
  // Scales catch the light in a net; the belly stays plain.
  for (let y = 4; y < 35; y++) {
    for (let x = 6; x < 18; x++) {
      if ((x + (y % 4 < 2 ? 0 : 2)) % 4 !== 0 || y % 2) continue;
      const i = (y * 24 + x) * 4;
      coat.data[i] = Math.round(coat.data[i]! * 0.72);
    }
  }
  for (const x of [6, 17]) {
    coat.rect(x - (x < 12 ? 0 : 1), 39, 2, 2, tone(0.05, 0));
    coat.px(x, 40, tone(1, 0));
  }
  coat.rect(10, 43, 4, 1, tone(0.55, 0));

  // Rings along the body: z, half the width, half the height.
  const rings = [[-1.2, 0.05, 0.05], [-1.12, 0.15, 0.12], [-0.95, 0.23, 0.2], [-0.65, 0.29, 0.27], [-0.3, 0.3, 0.3], [0.05, 0.26, 0.27], [0.4, 0.18, 0.21], [0.68, 0.1, 0.14], [0.86, 0.04, 0.1]] as const;
  const around = 10;
  const [nose, end] = [rings[0]![0], rings.at(-1)![0]];
  const point = (i: number, k: number): { p: Vec; n: Vec; uv: readonly [number, number] } => {
    const [z, w, h] = rings[i]!;
    const a = (k / around) * Math.PI * 2 - Math.PI;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    return { p: [s * w, c * h, z], n: [s / Math.max(w, 0.05), c / Math.max(h, 0.05), 0], uv: [k / around, (end - z) / (end - nose)] };
  };
  for (let i = 1; i < rings.length; i++) {
    for (let k = 0; k < around; k++) {
      const c = [point(i, k), point(i, k + 1), point(i - 1, k + 1), point(i - 1, k)];
      m.face(c.map(v => v.p), c.map(v => v.uv), coat, c.map(v => v.n));
    }
  }

  // Fins: rays that fade to the second colour at the tips. They are seen from both sides.
  const fin = new Picture(10, 10);
  for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) fin.px(x, y, tone(x % 2 ? 0.95 : 0.66, y > 6 ? 1 : y > 4 && x % 2 ? 1 : 0.1));
  const blade = (a: Vec, b: Vec, c: Vec, d: Vec): void => m.face([a, b, c, d], [[0, 0], [1, 0], [1, 1], [0, 1]], fin, [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]]);
  // The tail is split and leans outward, so it also reads from above.
  for (const s of [-1, 1]) {
    blade([0, 0.08, 0.8], [0, -0.02, 0.84], [s * 0.2, 0.02, 1.2], [s * 0.3, 0.34, 1.42]);
    blade([0, -0.08, 0.8], [0, 0.02, 0.84], [s * 0.14, -0.04, 1.16], [s * 0.2, -0.3, 1.34]);
    blade([s * 0.24, -0.1, -0.5], [s * 0.22, -0.08, -0.78], [s * 0.62, -0.16, -0.58], [s * 0.58, -0.18, -0.26]);
    blade([s * 0.18, -0.14, 0.2], [s * 0.2, -0.12, 0.02], [s * 0.42, -0.2, 0.16], [s * 0.36, -0.2, 0.36]);
  }
  blade([0, 0.26, 0.2], [0, 0.28, -0.5], [0, 0.46, -0.3], [0, 0.4, 0.28]);
  return m.model();
}

/** First and second colour of each fish. */
export const KOI: readonly (readonly [number, number])[] = [
  [0xfff0e6, 0xff4a1e],
  [0x3fe6f0, 0xffffff],
  [0xffc23a, 0xff5a1e],
  [0xff5ab4, 0xfff0fa],
  [0xfff0e6, 0x3a5cff],
  [0xffa03a, 0xfff4e0],
  [0x8af0ff, 0xff5ab4],
];

/** How the koi climb: turns around the beam, height gained (m), radius at the bottom and how much it narrows. */
const CLIMB = { turns: 2.3, height: 10.5, radius: 2.15, narrows: 0.75 } as const;

function koiMaterial(skin: Picture, time: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uMap: { value: pictureTexture(skin) }, uTime: time, ...LOOK, ...CUTAWAY },
    side: THREE.DoubleSide,
    fog: true,
    vertexShader: /* glsl */ `
      /** Where on the climb it started (0..1), and its size. */
      attribute vec2 aSwim;
      attribute vec3 aFirst;
      attribute vec3 aSecond;
      uniform float uTime;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec3 vFirst;
      varying vec3 vSecond;
      varying vec2 vAt;
      varying float vClimb;
      #include <fog_pars_vertex>
      const float TURN = ${(CLIMB.turns * Math.PI * 2).toFixed(4)};
      vec3 path(float s) {
        float a = s * TURN;
        float r = ${CLIMB.radius.toFixed(2)} - ${CLIMB.narrows.toFixed(2)} * s;
        return vec3(sin(a) * r, -0.5 + s * ${CLIMB.height.toFixed(2)}, cos(a) * r);
      }
      void main() {
        vec3 p = position * aSwim.y;
        // Every slice of the body sits at its own place on the path, so the fish bends with it.
        float s = fract(aSwim.x + uTime * 0.021) - p.z / 27.0;
        vec3 ahead = normalize(path(s + 0.004) - path(s - 0.004));
        vec3 side = normalize(cross(ahead, vec3(0.0, 1.0, 0.0)));
        vec3 up = cross(side, ahead);
        // It swims with its tail, and paddles.
        float wag = sin(position.z * 2.4 - uTime * 4.6 + aSwim.x * 40.0) * 0.2 * smoothstep(-0.7, 1.3, position.z);
        float paddle = sin(uTime * 2.3 + aSwim.x * 30.0) * 0.12 * smoothstep(0.3, 0.6, abs(position.x));
        vec3 at = path(s) + side * (p.x + wag * aSwim.y) + up * (p.y + paddle);
        vClimb = s;
        vAt = uv;
        vFirst = aFirst;
        vSecond = aSecond;
        vNormalW = normalize(side * normal.x + up * normal.y - ahead * normal.z);
        vec4 wp = modelMatrix * vec4(at, 1.0);
        vWorld = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uTime;
      uniform float uBands;
      ${CUTAWAY_UNIFORMS}
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec3 vFirst;
      varying vec3 vSecond;
      varying vec2 vAt;
      varying float vClimb;
      #include <fog_pars_fragment>
      ${HASH}
      ${BAYER}
      void main() {
        ${cutaway('prop')}
        // At the top it comes apart into pixels.
        float gone = smoothstep(0.78, 1.0, vClimb);
        if (gone > 0.0 && h21(floor(gl_FragCoord.xy * 0.5) + floor(uTime * 8.0)) < gone) discard;
        vec4 t = texture2D(uMap, vAt);
        vec3 n = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 v = normalize(cameraPosition - vWorld);
        float lit = 0.74 + 0.32 * n.y;
        lit = mix(lit, floor(lit * 5.0 + 0.5) / 5.0, uBands);
        vec3 col = mix(vFirst, vSecond, t.g) * t.r * lit;
        // Made of light: scan lines run up it, and its outline glows.
        col *= 0.82 + 0.26 * step(0.5, fract(vWorld.y * 5.0 - uTime * 0.8));
        float rim = pow(1.0 - abs(dot(n, v)), 2.5);
        col += vec3(0.25, 0.9, 1.0) * mix(rim, floor(rim * 3.0 + 0.5) / 3.0, uBands) * 0.7;
        gl_FragColor = vec4(col * 1.18, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/** Dark water with slow light on it, rain rings, and one wide ring after a coin. */
function waterMaterial(time: { value: number }, wet: { value: number }, wish: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: time, uWet: wet, uWish: wish, ...LOOK },
    fog: true,
    vertexShader: /* glsl */ `
      varying vec2 vAt;
      #include <fog_pars_vertex>
      void main() {
        vAt = position.xz;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uWet;
      uniform float uWish;
      uniform float uBands;
      varying vec2 vAt;
      #include <fog_pars_fragment>
      ${HASH}
      ${BAYER}
      void main() {
        vec2 cell = floor(vAt * 16.0);
        vec2 p = mix(vAt, (cell + 0.5) / 16.0, uBands);
        float far = length(p);
        // Light wandering over the surface, as two crossing swells.
        float swell = sin(p.x * 3.1 + uTime * 0.9 + sin(p.y * 2.3 + uTime * 0.6)) + sin(p.y * 3.7 - uTime * 0.8 + sin(p.x * 2.9 - uTime * 0.5));
        float light = pow(1.0 - abs(swell) * 0.5, 5.0) * 0.6;
        // Drops: each patch of water has its own clock.
        for (int i = 0; i < 2; i++) {
          vec2 q = p * 1.1 + float(i) * 7.3;
          vec2 id = floor(q);
          float clock = uTime * 0.9 + h21(id + float(i)) * 9.0;
          vec2 at = id + 0.25 + 0.5 * vec2(h21(id + floor(clock)), h21(id.yx - floor(clock)));
          float age = fract(clock);
          light += step(abs(distance(q, at) - age * 0.5), 0.05) * (1.0 - age) * uWet * 0.9;
        }
        float ring = uTime - uWish;
        light += step(abs(far - ring * 1.7), 0.09) * max(1.0 - ring * 0.5, 0.0) * 1.6;
        light += step(abs(far - ring * 1.7 + 0.5), 0.07) * max(1.0 - ring * 0.5, 0.0);
        // The beam stands in the middle.
        light += (1.0 - smoothstep(0.3, 2.4, far)) * 0.5;
        light = mix(light, floor(light * 5.0 + bayer4(cell)) / 5.0, uBands);
        vec3 col = mix(vec3(0.006, 0.035, 0.07), vec3(0.06, 0.62, 0.66), min(light, 1.0)) + vec3(0.5, 0.9, 0.95) * max(light - 1.0, 0.0);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/** The beam itself, with motes of light rising in it. */
function beamMaterial(time: { value: number }, height: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: time, ...LOOK, ...CUTAWAY },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec2 vAt;
      varying float vFacing;
      varying float vFar;
      void main() {
        vAt = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vFacing = abs(normalize(normalMatrix * normal).z);
        vFar = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uBands;
      ${CUTAWAY_UNIFORMS}
      varying vec3 vWorld;
      varying vec2 vAt;
      varying float vFacing;
      varying float vFar;
      ${HASH}
      ${BAYER}
      void main() {
        ${cutaway('prop')}
        vec2 cell = floor(vec2(vAt.x * 128.0, vAt.y * ${(height * 8).toFixed(1)}));
        float a = pow(vFacing, 2.0) * (1.0 - vAt.y) * 0.16;
        a = mix(a, floor(a * 24.0 + bayer4(floor(gl_FragCoord.xy))) / 24.0, uBands);
        // Motes: each column of the beam carries its own, at its own pace.
        float column = h21(vec2(cell.x, 3.0));
        float row = floor(cell.y - uTime * (4.0 + 10.0 * column));
        a += step(0.986, h21(vec2(cell.x, row))) * (1.0 - vAt.y) * 0.9 * vFacing;
        a *= clamp(1.0 - (vFar - 60.0) / 90.0, 0.0, 1.0);
        gl_FragColor = vec4(vec3(0.2, 0.92, 0.95) * a, 1.0);
      }`,
  });
}

export interface Plaza {
  /** Somebody threw a coin: a ring runs over the water. */
  wish(): void;
}

export function buildPlaza({ layout, scene, uniforms, shine }: Stage): Plaza {
  const { x, z, radius } = layout.plaza;
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const basin = basinModel(WATER_LEVEL - SIDEWALK_HEIGHT);
  const stone = new THREE.Mesh(basin.geometry, createPaintedMaterial(uniforms, basin.skin, { tint: new THREE.Color(NEON.cyan), cut: 'prop' }));
  stone.position.y = SIDEWALK_HEIGHT;
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), createShadowMaterial());
  shade.position.y = SIDEWALK_HEIGHT + 0.03;
  shade.renderOrder = 1;

  const wished = { value: -100 };
  const water = new THREE.Mesh(new THREE.CircleGeometry(radius, SIDES * 2).rotateX(-Math.PI / 2), waterMaterial(uniforms.uTime, uniforms.uWet, wished));
  water.position.y = WATER_LEVEL;

  const tall = 13;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.3, tall, 20, 1, true).translate(0, tall / 2, 0), beamMaterial(uniforms.uTime, tall));
  beam.position.y = WATER_LEVEL;
  beam.renderOrder = 3;

  const fish = koiModel();
  const koi = new THREE.InstancedBufferGeometry();
  for (const name of ['position', 'normal', 'uv']) koi.setAttribute(name, fish.geometry.getAttribute(name));
  const n = KOI.length;
  const color = (which: 0 | 1): Float32Array => Float32Array.from(KOI.flatMap(pair => new THREE.Color(pair[which]).toArray()));
  koi.setAttribute('aSwim', new THREE.InstancedBufferAttribute(Float32Array.from(KOI.flatMap((_, i) => [i / n, 1 - 0.16 * ((i * 2) % 3)])), 2));
  koi.setAttribute('aFirst', new THREE.InstancedBufferAttribute(color(0), 3));
  koi.setAttribute('aSecond', new THREE.InstancedBufferAttribute(color(1), 3));
  koi.instanceCount = n;
  const shoal = new THREE.Mesh(koi, koiMaterial(fish.skin, uniforms.uTime));
  shoal.position.y = WATER_LEVEL;
  // They move in the vertex shader, where nothing else can see it.
  shoal.frustumCulled = false;
  shoal.layers.enable(MIRROR_LAYER);

  group.add(stone, shade, water, beam, shoal);
  scene.add(group);
  shine({ pos: new THREE.Vector3(x, 4, z), color: NEON.cyan, intensity: 26, distance: 24 });
  return { wish: () => (wished.value = uniforms.uTime.value) };
}
