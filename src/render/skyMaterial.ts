import * as THREE from 'three';
import { HASH } from './glsl';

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
