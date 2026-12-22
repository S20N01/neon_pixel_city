/**
 * The walls of the city, painted by one shader in world space: pixel-art
 * bricks and windows for hundreds of towers with one draw call and no
 * textures. What hangs on them is modelled (see world/FacadeDetail.ts,
 * world/signs.ts and shopMaterial.ts).
 */
import * as THREE from 'three';
import { DETAILED_BIT, FACADE, FACADE_HASH_GLSL, SALT } from '../world/facade';
import { CITY_LIGHT_GLSL, CITY_LIGHT_UNIFORMS, surfaceUniforms, type CityUniforms } from './cityLight';
import { cutaway, CUTAWAY_UNIFORMS } from './cutaway';
import { BAYER, HASH } from './glsl';
import { WINDOW_GLSL } from './windowGlsl';

/**
 * Pixel-art facades. Every pattern is evaluated on a fixed world-space texel
 * grid (16 texels per metre, close to the sprites' 23 px/m) so walls read as
 * hand-placed pixels, then fade to their average once a texel is smaller than
 * a screen pixel (no shimmering in the distance). One draw call.
 *
 * The window grid and every choice the 3D facade details depend on (wall
 * style, AC units) come from facade.ts, so painted windows and modelled
 * sills and balconies line up exactly.
 */
