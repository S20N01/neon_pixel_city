/**
 * Looks into every little shop in town. Each one is a flat rectangle on a
 * wall, painted in layers (see world/shops/kit.ts). Where its front has a
 * hole, the shader follows your line of sight through the glass and meets the
 * window display, the people and the back wall each at their own depth, or
 * the side walls, the floor and the ceiling in between. So the rooms are
 * really deep as you walk past, for the price of two triangles.
 */
import * as THREE from 'three';
import { SHOP, SHOP_LIVE, type Shop } from '../world/shops/kit';
import { CITY_LIGHT_GLSL, CITY_LIGHT_UNIFORMS, surfaceUniforms, type CityUniforms } from './cityLight';
import { cutaway, CUTAWAY_UNIFORMS } from './cutaway';
import { BAYER, HASH, TEXEL_GLSL } from './glsl';
import { LIVE, lookByte, type Picture } from './picture';

/** Pictures per shop: its four layers, and all of them in one for far away. */
export const SHOP_LAYERS = 5;

/** Every shop's pictures as the layers of one texture, so that no picture ever bleeds into another. */
function shopTexture(shops: readonly Shop[]): THREE.DataArrayTexture {
  const [w, h] = [SHOP.large, SHOP.h];
  const data = new Uint8Array(w * h * 4 * SHOP_LAYERS * shops.length);
  const put = (p: Picture, layer: number, fill: boolean): void => {
    for (let y = 0; y < h; y++) {
      const from = y * p.width * 4;
      const to = (layer * h + y) * w * 4;
      data.set(p.data.subarray(from, from + p.width * 4), to);
      // Beside a narrow shop goes its own edge: a blurred mip level mixes that in.
      if (fill) for (let x = p.width; x < w; x++) data.copyWithin(to + x * 4, to + (p.width - 1) * 4, to + p.width * 4);
    }
  };
  shops.forEach((s, i) => {
    [s.front, s.near, s.folk, s.back, s.flat()].forEach((p, k) => put(p, i * SHOP_LAYERS + k, k === 4));
  });
  const t = new THREE.DataArrayTexture(data, w, h, SHOP_LAYERS * shops.length);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/**
 * Needs per instance `aShop` (its number in `shops`, width in texels, what
 * its LIVE texels do, a random number 0..1), `aLight` (the colour of the light
 * around it, and 1 if there is glass in the window, 0 if it is open) and the
 * paint as instance colour. The geometry is a unit square standing on y = 0.
 */
export function createShopMaterial(city: CityUniforms, shops: readonly Shop[]): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...surfaceUniforms(city), uShops: { value: shopTexture(shops) } },
    fog: true,
    vertexShader: /* glsl */ `
      attribute vec4 aShop;
      attribute vec4 aLight;
      varying vec3 vWorld;
      varying vec2 vAt;
      flat varying vec4 vShop;
      flat varying vec4 vLight;
      flat varying vec3 vPaint;
      flat varying vec3 vAlong;
      flat varying vec3 vOut;
      #include <common>
      #include <fog_pars_vertex>
      void main() {
        mat4 m = modelMatrix * instanceMatrix;
        vec4 wp = m * vec4(position, 1.0);
        vWorld = wp.xyz;
        vShop = aShop;
        vLight = aLight;
        vPaint = instanceColor;
        vAlong = normalize(m[0].xyz);
        vOut = normalize(m[2].xyz);
        vAt = uv * vec2(aShop.y, ${SHOP.h}.0);
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      precision highp sampler2DArray;
      uniform sampler2DArray uShops;
      uniform float uTime;
      ${CUTAWAY_UNIFORMS}
      ${CITY_LIGHT_UNIFORMS}
      varying vec3 vWorld;
      varying vec2 vAt;
      flat varying vec4 vShop;
      flat varying vec4 vLight;
      flat varying vec3 vPaint;
      flat varying vec3 vAlong;
      flat varying vec3 vOut;
      #include <common>
      #include <fog_pars_fragment>
      ${HASH}
      ${BAYER}
      ${TEXEL_GLSL}
      ${CITY_LIGHT_GLSL}

      const float NEAR = ${SHOP.near}.0;
      const float FOLK = ${SHOP.folk}.0;
      const float BACK = ${SHOP.back}.0;
      /** Lamps indoors, seen from a dark street. */
      const float INDOORS = 1.7;

      vec4 texel(int layer, vec2 at) {
        return texelFetch(uShops, ivec3(ivec2(at), int(vShop.x) * ${SHOP_LAYERS} + layer), 0);
      }
      bool painted(vec4 t) { return dot(t, vec4(1.0)) > 0.0; }

      /** Follows the line of sight into the room: what it meets first, where on that layer, and how deep. */
      vec4 lookInside(vec2 slope, out vec2 q, out float depth) {
        vec2 room = vec2(vShop.y, ${SHOP.h}.0);
        vec2 sides = (step(vec2(0.0), slope) * room - vAt) / slope;
        float leaves = min(min(sides.x, sides.y), BACK);
        vec4 t;
        if (leaves > NEAR) {
          depth = NEAR;
          q = vAt + slope * NEAR;
          t = texel(1, q);
          if (painted(t)) return t;
        }
        if (leaves > FOLK) {
          depth = FOLK;
          q = vAt + slope * FOLK;
          // People shift their weight, each in their own time.
          float who = floor(q.x / ${SHOP.slot}.0) + vShop.w * 60.0;
          float beat = fract(uTime * (0.35 + 0.3 * fract(who * 0.37)) + fract(who * 0.618));
          t = texel(2, vec2(q.x, min(q.y + step(0.62, beat), room.y - 1.0)));
          if (painted(t)) return t;
        }
        depth = leaves;
        q = clamp(vAt + slope * leaves, vec2(0.5), room - 0.5);
        return texel(3, q);
      }

      /** Light of a LIVE texel of colour c at q. */
      vec3 live(vec2 q, vec3 c) {
        vec2 cell = floor(q);
        int kind = int(vShop.z);
        if (kind == ${SHOP_LIVE.screens}) {
          // One set has lost its channel; a bar rolls down the others.
          vec2 set = floor(vec2(q.x / 17.0, (q.y - 1.0) / 12.5));
          float own = h21(set + vShop.w * 31.0);
          float snow = h21(cell + floor(uTime * 14.0) * 0.37);
          if (own > 0.72) return vec3(0.75, 0.85, 1.0) * (0.15 + 1.1 * snow * snow);
          float bar = step(mod(cell.y + floor(uTime * 9.0) + own * 30.0, 26.0), 3.0);
          float cut = 0.7 + 0.3 * step(0.3, fract(uTime * (0.3 + own) + own));
          return c * (0.75 + 0.25 * mod(cell.y, 2.0)) * cut * (1.0 + 0.5 * bar);
        }
        if (kind == ${SHOP_LIVE.drums}) {
          vec2 drum = floor(vec2(q.x / 14.0, (q.y - 1.0) / 18.0));
          vec2 d = cell + 0.5 - (drum * vec2(14.0, 18.0) + vec2(7.5, 10.5));
          float own = h21(drum + vShop.w * 53.0);
          if (own > 0.8) return c * 0.3;
          float turn = atan(d.y, d.x) / 6.2832 + uTime * (0.5 + own * 0.6) + length(d) * 0.05;
          float cloth = h21(vec2(floor(fract(turn) * 6.0), own * 9.0));
          vec3 dye = cloth < 0.3 ? vec3(0.95, 0.35, 0.5) : cloth < 0.55 ? vec3(1.0, 0.85, 0.35) : cloth < 0.75 ? vec3(0.9, 0.95, 1.0) : c;
          return dye * 0.55;
        }
        if (kind == ${SHOP_LIVE.tanks}) {
          vec3 water = c * (0.7 + 0.3 * step(0.45, sin(cell.x * 0.55 + uTime * 0.9 + sin(cell.y * 0.5 + uTime * 0.6) * 2.0)));
          // Fish keep to lanes seven texels high.
          float lane = floor(cell.y / 7.0);
          float pace = (h21(vec2(lane, vShop.w * 17.0)) - 0.5) * 11.0;
          pace += sign(pace) * 2.0;
          float x = cell.x - floor(uTime * pace);
          float who = floor(x / 19.0);
          float own = h21(vec2(who, lane + 3.0));
          if (own > 0.7) return water;
          vec2 d = vec2((mod(x, 19.0) - 7.0) * sign(pace), mod(cell.y, 7.0) - 3.0 - step(0.5, fract(uTime * 0.7 + own * 5.0)));
          bool body = abs(d.x) <= 3.0 && abs(d.y) <= (abs(d.x) > 2.0 ? 0.0 : 1.0);
          bool tail = d.x >= -5.0 && d.x <= -4.0 && abs(d.y) <= -d.x - 4.0;
          vec3 scales = own < 0.25 ? vec3(1.0, 0.36, 0.1) : own < 0.45 ? vec3(1.0, 0.78, 0.15) : vec3(1.0, 0.35, 0.6);
          return body || tail ? (d == vec2(2.0, 0.0) ? vec3(0.02) : scales) : water;
        }
        return c * 0.5;
      }

      /** Colour of a texel in this light. */
      vec3 shade(vec4 t, vec3 light) {
        int code = int(t.a * 255.0 + 0.5);
        float glow = blinks(code) ? blinking(code, uTime + vShop.w * 9.0) : glowOf(t.a);
        return t.rgb * mix(vec3(1.0), vPaint, clamp(-lookOf(t.a), 0.0, 1.0)) * (light * max(1.0 - glow * 2.0, 0.0) + glow);
      }

      void main() {
        ${cutaway('fixture')}
        vec3 eye = normalize(vWorld - cameraPosition);
        float into = max(-dot(eye, vOut), 1e-3);
        // How far the line of sight moves sideways and up for every texel it goes into the wall.
        vec2 slope = vec2(dot(eye, vAlong), eye.y) / into;
        slope += vec2(lessThan(abs(slope), vec2(1e-4))) * 1e-4;
        vec2 at = min(vAt, vec2(vShop.y, ${SHOP.h}.0) - 0.01);
        vec2 perPixel = fwidth(vAt);
        float far = smoothstep(0.7, 1.5, max(perPixel.x, perPixel.y));

        vec3 light = cityLight(vOut, vWorld, vLight.rgb, floor(at), uBands * (1.0 - far));
        light *= 0.55 + 0.45 * smoothstep(0.0, 1.0, vWorld.y);

        vec3 col = vec3(0.0);
        if (far < 1.0) {
          vec4 t = texel(0, at);
          if (painted(t)) {
            col = shade(t, light);
          } else {
            vec2 q;
            float depth;
            t = lookInside(slope, q, depth);
            col = (int(t.a * 255.0 + 0.5) == ${lookByte(LIVE)} ? live(q, t.rgb) : shade(t, light)) * INDOORS;
            // Side walls, floor and ceiling lie in their own shadow; everything gets a little darker toward the back.
            col *= (1.0 - 0.22 * depth / BACK) * (depth < BACK && depth != NEAR && depth != FOLK ? 0.72 : 1.0);
            if (vLight.a > 0.5) {
              // Glass: the sky at a glancing angle, and two streaks that slide along as you pass.
              float grazing = pow(1.0 - into, 4.0);
              col = mix(col, uSky * 1.3 + light * vec3(0.05, 0.05, 0.08), 0.06 + 0.55 * grazing);
              float streak = mod(floor(at.x + at.y * 0.75 - slope.x * 5.0), 41.0);
              col += (uSky + 0.06) * (step(streak, 3.5) * 0.35 + step(abs(streak - 6.0), 0.5) * 0.25);
            }
          }
        }
        if (far > 0.0) {
          vec4 t = texture(uShops, vec3(at / vec2(${SHOP.large}.0, ${SHOP.h}.0), vShop.x * ${SHOP_LAYERS}.0 + 4.0));
          col = mix(col, shade(t, light) * mix(1.0, INDOORS, smoothstep(0.55, 0.75, t.a)), far);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
