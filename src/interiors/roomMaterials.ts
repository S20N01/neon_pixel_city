/**
 * Shaders for the rooms. Walls and furniture wear painted pictures and are
 * lit in the same flat, dithered bands as the street; the floor mirrors the
 * room (see StreetMirror); screens run tiny programs, drawn texel by texel.
 */
import * as THREE from 'three';
import { BAYER, CUTAWAY, CUTAWAY_GLSL, HASH, LOOK, pictureTexture } from '../render/materials';
import { GLOW_MAX, type Picture } from '../render/picture';
import type { StreetMirror } from '../render/wetGround';

/** Lights a room can have. */
export const ROOM_LIGHTS = 8;
/** The music everything in the club moves to, in beats per second (124 bpm, like the audio engine). */
export const BEAT = 124 / 60;

export interface RoomUniforms {
  [key: string]: THREE.IUniform;
  uTime: THREE.IUniform<number>;
  /** Ambient light on surfaces facing up and down. */
  uUp: THREE.IUniform<THREE.Color>;
  uDown: THREE.IUniform<THREE.Color>;
  uLightPos: THREE.IUniform<THREE.Vector3[]>;
  uLightColor: THREE.IUniform<THREE.Color[]>;
  uLightRange: THREE.IUniform<number[]>;
  /** Mirror ball: position, and how bright its specks are (0 = there is none). */
  uBall: THREE.IUniform<THREE.Vector4>;
  /** 0..1, jumps to 1 when somebody drops the bass. */
  uDrop: THREE.IUniform<number>;
}

export function createRoomUniforms(): RoomUniforms {
  return {
    uTime: { value: 0 },
    uUp: { value: new THREE.Color(0.4, 0.36, 0.5) },
    uDown: { value: new THREE.Color(0.2, 0.16, 0.28) },
    uLightPos: { value: Array.from({ length: ROOM_LIGHTS }, () => new THREE.Vector3(0, -99, 0)) },
    uLightColor: { value: Array.from({ length: ROOM_LIGHTS }, () => new THREE.Color(0)) },
    uLightRange: { value: Array.from({ length: ROOM_LIGHTS }, () => 1) },
    uBall: { value: new THREE.Vector4(0, 3, 0, 0) },
    uDrop: { value: 0 },
  };
}

const LIGHT_GLSL = /* glsl */ `
  uniform float uTime;
  uniform float uBands;
  uniform vec3 uUp;
  uniform vec3 uDown;
  uniform vec3 uLightPos[${ROOM_LIGHTS}];
  uniform vec3 uLightColor[${ROOM_LIGHTS}];
  uniform float uLightRange[${ROOM_LIGHTS}];
  uniform vec4 uBall;

  vec3 hue(float h) { return clamp(abs(fract(h + vec3(0.0, 0.67, 0.33)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }

  /** Light on a surface, in flat bands with dithered edges (\`cell\` is the texel used for the dither). */
  vec3 roomLight(vec3 n, vec3 wp, vec2 cell) {
    vec3 lamps = vec3(0.0);
    for (int i = 0; i < ${ROOM_LIGHTS}; i++) {
      vec3 L = uLightPos[i] - wp;
      float d = length(L);
      lamps += uLightColor[i] * pow(clamp(1.0 - d / uLightRange[i], 0.0, 1.0), 2.0) * (0.25 + 0.75 * max(dot(n, L / max(d, 1e-3)), 0.0));
    }
    // One set of flat bands for all lamps together, evenly spaced to the eye (hence the root). Only a narrow strip between two of them is dithered.
    float v = sqrt(max(lamps.r, max(lamps.g, lamps.b)));
    float band = floor(v * 8.0 + 0.5 + (bayer4(cell) - 0.5) * 0.4) / 8.0;
    lamps *= mix(1.0, band * band / max(v * v, 1e-4), uBands);
    vec3 light = mix(uDown, uUp, n.y * 0.5 + 0.5) + lamps;
    if (uBall.w > 0.0) {
      // Specks from the mirror ball, sweeping around the room.
      vec3 q = normalize(wp - uBall.xyz);
      vec2 g = vec2((atan(q.z, q.x) * 0.15915 + 0.5) * 60.0 + uTime * 1.3, asin(q.y) * 12.0);
      vec2 id = vec2(mod(floor(g.x), 60.0), floor(g.y));
      vec2 f = fract(g) - 0.5;
      float on = step(max(abs(f.x), abs(f.y)), 0.13) * step(0.55, h21(id));
      light += (0.35 + hue(h21(id + 3.0))) * on * uBall.w * max(dot(n, -q), 0.0);
    }
    return light;
  }`;

