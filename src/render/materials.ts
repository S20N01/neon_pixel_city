/**
 * Custom shaders. The tower material paints every facade procedurally in
 * world space (pixel-art walls, windows, shopfronts), so hundreds of towers
 * share one material and one draw call with zero facade textures.
 */
import * as THREE from 'three';
import { DETAILED_BIT, FACADE, FACADE_HASH_GLSL, SALT } from '../world/facade';
import { GLOW_MAX, type Picture } from './picture';

export const HASH = /* glsl */ `
float h21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}`;

export const BAYER = /* glsl */ `
float bayer4(vec2 p) {
  ivec2 i = ivec2(mod(p, 4.0));
  int k = i.x + i.y * 4;
  float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  return (m[k] + 0.5) / 16.0;
}`;

/** Dithered discard inside the camera→player capsule (needs vWorld, uCutA/B/R, bayer4). */
export const CUTAWAY_GLSL = /* glsl */ `
  {
    vec3 ab = uCutB - uCutA;
    float t = clamp(dot(vWorld - uCutA, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
    float d = length(vWorld - (uCutA + ab * t));
    float r = uCutR * mix(1.35, 1.0, t);
    float cut = (1.0 - smoothstep(r * 0.55, r, d)) * (1.0 - smoothstep(0.86, 0.93, t));
    if (cut > bayer4(gl_FragCoord.xy)) discard;
  }`;

export interface TowerUniforms {
  [key: string]: THREE.IUniform;
  uTime: THREE.IUniform<number>;
  uLit: THREE.IUniform<number>;
  uWet: THREE.IUniform<number>;
  uMoonDir: THREE.IUniform<THREE.Vector3>;
  uBase: THREE.IUniform<THREE.Color>;
  uSky: THREE.IUniform<THREE.Color>;
  uLightPos: THREE.IUniform<THREE.Vector3[]>;
  uLightColor: THREE.IUniform<THREE.Color[]>;
  uLightRange: THREE.IUniform<number[]>;
}

/**
 * See-through window: geometry between the camera (A) and the player (B) is
 * dithered away inside a capsule of radius R. Shared by every material that
 * can hide the courier from the telephoto camera.
 */
export const CUTAWAY = {
  uCutA: { value: new THREE.Vector3(0, -1000, 0) },
  uCutB: { value: new THREE.Vector3(0, -1000, 0) },
  uCutR: { value: 0 },
};

/**
 * Gives a built-in material the same see-through window as the facades. For
 * anything in the street tall enough to stand between the lens and the
 * courier: signs, neon strips, lamp posts, cables.
 */