export function createTowerMaterial(city: CityUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: surfaceUniforms(city),
    fog: true,
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute float aRoad;
      attribute vec3 aWall;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec3 vTint;
      varying vec3 vWall;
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
        vWall = aWall;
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
      ${CUTAWAY_UNIFORMS}
      ${CITY_LIGHT_UNIFORMS}
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec3 vTint;
      varying vec3 vWall;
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
      ${WINDOW_GLSL}

      const float TX = ${FACADE.texels.toFixed(1)};
      const float PX = 1.0 / TX;
      const float FLOOR_H = ${FACADE.floorH.toFixed(2)};
      const float GROUND_H = ${FACADE.groundH.toFixed(2)};

      float h11(float x) { return fract(sin(x * 127.1) * 43758.5453); }
      /** 1 on the first texel of every period (coordinates are texel centres). */
      float seam(float c, float period) { return step(mod(c, period), PX * 0.99); }

      void main() {
        ${cutaway('wall')}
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
          // Size of a screen pixel on this wall, in metres. Single texels fade out before they get
          // smaller than that; windows are big and stay sharp almost to the horizon.
          float px = max(fwidth(uRaw), fwidth(vWorld.y));
          float detail = 1.0 - smoothstep(0.55, 1.3, px * TX);
          bool snap = px * TX < 1.0;
          float u = snap ? (floor(uRaw * TX) + 0.5) * PX : uRaw;
          float y = snap ? (floor(vWorld.y * TX) + 0.5) * PX : vWorld.y;
          float top = vWorld.y - vLocal.y + vSize.y;
          cell = vec2(floor(uRaw * TX), floor(vWorld.y * TX));
          bands *= detail;

          // ── Wall material, chosen per tower.
          float style = floor(facadeHash(seed, 0.0, 0.0, 0.0, ${SALT.style}.0) * 4.0);
          vec3 wall = vWall;
          float grain = h21(cell + seed * 31.0) - 0.5;
          float pattern;
          if (style < 0.5) {                                                                       // panels
            pattern = max(seam(u, 1.6), seam(y, FLOOR_H));
            wall *= 0.93 + 0.14 * h21(floor(vec2(u / 1.6, y / FLOOR_H)) + seed * 7.0);
          } else if (style < 1.5) {                                                                // brick
            float row = floor(y * TX / 3.0);
            float shift = u + mod(row, 2.0) * 0.25;
            pattern = max(seam(y, 3.0 * PX), seam(shift, 0.5));
            wall *= 1.0 + 0.34 * (h21(vec2(floor(shift * 2.0), row) + seed * 3.0) - 0.5) * detail;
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
          bool sill = upper && inBay && bx > wl - PX && bx < wr + PX && fy > wb - PX * 2.0 && fy <= wb;
          bool slab = y > GROUND_H && fy < PX * 3.0 && y < top - 0.7;
          // Metal and tile walls have a panel of another shade under each window.
          if (style > 1.5 && upper && inBay && bx > wl && bx < wr && fy < wb) wall = mix(wall * 0.72, tint * 0.05, 0.2);
          if (slab) wall = mix(wall, wall * (fy < PX ? 0.6 : 1.3), detail);
          if (sill) wall = mix(wall, fy > wb - PX ? wall * 1.6 + 0.02 : wall * 0.55, detail);
          albedo = wall;

          // ── Windows (see windowGlsl.ts).
          float glassy = upper && inBay ? span(bx, wl, wr, px) * span(fy, wb, wt, px) : 0.0;
          if (glassy > 0.0) {
            vec2 id = vec2(bay, floorIdx) + n.xz * 17.0;
            vec2 size = vec2(wr - wl, wt - wb);
            vec2 g = clamp(vec2(bx - wl, fy - wb) / size, 0.0, 1.0);
            vec2 texel = floor(vec2(bx - wl, fy - wb) * TX);
            vec2 rim = min(vec2(bx - wl, fy - wb), vec2(wr - bx, wt - fy));
            // Frames differ from house to house: three panes, a cross, two halves, a sliding door.
            float bar = min(rim.x, rim.y) - PX * 1.5;
            if (style < 0.5) bar = min(bar, abs(abs(g.x - 0.5) - 0.17) * size.x - PX * 0.5);
            else if (style < 1.5) bar = min(bar, min(abs(g.x - 0.5) * size.x, abs(g.y - 0.64) * size.y) - PX * 0.5);
            else if (style < 2.5) bar = min(bar, abs(g.x - 0.33) * size.x - PX * 0.5);
            else bar = min(bar, abs(g.x - 0.5) * size.x - PX);
            float frame = step(bar, 0.0) * detail;

            // Dark glass mirrors the sky, and a little of the neon across the street.
            float r = h21(id + seed * 97.3);
            vec3 glass = uBase * 0.3 + uSky * (0.2 + 0.45 * g.y);
            float diag = mod(floor((bx + fy) * TX) + floor(r * 9.0), 13.0);
            glass += uSky * 0.5 * (step(diag, 1.5) + step(abs(diag - 4.0), 0.5) * 0.6) * detail;
            glass += tint * 0.05 * smoothstep(12.0, 4.0, y);

            // One column of some walls is the stairwell: always lit, all the way up.
            float stairs = floor(h21(vec2(seed * 41.0, faceIdx)) * bays * 2.6);
            vec3 inside = vec3(0.0);
            if (bay == stairs) {
              inside = vec3(0.72, 1.0, 0.82) * (0.55 + 0.35 * g.y) * mix(0.85, 0.7 + 0.3 * step(0.25, abs(g.y - 0.35 - 0.5 * g.x)), detail);
            } else if (r > 1.0 - uLit) {
              vec3 eye = normalize(vWorld - cameraPosition);
              vec3 along = alongZ ? vec3(0.0, 0.0, -n.x) : vec3(n.z, 0.0, 0.0);
              vec2 slope = vec2(dot(eye, along), eye.y) / max(-dot(eye, n), 0.05);
              slope += vec2(lessThan(abs(slope), vec2(1e-3))) * 1e-3;
              inside = windowLight(id, g, texel, vec2(bx, fy), slope, vec2(bayW, FLOOR_H), size, tint, seed, detail, 1.0 - smoothstep(1.2, 2.4, px * TX));
              // Now and then a tube gives up.
              inside *= 1.0 - 0.9 * step(0.997, h21(id + floor(uTime * 3.0 + seed * 10.0)));
            }
            // The wall's depth shades the top and left edge of the glass: a recess, not a sticker.
            float recess = min(1.0, step(wt - PX * 3.5, fy) + step(bx, wl + PX * 3.5) * 0.7) * detail;
            vec3 frameCol = mix(uBase * 1.7, vWall, 0.4);
            albedo = mix(wall, mix(glass * (1.0 - 0.45 * recess), frameCol, frame), glassy);
            emit = inside * (1.0 - 0.5 * recess) * (1.0 - frame) * glassy;
          }

          // AC units hanging under some windows (modelled in 3D on detailed street faces).
          bool ac = !modelled && upper && inBay && facadeHash(seed, faceIdx, bay, floorIdx, ${SALT.ac}.0) >= ${(1 - FACADE.acChance).toFixed(3)}
            && bx > wr - 0.95 && bx < wr - 0.1 && fy > wb - 0.62 && fy < wb - PX * 2.0;
          if (ac) albedo = mix(wall, vec3(0.16, 0.16, 0.22) * (seam(y, 2.0 * PX) > 0.5 ? 0.6 : 1.0), detail);

          // ── Street level: a plinth; the shops hang in front of it (see shopMaterial.ts). Other sides get a service door.
          if (y < GROUND_H) {
            if (y < 0.7) albedo = wall * (y > 0.7 - PX ? 1.5 : 0.62);
            if (!street) {
              bool door = inBay && bay == floor(bays * 0.5) && abs(bx - bayW * 0.5) < 0.55 && y < 2.3;
              bool pipe = abs(u - 0.75) < PX * 1.5;
              if (door) albedo = vec3(0.13, 0.12, 0.18) * (abs(bx - bayW * 0.5) > 0.55 - PX ? 1.6 : 1.0);
              if (pipe) albedo = vec3(0.24, 0.23, 0.3) * (abs(u - 0.75) < PX * 0.5 ? 1.3 : 0.8);
            }
          }

          // ── Cornice at the top of the tower (the modelled cornice juts out in front of it).
          float fromTop = top - y;
          if (fromTop < 0.6) albedo = (uBase * 1.5 + tint * 0.04) * (fromTop < PX ? 1.4 : fromTop > 0.6 - PX * 2.0 ? 0.6 : 1.0);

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
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