const VERT = /* glsl */ `
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec2 vAt;
  void main() {
    vAt = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

/**
 * Walls and furniture. Besides plain and glowing texels, LIVE ones are
 * indicator lamps that blink at random, TICKER ones are bulbs that chase each
 * other along a marquee, and unpainted ones are holes (leaves, a bicycle).
 */
export function createRoomMaterial(sheet: Picture, room: RoomUniforms): THREE.ShaderMaterial {
  const uniforms: Record<string, THREE.IUniform> = {
    uMap: { value: pictureTexture(sheet) },
    uTexels: { value: new THREE.Vector2(sheet.width, sheet.height) },
  };
  Object.assign(uniforms, room, CUTAWAY, LOOK);
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec2 uTexels;
      uniform vec3 uCutA;
      uniform vec3 uCutB;
      uniform float uCutR;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec2 vAt;
      ${HASH}
      ${BAYER}
      ${LIGHT_GLSL}
      void main() {
        ${CUTAWAY_GLSL}
        vec3 n = normalize(vNormalW);
        vec2 cell = floor(vAt * uTexels);
        vec4 t = texture2D(uMap, vAt);
        float glow = max((t.a * 255.0 - 128.0) / 125.0, 0.0) * ${GLOW_MAX.toFixed(1)};
        int code = int(texelFetch(uMap, ivec2(cell), 0).a * 255.0 + 0.5);
        if (code == 0) discard;
        if (code == 255) glow = h21(cell + floor(uTime * (1.0 + 5.0 * h21(cell))) * 0.37) > 0.4 ? 2.2 : 0.12;
        else if (code == 254) glow = mod(cell.x + cell.y - floor(uTime * 7.0), 6.0) < 3.0 ? 2.4 : 0.25;
        // Lit things hardly take any light from the room.
        float exposed = max(1.0 - glow * 1.6, 0.0);
        vec3 light = roomLight(n, vWorld, cell);
        // Corners near the floor are darker.
        light *= mix(0.62 + 0.38 * smoothstep(0.0, 0.8, vWorld.y), 1.0, step(0.5, abs(n.y)));
        gl_FragColor = vec4(t.rgb * (light * exposed + glow), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/**
 * The floor: one painted picture, 16 texels per metre, that mirrors the room
 * by \`gloss\` (0..1). LIVE texels are as smooth as a puddle; TICKER ones are
 * the club's dance tiles, one metre each.
 */
export function createFloorMaterial(picture: Picture, room: RoomUniforms, mirror: StreetMirror, gloss: number): THREE.ShaderMaterial {
  const uniforms: Record<string, THREE.IUniform> = {
    uMap: { value: pictureTexture(picture) },
    uTexels: { value: new THREE.Vector2(picture.width, picture.height) },
    uGloss: { value: gloss },
  };
  Object.assign(uniforms, room, LOOK, mirror.uniforms);
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec2 uTexels;
      uniform float uGloss;
      uniform float uDrop;
      uniform sampler2D uMirror;
      uniform mat4 uMirrorVP;
      uniform float uMirrorOn;
      varying vec3 vWorld;
      varying vec2 vAt;
      ${HASH}
      ${BAYER}
      ${LIGHT_GLSL}

      vec3 mirrored(vec3 at, vec2 shift, float blur) {
        vec4 c = uMirrorVP * vec4(at, 1.0);
        return textureLod(uMirror, c.xy / c.w * 0.5 + 0.5 + shift, blur).rgb * uMirrorOn;
      }

      /** Colour of a dance tile: the pattern changes every eight beats. */
      vec3 dance(vec2 tile, vec2 q) {
        float beat = uTime * ${BEAT.toFixed(4)};
        float b = floor(beat);
        float kick = exp(-3.0 * fract(beat));
        float scene = mod(floor(beat / 8.0), 4.0);
        vec2 c = tile + 0.5;
        float on;
        float h;
        if (scene < 1.0) { float r = floor(length(c) - beat); on = step(mod(r, 3.0), 0.5); h = r * 0.13; }
        else if (scene < 2.0) { on = mod(tile.x + tile.y + b, 2.0); h = 0.5 + 0.06 * tile.x + b * 0.17; }
        else if (scene < 3.0) { on = step(mod(tile.x - b, 4.0), 1.5); h = 0.8 + tile.y * 0.05 + floor(b / 4.0) * 0.21; }
        else { on = step(0.55, h21(tile + b)); h = h21(tile * 1.7 + b); }
        if (uDrop > 0.0) { on = step(0.35, h21(tile + floor(uTime * 12.0))); h = h21(tile + floor(uTime * 6.0)); }
        // A lamp behind frosted glass: bright in the middle, with a dark seam around it.
        vec2 e = min(q, 15.0 - q);
        float seam = step(1.0, min(e.x, e.y));
        float core = smoothstep(0.0, 8.0, min(e.x, e.y));
        vec3 colour = mix(hue(h), vec3(1.0), 0.12);
        return colour * seam * (0.07 + on * (0.45 + 0.35 * kick + 0.5 * uDrop) * (0.6 + 0.7 * core));
      }

      void main() {
        vec2 cell = floor(vAt * uTexels);
        vec4 t = texture2D(uMap, vAt);
        float glow = max((t.a * 255.0 - 128.0) / 125.0, 0.0) * ${GLOW_MAX.toFixed(1)};
        int code = int(texelFetch(uMap, ivec2(cell), 0).a * 255.0 + 0.5);
        if (code >= 254) glow = 0.0;
        vec3 light = roomLight(vec3(0.0, 1.0, 0.0), vWorld, cell);
        vec3 col = t.rgb * (light * max(1.0 - glow * 1.6, 0.0) + glow);
        float shine = uGloss;
        if (code == 254) {
          col = dance(floor(vec2(vWorld.x, -vWorld.z)), mod(cell, 16.0));
          shine = max(uGloss, 0.35);
        }

        // The flatter you look across it, the more it mirrors.
        vec3 view = normalize(cameraPosition - vWorld);
        float graze = pow(1.0 - max(view.y, 0.0), 2.0);
        // One sample per texel, so the reflection is pixel art too.
        vec2 centre = (cell + 0.5) / uTexels;
        vec3 at = vWorld + vec3((centre.x - vAt.x) / max(dFdx(vAt.x), 1e-6) * dFdx(vWorld.x), 0.0, 0.0);
        if (code == 255) {
          // Something drips from the ceiling: rings spread and shake the reflection.
          vec2 p = vWorld.xz * 0.8;
          vec2 spot = floor(p);
          float age = fract(uTime * 0.55 + h21(spot));
          float r = length((floor(fract(p) * 20.0) + 0.5) / 20.0 - 0.3 - 0.4 * vec2(h21(spot + 3.0), h21(spot + 7.0)));
          float ring = step(abs(r - age * 0.55), 0.03) * (1.0 - age) + step(r, 0.05) * step(age, 0.08);
          col = mix(col, mirrored(vWorld, vec2(0.0, 0.02 * ring), 0.0), 0.3 + 0.4 * graze) + ring * vec3(0.10, 0.13, 0.14);
        } else if (shine > 0.0) {
          float r = h21(cell);
          vec3 sum = vec3(0.0);
          for (int i = 0; i < 4; i++) {
            float s = (float(i) + 0.5 * r) * 0.25 - 0.45;
            sum += mirrored(at, vec2(0.0, s * 0.05), 1.0);
          }
          col += sum * 0.25 * shine * (0.2 + 0.8 * graze);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** The wet pavement a room stands on: it fills the view where the camera looks in through a wall, and fades into the night. */
export function createSurroundMaterial(room: RoomUniforms, half: THREE.Vector2, tint: THREE.Color): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: room.uTime, uHalf: { value: half }, uTint: { value: tint } },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec2 uHalf;
      uniform vec3 uTint;
      varying vec3 vWorld;
      ${HASH}
      ${BAYER}
      void main() {
        vec2 cell = floor(vWorld.xz * 16.0);
        vec2 p = (cell + 0.5) / 16.0;
        vec2 out_ = abs(p) - uHalf;
        float d = max(out_.x, out_.y);
        // The walls in section: what the dollhouse was cut from.
        if (d < 0.2) {
          gl_FragColor = vec4(d > 0.14 ? uTint * 0.5 : vec3(0.012, 0.01, 0.022), 1.0);
          #include <colorspace_fragment>
          return;
        }
        vec2 slab = floor(vec2(p.x + 0.5 * mod(floor(p.y * 2.0), 2.0), p.y * 2.0));
        vec2 q = mod(vec2(cell.x + 8.0 * mod(floor(p.y * 2.0), 2.0), cell.y), vec2(16.0, 8.0));
        vec3 col = vec3(0.03, 0.032, 0.07) * (0.7 + 0.6 * h21(slab));
        if (q.x < 1.0 || q.y < 1.0) col *= 0.4;
        // Light from the open door lies on the stones.
        float spill = max(1.0 - abs(p.x) / (1.2 + d * 0.5), 0.0) * step(0.0, p.y);
        col += uTint * (0.1 * spill + 0.03);
        // Raindrops.
        vec2 drop = floor(cell / 3.0);
        float wet = h21(drop + floor(uTime * 9.0 + h21(drop) * 9.0) * 0.71);
        if (wet > 0.988 && mod(cell.x, 3.0) + mod(cell.y, 3.0) < 2.0) col += 0.12;
        float fade = pow(max(1.0 - (d - 0.2) / 4.5, 0.0), 1.5);
        fade = floor(fade * 6.0 + bayer4(cell)) / 6.0;
        gl_FragColor = vec4(mix(vec3(0.0015, 0.0018, 0.0055), col, fade), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** A beam of light in the haze: an open cone along −y, brightest at its tip. The mesh's scale and rotation aim it. */
export function createBeamMaterial(color: THREE.Color): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: color } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying float vAlong;
      varying float vFacing;
      void main() {
        vAlong = uv.y;
        vFacing = abs(normalize(normalMatrix * normal).z);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vAlong;
      varying float vFacing;
      ${BAYER}
      void main() {
        float a = pow(vAlong, 1.6) * pow(vFacing, 1.5);
        a = floor(a * 6.0 + bayer4(gl_FragCoord.xy)) / 6.0;
        gl_FragColor = vec4(uColor * a, 1.0);
      }`,
  });
}

