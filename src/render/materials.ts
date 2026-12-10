/**
 * Custom shaders. The tower material draws every lit window procedurally in
 * world space, so hundreds of towers share one material and one draw call
 * with zero window textures.
 */
import * as THREE from 'three';

const HASH = /* glsl */ `
float h21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}`;

export interface TowerUniforms {
  [key: string]: THREE.IUniform;
  uTime: THREE.IUniform<number>;
  uLit: THREE.IUniform<number>;
  uWet: THREE.IUniform<number>;
  uMoonDir: THREE.IUniform<THREE.Vector3>;
  uBase: THREE.IUniform<THREE.Color>;
  uSky: THREE.IUniform<THREE.Color>;
}

export function createTowerMaterial(): THREE.ShaderMaterial & { uniforms: TowerUniforms } {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uTime: { value: 0 },
      uLit: { value: 0.45 },
      uWet: { value: 0 },
      uMoonDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
      uBase: { value: new THREE.Color(0x1a1d3a) },
      uSky: { value: new THREE.Color(0x3a1d4f) },
    },
  ]) as TowerUniforms;

  return new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    vertexShader: /* glsl */ `
      attribute float aSeed;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec3 vTint;
      varying float vSeed;
      varying float vLocalY;
      #include <common>
      #include <fog_pars_vertex>
      void main() {
        mat4 m = modelMatrix * instanceMatrix;
        vec4 wp = m * vec4(position, 1.0);
        vWorld = wp.xyz;
        vNormalW = normalize(mat3(m) * normal);
        vSeed = aSeed;
        vLocalY = position.y;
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
      uniform vec3 uMoonDir;
      uniform vec3 uBase;
      uniform vec3 uSky;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec3 vTint;
      varying float vSeed;
      varying float vLocalY;
      #include <common>
      #include <fog_pars_fragment>
      ${HASH}
      void main() {
        vec3 n = normalize(vNormalW);
        float diff = max(dot(n, uMoonDir), 0.0);
        vec3 base = uBase * (0.55 + 0.6 * diff) * (0.85 + 0.3 * vSeed);
        // Sky bounce on upper floors, darker street level.
        base += uSky * 0.22 * clamp(vWorld.y / 80.0, 0.0, 1.0);
        vec3 col = base;

        if (abs(n.y) < 0.5) {
          vec2 t = vec2(-n.z, n.x);
          vec2 g = vec2(dot(vWorld.xz, t), vWorld.y) / vec2(1.7, 2.6);
          vec2 cell = floor(g);
          vec2 f = fract(g);
          float win = step(0.18, f.x) * step(f.x, 0.82) * step(0.22, f.y) * step(f.y, 0.72);
          // Fade the grid to its average far away to avoid shimmering.
          vec2 fw = fwidth(g);
          float aa = clamp(1.6 - max(fw.x, fw.y) * 2.2, 0.0, 1.0);
          float r = h21(cell + vSeed * 97.3 + n.xz * 17.0);
          float lit = step(1.0 - uLit, r);
          float flick = step(0.997, h21(cell + floor(uTime * 3.0 + vSeed * 10.0)));
          vec3 warm = vec3(1.0, 0.72, 0.42);
          vec3 wc = mix(warm, vTint, step(0.62, h21(cell * 1.7 + vSeed)));
          vec3 glass = base * 0.55 + vec3(0.03, 0.04, 0.08) + uSky * 0.08;
          vec3 lamp = wc * (0.7 + 0.9 * r) * (1.0 - flick);
          vec3 windowCol = mix(glass, lamp + glass, lit);
          vec3 avg = mix(glass, glass + wc * 0.9, uLit * 0.6);
          col = mix(base, mix(avg, windowCol, aa), mix(0.42, win, aa));
          // Street-level lobby glow.
          col += vTint * 0.55 * (1.0 - smoothstep(0.0, 3.2, vWorld.y)) * step(0.35, vSeed);
          // Wet sheen near the ground when it rains.
          col += uSky * uWet * 0.25 * (1.0 - smoothstep(0.0, 6.0, vWorld.y));
        } else {
          // Roofs: dark with a faint tint rim.
          col = base * 0.6 + vTint * 0.05;
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  }) as THREE.ShaderMaterial & { uniforms: TowerUniforms };
}

/** Gradient sky dome with stars; unaffected by fog. */
export function createSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x05061a) },
      uHorizon: { value: new THREE.Color(0x4a1d5a) },
      uTime: { value: 0 },
      uStars: { value: 1 },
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
      varying vec3 vDir;
      ${HASH}
      void main() {
        float y = clamp(vDir.y, -0.2, 1.0);
        vec3 col = mix(uHorizon, uTop, pow(smoothstep(-0.05, 0.6, y), 0.7));
        vec2 sp = floor(vec2(atan(vDir.z, vDir.x) * 160.0, y * 260.0));
        float s = step(0.9965, h21(sp)) * smoothstep(0.1, 0.5, y) * uStars;
        s *= 0.6 + 0.4 * sin(uTime * 2.0 + h21(sp + 3.0) * 40.0);
        col += vec3(s * 0.9);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** GPU rain: every streak animates in the vertex shader around the camera. */
export function createRainMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uCenter: { value: new THREE.Vector3() },
      uBox: { value: new THREE.Vector3(70, 36, 70) },
      uSpeed: { value: 26 },
      uLen: { value: 0.9 },
      uColor: { value: new THREE.Color(0.55, 0.75, 1.0) },
      uOpacity: { value: 0.35 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOffset;
      attribute float aEnd;
      uniform float uTime;
      uniform vec3 uCenter;
      uniform vec3 uBox;
      uniform float uSpeed;
      uniform float uLen;
      varying float vEnd;
      void main() {
        vec3 p = aOffset;
        p.y -= uTime * uSpeed * (0.8 + 0.4 * fract(aOffset.x * 13.1));
        p.x += uTime * 2.0;
        p = mod(p - uCenter + uBox * 0.5, uBox) + uCenter - uBox * 0.5;
        p.y += aEnd * uLen;
        p.x -= aEnd * uLen * 0.08;
        vEnd = aEnd;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vEnd;
      void main() {
        gl_FragColor = vec4(uColor, uOpacity * (0.4 + 0.6 * vEnd));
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
