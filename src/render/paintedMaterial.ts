import * as THREE from 'three';
import { CLUB_BPM } from '../config';
import { CITY_LIGHT_GLSL, CITY_LIGHT_UNIFORMS, POOL_LIGHTS, surfaceUniforms, type CityUniforms } from './cityLight';
import { cutaway, CUTAWAY_UNIFORMS, type CutKind } from './cutaway';
import { BAYER, HASH, TEXEL_GLSL } from './glsl';
import type { Picture } from './picture';
import { pictureTexture } from './pictureTexture';

/** What the live texels of a picture do (see picture.ts). */
export const LIVE_KIND = { still: 0, bars: 1, code: 2, games: 3, steam: 4, beat: 5, tv: 6 } as const;

/** Of the club's music, per second. */
const BEATS = (CLUB_BPM / 60).toFixed(5);

export interface PaintedOptions {
  /** What the picture's LIVE texels do. */
  live?: number;
  /** Colour of the light near the ground. */
  tint?: THREE.Color;
  /** TICKER texels scroll the message stored from `row` up (`y` is the panel's bottom row). */
  ticker?: { row: number; y: number };
  /**
   * The instances drive. Needs `aAxle` per vertex (z and radius of its wheel,
   * or zeros) and `aDrive` per car (metres driven, brakes 0..1); wheels turn,
   * LIVE texels are brake lights, and the paint is wet.
   */
  car?: boolean;
  /** The +x side of the thing hangs loose and swings this far in the wind, in metres. */
  sway?: number;
  /** Looks mean opacity instead of glow (the brightest is solid), and both sides show. */
  glass?: boolean;
  /** What it is part of, for the see-through rules. */
  cut?: CutKind;
}

/**
 * Material for hand-painted pictures on 3D shapes: venue fronts, cars and
 * street furniture. Lit like the towers (same lights, bands, fog and
 * cutaway), plus each texel's own look: paint, plain, glow, or live (see
 * picture.ts).
 */