/** What can be on a screen. The first six are arcade games. */
export const SCREEN = { invaders: 0, race: 1, blocks: 2, maze: 3, duel: 4, rhythm: 5, code: 6, map: 7, visuals: 8, tv: 9, tank: 10, window: 11, graph: 12, desktop: 13 } as const;
export type ScreenKind = keyof typeof SCREEN;

/**
 * Every screen of a room in one draw call. Per vertex: `aScreen` = width and
 * height in texels, what is on (SCREEN) and a seed; `aTint` = its colour.
 */
export function createScreensMaterial(room: RoomUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: room.uTime, uDrop: room.uDrop, ...CUTAWAY },
    vertexShader: /* glsl */ `
      attribute vec4 aScreen;
      attribute vec3 aTint;
      flat varying vec4 vScreen;
      flat varying vec3 vTint;
      varying vec2 vAt;
      varying vec3 vWorld;
      void main() {
        vAt = uv;
        vScreen = aScreen;
        vTint = aTint;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uDrop;
      uniform vec3 uCutA;
      uniform vec3 uCutB;
      uniform float uCutR;
      flat varying vec4 vScreen;
      flat varying vec3 vTint;
      varying vec2 vAt;
      varying vec3 vWorld;
      ${HASH}
      ${BAYER}
      vec3 hue(float h) { return clamp(abs(fract(h + vec3(0.0, 0.67, 0.33)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
      float inside(vec2 c, vec2 from, vec2 size) {
        return step(from.x, c.x) * step(c.x, from.x + size.x - 1.0) * step(from.y, c.y) * step(c.y, from.y + size.y - 1.0);
      }

      // Each program gets the texel c (from the bottom left), the size s, the time t and the tint.

      vec3 invaders(vec2 c, vec2 s, float t, vec3 tint) {
        float march = abs(mod(floor(t * 2.0), 8.0) - 4.0);
        vec2 p = vec2(c.x - march, s.y - 3.0 - c.y);
        vec3 col = vec3(0.01, 0.01, 0.04);
        if (p.y >= 0.0 && p.y < 12.0 && p.x >= 0.0 && p.x < s.x - 5.0) {
          vec2 id = floor(p / vec2(5.0, 4.0));
          vec2 q = mod(p, vec2(5.0, 4.0));
          float alive = step(0.2, h21(id + floor(t * 0.11)));
          // Three rows of a four wide crab, legs swapping as it marches.
          float body = q.x < 4.0 && q.y < 3.0 ? 1.0 : 0.0;
          if (q.y < 1.0 && (q.x == 0.0 || q.x == 3.0)) body = 0.0;
          if (q.y == 1.0 && (q.x == 1.0 || q.x == 2.0)) body = 0.25;
          if (q.y == 2.0 && mod(q.x + floor(t * 2.0), 2.0) < 1.0) body = 0.0;
          col += hue(0.33 + id.y * 0.21) * body * alive;
        }
        float ship = floor(s.x * 0.5 + sin(t * 1.3) * s.x * 0.3);
        col += tint * (inside(c, vec2(ship - 2.0, 1.0), vec2(5.0, 1.0)) + inside(c, vec2(ship - 1.0, 2.0), vec2(3.0, 1.0)));
        float shot = fract(t * 1.4);
        col += step(abs(c.x - floor(s.x * 0.5 + sin((t - shot / 1.4) * 1.3) * s.x * 0.3)), 0.1) * step(abs(c.y - 3.0 - shot * s.y), 1.1);
        return col;
      }

      vec3 race(vec2 c, vec2 s, float t, vec3 tint) {
        float horizon = floor(s.y * 0.58);
        if (c.y >= horizon) {
          // A low sun over the desert.
          float k = (c.y - horizon) / (s.y - horizon);
          vec3 sky = mix(vec3(1.0, 0.35, 0.25), vec3(0.14, 0.05, 0.35), k);
          float sun = step(length((c - vec2(s.x * 0.5, horizon + 1.0)) * vec2(1.0, 1.1)), s.y * 0.2) * step(0.5, mod(c.y, 3.0));
          return mix(sky, vec3(1.0, 0.85, 0.3), sun);
        }
        float depth = horizon - c.y;
        float z = 30.0 / depth;
        float bend = sin(t * 0.6) * z * 0.35;
        float x = c.x - s.x * 0.5 - bend;
        float road = depth * 0.95 + 1.0;
        float stripe = step(0.5, fract(z * 0.22 + t * 2.4));
        vec3 col = mix(vec3(0.02, 0.22, 0.16), vec3(0.03, 0.32, 0.2), stripe);
        if (abs(x) < road) col = vec3(0.1, 0.09, 0.14);
        if (abs(abs(x) - road) < 1.0) col = mix(vec3(0.9), vec3(0.9, 0.1, 0.15), stripe);
        if (abs(x) < 0.6 && stripe > 0.5) col = vec3(0.8);
        float car = floor(s.x * 0.5 + sin(t * 0.9) * s.x * 0.16);
        if (inside(c, vec2(car - 2.0, 1.0), vec2(5.0, 2.0)) > 0.0) col = tint;
        if (inside(c, vec2(car - 1.0, 3.0), vec2(3.0, 1.0)) > 0.0) col = vec3(0.1, 0.2, 0.3);
        if (c.y == 1.0 && (c.x == car - 2.0 || c.x == car + 2.0)) col = vec3(1.0, 0.2, 0.1) * 1.6;
        return col;
      }

      vec3 blocks(vec2 c, vec2 s, float t, vec3 tint) {
        float wide = floor(s.x * 0.5 / 2.0) * 2.0;
        float left = floor((s.x - wide * 1.4) * 0.5);
        vec2 p = c - vec2(left, 1.0);
        vec3 col = vec3(0.02, 0.02, 0.06);
        if (p.x < 0.0 || p.x >= wide || p.y < 0.0) {
          if (p.x == -1.0 || p.x == wide) return tint * 0.5;
          // Next piece and the score.
          vec2 n = c - vec2(left + wide + 2.0, s.y - 6.0);
          return inside(n, vec2(0.0), vec2(4.0, 2.0)) > 0.0 ? hue(floor(t * 0.5) * 0.29) : col;
        }
        vec2 id = floor(p * 0.5);
        float round_ = floor(t / 9.0);
        float stack = floor(h21(vec2(id.x, round_)) * 2.0 + fract(t / 9.0) * s.y * 0.24);
        if (id.y < stack && h21(vec2(id.x + id.y * 7.0, round_)) > 0.12) col = hue(h21(id + round_)) * (mod(p.x + p.y, 2.0) < 1.0 ? 0.95 : 0.7);
        float fall = floor((1.0 - fract(t * 0.5)) * s.y * 0.5);
        float lane = floor(h21(vec2(floor(t * 0.5), 2.0)) * (wide * 0.5 - 1.0));
        vec2 q = id - vec2(lane, fall);
        if ((q.y == 0.0 && q.x >= 0.0 && q.x < 2.0) || (q.y == 1.0 && q.x == mod(floor(t * 0.5), 2.0))) col = hue(floor(t * 0.5 - 1.0) * 0.29) * 1.2;
        return col;
      }

      vec3 maze(vec2 c, vec2 s, float t, vec3 tint) {
        vec2 id = floor(c / 4.0);
        vec2 q = mod(c, 4.0);
        // Walls on a grid, with gaps; dots in the corridors.
        bool post = q.x < 1.0 && q.y < 1.0;
        bool wall = (q.x < 1.0 && h21(id + 1.7) > 0.45) || (q.y < 1.0 && h21(id + 5.1) > 0.45);
        float lane = floor(s.y / 8.0) * 4.0 + 2.0;
        vec3 col = vec3(0.01, 0.0, 0.04);
        if ((post || wall) && abs(c.y - lane) > 1.5) col = vec3(0.15, 0.25, 1.0);
        float run = mod(t * 7.0, s.x + 14.0) - 7.0;
        if (q.x == 2.0 && q.y == 2.0 && (abs(c.y - lane) > 1.0 || c.x > run)) col = vec3(1.0, 0.8, 0.6) * 0.8;
        vec2 d = c - vec2(floor(run), lane);
        bool mouth = d.x > 0.0 && abs(d.y) <= d.x * step(0.5, fract(t * 4.0));
        if (length(d) < 2.4 && !mouth) col = vec3(1.0, 0.85, 0.1);
        vec2 g = c - vec2(floor(run) - 8.0, lane);
        if (abs(g.x) < 2.0 && g.y > -2.0 && g.y < 2.0 && !(g.y == -1.0 && mod(g.x + floor(t * 6.0), 2.0) < 1.0)) col = g.y == 1.0 && abs(g.x) == 1.0 ? vec3(1.0) : tint;
        return col;
      }

      vec3 duel(vec2 c, vec2 s, float t, vec3 tint) {
        vec3 col = mix(vec3(0.45, 0.12, 0.35), vec3(0.08, 0.04, 0.25), c.y / s.y);
        if (c.y < 3.0) col = vec3(0.3, 0.16, 0.12) * (mod(c.x, 4.0) < 1.0 ? 0.6 : 1.0);
        float hit = step(0.72, fract(t * 0.9));
        float flash = hit * step(0.5, fract(t * 10.0));
        for (int i = 0; i < 2; i++) {
          float side = float(i) * 2.0 - 1.0;
          float lunge = floor(hit * 2.0 * abs(side - (mod(floor(t * 0.9), 2.0) * 2.0 - 1.0)) * 0.5);
          float x = floor(s.x * 0.5) + side * (4.0 - lunge);
          vec3 suit = i == 0 ? tint : vec3(1.0, 0.75, 0.15);
          float bob = step(0.5, fract(t * 2.0 + float(i) * 0.5));
          if (inside(c, vec2(x - 1.0, 5.0), vec2(3.0, 4.0 + bob)) > 0.0) col = suit;
          if (inside(c, vec2(x - 1.0, 9.0 + bob), vec2(2.0, 2.0)) > 0.0) col = vec3(0.95, 0.7, 0.5);
          if (c.y >= 3.0 && c.y < 5.0 && (c.x == x - 1.0 || c.x == x + 1.0)) col = suit * 0.5;
          if (c.y == 7.0 && side * (x - c.x) > 0.0 && side * (x - c.x) < 3.0 + lunge) col = vec3(0.95, 0.7, 0.5);
          // Energy bars run down, then the next round starts.
          float from = i == 0 ? 1.0 : s.x * 0.5 + 1.0;
          float w = floor(s.x * 0.5) - 2.0;
          float left = 1.0 - fract(t * 0.06 + float(i) * 0.27);
          float k = i == 0 ? (c.x - from) / w : 1.0 - (c.x - from) / w;
          if (c.y == s.y - 2.0 && c.x >= from && c.x < from + w) col = k < left ? vec3(1.0, 0.85, 0.2) : vec3(0.5, 0.05, 0.1);
        }
        return col + flash * 0.35;
      }

      vec3 rhythm(vec2 c, vec2 s, float t, vec3 tint) {
        float lane = floor(c.x / s.x * 4.0);
        float x = c.x - floor(lane * s.x / 4.0);
        vec3 ink = hue(0.5 + lane * 0.22);
        vec3 col = vec3(0.03, 0.01, 0.08) + ink * 0.06;
        if (x < 1.0) col = vec3(0.12, 0.08, 0.2);
        float y = c.y + floor(t * s.y * 0.7);
        float note = floor(y / 4.0);
        if (mod(y, 4.0) < 2.0 && h21(vec2(lane, note)) > 0.62 && x >= 1.0) col = ink * 1.2;
        if (c.y == 2.0) col = mix(col, vec3(1.0), 0.6 + 0.4 * step(0.6, fract(t * 2.0)));
        return col;
      }

      vec3 code(vec2 c, vec2 s, float t, vec3 tint, float seed) {
        float line = floor(c.y / 2.0) - floor(t * (2.0 + 3.0 * fract(seed * 0.37)));
        float from = 1.0 + 2.0 * floor(h21(vec2(line, seed)) * 4.0);
        float to = from + 4.0 + (s.x - 8.0) * h21(vec2(line, seed + 3.0));
        bool on = mod(c.y, 2.0) < 1.0 && c.x >= from && c.x < to && h21(vec2(c.x, line)) > 0.2;
        vec3 ink = h21(vec2(line, seed + 9.0)) > 0.8 ? vec3(1.0, 0.7, 0.3) : tint;
        return ink * (on ? 1.0 : 0.05);
      }

      vec3 worldMap(vec2 c, vec2 s, float t, vec3 tint) {
        // Blobs of land from three layers of noise cells.
        vec2 p = c / s * vec2(7.0, 3.2);
        float land = 0.0;
        for (int k = 0; k < 3; k++) {
          float f = exp2(float(k));
          vec2 i = floor(p * f);
          vec2 u = fract(p * f);
          u = u * u * (3.0 - 2.0 * u);
          land += mix(mix(h21(i), h21(i + vec2(1, 0)), u.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), u.x), u.y) / f;
        }
        float dots = step(mod(c.x + c.y, 2.0), 0.5);
        vec3 col = tint * (land > 0.95 ? 0.35 + 0.35 * dots : 0.04);
        // A grid, a sweep, and cities under attack.
        if (mod(c.x, 12.0) < 1.0 || mod(c.y, 8.0) < 1.0) col += tint * 0.05;
        float sweep = mod(t * 14.0, s.x * 1.4);
        col += tint * 0.35 * max(1.0 - max(sweep - c.x, 0.0) / 10.0, 0.0) * step(c.x, sweep);
        for (int i = 0; i < 5; i++) {
          float born = floor(t * 0.5 + float(i) * 0.2);
          float age = fract(t * 0.5 + float(i) * 0.2);
          vec2 at = floor(vec2(h21(vec2(born, float(i))), h21(vec2(float(i), born + 4.0))) * (s - 8.0) + 4.0);
          float d = length(c - at);
          col += vec3(1.0, 0.25, 0.2) * (step(d, 0.9) + step(abs(d - age * 7.0), 0.6) * (1.0 - age));
        }
        return col;
      }

      vec3 visuals(vec2 c, vec2 s, float t, vec3 tint) {
        float beat = t * ${BEAT.toFixed(4)};
        float kick = exp(-3.0 * fract(beat));
        float scene = mod(floor(beat / 16.0), 3.0);
        vec2 p = c - s * 0.5;
        vec3 col;
        if (scene < 1.0) {
          // Rings rushing out of the middle.
          float r = length(p * vec2(1.0, 1.4));
          float ring = step(0.55, fract(r * 0.09 - beat * 0.5));
          col = hue(0.5 + r * 0.012 + floor(beat) * 0.07) * ring * (0.4 + 0.8 * kick);
        } else if (scene < 2.0) {
          // Equaliser towers, mirrored around the middle.
          float bar = floor(abs(p.x) / 4.0);
          float level = (0.15 + 0.85 * h21(vec2(bar, floor(beat * 2.0))) * (0.35 + 0.65 * kick)) * s.y;
          bool on = c.y < level && mod(c.x, 4.0) < 3.0 && mod(c.y, 3.0) < 2.0;
          col = on ? mix(vec3(0.1, 0.9, 1.0), vec3(1.0, 0.15, 0.7), c.y / s.y) : vec3(0.02, 0.01, 0.05);
        } else {
          // A tunnel of squares.
          float r = max(abs(p.x) * 0.6, abs(p.y));
          float k = fract(6.0 / max(r, 1.0) * 1.6 + beat * 0.25);
          col = mix(vec3(0.35, 0.05, 0.7), vec3(0.1, 1.0, 0.9), step(0.5, k)) * smoothstep(0.0, 9.0, r) * (0.4 + 0.7 * kick);
        }
        // The moth: the club's mascot beats its wings over everything.
        float flap = 0.55 + 0.45 * abs(sin(beat * 3.14159));
        vec2 m = vec2(abs(p.x) / flap, p.y);
        bool wing = m.x > 0.5 && m.x < 11.0 && m.y < 7.0 - abs(m.x - 8.0) * 0.5 && m.y > -2.0 + (11.0 - m.x) * -0.45 + step(5.0, m.x) * 2.0;
        bool body = abs(p.x) < 1.5 && abs(p.y) < 6.0;
        if (wing || body) col = m.x > 6.0 && m.x < 9.0 && abs(m.y - 2.0) < 1.6 ? vec3(0.03, 0.0, 0.08) : vec3(1.0, 0.95, 0.85);
        return col * (1.0 + uDrop);
      }

      vec3 tv(vec2 c, vec2 s, float t, vec3 tint) {
        // The late news: a presenter, a picture over the shoulder, a ticker.
        vec3 col = mix(vec3(0.05, 0.12, 0.4), vec3(0.1, 0.35, 0.6), c.y / s.y);
        float x = floor(s.x * 0.36);
        float nod = step(0.6, fract(t * 0.7));
        if (inside(c, vec2(x - 4.0, 3.0), vec2(9.0, 4.0)) > 0.0) col = vec3(0.35, 0.1, 0.2);
        if (inside(c, vec2(x - 1.0, 3.0), vec2(3.0, 4.0)) > 0.0) col = vec3(0.85);
        if (inside(c, vec2(x - 2.0, 7.0 - nod * 0.0), vec2(5.0, 5.0)) > 0.0) col = vec3(0.95, 0.7, 0.52);
        if (inside(c, vec2(x - 2.0, 11.0), vec2(5.0, 2.0)) > 0.0) col = vec3(0.15, 0.08, 0.1);
        if (c.y == 8.0 && c.x >= x - fract(t * 3.1) && c.x <= x + 1.0) col = vec3(0.5, 0.1, 0.1);
        vec2 b = c - vec2(x + 6.0, 7.0);
        if (inside(b, vec2(0.0), vec2(s.x - x - 8.0, s.y - 9.0)) > 0.0) col = hue(floor(t * 0.3) * 0.31 + floor(b.x / 3.0) * 0.05) * (b.y < 2.0 + h21(vec2(b.x, floor(t * 0.3))) * 5.0 ? 0.8 : 0.25);
        if (c.y < 3.0) col = c.y == 1.0 && h21(vec2(floor(c.x + t * 8.0), 4.0)) > 0.35 ? vec3(1.0) : vec3(0.6, 0.06, 0.1);
        return col;
      }

      vec3 tank(vec2 c, vec2 s, float t, vec3 tint) {
        vec3 col = mix(vec3(0.0, 0.18, 0.4), vec3(0.1, 0.65, 0.8), c.y / s.y);
        // Light through the surface, pebbles, weeds.
        col += 0.12 * step(0.75, sin(c.x * 0.7 + c.y * 0.35 + t * 1.4)) * c.y / s.y;
        if (c.y < 2.0 + step(0.6, h21(vec2(floor(c.x / 2.0), 3.0)))) col = mix(vec3(0.75, 0.6, 0.4), vec3(0.4, 0.32, 0.3), h21(c));
        for (int k = 0; k < 4; k++) {
          float root = floor((float(k) + 0.5 + 0.3 * h21(vec2(float(k), 1.0))) * s.x / 4.0);
          float tall = 5.0 + 6.0 * h21(vec2(float(k), 8.0));
          if (c.y < tall && abs(c.x - root - floor(sin(t * 1.2 + c.y * 0.5 + float(k)) * c.y * 0.14 + 0.5)) < 0.6) col = vec3(0.1, 0.6, 0.3);
        }
        for (int k = 0; k < 5; k++) {
          float f = float(k);
          float pace = 2.0 + 3.0 * h21(vec2(f, 2.0));
          float way = k % 2 == 0 ? 1.0 : -1.0;
          float x = floor(mod(way * t * pace + f * 13.0, s.x + 12.0) - 6.0);
          float y = floor(s.y * (0.28 + 0.14 * f) + sin(t * 0.8 + f * 2.0) * 1.5);
          vec2 d = vec2((c.x - x) * way, c.y - y);
          vec3 fish = k == 1 ? vec3(1.0, 0.95, 0.9) : k == 3 ? vec3(1.0, 0.8, 0.2) : vec3(1.0, 0.4, 0.12);
          if (d.x > -3.0 && d.x <= 2.0 && abs(d.y) <= 1.0 - step(1.5, abs(d.x))) col = fish;
          if (d.x == -3.0 && abs(d.y) <= step(0.5, fract(t * 4.0 + f)) + 0.5) col = fish * 0.8;
          if (d.x == 1.0 && d.y == 0.0) col = vec3(0.05);
        }
        float bx = floor(s.x * 0.8);
        float by = mod(c.y - t * 7.0, 6.0);
        if (by < 1.0 && abs(c.x - bx - floor(sin(c.y * 0.9) * 1.2)) < 0.6 && c.y > 2.0) col += 0.5;
        if (c.y == s.y - 1.0) col = vec3(0.7, 1.0, 1.0);
        return col;
      }

      vec3 window_(vec2 c, vec2 s, float t, vec3 tint) {
        // Rain runs down the glass and bends what is behind it.
        float lane = floor(c.x / 2.0);
        float run = fract(t * (0.12 + 0.2 * h21(vec2(lane, 1.0))) + h21(vec2(lane, 2.0)));
        float head = floor((1.0 - run) * (s.y + 14.0)) - 4.0;
        bool drop = h21(vec2(lane, floor(t * (0.12 + 0.2 * h21(vec2(lane, 1.0))) + h21(vec2(lane, 2.0))))) > 0.72;
        bool wet = drop && c.y >= head && c.y < head + 9.0 && mod(c.x, 2.0) < 1.0;
        if (wet) c += vec2(1.0, 2.0);
        vec3 col = mix(vec3(0.5, 0.16, 0.42), vec3(0.04, 0.04, 0.2), pow(c.y / s.y, 0.7));
        // The moon, hazy.
        float m = length(c - floor(s * vec2(0.78, 0.8)));
        col += vec3(0.5, 0.45, 0.7) * (step(m, 4.5) + 0.25 * step(m, 8.5));
        for (int k = 0; k < 3; k++) {
          float f = float(k);
          float w = 11.0 + f * 5.0;
          float id = floor((c.x + f * 37.0) / w);
          float x = mod(c.x + f * 37.0, w);
          float h = floor(s.y * (0.72 - f * 0.19) * (0.45 + 0.55 * h21(vec2(id, f + 4.0))));
          if (c.y > h || x >= w - 1.0) continue;
          col = mix(vec3(0.16, 0.1, 0.34), vec3(0.03, 0.025, 0.08), f * 0.5);
          vec2 q = mod(vec2(x, h - c.y), vec2(3.0, 4.0));
          vec2 cell = floor(vec2(x, h - c.y) / vec2(3.0, 4.0));
          float lit = h21(cell + vec2(id * 7.0, f * 31.0));
          if (q.x > 0.5 && q.y > 1.5 && lit > 0.62) col = lit > 0.95 ? hue(lit * 37.0) * 1.1 : vec3(1.0, 0.72, 0.4) * (0.35 + f * 0.25);
          // Neon along some roofs, blinking masts on the tallest.
          if (c.y == h && h21(vec2(id, f + 9.0)) > 0.6) col = hue(h21(vec2(id, f))) * 1.3;
        }
        // Something flies past now and then.
        float fly = mod(t * 9.0, s.x * 3.0);
        if (c.y == floor(s.y * 0.66) && abs(c.x - fly) < 1.5) col = vec3(1.0, 0.3, 0.2) * 1.5;
        return col + (wet ? 0.12 : 0.0);
      }

      vec3 graph(vec2 c, vec2 s, float t, vec3 tint, float seed) {
        vec3 col = tint * 0.04;
        if (mod(c.x + floor(t * 4.0), 6.0) < 1.0 || mod(c.y, 5.0) < 1.0) col = tint * 0.1;
        float x = c.x + floor(t * 4.0);
        float y = s.y * (0.45 + 0.2 * sin(x * 0.35 + seed) + 0.2 * (h21(vec2(x, seed)) - 0.5));
        if (c.y <= y) col += tint * 0.16;
        if (abs(c.y - y) < 1.0) col = tint * 1.2;
        return col;
      }

      vec3 desktop(vec2 c, vec2 s, float t, vec3 tint, float seed) {
        vec3 col = mix(tint * 0.16, tint.brg * 0.34, (c.x + c.y) / (s.x + s.y));
        if (c.y < 2.0) return vec3(0.07, 0.07, 0.14) + step(mod(c.x, 3.0), 1.0) * step(c.x, 9.0) * hue(c.x * 0.1) * 0.7;
        // A couple of windows; somebody is chatting in one of them.
        vec2 a = c - vec2(2.0, 4.0);
        vec2 as = floor(s * vec2(0.5, 0.55));
        if (inside(a, vec2(0.0), as) > 0.0) {
          if (a.y == as.y - 1.0) return tint;
          float line = floor((as.y - 2.0 - a.y) / 2.0);
          bool mine = mod(line + floor(t * 0.6), 3.0) < 1.0;
          bool on = mod(as.y - 2.0 - a.y, 2.0) < 1.0 && h21(vec2(line + floor(t * 0.6), a.x)) > 0.3;
          return on && (mine ? a.x > as.x * 0.4 : a.x < as.x * 0.65) ? (mine ? vec3(1.0, 0.6, 0.8) : vec3(0.8, 0.9, 1.0)) : vec3(0.06, 0.06, 0.12);
        }
        vec2 b = c - floor(s * vec2(0.58, 0.4));
        vec2 bs = floor(s * vec2(0.36, 0.45));
        if (inside(b, vec2(0.0), bs) > 0.0) {
          if (b.y == bs.y - 1.0) return vec3(1.0, 0.8, 0.3);
          float level = h21(vec2(b.x, floor(t * 5.0))) * (bs.y - 2.0);
          return b.y < level ? hue(0.4 + b.x * 0.05) : vec3(0.03, 0.03, 0.08);
        }
        return col;
      }

      void main() {
        ${CUTAWAY_GLSL}
        vec2 s = vScreen.xy;
        vec2 c = clamp(floor(vAt * s), vec2(0.0), s - 1.0);
        int kind = int(vScreen.z + 0.5);
        float seed = vScreen.w;
        float t = uTime + seed * 7.3;
        vec3 col = vec3(0.0);
        float power = 1.15;
        if (kind == ${SCREEN.invaders}) col = invaders(c, s, t, vTint);
        else if (kind == ${SCREEN.race}) col = race(c, s, t, vTint);
        else if (kind == ${SCREEN.blocks}) col = blocks(c, s, t, vTint);
        else if (kind == ${SCREEN.maze}) col = maze(c, s, t, vTint);
        else if (kind == ${SCREEN.duel}) col = duel(c, s, t, vTint);
        else if (kind == ${SCREEN.rhythm}) col = rhythm(c, s, t, vTint);
        else if (kind == ${SCREEN.code}) col = code(c, s, t, vTint, seed);
        else if (kind == ${SCREEN.map}) col = worldMap(c, s, t, vTint);
        else if (kind == ${SCREEN.visuals}) { col = visuals(c, s, uTime, vTint); power = 1.0; }
        else if (kind == ${SCREEN.tv}) col = tv(c, s, t, vTint);
        else if (kind == ${SCREEN.tank}) { col = tank(c, s, t, vTint); power = 0.9; }
        else if (kind == ${SCREEN.window}) { col = window_(c, s, t, vTint); power = 0.95; }
        else if (kind == ${SCREEN.graph}) col = graph(c, s, t, vTint, seed);
        else col = desktop(c, s, t, vTint, seed);
        gl_FragColor = vec4(col * power, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