export function dissolve(material: THREE.Material): void {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, CUTAWAY);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
      .replace(
        '#include <project_vertex>',
        /* glsl */ `#include <project_vertex>
        {
          vec4 at = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            at = instanceMatrix * at;
          #endif
          vWorld = (modelMatrix * at).xyz;
        }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec3 vWorld;
        uniform vec3 uCutA;
        uniform vec3 uCutB;
        uniform float uCutR;
        ${BAYER}`,
      )
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${CUTAWAY_GLSL}`);
  };
  material.customProgramCacheKey = () => 'dissolve';
}

export const POOL_LIGHTS = 3;

/** Uniforms read by CITY_LIGHT_GLSL (shared by towers, their 3D details, cars and the ground). */
export const CITY_LIGHT_UNIFORMS = /* glsl */ `
  uniform vec3 uMoonDir;
  uniform vec3 uSky;
  uniform float uBands;
  uniform vec3 uLightPos[${POOL_LIGHTS}];
  uniform vec3 uLightColor[${POOL_LIGHTS}];
  uniform float uLightRange[${POOL_LIGHTS}];`;

/**
 * Night lighting of the city's surfaces: ambient, moon, sky bounce, the warm
 * glow of the street below and the pooled neon lights. With `bands` > 0 the
 * smooth falloffs snap to a few flat, dither-edged bands, the way pixel art
 * shades (`cell` is the texel used for the dither). Needs bayer4().
 */
export const CITY_LIGHT_GLSL = /* glsl */ `
  vec3 cityLight(vec3 n, vec3 wp, vec3 tint, vec2 cell, float bands) {
    vec3 light = vec3(0.34, 0.3, 0.52) * 0.75 + uSky * 0.6 * clamp(wp.y / 50.0, 0.0, 1.0);
    light += vec3(0.6, 0.65, 1.0) * max(dot(n, uMoonDir), 0.0) * 0.55;
    float dq = bayer4(cell);
    float glowH = 1.0 - smoothstep(0.0, 7.0, wp.y);
    glowH = mix(glowH, floor(glowH * 4.0 + dq) / 4.0, bands);
    light += mix(vec3(1.0, 0.55, 0.62), tint, 0.5) * 0.6 * glowH * step(abs(n.y), 0.5);
    for (int i = 0; i < ${POOL_LIGHTS}; i++) {
      vec3 L = uLightPos[i] - wp;
      float d = length(L);
      float att = pow(clamp(1.0 - d / uLightRange[i], 0.0, 1.0), 2.0);
      float pool = att * max(dot(n, L / max(d, 1e-3)), 0.0);
      pool = mix(pool, floor(pool * 5.0 + dq) / 5.0, bands);
      light += uLightColor[i] * pool;
    }
    return light;
  }`;

/**
 * Shared look switches. `uBands` (0..1) quantises facade lighting (street
 * glow, neon light pools) into a few flat, dither-edged bands, the way pixel
 * art shades; 0 keeps the smooth HD-2D lighting.
 */
export const LOOK = {
  uBands: { value: 1 },
};

/**
 * Pixel-art facades. Every pattern is evaluated on a fixed world-space texel
 * grid (16 texels per metre, close to the sprites' 23 px/m) so walls read as
 * hand-placed pixels, then fade to their average once a texel is smaller than
 * a screen pixel (no shimmering in the distance). No textures, one draw call.
 *
 * The window grid and every choice the 3D facade details depend on (wall
 * style, shops, AC units) come from facade.ts, so painted windows and
 * modelled sills, awnings and balconies line up exactly.
 */
export function createTowerMaterial(): THREE.ShaderMaterial & { uniforms: TowerUniforms } {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uTime: { value: 0 },
      uLit: { value: 0.45 },
      uWet: { value: 0 },
      uMoonDir: { value: new THREE.Vector3(-0.45, 0.62, -0.5).normalize() },
      uBase: { value: new THREE.Color(0x3b3763) },
      uSky: { value: new THREE.Color(0x3a1d4f) },
      uLightPos: { value: Array.from({ length: POOL_LIGHTS }, () => new THREE.Vector3(0, -1000, 0)) },
      uLightColor: { value: Array.from({ length: POOL_LIGHTS }, () => new THREE.Color(0)) },
      uLightRange: { value: Array.from({ length: POOL_LIGHTS }, () => 1) },
    },
  ]) as TowerUniforms;
  Object.assign(uniforms, CUTAWAY, LOOK);

  return new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute float aRoad;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec3 vTint;
      varying vec3 vLocal;
      varying vec3 vSize;
      // Flat: the integer facade hash needs the exact per-tower values.
      flat varying float vSeed;
      flat varying float vRoad;
      #include <common>
      #include <fog_pars_vertex>
      void main() {
        mat4 m = modelMatrix * instanceMatrix;
        vec4 wp = m * vec4(position, 1.0);
        vWorld = wp.xyz;
        vNormalW = normalize(mat3(m) * normal);
        vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vLocal = position * vSize;
        vSeed = aSeed;
        vRoad = aRoad;
        #ifdef USE_INSTANCING_COLOR
          vTint = instanceColor;
        #else
          vTint = vec3(1.0);
        #endif
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uLit;
      uniform float uWet;
      uniform vec3 uBase;
      uniform vec3 uCutA;
      uniform vec3 uCutB;
      uniform float uCutR;
      ${CITY_LIGHT_UNIFORMS}
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec3 vTint;
      varying vec3 vLocal;
      varying vec3 vSize;
      flat varying float vSeed;
      flat varying float vRoad;
      #include <common>
      #include <fog_pars_fragment>
      ${HASH}
      ${BAYER}
      ${FACADE_HASH_GLSL}
      ${CITY_LIGHT_GLSL}

      const float TX = ${FACADE.texels.toFixed(1)};
      const float PX = 1.0 / TX;
      const float FLOOR_H = ${FACADE.floorH.toFixed(2)};
      const float GROUND_H = ${FACADE.groundH.toFixed(2)};

      float h11(float x) { return fract(sin(x * 127.1) * 43758.5453); }
      /** 1 on the first texel of every period (coordinates are texel centres). */
      float seam(float c, float period) { return step(mod(c, period), PX * 0.99); }

      void main() {
        ${CUTAWAY_GLSL}
        vec3 n = normalize(vNormalW);
        vec3 tint = vTint;
        float seed = vSeed;
        vec3 albedo;
        vec3 emit = vec3(0.0);
        // Texel cell (for dithering the light bands) and how much banding to apply.
        vec2 cell = vec2(0.0);
        float bands = uBands;

        if (abs(n.y) < 0.5) {
          // ── Facade coordinates: u across the face, y up (world), both in metres.
          bool alongZ = abs(n.x) > 0.5;
          float W = alongZ ? vSize.z : vSize.x;
          float uRaw = (alongZ ? (n.x > 0.0 ? -vLocal.z : vLocal.z) : (n.z > 0.0 ? vLocal.x : -vLocal.x)) + W * 0.5;
          // Face 0..3 = +x, −x, +z, −z; which faces front a street; whether the
          // tower's details (AC units, sills...) are modelled in 3D instead of painted.
          float faceIdx = n.x > 0.5 ? 0.0 : n.x < -0.5 ? 1.0 : n.z > 0.5 ? 2.0 : 3.0;
          uint roadBits = uint(vRoad + 0.5);
          bool street = (roadBits & (1u << uint(faceIdx))) != 0u;
          bool modelled = street && (roadBits & ${DETAILED_BIT}u) != 0u;
          float u = (floor(uRaw * TX) + 0.5) * PX;
          float y = (floor(vWorld.y * TX) + 0.5) * PX;
          float top = vWorld.y - vLocal.y + vSize.y;
          // Detail fades to its average once a texel gets smaller than a screen pixel.
          float lod = clamp(max(fwidth(uRaw), fwidth(vWorld.y)) * TX * 0.9 - 0.35, 0.0, 1.0);
          float detail = 1.0 - lod;
          cell = vec2(floor(uRaw * TX), floor(vWorld.y * TX));
          bands *= detail;

          // ── Wall material, chosen per tower.
          float style = floor(facadeHash(seed, 0.0, 0.0, 0.0, ${SALT.style}.0) * 4.0);
          vec3 wall = mix(uBase, tint * 0.35, 0.16) * (0.75 + 0.5 * facadeHash(seed, 0.0, 0.0, 0.0, ${SALT.shade}.0));
          float grain = h21(floor(vec2(uRaw, vWorld.y) * TX) + seed * 31.0) - 0.5;
          float pattern;
          if (style < 0.5) pattern = max(seam(u, 1.6), seam(y, FLOOR_H)) ;                       // panels
          else if (style < 1.5) {                                                                  // brick
            float row = floor(y * TX / 3.0);
            pattern = max(seam(y, 3.0 * PX), seam(u + mod(row, 2.0) * 0.25, 0.5));
          } else if (style < 2.5) pattern = seam(u, 4.0 * PX) * 0.7;                               // ribbed metal
          else pattern = max(seam(u, 0.5), seam(y, 0.5)) * 0.8;                                    // tiles
          wall *= 1.0 + (grain * 0.12 - pattern * 0.3) * detail;

          // Corner pillars with a lit outer edge and a shadowed inner edge.
          float edge = min(u, W - u);
          float pillar = step(edge, 0.5);
          wall *= 1.0 + pillar * 0.22;
          wall *= 1.0 + (step(edge, PX) * 0.35 - step(abs(edge - 0.5 - PX * 0.5), PX * 0.5) * 0.35) * detail;

          // ── Floors and window bays (upper floors).
          float inner = max(W - ${(FACADE.pillar * 2).toFixed(2)}, 0.5);
          float bays = max(1.0, floor(inner / ${FACADE.minBay.toFixed(2)}));
          float bayW = inner / bays;
          float bu = u - ${FACADE.pillar.toFixed(2)};
          float bay = floor(bu / bayW);
          float bx = bu - bay * bayW;
          float floorIdx = floor((y - GROUND_H) / FLOOR_H);
          float fy = y - GROUND_H - floorIdx * FLOOR_H;
          bool upper = y > GROUND_H && y < top - ${FACADE.roofBand.toFixed(2)};
          bool inBay = bu > 0.0 && bu < inner;
          float wl = ${FACADE.winSide.toFixed(2)}, wr = bayW - ${FACADE.winSide.toFixed(2)}, wb = ${FACADE.winBottom.toFixed(2)}, wt = FLOOR_H - ${FACADE.winTop.toFixed(2)};
          bool inWinX = inBay && bx > wl && bx < wr;
          bool inWin = upper && inWinX && fy > wb && fy < wt;
          bool frame = inWin && (bx < wl + PX * 1.5 || bx > wr - PX * 1.5 || fy < wb + PX * 1.5 || fy > wt - PX * 1.5);
          bool sill = upper && inBay && bx > wl - PX && bx < wr + PX && fy > wb - PX * 2.0 && fy <= wb;
          bool slab = y > GROUND_H && fy < PX * 3.0 && y < top - 0.7;

          if (slab) wall = mix(wall, wall * (fy < PX ? 0.6 : 1.3), detail);
          if (sill) wall = mix(wall, fy > wb - PX ? wall * 1.6 + 0.02 : wall * 0.55, detail);

          // Window interiors: lit rooms with curtains, blinds, furniture or a TV; dark glass otherwise.
          vec2 wcell = vec2(bay, floorIdx) + n.xz * 17.0;
          float r = h21(wcell + seed * 97.3);
          float lit = step(1.0 - uLit, r);
          float kind = h21(wcell * 3.1 + seed);
          vec2 g = vec2((bx - wl) / (wr - wl), (fy - wb) / (wt - wb));
          vec3 roomTint = mix(vec3(1.0, 0.66, 0.36), tint, step(0.6, h21(wcell * 1.7 + seed)));
          vec3 glass = uBase * 0.35 + uSky * (0.18 + 0.3 * g.y);
          float diag = mod(floor((bx + fy) * TX), 11.0);
          glass += uSky * 0.4 * (step(diag, 0.5) + step(abs(diag - 2.0), 0.5) * 0.5) * detail;
          vec3 room = roomTint * (0.5 + 0.45 * r) * (0.7 + 0.45 * g.y);
          if (kind < 0.3) {
            float side = step(g.x, 0.27) + step(0.73, g.x);
            float fold = step(0.5, fract(bx * TX * 0.5));
            room = mix(room, room * vec3(0.6, 0.36, 0.55) * (0.7 + 0.3 * fold), side);
          } else if (kind < 0.55) {
            room *= 0.5 + 0.5 * step(0.5, fract(fy * TX * 0.5));
          } else if (kind < 0.8) {
            room *= 1.0 - 0.75 * step(g.y, 0.24) * step(0.12, g.x) * step(g.x, 0.68);
          } else {
            float f = 0.65 + 0.35 * sin(uTime * 6.0 + r * 40.0) * sin(uTime * 2.1 + r * 9.0);
            room = mix(room * 0.25, vec3(0.3, 0.55, 1.3) * f, 0.75);
          }
          float flick = step(0.997, h21(wcell + floor(uTime * 3.0 + seed * 10.0)));
          vec3 windowEmit = room * lit * (1.0 - flick);
          vec3 frameCol = mix(uBase * 1.7, vec3(0.2, 0.19, 0.28), 0.5);
          // The wall's depth shades the top and left edge of the glass (a recess, not a sticker).
          float recess = min(1.0, step(wt - PX * 3.5, fy) + step(bx, wl + PX * 3.5) * 0.7) * detail;

          // AC units hanging under some windows (modelled in 3D on detailed street faces).
          bool ac = !modelled && upper && inBay && facadeHash(seed, faceIdx, bay, floorIdx, ${SALT.ac}.0) >= ${(1 - FACADE.acChance).toFixed(3)}
            && bx > wr - 0.95 && bx < wr - 0.1 && fy > wb - 0.62 && fy < wb - PX * 2.0;

          albedo = wall;
          if (inWin) {
            albedo = frame ? frameCol : glass * (1.0 - 0.45 * recess);
            if (!frame) emit = windowEmit * (1.0 - 0.55 * recess);
          }
          if (ac) {
            albedo = vec3(0.16, 0.16, 0.22) * (seam(y, 2.0 * PX) > 0.5 ? 0.6 : 1.0);
            emit = vec3(0.0);
          }

          // ── Street level: shopfronts and shutters on street faces, plain wall + door elsewhere.
          if (y < GROUND_H) {
            bool isShop = facadeHash(seed, faceIdx, bay, -1.0, ${SALT.shop}.0) < ${FACADE.shopChance.toFixed(3)};
            bool inFront = inBay && bx > 0.15 && bx < bayW - 0.15 && y > ${FACADE.shopBottom.toFixed(2)} && y < ${FACADE.shopTop.toFixed(2)};
            bool band = inBay && y > ${FACADE.signBottom.toFixed(2)} && y < ${FACADE.signTop.toFixed(2)};
            if (street) {
              if (inFront) {
                if (isShop) {
                  // Lit shop window: warm interior, shelves of goods, a counter silhouette.
                  vec3 shopLight = mix(vec3(1.0, 0.78, 0.52), tint, 0.45) * 0.55;
                  float shelf = seam(y, 0.5) * step(1.0, y) * step(y, 2.6);
                  float goods = step(0.55, h21(floor(vec2(u, y) * TX / 2.0) + seed)) * step(1.0, y) * step(y, 2.6);
                  vec3 c = shopLight * (0.75 + 0.35 * (y / 3.0));
                  c = mix(c, c * mix(vec3(0.6), tint * 1.4, 0.5), goods * 0.6);
                  c *= 1.0 - shelf * 0.6 - step(y, 0.9) * 0.55;
                  bool mullion = bx < 0.15 + PX * 2.0 || bx > bayW - 0.15 - PX * 2.0 || y < 0.2 + PX * 2.0 || abs(bx - bayW * 0.5) < PX;
                  albedo = mullion ? frameCol : glass * 0.5;
                  emit = mullion ? vec3(0.0) : c * detail + shopLight * 0.5 * lod;
                } else {
                  // Rolling shutter: ribs every two texels, darker toward the bottom.
                  float rib = step(0.5, fract(y * TX * 0.5));
                  albedo = mix(vec3(0.2, 0.2, 0.27), vec3(0.3, 0.29, 0.36), rib * detail) * (0.75 + 0.25 * y / 3.0);
                }
              } else if (band) {
                // Neon sign band with blocky "lettering".
                float letters = step(0.45, h21(floor(vec2(u * TX / 2.0, y * TX / 2.0)) + seed + bay)) * step(3.35, y) * step(y, 3.75);
                albedo = vec3(0.06, 0.05, 0.1);
                emit = isShop ? tint * (0.35 + 1.6 * letters * detail + 0.5 * lod) : vec3(0.0);
              }
            } else {
              // Side/back walls: utility door and a drain pipe.
              bool door = inBay && bay == floor(bays * 0.5) && abs(bx - bayW * 0.5) < 0.55 && y < 2.3;
              bool pipe = abs(u - 0.75) < PX * 1.5;
              if (door) albedo = vec3(0.13, 0.12, 0.18) * (abs(bx - bayW * 0.5) > 0.55 - PX ? 1.6 : 1.0);
              if (pipe) albedo = vec3(0.24, 0.23, 0.3) * (abs(u - 0.75) < PX * 0.5 ? 1.3 : 0.8);
            }
          }

          // ── Cornice at the top of the tower (the modelled cornice juts out in front of it).
          float fromTop = top - y;
          if (fromTop < 0.6) albedo = (uBase * 1.5 + tint * 0.04) * (fromTop < PX ? 1.4 : fromTop > 0.6 - PX * 2.0 ? 0.6 : 1.0);

          // Far LOD: windows blend to their average coverage and colour.
          vec3 avgEmit = mix(vec3(1.0, 0.68, 0.42), tint, 0.4) * 0.65 * uLit;
          float coverage = upper ? 0.4 : 0.0;
          albedo = mix(albedo, mix(wall, glass, coverage), lod * step(GROUND_H, y));
          emit = mix(emit, avgEmit * coverage, lod * step(GROUND_H, y) * step(y, top - 0.7));

          // Contact shadow at the base, grime streaks in the rain.
          albedo *= 0.55 + 0.45 * smoothstep(0.0, 1.0, vWorld.y);
          float streak = step(0.75, h11(floor(u * TX / 3.0) + seed * 7.0)) * uWet;
          albedo *= 1.0 - streak * 0.25 * detail;
        } else {
          // ── Roofs: gravel, roof tint, and the shadow of the parapet wall around the edge.
          vec2 rq = floor(vLocal.xz * TX);
          cell = rq;
          float gravel = h21(rq + seed * 5.0);
          float rim = min(vSize.x * 0.5 - abs(vLocal.x), vSize.z * 0.5 - abs(vLocal.z));
          albedo = uBase * (0.55 + 0.25 * gravel);
          albedo *= 1.0 - 0.38 * step(rim, 0.5) - 0.2 * step(abs(rim - 0.5), PX);
          albedo += tint * 0.02;
        }

        // ── Lighting: ambient + moon + sky bounce + the pooled neon lights + street glow.
        vec3 light = cityLight(n, vWorld, tint, cell, bands);
        vec3 col = albedo * light + emit;
        col += uSky * uWet * 0.12 * (1.0 - smoothstep(0.0, 5.0, vWorld.y));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  }) as THREE.ShaderMaterial & { uniforms: TowerUniforms };
}

/**
 * Material for the modelled facade and rooftop details (sills, AC units,
 * balconies, awnings, fire escapes, ledges, rooftop gear). Lit exactly like
 * the tower walls (same lights, bands and fog) and dissolved by the same
 * cutaway, so the details read as part of the building.
 *
 * Geometry attributes: `color` (albedo), `aTint` (0..1 how much the
 * instance colour tints it), `aGlow` (emissive strength), and `aStretch` /
 * `aAnchor`, which let one mesh fit faces of any width: a stretched vertex
 * scales with the instance's x scale; an anchored one keeps its size and
 * sticks to the left end (−1), centre (0) or right end (+1). `aRim` moves a
 * vertex that many metres in from the instance's outer edges.
 *
 * `onFacade`: the details hang on a tower wall. Walls brighten with the
 * average glow of their windows once those shrink below a pixel (the tower's
 * far LOD); details on them follow, so they never read as dark holes.
 */
export function createDetailMaterial(tower: TowerUniforms, onFacade: boolean): THREE.ShaderMaterial {
  const uniforms: Record<string, THREE.IUniform> = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    uLit: tower.uLit,
    uSpill: { value: onFacade ? 1 : 0 },
    uMoonDir: tower.uMoonDir,
    uSky: tower.uSky,
    uLightPos: tower.uLightPos,
    uLightColor: tower.uLightColor,
    uLightRange: tower.uLightRange,
  };
  Object.assign(uniforms, CUTAWAY, LOOK);
  return new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    vertexColors: true,
    vertexShader: /* glsl */ `
      attribute float aTint;
      attribute float aGlow;
      attribute float aStretch;
      attribute float aAnchor;
      attribute float aRim;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec3 vAlbedo;
      varying float vGlow;
      #include <common>
      #include <fog_pars_vertex>
      void main() {
        vec3 inst = vec3(1.0);
        #ifdef USE_INSTANCING_COLOR
          inst = instanceColor;
        #endif
        vAlbedo = color * mix(vec3(1.0), inst, aTint);
        vGlow = aGlow;
        vec3 p = position;
        vec3 nrm = normal;
        mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
          m = modelMatrix * instanceMatrix;
          vec3 s = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          // Anchored vertices keep their size along x (undo the instance's x scale).
          float ex = s.x;
          if (aStretch < 0.5) {
            p.x = aAnchor * 0.5 + (p.x - aAnchor * 0.5) / s.x;
            ex = 1.0;
          }
          p.xz -= sign(p.xz) * aRim / s.xz;
          // Instances are a Y rotation R times a scale, so the normal matrix is
          // R·diag(1/ex, 1/sy, 1/sz) = mat3(instanceMatrix)·diag(1/(sx·ex), 1/sy², 1/sz²).
          nrm = mat3(instanceMatrix) * (normal / (s * vec3(ex, s.y, s.z)));
        #endif
        vec4 wp = m * vec4(p, 1.0);
        vWorld = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * nrm);
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uCutA;
      uniform vec3 uCutB;
      uniform float uCutR;
      uniform float uLit;
      uniform float uSpill;
      ${CITY_LIGHT_UNIFORMS}
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec3 vAlbedo;
      varying float vGlow;
      #include <common>
      #include <fog_pars_fragment>
      ${BAYER}
      ${CITY_LIGHT_GLSL}
      void main() {
        ${CUTAWAY_GLSL}
        vec3 n = normalize(vNormalW);
        vec3 an = abs(n);
        vec2 cell = floor((an.x > 0.5 ? vWorld.zy : an.z > 0.5 ? vWorld.xy : vWorld.xz) * ${FACADE.texels.toFixed(1)});
        vec3 light = cityLight(n, vWorld, vec3(1.0, 0.6, 0.8), cell, uBands);
        // Contact shade where details meet the ground, like the walls get.
        light *= 0.55 + 0.45 * smoothstep(0.0, 1.0, vWorld.y);
        // The wall's far-LOD window glow (see the tower shader), above the shopfronts.
        vec3 fw = fwidth(vWorld);
        float lod = clamp(max(max(fw.x, fw.y), fw.z) * ${FACADE.texels.toFixed(1)} * 0.9 - 0.35, 0.0, 1.0);
        vec3 spill = vec3(0.55, 0.43, 0.36) * 0.4 * uLit * lod * uSpill * step(${FACADE.groundH.toFixed(2)}, vWorld.y);
        gl_FragColor = vec4(vAlbedo * (light + vGlow) + spill, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/** What the live texels of a picture do (see picture.ts). */
export const LIVE_KIND = { still: 0, bars: 1, code: 2, games: 3, steam: 4 } as const;

export function pictureTexture(p: Picture): THREE.DataTexture {
  const t = new THREE.DataTexture(p.data, p.width, p.height, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/**
 * Material for hand-painted pictures on 3D shapes: venue fronts and cars.
 * Lit like the towers (same lights, bands, fog and cutaway), plus each
 * texel's own look: paint, plain, glow, or live (see picture.ts).
 *
 * `ticker`: TICKER texels scroll the message stored from `row` up (`y` is the panel's bottom row).
 * `car`: instances drive. Needs `aAxle` per vertex (z and radius of its wheel,
 * or zeros) and `aDrive` per car (metres driven, brakes 0..1); wheels turn,
 * LIVE texels are brake lights, and the paint is wet.
 * `glass`: looks mean opacity instead of glow (GLOW_MAX would be solid), and both sides show.
 */
export function createPaintedMaterial(
  tower: TowerUniforms,
  picture: Picture,
  { live = LIVE_KIND.still, tint = new THREE.Color(1, 0.6, 0.8), ticker, car = false, glass = false }: { live?: number; tint?: THREE.Color; ticker?: { row: number; y: number }; car?: boolean; glass?: boolean } = {},
): THREE.ShaderMaterial {
  const uniforms: Record<string, THREE.IUniform> = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    uMap: { value: pictureTexture(picture) },
    uTexels: { value: new THREE.Vector2(picture.width, picture.height) },
    uLive: { value: live },
    uTint: { value: tint },
    uTicker: { value: new THREE.Vector2(ticker?.row ?? 0, ticker?.y ?? 0) },
    uTime: tower.uTime,
    uWet: tower.uWet,
    uMoonDir: tower.uMoonDir,
    uSky: tower.uSky,
    uLightPos: tower.uLightPos,
    uLightColor: tower.uLightColor,
    uLightRange: tower.uLightRange,
  };
  Object.assign(uniforms, CUTAWAY, LOOK);
  return new THREE.ShaderMaterial({
    uniforms,
    defines: car ? { CAR: '' } : glass ? { GLASS: '' } : {},
    transparent: glass,
    depthWrite: !glass,
    side: glass ? THREE.DoubleSide : THREE.FrontSide,
    fog: true,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec3 vPaint;
      varying vec2 vAt;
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
      uniform float uWet;
      uniform vec3 uCutA;
      uniform vec3 uCutB;
      uniform float uCutR;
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
      ${CITY_LIGHT_GLSL}

      /** How strongly a live texel glows right now. */
      float live(vec2 c) {
        #ifdef CAR
          return mix(0.8, 6.5, vBrake);
        #endif
        if (uLive == ${LIVE_KIND.bars}) {
          // LED bars, jumping to the club's beat (124 bpm).
          float bar = floor(c.x / 5.0);
          float beat = uTime * 124.0 / 60.0;
          float kick = exp(-3.5 * fract(beat));
          float tune = h21(vec2(bar, floor(beat * 2.0)));
          float level = 9.0 + 34.0 * clamp(0.12 + 0.5 * tune * (0.45 + 0.55 * kick) + 0.4 * kick * h21(vec2(bar, 7.0)), 0.0, 1.0);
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
        return 0.5;
      }

      void main() {
        ${CUTAWAY_GLSL}
        vec3 n = normalize(vNormalW);
        vec2 at = vAt * uTexels;
        vec2 cell = floor(at);
        // Texels smaller than a screen pixel: moving patterns fade to their average.
        float far = clamp(max(fwidth(at.x), fwidth(at.y)) * 0.9 - 0.35, 0.0, 1.0);
        vec4 t = texture2D(uMap, vAt);
        float look = (t.a * 255.0 - 128.0) / 125.0;
        float glow = max(look, 0.0) * ${GLOW_MAX.toFixed(1)};
        // Lit interiors sit behind glass: the street's light hardly reaches them.
        float exposed = max(1.0 - glow * 2.0, 0.0);
        int code = int(texelFetch(uMap, ivec2(cell), 0).a * 255.0 + 0.5);
        if (code >= 254) exposed = 0.08; // LEDs and screens are black when off
        if (code == 255) {
          glow = live(cell);
          #ifndef CAR
            glow = mix(glow, 0.45, far);
          #endif
        } else if (code == 254) {
          ivec2 from = ivec2(int(mod(cell.x + floor(uTime * 16.0), uTexels.x)), int(uTicker.x + cell.y - uTicker.y));
          glow = mix(texelFetch(uMap, from, 0).a > 0.6 ? 1.6 : 0.04, 0.5, far);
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
        col += uSky * uWet * 0.12 * (1.0 - smoothstep(0.0, 5.0, vWorld.y));
        gl_FragColor = vec4(col, opacity);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/** Sky dome: gradient, stars, a hazy moon and a slow cloud deck lit by the city below. */
export function createSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x05061a) },
      uHorizon: { value: new THREE.Color(0x4a1d5a) },
      uTime: { value: 0 },
      uStars: { value: 1 },
      uCloud: { value: 0.5 },
      uMoonDir: { value: new THREE.Vector3(-0.45, 0.42, -0.78).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform float uTime;
      uniform float uStars;
      uniform float uCloud;
      uniform vec3 uMoonDir;
      varying vec3 vDir;
      ${HASH}
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) { v += a * vnoise(p); p *= 2.03; a *= 0.5; }
        return v;
      }
      void main() {
        vec3 d = normalize(vDir);
        float y = clamp(d.y, -0.2, 1.0);
        vec3 col = mix(uHorizon, uTop, pow(smoothstep(-0.05, 0.6, y), 0.7));

        // Stars.
        vec2 sp = floor(vec2(atan(d.z, d.x) * 160.0, y * 260.0));
        float s = step(0.9965, h21(sp)) * smoothstep(0.1, 0.5, y) * uStars;
        s *= 0.6 + 0.4 * sin(uTime * 2.0 + h21(sp + 3.0) * 40.0);
        col += vec3(s * 0.9);

        // Moon with a soft halo.
        float m = dot(d, normalize(uMoonDir));
        float disc = smoothstep(0.9993, 0.9996, m);
        float crater = 0.85 + 0.15 * vnoise(d.xy * 400.0);
        col += vec3(0.85, 0.9, 1.0) * disc * crater * 1.6 * (1.0 - uCloud * 0.5);
        col += vec3(0.35, 0.4, 0.7) * pow(max(m, 0.0), 220.0) * 0.6;

        // Cloud deck projected on a plane, underlit by the city's glow.
        if (d.y > 0.0) {
          vec2 cp = d.xz / (d.y + 0.12) * 1.6 + vec2(uTime * 0.012, uTime * 0.004);
          float c = smoothstep(0.45 - uCloud * 0.25, 0.85, fbm(cp));
          float fadeH = smoothstep(0.0, 0.12, d.y) * (1.0 - smoothstep(0.35, 0.9, d.y));
          vec3 lit = mix(uHorizon * 1.6, uTop * 2.0 + 0.03, smoothstep(0.0, 0.5, d.y));
          col = mix(col, lit, c * fadeH * (0.55 + uCloud * 0.4));
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Rising steam as ragged pixel puffs (soft ones in HD-2D); all animation on the GPU. `rise` is how high they get, in metres, and `size` scales the puffs. */
export function createSteamMaterial(rise = 4.5, size = 1): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uScale: { value: 300 }, uRise: { value: new THREE.Vector2(rise, size) }, uColor: { value: new THREE.Color(0.7, 0.62, 0.85) }, ...LOOK },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      uniform float uTime;
      uniform float uScale;
      uniform vec2 uRise;
      varying float vLife;
      varying float vNear;
      flat varying vec2 vPuff;
      void main() {
        float life = fract(uTime * 0.22 + aPhase);
        vLife = life;
        vec3 p = position;
        p.y += life * uRise.x;
        p.x += (sin(aPhase * 40.0 + uTime) * 0.4 + 0.8) * life * uRise.y;
        p.z += cos(aPhase * 31.0 + uTime * 0.7) * 0.4 * life * uRise.y;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        // Capped size and a near fade so a puff never fills the screen.
        gl_PointSize = min(uScale * uRise.y * (0.6 + life * 1.6) / -mv.z, 72.0);
        vNear = smoothstep(1.5, 6.0, -mv.z);
        // Size on screen, and which puff this is.
        vPuff = vec2(gl_PointSize, aPhase * 91.7);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uBands;
      varying float vLife;
      varying float vNear;
      flat varying vec2 vPuff;
      ${HASH}
      void main() {
        float strength = sin(vLife * 3.14159) * vNear;
        float soft = max(1.0 - length(gl_PointCoord - 0.5) * 2.0, 0.0) * strength * 0.22;
        // Pixel art: blocks of about three pixels, a ragged edge that eats inward as the puff fades, two flat tones.
        float n = clamp(floor(vPuff.x / 3.0), 3.0, 20.0);
        vec2 block = floor(gl_PointCoord * n);
        float r = length((block + 0.5) / n - 0.5) * 2.0 + (h21(block + vPuff.y) - 0.5) * 0.42;
        float tones = (step(r, 0.95 * strength) + step(r, 0.5 * strength)) * 0.075;
        float a = mix(soft, tones, uBands);
        if (a <= 0.0) discard;
        gl_FragColor = vec4(uColor, a);
      }`,
  });
}

/** Animated plasma for arcade screens, monitors and holograms. */
export function createScreenMaterial(tint: THREE.Color, intensity = 1.6): THREE.ShaderMaterial & { uniforms: { uTime: THREE.IUniform<number> } } {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uTint: { value: tint }, uIntensity: { value: intensity } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        #ifdef USE_INSTANCING
          wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        #endif
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uTint;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vec2 p = floor(vUv * vec2(24.0, 18.0)) / vec2(24.0, 18.0);
        float k = vWorld.x * 0.7 + vWorld.z * 0.3;
        float v = sin(p.x * 9.0 + uTime * 1.7 + k) + sin(p.y * 12.0 - uTime * 2.3 + k * 1.3) + sin((p.x + p.y) * 7.0 + uTime);
        vec3 c = 0.5 + 0.5 * cos(v + vec3(0.0, 2.1, 4.2) + k);
        c = mix(c, uTint, 0.55);
        float scan = 0.8 + 0.2 * step(0.5, fract(vUv.y * 40.0));
        gl_FragColor = vec4(c * scan * uIntensity, 1.0);
        #include <colorspace_fragment>
      }`,
  }) as THREE.ShaderMaterial & { uniforms: { uTime: THREE.IUniform<number> } };
}