export function createPaintedMaterial(
  city: CityUniforms,
  picture: Picture,
  { live = LIVE_KIND.still, tint = new THREE.Color(1, 0.6, 0.8), ticker, car = false, glass = false, sway = 0, cut = car ? 'prop' : 'fixture' }: PaintedOptions = {},
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...surfaceUniforms(city),
      uMap: { value: pictureTexture(picture) },
      uTexels: { value: new THREE.Vector2(picture.width, picture.height) },
      uLive: { value: live },
      uTint: { value: tint },
      uTicker: { value: new THREE.Vector2(ticker?.row ?? 0, ticker?.y ?? 0) },
    },
    defines: { ...(car && { CAR: '' }), ...(glass && { GLASS: '' }), ...(sway && { SWAY: sway.toFixed(3) }) },
    transparent: glass,
    depthWrite: !glass,
    side: glass ? THREE.DoubleSide : THREE.FrontSide,
    fog: true,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec3 vPaint;
      varying vec2 vAt;
      #ifdef SWAY
        uniform float uTime;
      #endif
      #ifdef CAR
        attribute vec2 aAxle;
        attribute vec2 aDrive;
        varying float vBrake;
      #endif
      #include <common>
      #include <fog_pars_vertex>
      void main() {
        vec3 p = position;
        vec3 nrm = normal;
        #ifdef CAR
          vBrake = aDrive.y;
          if (aAxle.y > 0.0) {
            // Roll the wheel about its axle, as far as the car has driven.
            float a = -aDrive.x / aAxle.y;
            mat2 roll = mat2(cos(a), sin(a), -sin(a), cos(a));
            p.yz = roll * (p.yz - aAxle.yx) + aAxle.yx;
            nrm.yz = roll * nrm.yz;
          }
        #endif
        vAt = uv;
        vPaint = vec3(1.0);
        #ifdef USE_INSTANCING_COLOR
          vPaint = instanceColor;
        #endif
        mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
          m = modelMatrix * instanceMatrix;
        #endif
        #ifdef SWAY
          float wind = uTime * 2.3 - p.x * 4.0 + m[3].x * 1.3 + m[3].z * 0.7;
          p.z += (sin(wind) + 0.4 * sin(wind * 2.3 + p.y)) * SWAY * smoothstep(0.0, 0.6, p.x);
        #endif
        vec4 wp = m * vec4(p, 1.0);
        vWorld = wp.xyz;
        vNormalW = normalize(mat3(m) * nrm);
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec2 uTexels;
      uniform int uLive;
      uniform vec3 uTint;
      uniform vec2 uTicker;
      uniform float uTime;
      ${CUTAWAY_UNIFORMS}
      ${CITY_LIGHT_UNIFORMS}
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec3 vPaint;
      varying vec2 vAt;
      #ifdef CAR
        varying float vBrake;
      #endif
      #include <common>
      #include <fog_pars_fragment>
      ${HASH}
      ${BAYER}
      ${TEXEL_GLSL}
      ${CITY_LIGHT_GLSL}

      /** 1 on the club's beat, then fading. */
      float kick() {
        return exp(-3.5 * fract(uTime * ${BEATS}));
      }

      /** How strongly a live texel glows right now. */
      float live(vec2 c) {
        #ifdef CAR
          return mix(0.8, 6.5, vBrake);
        #endif
        if (uLive == ${LIVE_KIND.bars}) {
          // LED bars, jumping to the beat.
          float bar = floor(c.x / 5.0);
          float tune = h21(vec2(bar, floor(uTime * ${BEATS} * 2.0)));
          float level = 9.0 + 34.0 * clamp(0.12 + 0.5 * tune * (0.45 + 0.55 * kick()) + 0.4 * kick() * h21(vec2(bar, 7.0)), 0.0, 1.0);
          return c.y < level ? 1.1 : 0.05;
        }
        if (uLive == ${LIVE_KIND.code}) {
          // Lines of code scrolling up; every screen is 24 texels along.
          float line = floor(c.y / 2.0) - floor(uTime * 3.0);
          float screen = floor(c.x / 24.0);
          float x = mod(c.x, 24.0);
          float from = 4.0 + 2.0 * floor(h21(vec2(line, screen)) * 4.0);
          float to = from + 4.0 + 12.0 * h21(vec2(line, screen + 3.0));
          bool on = mod(c.y, 2.0) < 1.0 && x >= from && x < to && h21(vec2(c.x, line)) > 0.2;
          return on ? 1.5 : 0.07;
        }
        if (uLive == ${LIVE_KIND.games}) {
          // Attract screens: sprites dropping past on a dim field, a flash now and then.
          float cabinet = floor(c.x / 16.0);
          float pace = 3.0 + 4.0 * h21(vec2(cabinet, 5.0));
          float on = step(0.68, h21(vec2(c.x, c.y + floor(uTime * pace))));
          float flash = step(0.93, h21(vec2(cabinet, floor(uTime * 4.0))));
          return mix(0.28, 1.7, max(on, flash * 0.6));
        }
        if (uLive == ${LIVE_KIND.steam}) {
          float puff = h21(vec2(floor(c.x / 3.0), floor((c.y - uTime * 9.0) / 3.0)));
          return 0.5 + 0.3 * step(0.5, puff);
        }
        if (uLive == ${LIVE_KIND.beat}) return 0.3 + 1.3 * kick();
        if (uLive == ${LIVE_KIND.tv}) {
          // No signal: snow, and a bright bar rolling through it.
          float snow = h21(vec2(c.x + 17.0 * floor(uTime * 14.0), c.y));
          return 0.1 + 0.95 * snow * snow + 0.35 * step(mod(c.y + floor(uTime * 9.0), 23.0), 3.0);
        }
        return 0.5;
      }

      void main() {
        ${cutaway(cut)}
        vec3 n = normalize(vNormalW);
        vec2 at = vAt * uTexels;
        vec2 cell = floor(at);
        // Texels smaller than a screen pixel: moving patterns fade to their average.
        float far = clamp(max(fwidth(at.x), fwidth(at.y)) * 0.9 - 0.35, 0.0, 1.0);
        vec4 t = texture2D(uMap, vAt);
        float look = lookOf(t.a);
        float glow = glowOf(t.a);
        // Lit interiors sit behind glass: the street's light hardly reaches them.
        float exposed = max(1.0 - glow * 2.0, 0.0);
        vec4 raw = texelFetch(uMap, ivec2(cell), 0);
        if (dot(raw, vec4(1.0)) == 0.0) discard; // nothing painted here: a hole
        int code = int(raw.a * 255.0 + 0.5);
        if (code >= 254 || blinks(code)) exposed = 0.08; // LEDs and screens are black when off
        if (code == 255) {
          glow = live(cell);
          #ifndef CAR
            glow = mix(glow, 0.45, far);
          #endif
        } else if (code == 254) {
          ivec2 from = ivec2(int(mod(cell.x + floor(uTime * 16.0), uTexels.x)), int(uTicker.x + cell.y - uTicker.y));
          glow = mix(texelFetch(uMap, from, 0).a > 0.6 ? 1.6 : 0.04, 0.5, far);
        } else if (blinks(code)) {
          glow = mix(blinking(code, uTime), 0.8, far);
        }
        float opacity = 1.0;
        #ifdef GLASS
          opacity = max(look, 0.0);
          glow = 0.0;
          exposed = 1.0;
          n *= gl_FrontFacing ? 1.0 : -1.0;
        #endif
        vec3 albedo = t.rgb * mix(vec3(1.0), vPaint, clamp(-look, 0.0, 1.0));
        #ifdef CAR
          // Clean bands: a dithered edge would cover a whole flat door in checks.
          vec2 dither = vec2(1.0, 0.0);
        #else
          vec2 dither = cell;
        #endif
        vec3 light = cityLight(n, vWorld, uTint, dither, uBands * (1.0 - far));
        light *= 0.55 + 0.45 * smoothstep(0.0, 1.0, vWorld.y);
        vec3 col = albedo * (light * exposed + glow);
        #ifdef CAR
          // Wet paint: the sky at a glancing angle, and a hard highlight from each neon light.
          vec3 v = normalize(cameraPosition - vWorld);
          vec3 sheen = uSky * 0.7 * pow(1.0 - max(dot(n, v), 0.0), 3.0);
          for (int i = 0; i < ${POOL_LIGHTS}; i++) {
            vec3 L = uLightPos[i] - vWorld;
            float d = length(L);
            float s = pow(max(dot(n, normalize(L / max(d, 1e-3) + v)), 0.0), 20.0);
            s *= pow(clamp(1.0 - d / uLightRange[i], 0.0, 1.0), 2.0);
            sheen += uLightColor[i] * mix(s, floor(s * 3.0 + 0.5) / 3.0, uBands * (1.0 - far)) * 0.5;
          }
          col += sheen * exposed;
        #endif
        gl_FragColor = vec4(col, opacity);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
