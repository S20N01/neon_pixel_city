/** Small animated materials: steam, a beam of light, and the plasma on old screens. */
import * as THREE from 'three';
import { CUTAWAY, CUTAWAY_UNIFORMS, cutaway } from './cutaway';
import { BAYER, HASH, LOOK } from './glsl';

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

export interface BeamOptions {
  /** Of the cylinder that wears it, in metres. */
  height: number;
  /** Pixels around it. */
  columns?: number;
  /** Brightness of the light, compared to the motes in it. */
  strength?: number;
  /** Share of the height in which it comes up. 0 for a beam with something under it. */
  foot?: number;
}

/** A beam that rises from the ground, for an open cylinder: brightest at the bottom, with motes of light going up in it. */
export function createBeamMaterial(time: { value: number }, color: THREE.Color, { height, columns = 128, strength = 1, foot = 0 }: BeamOptions): THREE.ShaderMaterial & { uniforms: { uShow: THREE.IUniform<number> } } {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: time, uColor: { value: color }, uShow: { value: 1 }, ...LOOK, ...CUTAWAY },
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
      uniform float uShow;
      uniform vec3 uColor;
      ${CUTAWAY_UNIFORMS}
      varying vec3 vWorld;
      varying vec2 vAt;
      varying float vFacing;
      varying float vFar;
      ${HASH}
      ${BAYER}
      void main() {
        ${cutaway('prop')}
        vec2 cell = floor(vec2(vAt.x * ${columns.toFixed(1)}, vAt.y * ${(height * 8).toFixed(1)}));
        float a = pow(vFacing, 2.0) * (1.0 - vAt.y) * ${(0.16 * strength).toFixed(3)};
        a = mix(a, floor(a * 24.0 + bayer4(floor(gl_FragCoord.xy))) / 24.0, uBands);
        // Motes: each column of the beam carries its own, at its own pace.
        float column = h21(vec2(cell.x, 3.0));
        float row = floor(cell.y - uTime * (4.0 + 10.0 * column));
        a += step(0.986, h21(vec2(cell.x, row))) * (1.0 - vAt.y) * 0.9 * vFacing;
        a *= clamp(1.0 - (vFar - 60.0) / 90.0, 0.0, 1.0) * uShow;
        ${foot ? `a *= smoothstep(0.0, ${foot.toFixed(3)}, vAt.y);` : ''}
        gl_FragColor = vec4(uColor * a, 1.0);
      }`,
  }) as THREE.ShaderMaterial & { uniforms: { uShow: THREE.IUniform<number> } };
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
