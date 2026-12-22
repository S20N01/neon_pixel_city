/**
 * The wet street.
 *
 *  - The ground material shows the mirror image from StreetMirror: sharp in
 *    puddles, and broken up over wet asphalt and paving, where every texel
 *    catches a different bit of light.
 *  - Light pools (lamps, headlights, underglow) lie on the ground in the same
 *    flat, dithered bands as the light on the walls.
 *
 * Like the facades, everything on the ground sits on a 16 texels per metre
 * grid, with coarser texels far away so none is ever smaller than a pixel.
 */
import * as THREE from 'three';
import { FACADE } from '../world/facade';
import { CITY_LIGHT_GLSL, CITY_LIGHT_UNIFORMS, surfaceUniforms, type CityUniforms } from './cityLight';
import { BAYER, HASH, LOOK } from './glsl';
import { PUDDLE_GLSL } from './puddles';
import type { StreetMirror } from './StreetMirror';

const TX = FACADE.texels.toFixed(1);

/** Finds the ground texel at `p` (metres): `cell`, its `centre`, and `detail`, which fades from 1 to 0 far away. */
const TEXEL_GLSL = /* glsl */ `
  float px = max(max(fwidth(p.x), fwidth(p.y)) * ${TX}, 1e-4);
  float texel = exp2(max(0.0, ceil(log2(px * 0.8)))) / ${TX};
  vec2 cell = floor(p / texel);
  vec2 centre = (cell + 0.5) * texel;
  float detail = 1.0 - clamp(px * 0.9 - 0.35, 0.0, 1.0);`;

