/**
 * The edge of the playable city: a low holographic fence with the words on
 * it. It only shows from inside, so it never stands between the camera and
 * a courier who walks along it.
 */
import * as THREE from 'three';
import { NEON } from '../config';
import type { Box } from '../core/Collision';
import { BAYER, CUTAWAY, CUTAWAY_GLSL, pictureTexture } from '../render/materials';
import { lighter, mixHex, Picture } from '../render/picture';
import { FACADE } from './facade';

/** One repeat of the pattern, in texels. */
const WIDTH = 160;
const HEIGHT = 36;

/** Light to be added to whatever is behind it: black is clear. */
function paintFence(color: number): Picture {
  const p = new Picture(WIDTH, HEIGHT);
  const order = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      // Strongest at the ground, fading upward in dithered steps.
      const k = (1 - y / HEIGHT) ** 2 * 0.42 * 6 + (order[(x % 4) + (y % 4) * 4]! + 0.5) / 16;
      p.px(x, y, mixHex(0x000000, color, Math.floor(k) / 6));
    }
  }
  for (let x = 0; x < WIDTH; x += 20) p.rect(x, 0, 1, HEIGHT, mixHex(0x000000, color, 0.4));
  p.rect(0, HEIGHT - 1, WIDTH, 1, mixHex(0x000000, color, 0.6));
  p.rect(0, 0, WIDTH, 2, color);
  p.text(8, 15, 'CITY LIMIT', lighter(color, 0.35), 0, 2);
  for (let k = 0; k < 4; k++) {
    const x = 104 + k * 12;
    for (let i = 0; i < 6; i++) p.rect(x + i, 14 + i, 3, 1, color), p.rect(x + i, 25 - i, 3, 1, color);
  }
  return p;
}

export function buildCityLimit(bounds: Box, scene: THREE.Scene): (time: number) => void {
  const picture = paintFence(NEON.magenta);
  const map = pictureTexture(picture);
  map.wrapS = THREE.RepeatWrapping;
  const uniforms = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uMap: { value: map }, uTime: { value: 0 }, ...CUTAWAY };
  const material = new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec2 vAt;
      #include <fog_pars_vertex>
      void main() {
        vAt = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uTime;
      uniform vec3 uCutA;
      uniform vec3 uCutB;
      uniform float uCutR;
      varying vec3 vWorld;
      varying vec2 vAt;
      #include <fog_pars_fragment>
      ${BAYER}
      void main() {
        ${CUTAWAY_GLSL}
        vec3 c = texture2D(uMap, vec2(vAt.x + floor(uTime * 6.0) / ${WIDTH.toFixed(1)}, vAt.y)).rgb;
        // Added light fades into the fog rather than taking its colour.
        c *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });

  const h = HEIGHT / FACADE.texels;
  const [w, d] = [bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ];
  const [cx, cz] = [(bounds.minX + bounds.maxX) / 2, (bounds.minZ + bounds.maxZ) / 2];
  // Every side faces the city.
  for (const [x, z, length, turn] of [
    [cx, bounds.minZ, w, 0],
    [cx, bounds.maxZ, w, Math.PI],
    [bounds.minX, cz, d, Math.PI / 2],
    [bounds.maxX, cz, d, -Math.PI / 2],
  ] as const) {
    const g = new THREE.PlaneGeometry(length, h).translate(0, h / 2, 0);
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * length * FACADE.texels) / WIDTH);
    const mesh = new THREE.Mesh(g, material);
    mesh.position.set(x, 0, z);
    mesh.rotation.y = turn;
    mesh.renderOrder = 3;
    scene.add(mesh);
  }
  return time => (uniforms.uTime.value = time);
}
