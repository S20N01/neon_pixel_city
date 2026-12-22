/**
 * The last step of the picture: light becomes colour, then grading, film
 * grain, and the short palette with its dither. It has to draw straight to the
 * screen, because that is when three.js gives a shader its tone mapping.
 */
import type * as THREE from 'three';
import { RENDER } from '../config';
import { BAYER, HASH } from './glsl';

export const PixelGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uLevels: { value: RENDER.colorLevels as number },
    uFade: { value: 0 },
    uTime: { value: 0 },
    /** 0..1: film grain and dark corners (Options → film grain). */
    uFilm: { value: 1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uLevels;
    uniform float uFade;
    uniform float uTime;
    uniform float uFilm;
    varying vec2 vUv;
    ${HASH}
    ${BAYER}
    void main() {
      vec3 c = linearToOutputTexel(vec4(toneMapping(texture2D(tDiffuse, vUv).rgb), 1.0)).rgb;
      // Grade: richer colours, deeper blacks, and shadows that lean toward violet.
      float luma = dot(c, vec3(0.299, 0.587, 0.114));
      c = max(mix(vec3(luma), c, 1.22), 0.0);
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.45);
      c += vec3(0.012, 0.0, 0.03) * (1.0 - luma) * (1.0 - luma);
      vec2 q = vUv - 0.5;
      c *= 1.0 - dot(q, q) * 0.7 * uFilm;
      // Fine grain, changing at ~24 Hz like film rather than every frame.
      float grain = h21(gl_FragCoord.xy + floor(mod(uTime * 24.0, 997.0))) - 0.5;
      c += grain * 0.012 * uFilm;
      c = floor(c * uLevels + bayer4(gl_FragCoord.xy)) / uLevels;
      c *= 1.0 - uFade;
      gl_FragColor = vec4(c, 1.0);
    }`,
};