const WORLD_VERT = /* glsl */ `
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec3 vTint;
  varying vec2 vAt;
  #include <common>
  #include <fog_pars_vertex>
  void main() {
    mat4 m = modelMatrix;
    #ifdef USE_INSTANCING
      m = modelMatrix * instanceMatrix;
    #endif
    vTint = vec3(1.0);
    #ifdef USE_INSTANCING_COLOR
      vTint = instanceColor;
    #endif
    vAt = uv * 2.0 - 1.0;
    vec4 wp = m * vec4(position, 1.0);
    vWorld = wp.xyz;
    vNormalW = normalize(mat3(m) * normal);
    vec4 mvPosition = viewMatrix * wp;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

export interface GroundOptions {
  map: THREE.Texture;
  /** Metres covered by one repeat of `map`. */
  span: number;
  tint: THREE.Color;
  /** Where the puddles are (see puddles.ts). */
  puddles: THREE.Texture;
  /** Street grid: origin, pitch, half road width, block size. */
  grid: THREE.Vector4;
  /** Pavement: kerb stones along the edge and tactile tiles at the crossings. Otherwise it is road. */
  paving?: boolean;
  /** The courier's umbrella light: position and strength, and its colour. */
  lamp: THREE.Vector4;
  lampColor: THREE.Color;
}

export function createGroundMaterial(city: CityUniforms, mirror: StreetMirror, o: GroundOptions): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...surfaceUniforms(city),
      ...mirror.uniforms,
      uMap: { value: o.map },
      uSpan: { value: o.span },
      uTint: { value: o.tint },
      uPuddles: { value: o.puddles },
      uGrid: { value: o.grid },
      uLamp: { value: o.lamp },
      uLampColor: { value: o.lampColor },
    },
    defines: o.paving ? { PAVING: '' } : {},
    fog: true,
    vertexShader: WORLD_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uSpan;
      uniform vec3 uTint;
      uniform vec4 uGrid;
      ${PUDDLE_GLSL}
      uniform vec4 uLamp;
      uniform vec3 uLampColor;
      uniform float uTime;
      uniform float uWet;
      uniform sampler2D uMirror;
      uniform mat4 uMirrorVP;
      uniform float uMirrorOn;
      ${CITY_LIGHT_UNIFORMS}
      varying vec3 vWorld;
      varying vec3 vNormalW;
      #include <common>
      #include <fog_pars_fragment>
      ${HASH}
      ${BAYER}
      ${CITY_LIGHT_GLSL}

      /** Where the mirror image shows what a point on the ground reflects. */
      vec2 mirrorAt(vec3 at) {
        vec4 c = uMirrorVP * vec4(at, 1.0);
        return c.xy / c.w * 0.5 + 0.5;
      }
      vec3 mirrored(vec2 at, float blur) { return mix(uSky * 0.7, textureLod(uMirror, at, blur).rgb, uMirrorOn); }

      /** Road paint at \`p\`, for texels of the given size: how much white, how much yellow. */
      vec2 paint(vec2 p, float texel) {
        // Offset from the nearest junction, then across and along the road this point is on.
        vec2 c = mod(p - uGrid.x + uGrid.y * 0.5, uGrid.y) - uGrid.y * 0.5;
        bool alongZ = abs(c.x) < abs(c.y);
        float across = alongZ ? c.x : -c.y;
        float along = alongZ ? c.y : c.x;
        float from = abs(along) - uGrid.z;
        float white = 0.0;
        if (from > 0.6 && from < 3.2 && abs(across) < uGrid.z - 0.7) {
          white = mix(step(mod(across + 0.28, 1.1), 0.55), 0.5, smoothstep(0.2, 0.5, texel));
        }
        // Stop lines, on the lane that drives toward the junction.
        float lane = across * sign(along);
        if (from > 3.65 && from < 3.95 && lane > 0.3 && lane < uGrid.z - 0.6) white = 1.0;
        float width = max(0.1, texel * 0.5);
        float yellow = step(5.0, from) * step(abs(across), width) * step(mod(along, 6.0), 2.6) * 0.1 / width;
        return vec2(white, yellow);
      }

      void main() {
        vec3 n = normalize(vNormalW);
        bool flat_ = n.y > 0.5;
        vec2 p = flat_ ? vWorld.xz : vec2(abs(n.x) > 0.5 ? vWorld.z : vWorld.x, vWorld.y);
        ${TEXEL_GLSL}
        vec3 albedo = texture2D(uMap, p / uSpan).rgb * uTint;
        // How much of the mirror image the surface shows: all of it in puddles, a share on rough ground.
        float puddle = 0.0;
        float shore = 0.0;
        float gloss = 1.0;

        #ifdef PAVING
          vec2 local = mod(centre - uGrid.x, uGrid.y) - uGrid.z;
          vec2 edge = min(local, uGrid.w - local);
          float inset = min(edge.x, edge.y);
          if (!flat_) {
            // The kerb's face: metre-long stones with a worn top edge.
            albedo = uTint * 0.16 * (step(0.1, fract(centre.x)) * 0.6 + 0.4) * (centre.y > 0.1 ? 1.5 : 0.8);
            gloss = 0.0;
          } else if (inset < 0.3) {
            float along = edge.x < edge.y ? centre.y : centre.x;
            float joint = step(fract(along), 1.0 / ${TX});
            albedo = mix(albedo, uTint * vec3(0.15, 0.145, 0.19) * (1.0 - 0.5 * joint) * (inset > 0.22 ? 0.6 : 1.0), detail);
          } else if (inset > 0.36 && inset < 0.98) {
            // Yellow tactile tiles where a crossing lands.
            float along = max(edge.x, edge.y);
            if (along > 0.5 && along < 3.5) {
              vec2 stud = mod(floor(p * ${TX}), 4.0);
              bool raised = stud.x > 0.5 && stud.x < 2.5 && stud.y > 0.5 && stud.y < 2.5;
              albedo = mix(vec3(0.2, 0.14, 0.03), raised ? vec3(0.34, 0.25, 0.06) : vec3(0.15, 0.1, 0.02), detail);
              gloss = 0.7;
            }
          }
        #else
          float dry = dryness(centre);
          puddle = step(dry, WATER_LINE);
          shore = step(dry, WATER_LINE + 0.04) - puddle;
          // Asphalt around a puddle is soaked, dry or not.
          albedo *= dry < WATER_LINE + 0.1 ? 0.6 : 1.0;
          vec2 marks = paint(centre, texel);
          if (marks.x + marks.y > 0.0) {
            // Tyres have worn it thin, in patches and grain by grain.
            float worn = 0.55 * h21(cell + 5.3) + 0.55 * h21(floor(centre * 1.7));
            marks *= worn > 0.72 ? 0.3 : 0.9;
            albedo = mix(mix(albedo, vec3(0.36, 0.37, 0.44), marks.x), vec3(0.62, 0.45, 0.07), marks.y);
          }
        #endif
        albedo *= 1.0 - 0.35 * uWet;

        vec3 light = cityLight(n, vWorld, vec3(1.0), cell, uBands * detail);
        vec3 toLamp = uLamp.xyz - vWorld;
        float reach = length(toLamp);
        float pool = pow(max(1.0 - reach / 5.5, 0.0), 2.0) * max(dot(n, toLamp / reach), 0.0);
        pool = mix(pool, floor(pool * 8.0 + bayer4(cell)) / 8.0, uBands * detail);
        light += uLampColor * pool * uLamp.w * 1.25;
        vec3 col = albedo * light;

        // Water mirrors more the flatter you look across it.
        vec3 view = normalize(cameraPosition - vWorld);
        float graze = pow(1.0 - max(view.y, 0.0), 2.0);
        if (puddle > 0.5) {
          // Rain keeps the surface moving: rows of pixels slip sideways and back, each as a whole, the way water is drawn by hand.
          vec2 dot_ = 1.0 / vec2(textureSize(uMirror, 0));
          float row = floor(gl_FragCoord.y);
          float slip = floor((1.1 * sin(row * 0.52 + uTime * 3.3) + 0.8 * sin(row * 0.19 - uTime * 2.1)) * uWet + 0.5);
          vec2 at = mirrorAt(vWorld) + vec2(slip, 0.0) * dot_;
          vec3 image = mirrored(at, 0.0);
          // Lights run: a bright pixel shows a little above and below itself too.
          for (float k = 2.0; k < 7.0; k += 2.0) {
            image = max(image, mirrored(at + vec2(0.0, k) * dot_, 0.0) * (0.78 - k * 0.09));
            image = max(image, mirrored(at - vec2(0.0, k) * dot_, 0.0) * (0.78 - k * 0.09));
          }
          col = mix(col * 0.4 + uSky * 0.05, image * vec3(0.86, 0.93, 1.05), 0.5 + 0.5 * graze);
        } else if (gloss * uWet > 0.0) {
          // Wet but rough: each texel mirrors a blur of what is above and below, so lights smear toward the viewer.
          vec2 at = mirrorAt(vec3(centre.x, vWorld.y, centre.y));
          float r = h21(cell);
          vec3 sum = vec3(0.0);
          for (int i = 0; i < 5; i++) {
            float t = (float(i) + r) * 0.2 - 0.45;
            sum += mirrored(at + vec2(0.0, t * 0.3), 2.5) * (1.0 - abs(t) * 1.5);
          }
          // The water's edge stands a little higher, and catches more light.
          sum *= 1.0 + 1.6 * shore;
          float grit = 0.75 + 0.5 * h21(cell + 3.1);
          col += sum * 0.32 * grit * gloss * uWet * (0.1 + 0.5 * graze);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/** Contact shadow of something box-shaped, such as a car, on a flat quad just above the ground. */
export function createShadowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...LOOK },
    fog: true,
    transparent: true,
    depthWrite: false,
    vertexShader: WORLD_VERT,
    fragmentShader: /* glsl */ `
      uniform float uBands;
      varying vec3 vWorld;
      varying vec2 vAt;
      #include <common>
      #include <fog_pars_fragment>
      ${BAYER}
      void main() {
        vec2 q = 1.0 - smoothstep(vec2(0.6, 0.82), vec2(1.0), abs(vAt));
        float a = q.x * q.y;
        vec2 p = vWorld.xz;
        ${TEXEL_GLSL}
        a = mix(a, floor(a * 3.0 + bayer4(cell)) / 3.0, uBands * detail);
        a *= 0.75 * exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
        gl_FragColor = vec4(0.004, 0.002, 0.012, a);
      }`,
  });
}

/**
 * Light lying on the ground, drawn on a flat quad just above it. `beam`
 * shapes it like a pair of headlights shining toward the quad's far (v = 1)
 * edge; otherwise it is a round pool.
 */
export function createLightPoolMaterial(color: THREE.Color, beam = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uColor: { value: color }, ...LOOK },
    defines: beam ? { BEAM: '' } : {},
    fog: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: WORLD_VERT,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uBands;
      varying vec3 vWorld;
      varying vec3 vTint;
      varying vec2 vAt;
      #include <common>
      #include <fog_pars_fragment>
      ${HASH}
      ${BAYER}
      void main() {
        #ifdef BEAM
          float t = vAt.y * 0.5 + 0.5;
          float a = 0.0;
          for (float s = -1.0; s < 2.0; s += 2.0) {
            float off = (vAt.x - s * mix(0.36, 0.3, t)) / mix(0.14, 0.7, t);
            a += max(1.0 - off * off, 0.0);
          }
          a *= 0.65 * pow(1.0 - t, 1.4) * smoothstep(0.0, 0.05, t);
        #else
          float a = pow(max(1.0 - length(vAt), 0.0), 1.5);
        #endif
        vec2 p = vWorld.xz;
        ${TEXEL_GLSL}
        a = mix(a, floor(a * 6.0 + bayer4(cell)) / 6.0, uBands * detail);
        // The ground's own grit shows through.
        a *= 1.0 + (h21(cell) - 0.5) * 0.5 * detail;
        if (a <= 0.0) discard;
        // Added light fades into the fog rather than taking its colour.
        a *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
        gl_FragColor = vec4(uColor * vTint * a, 1.0);
      }`,
  });
}
